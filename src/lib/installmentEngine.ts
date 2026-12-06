import prisma from './prisma'
import { generateReference } from './utils'
import { createBalancedJournalEntry } from './accounting'

export interface CollectInstallmentPaymentParams {
  planId: string
  installmentId?: string
  amount: number
  paymentMethod?: string
  accountId?: string
  userId: string
  notes?: string
}

/**
 * INSTALLMENT COLLECTION ENGINE
 * CRITICAL RULE:
 * Installment collection is NOT new revenue!
 * Accounting entry:
 *   Debit: Cash/Bank (1010/1020)
 *   Credit: Installment Receivables (1110)
 */
export async function collectInstallmentPayment(params: CollectInstallmentPaymentParams) {
  return await prisma.$transaction(
    async (tx) => {
    const plan = await tx.installmentPlan.findUnique({
      where: { id: params.planId },
      include: {
        customer: true,
        installments: {
          orderBy: { installmentNo: 'asc' },
        },
      },
    })

    if (!plan) throw new Error('Installment plan not found')
    if (plan.status !== 'ACTIVE') {
      throw new Error(`Cannot collect payment for a plan with status '${plan.status}'`)
    }

    const payAmount = Number(params.amount)
    if (payAmount <= 0) throw new Error('Payment amount must be greater than zero')

    const payRef = await generateReference('INST-PAY', tx)

    // Allocate payment across pending or partial installments
    let remainingToAllocate = payAmount
    const updatedInstallments = []

    for (const inst of plan.installments) {
      if (remainingToAllocate <= 0) break
      if (inst.status === 'PAID') continue

      const dueOnThis = Number(inst.outstandingAmount)
      const allocated = Math.min(dueOnThis, remainingToAllocate)
      const newPaid = Number(inst.paidAmount) + allocated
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
      remainingToAllocate -= allocated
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

    // Create payment record
    const payment = await tx.payment.create({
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
        notes: params.notes || `Installment collection for Plan ${plan.reference}`,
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

    // DOUBLE-ENTRY BALANCED JOURNAL
    // Debit: Cash in Hand (1010) or Bank (1020)
    // Credit: Installment Receivables (1110)
    await createBalancedJournalEntry(
      {
        description: `Installment Collection from ${plan.customer.name} (Plan ${plan.reference})`,
        type: 'RECEIPT',
        sourceType: 'INSTALLMENT_COLLECTION',
        sourceId: payment.id,
        userId: params.userId,
        items: [
          {
            accountCode: params.paymentMethod === 'BANK' ? '1020' : '1010',
            debit: payAmount,
            credit: 0,
            description: `Cash received for installment`,
          },
          {
            accountCode: '1110', // Installment Receivables
            debit: 0,
            credit: payAmount,
            description: `Reduction of installment receivable`,
          },
        ],
      },
      tx
    )

    return {
      payment,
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
