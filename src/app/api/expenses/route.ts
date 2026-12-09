import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { createBalancedJournalEntry, reverseJournalEntry } from '@/lib/accounting'
import { generateReference } from '@/lib/utils'
import { extractRequestIp, recordAuditLog } from '@/lib/audit'

function resolveExpenseAccountCode(categoryName: string): { code: string; name: string } {
  const lower = categoryName.toLowerCase()
  if (lower.includes('rent') || lower.includes('ভাড়া')) {
    return { code: '5020', name: 'Showroom Rent (শোরুম ভাড়া)' }
  }
  if (lower.includes('salar') || lower.includes('বেতন')) {
    return { code: '5030', name: 'Staff Salaries (কর্মচারী বেতন)' }
  }
  if (lower.includes('electric') || lower.includes('utilit') || lower.includes('বিদ্যুৎ')) {
    return { code: '5040', name: 'Electricity & Utility Bills (বিদ্যুৎ ও বিল)' }
  }
  if (lower.includes('transport') || lower.includes('delivery') || lower.includes('পরিবহন')) {
    return { code: '5050', name: 'Transportation & Delivery (পরিবহন খরচ)' }
  }
  if (lower.includes('maint') || lower.includes('repair') || lower.includes('মেরামত') || lower.includes('warranty')) {
    return { code: '5070', name: 'Warranty & Repair Expenses (সার্ভিসিং খরচ)' }
  }
  return { code: '5080', name: 'General & Entertainment Expenses (আপ্যায়ন ও বিবিধ খরচ)' }
}

function resolvePaymentAccountCode(paymentMethod: string): string {
  switch (paymentMethod) {
    case 'BANK':
      return '1020'
    case 'BKASH':
      return '1030'
    case 'NAGAD':
      return '1031'
    default:
      return '1010'
  }
}

