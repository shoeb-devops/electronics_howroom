import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { isAdminRole } from '@/lib/roles'
import {
  DEFAULT_RETURN_POLICY,
  executePurchaseReturn,
  executeSaleReturn,
  getReturnPolicyConfig,
  submitSaleReturnRequest,
} from '@/lib/returnEngine'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const policyOnly = searchParams.get('policyOnly') === '1'

    if (policyOnly) {
      const auth = await requireAuthorized()
      if (!auth.ok) return auth.response
      const policy = await getReturnPolicyConfig()
      return NextResponse.json({ success: true, data: { policy } })
    }

    const auth = await requireAuthorized({ module: 'returns' })
    if (!auth.ok) return auth.response

    const [policy, rawSaleReturns, rawPurchaseReturns, sales, purchases, products, customers, suppliers] =
      await Promise.all([
        getReturnPolicyConfig(),
        prisma.saleReturn.findMany({
          include: { items: true },
          orderBy: { returnDate: 'desc' },
          take: 100,
        }),
        prisma.purchaseReturn.findMany({
          include: { items: true },
          orderBy: { returnDate: 'desc' },
          take: 100,
        }),
        prisma.sale.findMany({
          where: { status: { not: 'CANCELLED' } },
          include: {
            customer: { select: { id: true, name: true, phone: true } },
            items: {
              include: {
                product: { select: { id: true, name: true, sku: true } },
                serialNumbers: { select: { id: true, serial: true, status: true } },
              },
            },
            returnItems: {
              include: { saleReturn: { select: { status: true } } },
            },
          },
          orderBy: { saleDate: 'desc' },
          take: 100,
        }),
        prisma.purchase.findMany({
          include: {
            supplier: { select: { id: true, name: true, company: true, phone: true } },
            items: {
              include: {
                product: { select: { id: true, name: true, sku: true } },
              },
            },
            returnItems: true,
          },
          orderBy: { purchaseDate: 'desc' },
          take: 100,
        }),
        prisma.product.findMany({ select: { id: true, name: true, sku: true } }),
        prisma.customer.findMany({ select: { id: true, name: true, phone: true } }),
        prisma.supplier.findMany({ select: { id: true, name: true, company: true, phone: true } }),
      ])

    const productMap = new Map(products.map((p) => [p.id, p]))
    const customerMap = new Map(customers.map((c) => [c.id, c]))
    const supplierMap = new Map(suppliers.map((s) => [s.id, s]))
    const saleMap = new Map(sales.map((s) => [s.id, s]))
    const purchaseMap = new Map(purchases.map((p) => [p.id, p]))

    const saleReturns = rawSaleReturns.map((sr) => {
      const linkedSale = sr.saleId ? saleMap.get(sr.saleId) : null
      const customer = sr.customerId ? customerMap.get(sr.customerId) : linkedSale?.customer || null
      const grossAmount = sr.items.reduce((sum, i) => sum + Number(i.totalPrice), 0)
      const netAmount = Number(sr.totalAmount)
      return {
        ...sr,
        totalAmount: netAmount,
        grossAmount,
        restockingFee: Math.max(0, grossAmount - netAmount),
        invoiceNumber: linkedSale?.invoiceNumber || '-',
        saleDate: linkedSale?.saleDate || null,
        saleType: linkedSale?.saleType || 'CASH',
        customerName: customer?.name || 'নগদ ক্রেতা (Cash Customer)',
        customerPhone: customer?.phone || '',
        items: sr.items.map((item) => {
          const prod = productMap.get(item.productId)
          return {
            ...item,
            productName: prod?.name || 'Unknown Product',
            sku: prod?.sku || '',
            unitPrice: Number(item.unitPrice),
            totalPrice: Number(item.totalPrice),
          }
        }),
      }
    })

    const purchaseReturns = rawPurchaseReturns.map((pr) => {
      const linkedPurchase = pr.purchaseId ? purchaseMap.get(pr.purchaseId) : null
      const supplier = supplierMap.get(pr.supplierId)
      return {
        ...pr,
        totalAmount: Number(pr.totalAmount),
        purchaseRef: linkedPurchase?.reference || '-',
        supplierName: supplier?.company || supplier?.name || 'Unknown Supplier',
        items: pr.items.map((item) => {
          const prod = productMap.get(item.productId)
          return {
            ...item,
            productName: prod?.name || 'Unknown Product',
            sku: prod?.sku || '',
            unitPrice: Number(item.unitPrice),
            totalPrice: Number(item.totalPrice),
          }
        }),
      }
    })

    const nowMs = Date.now()
    const eligibleSales = sales
      .map((s) => {
        const returnedMap: Record<string, number> = {}
        for (const ri of s.returnItems) {
          if (ri.saleReturn.status === 'REJECTED') continue
          returnedMap[ri.productId] = (returnedMap[ri.productId] || 0) + ri.quantity
        }
        const itemsWithRem = s.items
          .map((si) => ({
            productId: si.productId,
            productName: si.product.name,
            sku: si.product.sku,
            soldQty: si.quantity,
            returnedQty: returnedMap[si.productId] || 0,
            remainingQty: Math.max(0, si.quantity - (returnedMap[si.productId] || 0)),
            unitPrice: si.quantity > 0 ? Number(si.totalPrice) / si.quantity : Number(si.unitPrice),
            serials: si.serialNumbers.map((sn) => sn.serial),
          }))
          .filter((i) => i.remainingQty > 0)

        const daysSinceSale = Math.floor((nowMs - new Date(s.saleDate).getTime()) / (1000 * 60 * 60 * 24))
        const withinPolicy =
          policy.returnWindowDays === 0 || daysSinceSale <= policy.returnWindowDays

        return {
          id: s.id,
          invoiceNumber: s.invoiceNumber,
          saleDate: s.saleDate,
          saleType: s.saleType,
          totalAmount: Number(s.totalAmount),
          paidAmount: Number(s.paidAmount),
          dueAmount: Number(s.dueAmount),
          status: s.status,
          customerName: s.customer?.name || 'নগদ ক্রেতা (Cash Customer)',
          customerPhone: s.customer?.phone || '',
          daysSinceSale,
          withinPolicy,
          items: itemsWithRem,
        }
      })
      .filter((s) => s.items.length > 0)

    const eligiblePurchases = purchases
      .map((p) => {
        const retMap: Record<string, number> = {}
        for (const ri of p.returnItems) {
          retMap[ri.productId] = (retMap[ri.productId] || 0) + ri.quantity
        }
        const itemsWithRem = p.items
          .map((pi) => ({
            productId: pi.productId,
            productName: pi.product.name,
            sku: pi.product.sku,
            purchasedQty: pi.quantity,
            returnedQty: retMap[pi.productId] || 0,
            remainingQty: Math.max(0, pi.quantity - (retMap[pi.productId] || 0)),
            unitPrice: Number(pi.unitPrice),
          }))
          .filter((i) => i.remainingQty > 0)

        return {
          id: p.id,
          reference: p.reference,
          purchaseDate: p.purchaseDate,
          totalAmount: Number(p.totalAmount),
          dueAmount: Number(p.dueAmount),
          supplierName: p.supplier?.company || p.supplier?.name || 'Supplier',
          items: itemsWithRem,
        }
      })
      .filter((p) => p.items.length > 0)

    return NextResponse.json({
      success: true,
      data: {
        policy,
        saleReturns,
        purchaseReturns,
        eligibleSales,
        eligiblePurchases,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { action } = body

    if (action === 'SUBMIT_SALE_RETURN') {
      const auth = await requireAuthorized({ module: 'returns', requireCreate: true })
      if (!auth.ok) return auth.response

      const admin = isAdminRole(auth.user.role)
      if (admin && body.completeImmediately) {
        const result = await executeSaleReturn({
          adminUserId: auth.user.id,
          saleId: body.saleId,
          items: body.items,
          refundMethod: body.refundMethod || 'ADJUSTMENT',
          paymentMethod: body.paymentMethod,
          reason: body.reason,
          restockingFeeOverride: body.restockingFeeOverride,
          overridePolicyWindow: Boolean(body.overridePolicyWindow),
        })
        return NextResponse.json({ success: true, data: result }, { status: 201 })
      }

      const result = await submitSaleReturnRequest({
        saleId: body.saleId,
        userId: auth.user.id,
        items: body.items,
        refundMethod: body.refundMethod || 'ADJUSTMENT',
        reason: body.reason,
      })
      return NextResponse.json({ success: true, data: result }, { status: 201 })
    }

    if (action === 'PROCESS_SALE_RETURN' || action === 'APPROVE_SALE_RETURN') {
      const auth = await requireAuthorized({ requireEdit: true })
      if (!auth.ok) return auth.response

      const result = await executeSaleReturn({
        adminUserId: auth.user.id,
        existingReturnId: body.returnId,
        saleId: body.saleId,
        items: body.items,
        refundMethod: body.refundMethod,
        paymentMethod: body.paymentMethod,
        reason: body.reason,
        restockingFeeOverride: body.restockingFeeOverride,
        overridePolicyWindow: Boolean(body.overridePolicyWindow),
      })
      return NextResponse.json({ success: true, data: result })
    }

    if (action === 'REJECT_SALE_RETURN') {
      const auth = await requireAuthorized({ requireEdit: true })
      if (!auth.ok) return auth.response

      const { returnId, reason } = body
      if (!returnId) {
        return NextResponse.json({ error: 'Return ID আবশ্যক' }, { status: 400 })
      }

      const target = await prisma.saleReturn.findUnique({ where: { id: returnId } })
      if (!target) {
        return NextResponse.json({ error: 'রিটার্ন রিকোয়েস্ট পাওয়া যায়নি' }, { status: 404 })
      }
      if (target.status === 'COMPLETED') {
        return NextResponse.json({ error: 'সম্পন্ন হওয়া রিটার্ন বাতিল করা যাবে না' }, { status: 400 })
      }

      const updated = await prisma.saleReturn.update({
        where: { id: returnId },
        data: {
          status: 'REJECTED',
          reason: reason ? `${target.reason || ''} (বাতিল: ${reason})` : target.reason,
        },
      })

      await prisma.auditLog.create({
        data: {
          userId: auth.user.id,
          action: 'REJECT',
          entity: 'SaleReturn',
          entityId: returnId,
          newValues: JSON.stringify({ status: 'REJECTED', reason }),
        },
      })

      return NextResponse.json({ success: true, data: updated })
    }

    if (action === 'PROCESS_PURCHASE_RETURN') {
      const auth = await requireAuthorized({ requireEdit: true })
      if (!auth.ok) return auth.response

      const result = await executePurchaseReturn({
        adminUserId: auth.user.id,
        purchaseId: body.purchaseId,
        items: body.items,
        reason: body.reason,
        refundMethod: body.refundMethod,
      })
      return NextResponse.json({ success: true, data: result }, { status: 201 })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ requireAdmin: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    if (body.action === 'SAVE_POLICY') {
      const enabled = body.returnPolicyEnabled !== undefined ? Boolean(body.returnPolicyEnabled) : true
      const windowDays = Math.max(0, Number(body.returnWindowDays ?? DEFAULT_RETURN_POLICY.returnWindowDays))
      const feePercent = Math.min(
        50,
        Math.max(0, Number(body.returnRestockingFeePercent ?? DEFAULT_RETURN_POLICY.returnRestockingFeePercent))
      )
      const conditionText = String(body.returnConditionText || DEFAULT_RETURN_POLICY.returnConditionText).trim()

      const entries: Array<[string, string, string]> = [
        ['returnPolicyEnabled', String(enabled), 'Whether showroom return policy is active'],
        ['returnWindowDays', String(windowDays), 'Allowed return window in days'],
        ['returnRestockingFeePercent', String(feePercent), 'Restocking fee percentage on returns'],
        ['returnConditionText', conditionText, 'Return and exchange terms printed on cash memo'],
      ]

      await prisma.$transaction(async (tx) => {
        for (const [key, value, description] of entries) {
          await tx.setting.upsert({
            where: { key },
            update: { value, group: 'RETURN' },
            create: { key, value, group: 'RETURN', description },
          })
        }
        await tx.auditLog.create({
          data: {
            userId: auth.user.id,
            action: 'UPDATE',
            entity: 'ReturnPolicy',
            newValues: JSON.stringify({ enabled, windowDays, feePercent }),
          },
        })
      })

      const policy = await getReturnPolicyConfig()
      return NextResponse.json({ success: true, data: { policy } })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
