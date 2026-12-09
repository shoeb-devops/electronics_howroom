import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { extractRequestIp, recordAuditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ anyModule: ['inventory', 'pos', 'purchases'] })
    if (!auth.ok) return auth.response

    const { searchParams } = new URL(req.url)
    const brandId = searchParams.get('brandId')
    const categoryId = searchParams.get('categoryId')
    const search = searchParams.get('search')

    const where: any = { isActive: true }
    if (brandId) where.brandId = brandId
    if (categoryId) where.categoryId = categoryId
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
        { barcode: { contains: search, mode: 'insensitive' } },
      ]
    }

    const [products, brands, categories] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          brand: true,
          category: true,
          stocks: true,
          serialNumbers: {
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.brand.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.category.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
    ])

    const formatted = products.map((p) => {
      const stockQty = p.stocks.reduce((acc, s) => acc + s.quantity, 0)
      const avgCost = Number(p.stocks[0]?.avgCost || p.purchasePrice)
      return {
        id: p.id,
        name: p.name,
        nameBn: p.nameBn,
        sku: p.sku,
        barcode: p.barcode,
        brand: p.brand.name,
        brandId: p.brandId,
        category: p.category.name,
        categoryId: p.categoryId,
        purchasePrice: Number(p.purchasePrice),
        sellingPrice: Number(p.sellingPrice),
        stockQuantity: stockQty,
        stockValue: stockQty * avgCost,
        warrantyMonths: p.warrantyMonths,
        availableSerials: p.serialNumbers
          .filter((s) => s.status === 'IN_STOCK')
          .map((s) => s.serial),
        allSerials: p.serialNumbers.map((s) => ({
          id: s.id,
          serial: s.serial,
          status: s.status,
          createdAt: s.createdAt,
        })),
      }
    })

    return NextResponse.json({
      success: true,
      data: formatted,
      brands,
      categories,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ module: 'inventory', requireCreate: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const branch = await prisma.branch.findFirst({ where: { isMain: true } })

    const qty = Number(body.initialStock || 0)
    const purchasePrice = Number(body.purchasePrice || 0)
    const sellingPrice = Number(body.sellingPrice || 0)

    // Generate automatic SKU if not provided
    const sku =
      body.sku ||
      `PROD-${Date.now().toString().slice(-6)}`
    const barcode = body.barcode || `880${Date.now().toString().slice(-9)}`

    // Create Product with Stock & Serials in a single transaction
    const result = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: body.name,
          sku,
          barcode,
          brandId: body.brandId,
          categoryId: body.categoryId,
          purchasePrice,
          sellingPrice,
          warrantyMonths: Number(body.warrantyMonths || 0),
          hasSerialNumber: body.hasSerialNumber ?? true,
        },
      })

      if (qty > 0 && branch) {
        // Create initial stock
        await tx.stock.create({
          data: {
            productId: product.id,
            branchId: branch.id,
            quantity: qty,
            avgCost: purchasePrice,
          },
        })

        // Generate serial numbers if serial numbers tracking is enabled
        const serialsList: string[] = body.serials && Array.isArray(body.serials) && body.serials.length > 0
          ? body.serials
          : Array.from({ length: qty }, (_, i) => `SN-${sku}-${String(i + 1).padStart(3, '0')}`)

        for (const s of serialsList) {
          await tx.serialNumber.create({
            data: {
              serial: s.trim(),
              productId: product.id,
              branchId: branch.id,
              status: 'IN_STOCK',
            },
          })
        }
      }

      return product
    })

    await recordAuditLog({
      userId: auth.user.id,
      action: 'CREATE',
      entity: 'Product',
      entityId: result.id,
      ipAddress: extractRequestIp(req),
      newValues: {
        name: result.name,
        sku: result.sku,
        purchasePrice: Number(result.purchasePrice),
        sellingPrice: Number(result.sellingPrice),
        initialStock: qty,
      },
    })

    return NextResponse.json({ success: true, data: result }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ requireEdit: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const { action, productId } = body

    if (!productId) {
      return NextResponse.json({ error: 'Product ID is required' }, { status: 400 })
    }

    const branch = await prisma.branch.findFirst({ where: { isMain: true } })
    const user = auth.user

    if (action === 'ADD_STOCK') {
      const quantityToAdd = Number(body.quantity || 0)
      const unitCost = Number(body.unitCost || 0)

      if (quantityToAdd <= 0) {
        return NextResponse.json({ error: 'স্টকের পরিমাণ অন্তত ১ হতে হবে' }, { status: 400 })
      }

      const result = await prisma.$transaction(async (tx) => {
        const product = await tx.product.findUnique({
          where: { id: productId },
          include: { stocks: true },
        })

        if (!product) throw new Error('Product not found')

        let currentStock = product.stocks.find((s) => s.branchId === branch?.id)
        let newQty = quantityToAdd
        let newAvgCost = unitCost > 0 ? unitCost : Number(product.purchasePrice)

        if (currentStock) {
          const oldQty = currentStock.quantity
          const oldCost = Number(currentStock.avgCost)
          newQty = oldQty + quantityToAdd

          // Calculate moving weighted average cost if cost is provided
          if (unitCost > 0 && newQty > 0) {
            newAvgCost = (oldQty * oldCost + quantityToAdd * unitCost) / newQty
          } else {
            newAvgCost = oldCost
          }

          await tx.stock.update({
            where: { id: currentStock.id },
            data: {
              quantity: newQty,
              avgCost: newAvgCost,
            },
          })
        } else if (branch) {
          await tx.stock.create({
            data: {
              productId: product.id,
              branchId: branch.id,
              quantity: quantityToAdd,
              avgCost: newAvgCost,
            },
          })
        }

        // Add serial numbers
        const serialsList: string[] =
          body.serials && Array.isArray(body.serials) && body.serials.length > 0
            ? body.serials
            : Array.from(
                { length: quantityToAdd },
                (_, i) => `SN-${product.sku}-${Date.now().toString().slice(-4)}${i + 1}`
              )

        for (const s of serialsList) {
          await tx.serialNumber.create({
            data: {
              serial: s.trim(),
              productId: product.id,
              branchId: branch?.id,
              status: 'IN_STOCK',
            },
          })
        }

        // Record stock adjustment log
        if (user) {
          await tx.stockAdjustment.create({
            data: {
              productId: product.id,
              type: 'INCREASE',
              quantity: quantityToAdd,
              reason: body.reason || 'সরাসরি চালান ইনভেন্টরি এন্ট্রি (Stock In)',
              reference: `ADJ-IN-${Date.now().toString().slice(-6)}`,
              userId: user.id,
              status: 'APPROVED',
            },
          })
        }

        return { productId, newQuantity: newQty, newAvgCost }
      })

      await recordAuditLog({
        userId: user.id,
        action: 'STOCK_IN',
        entity: 'Stock',
        entityId: productId,
        ipAddress: extractRequestIp(req),
        newValues: {
          productId,
          quantityAdded: quantityToAdd,
          newQuantity: result.newQuantity,
          newAvgCost: result.newAvgCost,
          reason: body.reason || 'সরাসরি চালান ইনভেন্টরি এন্ট্রি',
        },
      })

      return NextResponse.json({ success: true, data: result })
    }

    if (action === 'ADJUST_STOCK') {
      const { adjustmentType, quantity, serialId, reason } = body
      const qtyToAdjust = Number(quantity || 1)

      const result = await prisma.$transaction(async (tx) => {
        const product = await tx.product.findUnique({
          where: { id: productId },
          include: { stocks: true },
        })

        if (!product) throw new Error('Product not found')
        const stockRecord = product.stocks.find((s) => s.branchId === branch?.id)

        if (!stockRecord || stockRecord.quantity < qtyToAdjust) {
          throw new Error('মজুদ স্টকের চেয়ে বেশি অ্যাডজাস্ট করা যাবে না')
        }

        // If specific serial is provided (e.g. damaged)
        if (serialId) {
          await tx.serialNumber.update({
            where: { id: serialId },
            data: {
              status: adjustmentType === 'DAMAGE' ? 'DAMAGED' : 'TRANSFERRED',
            },
          })
        } else {
          // Find first in_stock serial and mark it
          const firstSerial = await tx.serialNumber.findFirst({
            where: { productId, status: 'IN_STOCK' },
          })
          if (firstSerial) {
            await tx.serialNumber.update({
              where: { id: firstSerial.id },
              data: {
                status: adjustmentType === 'DAMAGE' ? 'DAMAGED' : 'RETURNED',
              },
            })
          }
        }

        // Decrement stock quantity and increment damaged if damaged
        await tx.stock.update({
          where: { id: stockRecord.id },
          data: {
            quantity: Math.max(0, stockRecord.quantity - qtyToAdjust),
            damaged:
              adjustmentType === 'DAMAGE'
                ? stockRecord.damaged + qtyToAdjust
                : stockRecord.damaged,
          },
        })

        if (user) {
          await tx.stockAdjustment.create({
            data: {
              productId: product.id,
              type: adjustmentType || 'DAMAGE',
              quantity: qtyToAdjust,
              reason: reason || 'ড্যামেজ বা নষ্ট স্টক প্রত্যাহার',
              reference: `ADJ-OUT-${Date.now().toString().slice(-6)}`,
              userId: user.id,
              status: 'APPROVED',
            },
          })
        }

        return { productId, adjustedQuantity: qtyToAdjust }
      })

      await recordAuditLog({
        userId: user.id,
        action: 'STOCK_ADJUST',
        entity: 'Stock',
        entityId: productId,
        ipAddress: extractRequestIp(req),
        newValues: {
          productId,
          adjustmentType: adjustmentType || 'DAMAGE',
          adjustedQuantity: qtyToAdjust,
          reason: reason || 'ড্যামেজ বা নষ্ট স্টক প্রত্যাহার',
        },
      })

      return NextResponse.json({ success: true, data: result })
    }

    if (action === 'EDIT_PRODUCT') {
      const { name, sellingPrice, purchasePrice, warrantyMonths } = body

      const before = await prisma.product.findUnique({ where: { id: productId } })
      const updated = await prisma.product.update({
        where: { id: productId },
        data: {
          name: name || undefined,
          sellingPrice: sellingPrice !== undefined ? Number(sellingPrice) : undefined,
          purchasePrice: purchasePrice !== undefined ? Number(purchasePrice) : undefined,
          warrantyMonths: warrantyMonths !== undefined ? Number(warrantyMonths) : undefined,
        },
      })

      await recordAuditLog({
        userId: user.id,
        action: 'UPDATE',
        entity: 'Product',
        entityId: updated.id,
        ipAddress: extractRequestIp(req),
        oldValues: before
          ? {
              name: before.name,
              purchasePrice: Number(before.purchasePrice),
              sellingPrice: Number(before.sellingPrice),
              warrantyMonths: before.warrantyMonths,
            }
          : undefined,
        newValues: {
          name: updated.name,
          purchasePrice: Number(updated.purchasePrice),
          sellingPrice: Number(updated.sellingPrice),
          warrantyMonths: updated.warrantyMonths,
        },
      })

      return NextResponse.json({ success: true, data: updated })
    }

    return NextResponse.json({ error: 'Invalid action provided' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
