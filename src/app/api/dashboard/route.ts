import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'
import { getProfitAndLoss } from '@/lib/accounting'
import { getOverdueInstallments } from '@/lib/installmentEngine'

export async function GET() {
  try {
    const auth = await requireAuthorized({ module: 'dashboard' })
    if (!auth.ok) return auth.response

    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)

    // 1. Today's Sales (exclude returned & cancelled invoices to align with P&L)
    const todaySales = await prisma.sale.aggregate({
      where: {
        saleDate: { gte: today, lt: tomorrow },
        status: { notIn: ['RETURNED', 'CANCELLED'] },
      },
      _sum: { totalAmount: true, paidAmount: true, grossProfit: true },
      _count: { id: true },
    })

    // 2. Today's Collections (Payments received today)
    const todayCollections = await prisma.payment.aggregate({
      where: {
        paymentDate: { gte: today, lt: tomorrow },
        status: 'COMPLETED',
      },
      _sum: { amount: true },
      _count: { id: true },
    })

    // 3. Today's Approved Expenses
    const todayExpenses = await prisma.expense.aggregate({
      where: {
        date: { gte: today, lt: tomorrow },
        status: 'APPROVED',
      },
      _sum: { amount: true },
    })

    // 4. Total Stock Value, Unit Count & Low Stock Items
    const products = await prisma.product.findMany({
      where: { isActive: true },
      include: {
        brand: true,
        stocks: true,
      },
    })

    let totalStockValue = 0
    let totalUnits = 0
    const lowStockItems: Array<{
      id: string
      name: string
      brand: string
      quantity: number
      reorderLevel: number
    }> = []

    for (const p of products) {
      let qty = 0
      let stockVal = 0
      for (const s of p.stocks) {
        qty += s.quantity
        stockVal += s.quantity * Number(s.avgCost || p.purchasePrice)
      }
      totalUnits += qty
      totalStockValue += stockVal

      if (qty <= (p.reorderLevel ?? 1)) {
        lowStockItems.push({
          id: p.id,
          name: p.name,
          brand: p.brand.name,
          quantity: qty,
          reorderLevel: p.reorderLevel ?? 1,
        })
      }
    }

    // 5. General Credit Customer Receivables (exclude INSTALLMENT & RETURNED/CANCELLED sales)
    const salesReceivables = await prisma.sale.aggregate({
      where: {
        dueAmount: { gt: 0 },
        saleType: { not: 'INSTALLMENT' },
        status: { notIn: ['RETURNED', 'CANCELLED'] },
      },
      _sum: { dueAmount: true },
    })

    // Installment Outstanding from actual unpaid installments
    const installmentReceivables = await prisma.installment.aggregate({
      where: { status: { in: ['PENDING', 'PARTIAL'] } },
      _sum: { outstandingAmount: true },
    })

    // 6. Supplier Payables
    const supplierPayables = await prisma.purchase.aggregate({
      where: { dueAmount: { gt: 0 } },
      _sum: { dueAmount: true },
    })

    // 7. Cash in Hand, Bank & MFS Balances
    const cashAccounts = await prisma.cashAccount.findMany({
      where: { isActive: true },
    })
    let totalCashInHand = 0
    let totalBankBalance = 0
    let totalMfsBalance = 0

    for (const ca of cashAccounts) {
      const bal = Number(ca.balance)
      if (ca.type === 'CASH') totalCashInHand += bal
      else if (ca.type === 'BANK') totalBankBalance += bal
      else totalMfsBalance += bal
    }

    // 8. Overdue Installments
    const overdueList = await getOverdueInstallments()
    const totalOverdueAmount = overdueList.reduce((sum, item) => sum + item.outstandingAmount, 0)

    // 9. Profit & Loss Metrics
    const pnl = await getProfitAndLoss()

    // 10. Brand-wise Stock Breakdown
    const brands = await prisma.brand.findMany({
      include: {
        products: {
          where: { isActive: true },
          include: { stocks: true },
        },
      },
    })

    const brandBreakdown = brands.map((b) => {
      let units = 0
      let value = 0
      for (const p of b.products) {
        for (const s of p.stocks) {
          units += s.quantity
          value += s.quantity * Number(s.avgCost || p.purchasePrice)
        }
      }
      return {
        brandName: b.name,
        nameBn: b.nameBn,
        units,
        value,
      }
    })

    // 11. Recent 5 Invoices
    const recentSales = await prisma.sale.findMany({
      take: 5,
      orderBy: { saleDate: 'desc' },
      include: { customer: true },
    })

    return NextResponse.json({
      success: true,
      data: {
        metrics: {
          todaySalesAmount: Number(todaySales._sum.totalAmount || 0),
          todaySalesCount: todaySales._count.id,
          todayCollections: Number(todayCollections._sum.amount || 0),
          todayExpenses: Number(todayExpenses._sum.amount || 0),
          totalStockValue,
          totalUnitsInStock: totalUnits,
          lowStockCount: lowStockItems.length,
          customerReceivables: Number(salesReceivables._sum.dueAmount || 0),
          installmentOutstanding: Number(installmentReceivables._sum.outstandingAmount || 0),
          supplierPayables: Number(supplierPayables._sum.dueAmount || 0),
          totalCashInHand,
          totalBankBalance,
          totalMfsBalance,
          totalLiquidCash: totalCashInHand + totalBankBalance + totalMfsBalance,
          totalOverdueAmount,
          overdueCount: overdueList.length,
          grossProfit: pnl.grossProfit,
          netProfit: pnl.netProfit,
        },
        brandBreakdown,
        lowStockItems: lowStockItems.slice(0, 6),
        recentSales,
        overdueInstallments: overdueList.slice(0, 5),
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
