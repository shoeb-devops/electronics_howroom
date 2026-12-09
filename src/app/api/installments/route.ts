import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { collectInstallmentPayment, getOverdueInstallments } from '@/lib/installmentEngine'

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ module: 'installments' })
    if (!auth.ok) return auth.response

    const { searchParams } = new URL(req.url)
    const view = searchParams.get('view')

    if (view === 'overdue') {
      const overdue = await getOverdueInstallments()
      return NextResponse.json({ success: true, data: overdue })
    }

    const plans = await prisma.installmentPlan.findMany({
      include: {
        customer: {
          include: {
            guarantors: true,
          },
        },
        sale: {
          include: {
            items: { include: { product: true } },
          },
        },
        installments: {
          orderBy: { installmentNo: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json({ success: true, data: plans })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const discountAmount = Math.max(0, Number(body.discountAmount || 0))

    const auth = await requireAuthorized({
      module: 'installments',
      requireCreate: true,
      requireDiscount: discountAmount > 0,
    })
    if (!auth.ok) return auth.response

    const method = String(body.paymentMethod || 'CASH').toUpperCase()
    const cashAcc = await prisma.cashAccount.findFirst({
      where: {
        isActive: true,
        type:
          method === 'BANK'
            ? 'BANK'
            : method === 'BKASH'
            ? 'BKASH'
            : method === 'NAGAD'
            ? 'NAGAD'
            : 'CASH',
      },
    }) || (await prisma.cashAccount.findFirst({ where: { type: 'CASH' } }))

    const result = await collectInstallmentPayment({
      planId: body.planId,
      installmentId: body.installmentId,
      amount: Number(body.amount || 0),
      discountAmount,
      paymentMethod: method,
      accountId: body.accountId || cashAcc?.id,
      userId: auth.user.id,
      notes: body.notes,
    })

    return NextResponse.json({ success: true, data: result })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