export async function GET() {
  try {
    const auth = await requireAuthorized({ module: 'expenses' })
    if (!auth.ok) return auth.response
    const [expenses, categories, cashAccounts] = await Promise.all([
      prisma.expense.findMany({
        include: {
          category: true,
          user: { select: { fullName: true } },
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        take: 200,
      }),
      prisma.expenseCategory.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      }),
      prisma.cashAccount.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      }),
    ])

    return NextResponse.json({
      success: true,
      data: { expenses, categories, cashAccounts },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ module: 'expenses', requireCreate: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const { action } = body

    // Action 1: Create new expense category
    if (action === 'CREATE_CATEGORY') {
      const name = String(body.name || '').trim()
      if (!name) {
        return NextResponse.json({ error: 'খরচের খাতের নাম দিন' }, { status: 400 })
      }
      const existing = await prisma.expenseCategory.findUnique({ where: { name } })
      if (existing) {
        return NextResponse.json({ error: 'এই নামে খরচের খাত ইতিমধ্যে রয়েছে' }, { status: 400 })
      }
      const cat = await prisma.expenseCategory.create({
        data: {
          name,
          nameBn: body.nameBn || name,
        },
      })
      await recordAuditLog({
        userId: auth.user.id,
        action: 'CREATE',
        entity: 'ExpenseCategory',
        entityId: cat.id,
        ipAddress: extractRequestIp(req),
        newValues: { name: cat.name, nameBn: cat.nameBn },
      })
      return NextResponse.json({ success: true, data: cat }, { status: 201 })
    }

    // Default Action: Record new expense atomically
    const user = auth.user

    const category = await prisma.expenseCategory.findUnique({
      where: { id: body.categoryId },
    })
    if (!category) {
      return NextResponse.json({ error: 'খরচের খাত পাওয়া যায়নি' }, { status: 400 })
    }

    const amount = Number(body.amount)
    if (!amount || amount <= 0) {
      return NextResponse.json({ error: 'সঠিক টাকার পরিমাণ দিন' }, { status: 400 })
    }

    const paymentMethod = String(body.paymentMethod || 'CASH').toUpperCase()
    const expenseDate = body.date ? new Date(body.date) : new Date()
    const coaExpense = resolveExpenseAccountCode(category.name)
    const coaPaymentCode = resolvePaymentAccountCode(paymentMethod)

    const result = await prisma.$transaction(async (tx) => {
      // Ensure 5080 General Expense account exists if mapped to it
      await tx.chartOfAccount.upsert({
        where: { code: coaExpense.code },
        update: {},
        create: {
          code: coaExpense.code,
          name: coaExpense.name,
          type: 'EXPENSE',
          isSystem: false,
        },
      })

      // Resolve matching CashAccount
      const cashAcc = body.accountId
        ? await tx.cashAccount.findUnique({ where: { id: body.accountId } })
        : await tx.cashAccount.findFirst({
            where: {
              type:
                paymentMethod === 'BANK'
                  ? 'BANK'
                  : paymentMethod === 'BKASH'
                  ? 'BKASH'
                  : paymentMethod === 'NAGAD'
                  ? 'NAGAD'
                  : 'CASH',
            },
          }) || (await tx.cashAccount.findFirst({ where: { type: 'CASH' } }))

      const reference = await generateReference('EXP', tx)

      const expense = await tx.expense.create({
        data: {
          reference,
          categoryId: category.id,
          amount,
          paymentMethod,
          accountId: cashAcc?.id,
          description: String(body.description || '').trim() || category.name,
          date: expenseDate,
          userId: user.id,
          status: 'APPROVED',
        },
        include: {
          category: true,
          user: { select: { fullName: true } },
        },
      })

      if (cashAcc) {
        const updatedAcc = await tx.cashAccount.update({
          where: { id: cashAcc.id },
          data: { balance: { decrement: amount } },
        })

        await tx.cashTransaction.create({
          data: {
            accountId: cashAcc.id,
            type: 'WITHDRAWAL',
            amount,
            balanceAfter: updatedAcc.balance,
            reference,
            sourceType: 'EXPENSE',
            sourceId: expense.id,
            description: `খরচ (${category.name}): ${expense.description}`,
            date: expenseDate,
          },
        })
      }

      // Double-entry balanced journal
      await createBalancedJournalEntry(
        {
          date: expenseDate,
          description: `Expense (${category.name}): ${expense.description}`,
          type: 'PAYMENT',
          sourceType: 'EXPENSE',
          sourceId: expense.id,
          userId: user.id,
          items: [
            {
              accountCode: coaExpense.code,
              debit: amount,
              credit: 0,
              description: expense.description,
            },
            {
              accountCode: coaPaymentCode,
              debit: 0,
              credit: amount,
              description: `${paymentMethod} paid for ${category.name}`,
            },
          ],
        },
        tx
      )

      return expense
    })

    await recordAuditLog({
      userId: user.id,
      action: 'CREATE',
      entity: 'Expense',
      entityId: result.id,
      ipAddress: extractRequestIp(req),
      newValues: {
        reference: result.reference,
        category: category.name,
        amount,
        paymentMethod,
        description: result.description,
      },
    })

    return NextResponse.json({ success: true, data: result }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ requireEdit: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const { action, expenseId, reason } = body

    if (action === 'REVERSE_EXPENSE') {
      if (!expenseId) {
        return NextResponse.json({ error: 'Expense ID is required' }, { status: 400 })
      }

      const user = auth.user

      const result = await prisma.$transaction(async (tx) => {
        const expense = await tx.expense.findUnique({
          where: { id: expenseId },
          include: { category: true },
        })

        if (!expense) throw new Error('খরচের এন্ট্রি পাওয়া যায়নি')
        if (expense.status === 'REJECTED') {
          throw new Error('এই খরচটি ইতিমধ্যেই বাতিল ও রিভার্স করা হয়েছে')
        }

        const amount = Number(expense.amount)

        // Mark expense as REJECTED (reversed)
        const updatedExpense = await tx.expense.update({
          where: { id: expense.id },
          data: { status: 'REJECTED' },
        })

        // Refund CashAccount balance
        if (expense.accountId) {
          const refundedAcc = await tx.cashAccount.update({
            where: { id: expense.accountId },
            data: { balance: { increment: amount } },
          })

          await tx.cashTransaction.create({
            data: {
              accountId: expense.accountId,
              type: 'DEPOSIT',
              amount,
              balanceAfter: refundedAcc.balance,
              reference: `REV-${expense.reference}`,
              sourceType: 'EXPENSE_REVERSAL',
              sourceId: expense.id,
              description: `খরচ বাতিল ফেরত (${expense.reference}): ${reason || 'ভুল এন্ট্রি সংশোধন'}`,
            },
          })
        }

        // Reverse linked Journal Entry
        const linkedJournal = await tx.journalEntry.findFirst({
          where: { sourceType: 'EXPENSE', sourceId: expense.id, isReversed: false },
        })
        if (linkedJournal) {
          await reverseJournalEntry(
            linkedJournal.id,
            user.id,
            reason || `Expense ${expense.reference} reversed`,
            tx
          )
        }

        return updatedExpense
      })

      await recordAuditLog({
        userId: user.id,
        action: 'REVERSE',
        entity: 'Expense',
        entityId: result.id,
        ipAddress: extractRequestIp(req),
        oldValues: { status: 'APPROVED', amount: Number(result.amount) },
        newValues: { status: 'REJECTED', reference: result.reference, reason: reason || 'ভুল এন্ট্রি সংশোধন' },
      })

      return NextResponse.json({ success: true, data: result })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
