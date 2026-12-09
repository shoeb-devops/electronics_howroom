import prisma from './prisma'
import { generateReference } from './utils'
import { createBalancedJournalEntry, JournalItemInput } from './accounting'

export interface CollectInstallmentPaymentParams {
  planId: string
  installmentId?: string
  amount: number
  discountAmount?: number
  paymentMethod?: string
  accountId?: string
  userId: string
  notes?: string
}

/**
 * INSTALLMENT COLLECTION & DISCOUNT ENGINE
 * CRITICAL RULE:
 * Installment collection is NOT new revenue!
 * Accounting entry:
 *   Debit: Cash/Bank/MFS (1010/1020/1030/1031) = cash paid
 *   Debit: Sales Discounts Allowed (5060) = discount/waiver (if any)
 *   Credit: Installment Receivables (1110) = cash paid + discount/waiver
 */
export async function collectInstallmentPayment(params: CollectInstallmentPaymentParams) {
  return await prisma.$transaction(
    async (tx) => {
    const plan = await tx.installmentPlan.findUnique({
      where: { id: params.planId },
      include: {
        customer: true,
        sale: true,
        installments: {
          orderBy: { installmentNo: 'asc' },
        },
      },
    })

    if (!plan) throw new Error('Installment plan not found')
    if (plan.status !== 'ACTIVE') {
      throw new Error(`Cannot collect payment for a plan with status '${plan.status}'`)
    }

    const payAmount = Math.max(0, Number(params.amount || 0))
    const discountAmount = Math.max(0, Number(params.discountAmount || 0))
    const totalSettle = payAmount + discountAmount

    if (totalSettle <= 0) {
      throw new Error('আদায়ের টাকা অথবা ডিসকাউন্টের পরিমাণ ০-এর বেশি হতে হবে')
    }

    const totalPlanRemaining = plan.installments.reduce(
      (sum, i) => sum + Number(i.outstandingAmount || 0),
      0
    )
    if (totalSettle > totalPlanRemaining) {
      throw new Error(
        `মোট অবশিষ্ট কিস্তি ৳${totalPlanRemaining.toLocaleString()}-এর চেয়ে বেশি সমন্বয় করা যাবে না`
      )
    }

    const payRef = await generateReference('INST-PAY', tx)

    // Allocate payment + discount across pending or partial installments
    let remainingCash = payAmount
    let remainingDiscount = discountAmount
    const updatedInstallments = []

    for (const inst of plan.installments) {
      if (remainingCash <= 0 && remainingDiscount <= 0) break
      if (inst.status === 'PAID') continue

      const dueOnThis = Number(inst.outstandingAmount)
      const cashPart = Math.min(dueOnThis, remainingCash)
      const discPart = Math.min(dueOnThis - cashPart, remainingDiscount)
      const allocated = cashPart + discPart
      if (allocated <= 0) continue

      const newPaid = Number(inst.paidAmount) + cashPart
      const newOutstanding = dueOnThis - allocated
      const isFullyPaid = newOutstanding === 0

      const updated = await tx.installment.update({
        where: { id: inst.id },
        data: {
          paidAmount: newPaid,
          outstandingAmount: newOutstanding,
          status: isFullyPaid ? 'PAID' : 'PARTIAL',
          paidDate: isFullyPaid ? new Date() : inst.paidDate,
        },
      })

      updatedInstallments.push(updated)
      remainingCash -= cashPart
      remainingDiscount -= discPart
    }

    // Check if the whole plan is now completed
    const allPending = await tx.installment.findMany({
      where: {
        planId: plan.id,
        status: { not: 'PAID' },
      },
    })

    if (allPending.length === 0) {
      await tx.installmentPlan.update({
        where: { id: plan.id },
        data: { status: 'COMPLETED' },
      })
    }

    // Also sync parent Sale amounts & discount
    if (plan.sale) {
      const nextSaleDiscount = Number(plan.sale.discount || 0) + discountAmount
      const nextSaleTotal = Math.max(0, Number(plan.sale.totalAmount || 0) - discountAmount)
      const nextSalePaid = Number(plan.sale.paidAmount || 0) + payAmount
      const nextSaleDue = Math.max(0, Number(plan.sale.dueAmount || 0) - totalSettle)
      await tx.sale.update({
        where: { id: plan.sale.id },
        data: {
          discount: nextSaleDiscount,
          totalAmount: nextSaleTotal,
          paidAmount: nextSalePaid,
          dueAmount: nextSaleDue,
          grossProfit: nextSaleTotal - Number(plan.sale.costOfGoods || 0),
          status: nextSaleDue === 0 ? 'COMPLETED' : 'PARTIAL',
        },
      })
    }

    // Create payment record when cash/bank money is collected
    let payment: any = { reference: payRef, amount: payAmount }
    if (payAmount > 0) {
      payment = await tx.payment.create({
        data: {
          reference: payRef,
          customerId: plan.customerId,
          saleId: plan.saleId,
          installmentId: params.installmentId || updatedInstallments[0]?.id,
          amount: payAmount,
          paymentMethod: params.paymentMethod || 'CASH',
          accountId: params.accountId,
          receivedBy: params.userId,
          status: 'COMPLETED',
          notes:
            params.notes ||
            (discountAmount > 0
              ? `কিস্তি আদায় ৳${payAmount} + ছাড় ৳${discountAmount} (${plan.reference})`
              : `Installment collection for Plan ${plan.reference}`),
        },
      })

      // Update cash/bank balance
      if (params.accountId) {
        await tx.cashAccount.update({
          where: { id: params.accountId },
          data: { balance: { increment: payAmount } },
        })

        await tx.cashTransaction.create({
          data: {
            accountId: params.accountId,
            type: 'DEPOSIT',
            amount: payAmount,
            balanceAfter: 0,
            reference: payRef,
            sourceType: 'INSTALLMENT_COLLECTION',
            sourceId: payment.id,
            description: `Installment collection - ${plan.customer.name}`,
          },
        })
      }
    }

    // DOUBLE-ENTRY BALANCED JOURNAL
    const methodUpper = String(params.paymentMethod || 'CASH').toUpperCase()
    const payAccountCode =
      methodUpper === 'BANK'
        ? '1020'
        : methodUpper === 'BKASH'
        ? '1030'
        : methodUpper === 'NAGAD'
        ? '1031'
        : '1010'

    const journalItems: JournalItemInput[] = []
    if (payAmount > 0) {
      journalItems.push({
        accountCode: payAccountCode,
        debit: payAmount,
        credit: 0,
        description: `Cash received for installment (${plan.reference})`,
      })
    }
    if (discountAmount > 0) {
      journalItems.push({
        accountCode: '5060', // Sales Discounts Allowed
        debit: discountAmount,
        credit: 0,
        description: `Installment discount/waiver for ${plan.customer.name}`,
      })
    }
    journalItems.push({
      accountCode: '1110', // Installment Receivables
      debit: 0,
      credit: totalSettle,
      description: `Reduction of installment receivable (${plan.reference})`,
    })

    await createBalancedJournalEntry(
      {
        description:
          discountAmount > 0
            ? `Installment Collection & Discount from ${plan.customer.name} (Plan ${plan.reference})`
            : `Installment Collection from ${plan.customer.name} (Plan ${plan.reference})`,
        type: 'RECEIPT',
        sourceType: 'INSTALLMENT_COLLECTION',
        sourceId: payment.id || plan.id,
        saleId: plan.saleId,
        userId: params.userId,
        items: journalItems,
      },
      tx
    )

    await tx.auditLog.create({
      data: {
        userId: params.userId,
        action: discountAmount > 0 ? 'DISCOUNT' : 'PAYMENT',
        entity: 'InstallmentPlan',
        entityId: plan.id,
        newValues: JSON.stringify({
          planRef: plan.reference,
          customerName: plan.customer.name,
          cashPaid: payAmount,
          discountAmount,
          paymentMethod: params.paymentMethod || 'CASH',
          notes: params.notes,
        }),
      },
    })

    return {
      payment,
      discountAmount,
      allocatedTo: updatedInstallments.length,
      planStatus: allPending.length === 0 ? 'COMPLETED' : 'ACTIVE',
    }
  }, {
    timeout: 30000,
    maxWait: 10000,
  })
}

