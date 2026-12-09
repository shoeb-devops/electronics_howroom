import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { processPurchase } from '@/lib/inventorySales'
import { generateReference } from '@/lib/utils'
import { createBalancedJournalEntry, resolveCashAccount, resolvePaymentAccountCode } from '@/lib/accounting'
import { extractRequestIp, recordAuditLog } from '@/lib/audit'

export async function GET() {
  try {
    const auth = await requireAuthorized({ module: 'purchases' })
    if (!auth.ok) return auth.response

    const [purchases, suppliers, products] = await Promise.all([
      prisma.purchase.findMany({
        include: {
          supplier: true,
          items: {
            include: {
              product: { include: { brand: true } },
            },
          },
          payments: {
            orderBy: { paymentDate: 'desc' },
          },
        },
        orderBy: { purchaseDate: 'desc' },
      }),
      prisma.supplier.findMany({
        where: { isActive: true },
        include: {
          purchases: {
            select: {
              id: true,
              totalAmount: true,
              paidAmount: true,
              dueAmount: true,
            },
          },
          payments: {
            orderBy: { paymentDate: 'desc' },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.product.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          sku: true,
          purchasePrice: true,
          sellingPrice: true,
          brand: { select: { name: true } },
        },
        orderBy: { name: 'asc' },
      }),
    ])

    const formattedSuppliers = suppliers.map((s) => {
      let totalPurchases = 0
      let totalDue = Number(s.openingBalance || 0)
      for (const p of s.purchases) {
        totalPurchases += Number(p.totalAmount)
        totalDue += Number(p.dueAmount)
      }
      return {
        id: s.id,
        name: s.name,
        company: s.company,
        phone: s.phone,
        email: s.email,
        address: s.address,
        totalPurchases,
        totalDue,
        totalInvoices: s.purchases.length,
        payments: s.payments.map((pm) => ({
          id: pm.id,
          reference: pm.reference,
          amount: Number(pm.amount),
          paymentMethod: pm.paymentMethod,
          paymentDate: pm.paymentDate,
          notes: pm.notes,
        })),
      }
    })

    return NextResponse.json({
      success: true,
      data: {
        purchases,
        suppliers: formattedSuppliers,
        products,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ module: 'purchases', requireCreate: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const { action } = body

    const branch = await prisma.branch.findFirst({ where: { isMain: true } })
    const user = auth.user
    const paymentMethod = String(body.paymentMethod || 'CASH').toUpperCase()
    const cashAcc = await resolveCashAccount(prisma, paymentMethod, body.accountId)

    // Action 1: Pay Supplier (কোম্পানি দেনা পরিশোধ)
    if (action === 'PAY_SUPPLIER') {
      const { supplierId, amount, paymentMethod, notes } = body
      const payAmount = Number(amount || 0)

      if (!supplierId || payAmount <= 0) {
        return NextResponse.json({ error: 'সঠিক সাপ্লায়ার ও টাকার পরিমাণ দিন' }, { status: 400 })
      }

      const result = await prisma.$transaction(async (tx) => {
        const supplier = await tx.supplier.findUnique({
          where: { id: supplierId },
          include: {
            purchases: {
              where: { dueAmount: { gt: 0 } },
              orderBy: { purchaseDate: 'asc' },
            },
          },
        })

        if (!supplier) throw new Error('Supplier not found')

        let remaining = payAmount
        const updatedPurchases = []

        for (const p of supplier.purchases) {
          if (remaining <= 0) break
          const curDue = Number(p.dueAmount)
          const curPaid = Number(p.paidAmount)
          const allocated = Math.min(curDue, remaining)

          const newDue = curDue - allocated
          const newPaid = curPaid + allocated

          const updated = await tx.purchase.update({
            where: { id: p.id },
            data: {
              dueAmount: newDue,
              paidAmount: newPaid,
            },
          })
          updatedPurchases.push(updated)
          remaining -= allocated
        }

        const payRef = await generateReference('SPAY', tx)

        // Create SupplierPayment record
        const payment = await tx.supplierPayment.create({
          data: {
            reference: payRef,
            supplierId: supplier.id,
            purchaseId: updatedPurchases[0]?.id,
            amount: payAmount,
            paymentMethod: paymentMethod || 'CASH',
            accountId: cashAcc?.id,
            notes: notes || `কোম্পানি দেনা পরিশোধ - ${supplier.company || supplier.name}`,
          },
        })

        // Deduct from Cash Account
        if (cashAcc) {
          const updatedAcc = await tx.cashAccount.update({
            where: { id: cashAcc.id },
            data: { balance: { decrement: payAmount } },
          })

          await tx.cashTransaction.create({
            data: {
              accountId: cashAcc.id,
              type: 'WITHDRAWAL',
              amount: payAmount,
              balanceAfter: updatedAcc.balance,
              reference: payRef,
              sourceType: 'SUPPLIER_PAYMENT',
              sourceId: payment.id,
              description: `কোম্পানি দেনা পরিশোধ - ${supplier.company || supplier.name}`,
            },
          })
        }

        // DOUBLE-ENTRY BALANCED JOURNAL
        // Debit: Accounts Payable (2010)
        // Credit: Cash / Bank / bKash / Nagad (1010/1020/1030/1031)
        const payAccountCode = resolvePaymentAccountCode(paymentMethod)
        await createBalancedJournalEntry(
          {
            description: `Payment to Supplier ${supplier.company || supplier.name}`,
            type: 'PAYMENT',
            sourceType: 'SUPPLIER_PAYMENT',
            sourceId: payment.id,
            userId: user?.id || 'SYSTEM',
            items: [
              {
                accountCode: '2010', // Accounts Payable
                debit: payAmount,
                credit: 0,
                description: `Reduction of liability to ${supplier.company || supplier.name}`,
              },
              {
                accountCode: payAccountCode,
                debit: 0,
                credit: payAmount,
                description: `Payment made via ${paymentMethod}`,
              },
            ],
          },
          tx
        )

        return { payment, settledInvoicesCount: updatedPurchases.length }
      })

      await recordAuditLog({
        userId: user.id,
        action: 'PAYMENT',
        entity: 'SupplierPayment',
        entityId: result.payment.id,
        ipAddress: extractRequestIp(req),
        newValues: {
          reference: result.payment.reference,
          supplierId,
          amount: payAmount,
          paymentMethod,
          settledInvoicesCount: result.settledInvoicesCount,
        },
      })

      return NextResponse.json({ success: true, data: result })
    }

    // Action 2: Create New Supplier
    if (action === 'CREATE_SUPPLIER') {
      const { name, company, phone, email, address, openingBalance } = body
      if (!name) {
        return NextResponse.json({ error: 'সাপ্লায়ার বা কোম্পানির নাম দিন' }, { status: 400 })
      }

      const newSupplier = await prisma.supplier.create({
        data: {
          name,
          company: company || name,
          phone: phone || null,
          email: email || null,
          address: address || null,
          openingBalance: Number(openingBalance || 0),
        },
      })

      await recordAuditLog({
        userId: user.id,
        action: 'CREATE',
        entity: 'Supplier',
        entityId: newSupplier.id,
        ipAddress: extractRequestIp(req),
        newValues: {
          name: newSupplier.name,
          company: newSupplier.company,
          phone: newSupplier.phone,
        },
      })

      return NextResponse.json({ success: true, data: newSupplier }, { status: 201 })
    }

    // Default Action: Process Purchase / Stock-In
    const result = await processPurchase({
      supplierId: body.supplierId,
      branchId: body.branchId || auth.user.branchId || branch?.id!,
      userId: auth.user.id,
      items: body.items,
      paidAmount: Number(body.paidAmount || 0),
      paymentMethod: body.paymentMethod || 'CASH',
      accountId: body.accountId || cashAcc?.id,
      notes: body.notes,
    })

    await recordAuditLog({
      userId: user.id,
      action: 'CREATE',
      entity: 'Purchase',
      entityId: result.id,
      ipAddress: extractRequestIp(req),
      newValues: {
        reference: result.reference,
        supplierId: result.supplierId,
        totalAmount: Number(result.totalAmount),
        paidAmount: Number(result.paidAmount),
        dueAmount: Number(result.dueAmount),
        paymentMethod: body.paymentMethod || 'CASH',
      },
    })

    return NextResponse.json({ success: true, data: result }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
