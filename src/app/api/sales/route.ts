import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { processSale } from '@/lib/inventorySales'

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
    const auth = await requireAuthorized({ module: 'pos', requireCreate: true })
    if (!auth.ok) return auth.response

    const body = await req.json()

    // Fallback branch and cash account if not provided
    const branch = await prisma.branch.findFirst({ where: { isMain: true } })
    const cashAcc = await prisma.cashAccount.findFirst({ where: { type: 'CASH' } })

    const result = await processSale({
      customerId: body.customerId,
      branchId: body.branchId || auth.user.branchId || branch?.id!,
      userId: auth.user.id,
      saleType: body.saleType,
      items: body.items,
      discount: body.discount || 0,
      paidAmount: body.paidAmount || 0,
      paymentMethod: body.paymentMethod || 'CASH',
      accountId: body.accountId || cashAcc?.id,
      installmentPlan: body.installmentPlan,
      notes: body.notes,
    })

    return NextResponse.json({ success: true, data: result }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
