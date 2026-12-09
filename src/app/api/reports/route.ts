import { NextRequest, NextResponse } from 'next/server'
import { getTrialBalance, getProfitAndLoss, getBalanceSheet } from '@/lib/accounting'
import { requireAuthorized } from '@/lib/auth'
import prisma from '@/lib/prisma'

function parseDateBounds(searchParams: URLSearchParams) {
  const startRaw = searchParams.get('startDate')
  const endRaw = searchParams.get('endDate')

  const startDate = startRaw ? new Date(`${startRaw}T00:00:00.000`) : undefined
  const endDate = endRaw ? new Date(`${endRaw}T23:59:59.999`) : undefined
  return { startDate, endDate }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ anyModule: ['reports', 'accounting'] })
    if (!auth.ok) return auth.response

    const { searchParams } = new URL(req.url)
    const reportType = searchParams.get('type')
    const { startDate, endDate } = parseDateBounds(searchParams)

    if (reportType === 'trial-balance') {
      const tb = await getTrialBalance(endDate)
      return NextResponse.json({ success: true, data: tb })
    }

    if (reportType === 'profit-loss') {
      const pnl = await getProfitAndLoss(startDate, endDate)
      return NextResponse.json({ success: true, data: pnl })
    }

    if (reportType === 'balance-sheet') {
      const bs = await getBalanceSheet(endDate)
      return NextResponse.json({ success: true, data: bs })
    }

    if (reportType === 'general-ledger') {
      const entries = await prisma.journalEntry.findMany({
        where: { isPosted: true },
        include: {
          items: { include: { account: true } },
          user: { select: { fullName: true } },
        },
        orderBy: { date: 'desc' },
        take: 100,
      })
      return NextResponse.json({ success: true, data: entries })
    }

    if (reportType === 'accounts') {
      const accounts = await prisma.chartOfAccount.findMany({
        where: { isActive: true },
        orderBy: { code: 'asc' },
      })
      return NextResponse.json({ success: true, data: accounts })
    }

    if (reportType === 'stock-valuation') {
      const products = await prisma.product.findMany({
        where: { isActive: true },
        include: {
          brand: true,
          category: true,
          stocks: true,
        },
        orderBy: { name: 'asc' },
      })

      const brandMap: Record<string, { brand: string; units: number; costValue: number; retailValue: number }> = {}
      const items = products.map((p) => {
        let qty = 0
        let costValue = 0
        for (const s of p.stocks) {
          qty += s.quantity
          costValue += s.quantity * Number(s.avgCost || p.purchasePrice)
        }
        const avgCost = qty > 0 ? costValue / qty : Number(p.stocks[0]?.avgCost || p.purchasePrice)
        const sellingPrice = Number(p.sellingPrice)
        const retailValue = qty * sellingPrice

        const brandName = p.brand.name
        if (!brandMap[brandName]) {
          brandMap[brandName] = { brand: brandName, units: 0, costValue: 0, retailValue: 0 }
        }
        brandMap[brandName].units += qty
        brandMap[brandName].costValue += costValue
        brandMap[brandName].retailValue += retailValue

        return {
          id: p.id,
          sku: p.sku,
          name: p.name,
          brand: brandName,
          category: p.category.name,
          quantity: qty,
          avgCost,
          sellingPrice,
          costValue,
          retailValue,
          estimatedProfit: retailValue - costValue,
        }
      })

      return NextResponse.json({
        success: true,
        data: {
          items,
          brandSummary: Object.values(brandMap).sort((a, b) => b.costValue - a.costValue),
          totalUnits: items.reduce((s, i) => s + i.quantity, 0),
          totalCostValue: items.reduce((s, i) => s + i.costValue, 0),
          totalRetailValue: items.reduce((s, i) => s + i.retailValue, 0),
        },
      })
    }

    if (reportType === 'analytics') {
      const dateFilter: any = {}
      if (startDate) dateFilter.gte = startDate
      if (endDate) dateFilter.lte = endDate

      const [sales, expenses, products, pnl] = await Promise.all([
        prisma.sale.findMany({
          where: {
            status: { notIn: ['RETURNED', 'CANCELLED'] },
            ...(Object.keys(dateFilter).length ? { saleDate: dateFilter } : {}),
          },
          include: {
            items: { include: { product: { include: { brand: true } } } },
          },
          orderBy: { saleDate: 'asc' },
        }),
        prisma.expense.findMany({
          where: {
            status: 'APPROVED',
            ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}),
          },
          include: { category: true },
        }),
        prisma.product.findMany({
          where: { isActive: true },
          include: { brand: true, stocks: true },
        }),
        getProfitAndLoss(startDate, endDate),
      ])

      const saleTypeTotals: Record<string, number> = { CASH: 0, CREDIT: 0, INSTALLMENT: 0 }
      const dailySalesMap: Record<string, { date: string; sales: number; profit: number }> = {}
      const brandSalesMap: Record<string, number> = {}

      for (const s of sales) {
        const amt = Number(s.totalAmount)
        const profit = Number(s.grossProfit || 0)
        saleTypeTotals[s.saleType] = (saleTypeTotals[s.saleType] || 0) + amt

        const dayKey = new Date(s.saleDate).toISOString().slice(0, 10)
        if (!dailySalesMap[dayKey]) {
          dailySalesMap[dayKey] = { date: dayKey, sales: 0, profit: 0 }
        }
        dailySalesMap[dayKey].sales += amt
        dailySalesMap[dayKey].profit += profit

        for (const it of s.items) {
          const bName = it.product.brand.name
          brandSalesMap[bName] = (brandSalesMap[bName] || 0) + Number(it.totalPrice)
        }
      }

      const brandStockMap: Record<string, number> = {}
      for (const p of products) {
        const val = p.stocks.reduce(
          (sum, st) => sum + st.quantity * Number(st.avgCost || p.purchasePrice),
          0
        )
        brandStockMap[p.brand.name] = (brandStockMap[p.brand.name] || 0) + val
      }

      const expenseByCat: Record<string, number> = {}
      for (const ex of expenses) {
        const cName = ex.category.name
        expenseByCat[cName] = (expenseByCat[cName] || 0) + Number(ex.amount)
      }

      return NextResponse.json({
        success: true,
        data: {
          summary: {
            totalSales: sales.reduce((sum, s) => sum + Number(s.totalAmount), 0),
            totalInvoices: sales.length,
            grossProfit: pnl.grossProfit,
            netProfit: pnl.netProfit,
            operatingExpenses: pnl.totalExpense - pnl.cogs,
          },
          saleTypeChart: [
            { name: 'নগদ (Cash)', value: saleTypeTotals.CASH },
            { name: 'বাকি (Credit)', value: saleTypeTotals.CREDIT },
            { name: 'কিস্তি (Installment)', value: saleTypeTotals.INSTALLMENT },
          ].filter((x) => x.value > 0),
          dailyTrendChart: Object.values(dailySalesMap).slice(-14),
          brandStockChart: Object.entries(brandStockMap).map(([name, value]) => ({
            name,
            stockValue: value,
            salesValue: brandSalesMap[name] || 0,
          })),
          expenseChart: Object.entries(expenseByCat).map(([name, amount]) => ({ name, amount })),
        },
      })
    }

    return NextResponse.json({ error: 'Valid report type required' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ module: 'accounting', requireCreate: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const { action } = body

    if (action === 'MANUAL_JOURNAL') {
      const { description, items } = body
      if (!description || !items || !Array.isArray(items) || items.length < 2) {
        return NextResponse.json({
          error: 'বিবরণ এবং অন্তত দুটি ডেবিট/ক্রেডিট হিসাব আবশ্যক',
        }, { status: 400 })
      }

      const { createBalancedJournalEntry } = await import('@/lib/accounting')

      const entry = await createBalancedJournalEntry({
        description,
        type: 'GENERAL',
        userId: auth.user.id,
        items: items.map((i: any) => ({
          accountCode: i.accountCode,
          debit: Number(i.debit || 0),
          credit: Number(i.credit || 0),
          description: i.description || description,
        })),
      })

      return NextResponse.json({ success: true, data: entry }, { status: 201 })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
