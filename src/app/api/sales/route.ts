import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { processSale } from '@/lib/inventorySales'
import { resolveCashAccount } from '@/lib/accounting'
import { extractRequestIp, recordAuditLog } from '@/lib/audit'

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ module: 'pos' })
    if (!auth.ok) return auth.response

    const { searchParams } = new URL(req.url)
    const type = searchParams.get('type')
    const customerId = searchParams.get('customerId')

    const where: any = {}
    if (type) where.saleType = type
    if (customerId) where.customerId = customerId

    const sales = await prisma.sale.findMany({
      where,
      include: {
        customer: true,
        items: {
          include: {
            product: { include: { brand: true } },
          },
        },
        installmentPlan: {
          include: { installments: true },
        },
      },
      orderBy: { saleDate: 'desc' },
    })

    return NextResponse.json({ success: true, data: sales })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const discountAmount = Math.max(0, Number(body.discount || 0))

    const auth = await requireAuthorized({
      module: 'pos',
      requireCreate: true,
      requireDiscount: discountAmount > 0,
    })
    if (!auth.ok) return auth.response

    // Fallback branch and cash account matching paymentMethod
    const paymentMethod = String(body.paymentMethod || 'CASH').toUpperCase()
    const branch = await prisma.branch.findFirst({ where: { isMain: true } })
    const cashAcc = await resolveCashAccount(prisma, paymentMethod, body.accountId)

    const result = await processSale({
      customerId: body.customerId,
      branchId: body.branchId || auth.user.branchId || branch?.id!,
      userId: auth.user.id,
      saleType: body.saleType,
      items: body.items,
      discount: discountAmount,
      paidAmount: body.paidAmount || 0,
      paymentMethod,
      accountId: cashAcc?.id,
      installmentPlan: body.installmentPlan,
      notes: body.notes,
    })

    await recordAuditLog({
      userId: auth.user.id,
      action: discountAmount > 0 ? 'CREATE_WITH_DISCOUNT' : 'CREATE',
      entity: 'Sale',
      entityId: result.sale.id,
      ipAddress: extractRequestIp(req),
      newValues: {
        invoiceNumber: result.invoiceNumber,
        saleType: result.sale.saleType,
        subtotal: Number(result.sale.subtotal),
        discount: Number(result.sale.discount),
        totalAmount: Number(result.totalAmount),
        paidAmount: Number(result.paidAmount),
        dueAmount: Number(result.dueAmount),
        paymentMethod: result.sale.paymentMethod,
        customerId: result.sale.customerId,
      },
    })

    return NextResponse.json({ success: true, data: result }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
