import { PrismaClient, Prisma } from '@prisma/client'
import prisma from './prisma'
import { generateReference } from './utils'

export type TransactionClient = Prisma.TransactionClient | PrismaClient

export interface JournalItemInput {
  accountCode: string
  debit: number
  credit: number
  description?: string
}

export interface CreateJournalEntryParams {
  date?: Date
  description: string
  type?: 'GENERAL' | 'SALES' | 'PURCHASE' | 'PAYMENT' | 'RECEIPT' | 'CONTRA' | 'ADJUSTMENT'
  sourceType?: string
  sourceId?: string
  saleId?: string
  purchaseId?: string
  userId: string
  items: JournalItemInput[]
}

export function resolvePaymentAccountCode(paymentMethod?: string | null): string {
  switch (String(paymentMethod || 'CASH').toUpperCase()) {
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

export async function resolveCashAccount(
  db: TransactionClient,
  paymentMethod?: string | null,
  accountId?: string | null
) {
  if (accountId) {
    const byId = await db.cashAccount.findUnique({ where: { id: accountId } })
    if (byId) return byId
  }
  const method = String(paymentMethod || 'CASH').toUpperCase()
  const type =
    method === 'BANK' ? 'BANK' : method === 'BKASH' ? 'BKASH' : method === 'NAGAD' ? 'NAGAD' : 'CASH'
  const byType = await db.cashAccount.findFirst({ where: { type, isActive: true } })
  if (byType) return byType
  return db.cashAccount.findFirst({ where: { type: 'CASH', isActive: true } })
}

/**
 * DOUBLE-ENTRY ACCOUNTING CORE ENGINE
 * Every transaction strictly validates: Sum(Debits) === Sum(Credits)
 */
export async function createBalancedJournalEntry(
  params: CreateJournalEntryParams,
  txClient?: TransactionClient
) {
  const db = txClient || prisma

  // 1. Validate that Debits equal Credits
  let totalDebit = 0
  let totalCredit = 0

  for (const item of params.items) {
    totalDebit += Math.round(Number(item.debit || 0) * 100)
    totalCredit += Math.round(Number(item.credit || 0) * 100)
  }

  if (totalDebit !== totalCredit) {
    throw new Error(
      `Accounting Error: Unbalanced journal entry. Total Debit (৳${totalDebit / 100}) does not equal Total Credit (৳${totalCredit / 100}).`
    )
  }

  if (totalDebit <= 0) {
    throw new Error('Accounting Error: Journal entry must have a non-zero balanced amount.')
  }

  // 2. Resolve account IDs by code
  const accountCodes = params.items.map((i) => i.accountCode)
  const accounts = await db.chartOfAccount.findMany({
    where: { code: { in: accountCodes } },
  })

  const accountMap = new Map<string, string>()
  for (const acc of accounts) {
    accountMap.set(acc.code, acc.id)
  }

  for (const code of accountCodes) {
    if (!accountMap.has(code)) {
      throw new Error(`Accounting Error: Account code '${code}' not found in Chart of Accounts.`)
    }
  }

  // 3. Generate sequential reference number
  const reference = await generateReference('JE', db)

  // 4. Create the journal entry with balanced items
  const entry = await db.journalEntry.create({
    data: {
      reference,
      date: params.date || new Date(),
      description: params.description,
      type: params.type || 'GENERAL',
      sourceType: params.sourceType,
      sourceId: params.sourceId,
      saleId: params.saleId,
      purchaseId: params.purchaseId,
      userId: params.userId,
      isPosted: true,
      items: {
        create: params.items.map((item) => ({
          accountId: accountMap.get(item.accountCode)!,
          debit: item.debit,
          credit: item.credit,
          description: item.description || params.description,
        })),
      },
    },
    include: {
      items: {
        include: { account: true },
      },
    },
  })

  return entry
}

/**
 * REVERSE A JOURNAL ENTRY (For audit compliance, entries are never physically deleted)
 */
export async function reverseJournalEntry(
  journalId: string,
  userId: string,
  reason: string,
  txClient?: TransactionClient
) {
  const db = txClient || prisma

  const original = await db.journalEntry.findUnique({
    where: { id: journalId },
    include: { items: { include: { account: true } } },
  })

  if (!original) throw new Error('Journal entry not found')
  if (original.isReversed) throw new Error('This journal entry is already reversed.')

  const reversalReference = await generateReference('REV-JE', txClient)

  // Create reversal with inverted debits and credits
  const reversal = await db.journalEntry.create({
    data: {
      reference: reversalReference,
      date: new Date(),
      description: `Reversal of ${original.reference}: ${reason}`,
      type: 'ADJUSTMENT',
      sourceType: 'REVERSAL',
      sourceId: original.id,
      userId,
      isPosted: true,
      reversalOf: original.reference,
      items: {
        create: original.items.map((item) => ({
          accountId: item.accountId,
          debit: item.credit, // Invert
          credit: item.debit, // Invert
          description: `Reversal: ${item.description || ''}`,
        })),
      },
    },
  })

  await db.journalEntry.update({
    where: { id: journalId },
    data: { isReversed: true },
  })

  return reversal
}

/**
 * GENERATE FINANCIAL STATEMENTS FROM ACTUAL LEDGER RECORDS
 */
export async function getTrialBalance(asOfDate?: Date) {
  const whereClause: Prisma.JournalEntryWhereInput = {
    isPosted: true,
    ...(asOfDate ? { date: { lte: asOfDate } } : {}),
  }

  const items = await prisma.journalItem.findMany({
    where: {
      journal: whereClause,
    },
    include: {
      account: true,
    },
  })

  const accountBalances: Record<
    string,
    {
      code: string
      name: string
      type: string
      debit: number
      credit: number
      balance: number
    }
  > = {}

  for (const item of items) {
    const acc = item.account
    if (!accountBalances[acc.code]) {
      accountBalances[acc.code] = {
        code: acc.code,
        name: acc.name,
        type: acc.type,
        debit: 0,
        credit: 0,
        balance: 0,
      }
    }

    const d = Number(item.debit || 0)
    const c = Number(item.credit || 0)
    accountBalances[acc.code].debit += d
    accountBalances[acc.code].credit += c
  }

  // Calculate net balances based on account standard normal balance
  let grandTotalDebit = 0
  let grandTotalCredit = 0

  const rows = Object.values(accountBalances).map((row) => {
    // Normal debit: ASSET, EXPENSE
    // Normal credit: LIABILITY, EQUITY, REVENUE
    const isNormalDebit = row.type === 'ASSET' || row.type === 'EXPENSE'
    row.balance = isNormalDebit ? row.debit - row.credit : row.credit - row.debit
    grandTotalDebit += row.debit
    grandTotalCredit += row.credit
    return row
  })

  return {
    rows,
    totalDebit: grandTotalDebit,
    totalCredit: grandTotalCredit,
    isBalanced: Math.round(grandTotalDebit * 100) === Math.round(grandTotalCredit * 100),
  }
}

export async function getProfitAndLoss(startDate?: Date, endDate?: Date) {
  const whereDate: Prisma.DateTimeFilter = {}
  if (startDate) whereDate.gte = startDate
  if (endDate) whereDate.lte = endDate

  const items = await prisma.journalItem.findMany({
    where: {
      journal: {
        isPosted: true,
        ...(Object.keys(whereDate).length > 0 ? { date: whereDate } : {}),
      },
      account: {
        type: { in: ['REVENUE', 'EXPENSE'] },
      },
    },
    include: { account: true },
  })

  let totalRevenue = 0
  let totalExpense = 0
  let cogs = 0

  const revenues: Record<string, number> = {}
  const expenses: Record<string, number> = {}

  for (const item of items) {
    const acc = item.account
    const netAmount = Number(item.credit) - Number(item.debit)

    if (acc.type === 'REVENUE') {
      revenues[acc.name] = (revenues[acc.name] || 0) + netAmount
      totalRevenue += netAmount
    } else if (acc.type === 'EXPENSE') {
      const expAmount = Number(item.debit) - Number(item.credit)
      expenses[acc.name] = (expenses[acc.name] || 0) + expAmount
      totalExpense += expAmount
      if (acc.code === '5010') {
        cogs += expAmount
      }
    }
  }

  const grossProfit = totalRevenue - cogs
  const netProfit = totalRevenue - totalExpense

  return {
    revenues,
    expenses,
    totalRevenue,
    cogs,
    grossProfit,
    totalExpense,
    netProfit,
  }
}

export async function getBalanceSheet(asOfDate?: Date) {
  const trial = await getTrialBalance(asOfDate)

  const assets: Record<string, number> = {}
  const liabilities: Record<string, number> = {}
  const equity: Record<string, number> = {}

  let totalAssets = 0
  let totalLiabilities = 0
  let totalEquity = 0

  for (const row of trial.rows) {
    if (row.type === 'ASSET') {
      const bal = row.debit - row.credit
      assets[row.name] = bal
      totalAssets += bal
    } else if (row.type === 'LIABILITY') {
      const bal = row.credit - row.debit
      liabilities[row.name] = bal
      totalLiabilities += bal
    } else if (row.type === 'EQUITY') {
      const bal = row.credit - row.debit
      equity[row.name] = bal
      totalEquity += bal
    }
  }

  // Calculate Retained Earnings from current operations (Net Profit)
  const pnl = await getProfitAndLoss(undefined, asOfDate)
  equity['Retained Earnings / Current Period Net Profit'] = pnl.netProfit
  totalEquity += pnl.netProfit

  return {
    assets,
    liabilities,
    equity,
    totalAssets,
    totalLiabilities,
    totalEquity,
    isBalanced: Math.round(totalAssets * 100) === Math.round((totalLiabilities + totalEquity) * 100),
  }
}
