import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { generateReference } from '@/lib/utils'
import { createBalancedJournalEntry } from '@/lib/accounting'

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ anyModule: ['customers', 'pos', 'installments'] })
    if (!auth.ok) return auth.response

    const { searchParams } = new URL(req.url)
    const search = searchParams.get('search')

    const where: any = { isActive: true }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { nid: { contains: search, mode: 'insensitive' } },
      ]
    }

    const customers = await prisma.customer.findMany({
      where,
      include: {
        guarantors: true,
        sales: {
          include: {
            items: {
              include: {
                product: true,
                serialNumbers: true,
              },
            },
          },
          orderBy: { saleDate: 'desc' },
        },
        payments: {
          orderBy: { paymentDate: 'desc' },
        },
        installmentPlans: {
          include: {
            installments: {
              where: { status: { in: ['PENDING', 'PARTIAL'] } },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    })

    const formatted = customers.map((c) => {
      let totalDue = 0
      for (const s of c.sales) {
        totalDue += Number(s.dueAmount)
      }

      return {
        id: c.id,
        name: c.name,
        phone: c.phone,
        nid: c.nid,
        address: c.address,
        area: c.area,
        totalSalesCount: c.sales.length,
        totalDue,
        activeInstallments: c.installmentPlans.filter((p) => p.status === 'ACTIVE').length,
        guarantor: c.guarantors[0]
          ? {
              id: c.guarantors[0].id,
              name: c.guarantors[0].name,
              phone: c.guarantors[0].phone,
              nid: c.guarantors[0].nid,
              address: c.guarantors[0].address,
              relation: c.guarantors[0].relation,
            }
          : null,
        sales: c.sales.map((s) => ({
          id: s.id,
          invoiceNumber: s.invoiceNumber,
          saleDate: s.saleDate,
          totalAmount: Number(s.totalAmount),
          paidAmount: Number(s.paidAmount),
          dueAmount: Number(s.dueAmount),
          saleType: s.saleType,
          items: s.items.map((i) => ({
            productName: i.product.name,
            quantity: i.quantity,
            unitPrice: Number(i.unitPrice),
            serialNumbers: i.serialNumbers?.map((sn: any) => sn.serial).join(', ') || '',
          })),
        })),
        payments: c.payments.map((p) => ({
          id: p.id,
          reference: p.reference,
          amount: Number(p.amount),
          paymentMethod: p.paymentMethod,
          paymentDate: p.paymentDate,
          notes: p.notes,
        })),
      }
    })

    return NextResponse.json({ success: true, data: formatted })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ anyModule: ['customers', 'pos'], requireCreate: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const customer = await prisma.customer.create({
      data: {
        name: body.name,
        phone: body.phone,
        nid: body.nid || undefined,
        address: body.address || undefined,
        area: body.area || undefined,
        guarantors: body.guarantor && body.guarantor.name
          ? {
              create: {
                name: body.guarantor.name,
                phone: body.guarantor.phone,
                nid: body.guarantor.nid || undefined,
                address: body.guarantor.address || undefined,
                relation: body.guarantor.relation || 'জামিনদার',
              },
            }
          : undefined,
      },
      include: { guarantors: true },
    })
    return NextResponse.json({ success: true, data: customer }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const { action, customerId } = body

    if (!customerId) {
      return NextResponse.json({ error: 'Customer ID is required' }, { status: 400 })
    }

    // Action 1: Collect Due Payment from Customer
    if (action === 'COLLECT_DUE') {
      const auth = await requireAuthorized({ module: 'customers', requireCreate: true })
      if (!auth.ok) return auth.response

      const payAmount = Number(body.amount || 0)
      if (payAmount <= 0) {
        return NextResponse.json({ error: 'সঠিক টাকার পরিমাণ দিন' }, { status: 400 })
      }

      const user = auth.user
      const cashAcc = await prisma.cashAccount.findFirst({
        where: body.paymentMethod === 'BANK' ? { type: 'BANK' } : { type: 'CASH' },
      })

      const result = await prisma.$transaction(async (tx) => {
        const customer = await tx.customer.findUnique({
          where: { id: customerId },
          include: {
            sales: {
              where: { dueAmount: { gt: 0 } },
              orderBy: { saleDate: 'asc' },
            },
          },
        })

        if (!customer) throw new Error('Customer not found')

        let remaining = payAmount
        const updatedSales = []

        for (const s of customer.sales) {
          if (remaining <= 0) break
          const currentDue = Number(s.dueAmount)
          const currentPaid = Number(s.paidAmount)
          const allocated = Math.min(currentDue, remaining)

          const newDue = currentDue - allocated
          const newPaid = currentPaid + allocated

          const updated = await tx.sale.update({
            where: { id: s.id },
            data: {
              dueAmount: newDue,
              paidAmount: newPaid,
            },
          })
          updatedSales.push(updated)
          remaining -= allocated
        }

        const payRef = await generateReference('PAY-DUE', tx)

        // Create Payment record
        const payment = await tx.payment.create({
          data: {
            reference: payRef,
            customerId: customer.id,
            amount: payAmount,
            paymentMethod: body.paymentMethod || 'CASH',
            accountId: cashAcc?.id,
            receivedBy: user?.id,
            notes: body.notes || `বকেয়া আদায় - ${customer.name}`,
            status: 'COMPLETED',
          },
        })

        // Update Cash Account
        if (cashAcc) {
          await tx.cashAccount.update({
            where: { id: cashAcc.id },
            data: { balance: { increment: payAmount } },
          })

          await tx.cashTransaction.create({
            data: {
              accountId: cashAcc.id,
              type: 'DEPOSIT',
              amount: payAmount,
              balanceAfter: 0,
              reference: payRef,
              sourceType: 'CUSTOMER_PAYMENT',
              sourceId: payment.id,
              description: `বকেয়া আদায় - ${customer.name}`,
            },
          })
        }

        // DOUBLE-ENTRY BALANCED JOURNAL
        // Debit: Cash in Hand (1010) or Bank (1020)
        // Credit: Accounts Receivable (1100)
        await createBalancedJournalEntry(
          {
            description: `Customer Due Collection from ${customer.name}`,
            type: 'RECEIPT',
            sourceType: 'CUSTOMER_PAYMENT',
            sourceId: payment.id,
            userId: user?.id || 'SYSTEM',
            items: [
              {
                accountCode: body.paymentMethod === 'BANK' ? '1020' : '1010',
                debit: payAmount,
                credit: 0,
                description: `Cash received from ${customer.name}`,
              },
              {
                accountCode: '1100', // Accounts Receivable
                debit: 0,
                credit: payAmount,
                description: `Reduction of accounts receivable for ${customer.name}`,
              },
            ],
          },
          tx
        )

        return { payment, updatedSalesCount: updatedSales.length }
      })

      return NextResponse.json({ success: true, data: result })
    }

    // Action 2: Edit Customer Details (Strictly Admin Only)
    if (action === 'EDIT_CUSTOMER') {
      const auth = await requireAuthorized({ requireEdit: true })
      if (!auth.ok) return auth.response

      const updatedCustomer = await prisma.customer.update({
        where: { id: customerId },
        data: {
          name: body.name || undefined,
          phone: body.phone || undefined,
          nid: body.nid || undefined,
          address: body.address || undefined,
          area: body.area || undefined,
        },
      })

      if (body.guarantor && body.guarantor.name) {
        const existingGuarantor = await prisma.guarantor.findFirst({
          where: { customerId },
        })
        if (existingGuarantor) {
          await prisma.guarantor.update({
            where: { id: existingGuarantor.id },
            data: {
              name: body.guarantor.name,
              phone: body.guarantor.phone,
              nid: body.guarantor.nid || undefined,
              address: body.guarantor.address || undefined,
              relation: body.guarantor.relation || undefined,
            },
          })
        } else {
          await prisma.guarantor.create({
            data: {
              customerId,
              name: body.guarantor.name,
              phone: body.guarantor.phone,
              nid: body.guarantor.nid || undefined,
              address: body.guarantor.address || undefined,
              relation: body.guarantor.relation || 'জামিনদার',
            },
          })
        }
      }

      return NextResponse.json({ success: true, data: updatedCustomer })
    }

    const auth = await requireAuthorized({ requireEdit: true })
    if (!auth.ok) return auth.response

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