/**
 * GET OVERDUE INSTALLMENTS REPORT
 */
export async function getOverdueInstallments() {
  const today = new Date()

  const overdue = await prisma.installment.findMany({
    where: {
      dueDate: { lt: today },
      status: { in: ['PENDING', 'PARTIAL'] },
    },
    include: {
      plan: {
        include: {
          customer: {
            include: { guarantors: true },
          },
          sale: {
            include: {
              items: { include: { product: true } },
            },
          },
        },
      },
    },
    orderBy: { dueDate: 'asc' },
  })

  return overdue.map((inst) => {
    const daysOverdue = Math.floor(
      (today.getTime() - new Date(inst.dueDate).getTime()) / (1000 * 60 * 60 * 24)
    )

    const guarantor = inst.plan.customer.guarantors?.[0]

    return {
      installmentId: inst.id,
      installmentNo: inst.installmentNo,
      planRef: inst.plan.reference,
      customerName: inst.plan.customer.name,
      customerPhone: inst.plan.customer.phone,
      customerAddress: inst.plan.customer.address,
      guarantorName: guarantor?.name || 'নেই',
      guarantorPhone: guarantor?.phone || 'নেই',
      guarantorRelation: guarantor?.relation || '',
      dueDate: inst.dueDate,
      daysOverdue,
      scheduledAmount: Number(inst.amount),
      paidAmount: Number(inst.paidAmount),
      outstandingAmount: Number(inst.outstandingAmount),
      invoiceNumber: inst.plan.sale.invoiceNumber,
      productName: inst.plan.sale.items?.[0]?.product?.name || 'ইলেকট্রনিক্স পণ্য',
    }
  })
}
