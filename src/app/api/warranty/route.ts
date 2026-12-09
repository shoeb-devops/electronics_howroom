import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { generateReference } from '@/lib/utils'
import { extractRequestIp, recordAuditLog } from '@/lib/audit'

export async function GET() {
  try {
    const auth = await requireAuthorized({ module: 'warranty' })
    if (!auth.ok) return auth.response

    const [warranties, claims, repairs] = await Promise.all([
      prisma.warranty.findMany({
        include: {
          serialNumber: {
            include: {
              product: { include: { brand: true } },
              saleItem: {
                include: {
                  sale: {
                    include: { customer: true },
                  },
                },
              },
            },
          },
          claims: {
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { endDate: 'asc' },
      }),
      prisma.warrantyClaim.findMany({
        include: {
          warranty: {
            include: {
              serialNumber: {
                include: {
                  product: { include: { brand: true } },
                  saleItem: {
                    include: {
                      sale: { include: { customer: true } },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.serviceRepair.findMany({
        orderBy: { createdAt: 'desc' },
      }),
    ])

    return NextResponse.json({
      success: true,
      data: warranties,
      claims,
      repairs,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ module: 'warranty', requireCreate: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const { action } = body

    if (action === 'CREATE_CLAIM') {
      const { warrantyId, issue } = body
      if (!warrantyId || !String(issue || '').trim()) {
        return NextResponse.json({ error: 'ওয়ারেন্টি আইডি এবং সমস্যার বিবরণ দিন' }, { status: 400 })
      }

      const result = await prisma.$transaction(async (tx) => {
        const warranty = await tx.warranty.findUnique({ where: { id: warrantyId } })
        if (!warranty) throw new Error('ওয়ারেন্টি রেকর্ড পাওয়া যায়নি')

        const reference = await generateReference('CLM', tx)
        const claim = await tx.warrantyClaim.create({
          data: {
            warrantyId,
            reference,
            issue: String(issue).trim(),
            status: 'PENDING',
          },
        })

        await tx.warranty.update({
          where: { id: warrantyId },
          data: { status: 'CLAIMED' },
        })

        return claim
      })

      await recordAuditLog({
        userId: auth.user.id,
        action: 'CREATE',
        entity: 'WarrantyClaim',
        entityId: result.id,
        ipAddress: extractRequestIp(req),
        newValues: { reference: result.reference, warrantyId, issue: result.issue },
      })

      return NextResponse.json({ success: true, data: result }, { status: 201 })
    }

    if (action === 'CREATE_SERVICE') {
      const { customerName, customerPhone, productName, serialNumber, issue, estimatedCost, notes } = body
      if (!customerName || !customerPhone || !productName || !issue) {
        return NextResponse.json(
          { error: 'গ্রাহকের নাম, মোবাইল, পণ্যের নাম ও সমস্যার বিবরণ পূরণ করুন' },
          { status: 400 }
        )
      }

      const reference = await generateReference('SRV')
      const repair = await prisma.serviceRepair.create({
        data: {
          reference,
          customerName: String(customerName).trim(),
          customerPhone: String(customerPhone).trim(),
          productName: String(productName).trim(),
          serialNumber: serialNumber ? String(serialNumber).trim() : null,
          issue: String(issue).trim(),
          estimatedCost: Number(estimatedCost || 0),
          notes: notes ? String(notes).trim() : null,
          status: 'RECEIVED',
        },
      })

      await recordAuditLog({
        userId: auth.user.id,
        action: 'CREATE',
        entity: 'ServiceRepair',
        entityId: repair.id,
        ipAddress: extractRequestIp(req),
        newValues: {
          reference: repair.reference,
          customerName: repair.customerName,
          productName: repair.productName,
          estimatedCost: Number(repair.estimatedCost),
        },
      })

      return NextResponse.json({ success: true, data: repair }, { status: 201 })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ requireEdit: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const { action } = body

    if (action === 'UPDATE_CLAIM') {
      const { claimId, status, resolution, cost } = body
      if (!claimId || !status) {
        return NextResponse.json({ error: 'Claim ID and status required' }, { status: 400 })
      }

      const result = await prisma.$transaction(async (tx) => {
        const claim = await tx.warrantyClaim.update({
          where: { id: claimId },
          data: {
            status,
            resolution: resolution !== undefined ? String(resolution) : undefined,
            cost: cost !== undefined ? Number(cost) : undefined,
            resolvedAt: status === 'RESOLVED' || status === 'REJECTED' ? new Date() : null,
          },
          include: { warranty: true },
        })

        if (status === 'RESOLVED' || status === 'REJECTED') {
          const isExpired = new Date(claim.warranty.endDate) < new Date()
          await tx.warranty.update({
            where: { id: claim.warrantyId },
            data: { status: isExpired ? 'EXPIRED' : 'ACTIVE' },
          })
        }

        return claim
      })

      await recordAuditLog({
        userId: auth.user.id,
        action: 'UPDATE',
        entity: 'WarrantyClaim',
        entityId: claimId,
        ipAddress: extractRequestIp(req),
        newValues: { reference: result.reference, status, resolution, cost },
      })

      return NextResponse.json({ success: true, data: result })
    }

    if (action === 'UPDATE_SERVICE') {
      const { repairId, status, diagnosis, actualCost, notes } = body
      if (!repairId || !status) {
        return NextResponse.json({ error: 'Repair ID and status required' }, { status: 400 })
      }

      const updated = await prisma.serviceRepair.update({
        where: { id: repairId },
        data: {
          status,
          diagnosis: diagnosis !== undefined ? String(diagnosis) : undefined,
          actualCost: actualCost !== undefined ? Number(actualCost) : undefined,
          notes: notes !== undefined ? String(notes) : undefined,
          completedDate: status === 'READY' ? new Date() : undefined,
          deliveredDate: status === 'DELIVERED' ? new Date() : undefined,
        },
      })

      await recordAuditLog({
        userId: auth.user.id,
        action: 'UPDATE',
        entity: 'ServiceRepair',
        entityId: repairId,
        ipAddress: extractRequestIp(req),
        newValues: { reference: updated.reference, status, actualCost, diagnosis },
      })

      return NextResponse.json({ success: true, data: updated })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
