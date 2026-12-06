import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { collectInstallmentPayment, getOverdueInstallments } from '@/lib/installmentEngine'

export async function GET(req: NextRequest) {
  try {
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
    const user = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } })
    const cashAcc = await prisma.cashAccount.findFirst({ where: { type: 'CASH' } })

    const result = await collectInstallmentPayment({
      planId: body.planId,
      installmentId: body.installmentId,
      amount: body.amount,
      paymentMethod: body.paymentMethod || 'CASH',
      accountId: body.accountId || cashAcc?.id,
      userId: body.userId || user?.id!,
      notes: body.notes,
    })

    return NextResponse.json({ success: true, data: result })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
