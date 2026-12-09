'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell from '@/components/layout/DashboardShell'
import {
  FileText,
  Download,
  Printer,
  FileSpreadsheet,
  TrendingUp,
  Calendar,
  BarChart3,
  Package,
  CalendarCheck,
  Scale,
  CheckCircle2,
  AlertTriangle,
  Building,
} from 'lucide-react'
import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'

type ReportTab =
  | 'sales'
  | 'installments'
  | 'stock-valuation'
  | 'trial-balance'
  | 'profit-loss'
  | 'balance-sheet'
  | 'analytics'

const PIE_COLORS = ['#10b981', '#f59e0b', '#6366f1', '#ec4899', '#ef4444']

export default function ReportsPage() {
  const [reportType, setReportType] = useState<ReportTab>('sales')
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [mounted, setMounted] = useState(false)

  // Filters
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [saleTypeFilter, setSaleTypeFilter] = useState('ALL')
  const [todayDateStr, setTodayDateStr] = useState('')

  useEffect(() => {
    setMounted(true)
    const now = new Date()
    const yyyy = now.getFullYear()
    const mm = String(now.getMonth() + 1).padStart(2, '0')
    const dd = String(now.getDate()).padStart(2, '0')
    setTodayDateStr(`${yyyy}-${mm}-${dd}`)
  }, [])

  const applyDatePreset = (preset: 'ALL' | 'TODAY' | 'MONTH' | '30DAYS') => {
    if (preset === 'ALL') {
      setStartDate('')
      setEndDate('')
      return
    }
    const now = new Date()
    const formatYmd = (d: Date) => {
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return `${y}-${m}-${day}`
    }
    const end = formatYmd(now)
    if (preset === 'TODAY') {
      setStartDate(end)
      setEndDate(end)
    } else if (preset === 'MONTH') {
      const start = formatYmd(new Date(now.getFullYear(), now.getMonth(), 1))
      setStartDate(start)
      setEndDate(end)
    } else if (preset === '30DAYS') {
      const past = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
      setStartDate(formatYmd(past))
      setEndDate(end)
    }
  }

  const loadData = () => {
    setLoading(true)
    const params = new URLSearchParams()
    if (startDate) params.set('startDate', startDate)
    if (endDate) params.set('endDate', endDate)
    const qs = params.toString()

    let url = '/api/sales'
    if (reportType === 'trial-balance') url = `/api/reports?type=trial-balance${qs ? `&${qs}` : ''}`
    else if (reportType === 'profit-loss') url = `/api/reports?type=profit-loss${qs ? `&${qs}` : ''}`
    else if (reportType === 'balance-sheet') url = `/api/reports?type=balance-sheet${qs ? `&${qs}` : ''}`
    else if (reportType === 'stock-valuation') url = `/api/reports?type=stock-valuation`
    else if (reportType === 'analytics') url = `/api/reports?type=analytics${qs ? `&${qs}` : ''}`
    else if (reportType === 'installments') url = '/api/installments'

    fetch(url)
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setData(res.data)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }

  useEffect(() => {
    loadData()
  }, [reportType, startDate, endDate])

  // Client-filtered sales list when date or saleTypeFilter is active
  const filteredSales = Array.isArray(data) && reportType === 'sales'
    ? data.filter((s: any) => {
        const matchesType = saleTypeFilter === 'ALL' || s.saleType === saleTypeFilter
        const sTime = new Date(s.saleDate).getTime()
        const matchesStart = !startDate || sTime >= new Date(`${startDate}T00:00:00`).getTime()
        const matchesEnd = !endDate || sTime <= new Date(`${endDate}T23:59:59`).getTime()
        return matchesType && matchesStart && matchesEnd
      })
    : []

  // Client-filtered installments list
  const filteredInstallments = Array.isArray(data) && reportType === 'installments'
    ? data.filter((p: any) => {
        const pTime = new Date(p.createdAt).getTime()
        const matchesStart = !startDate || pTime >= new Date(`${startDate}T00:00:00`).getTime()
        const matchesEnd = !endDate || pTime <= new Date(`${endDate}T23:59:59`).getTime()
        return matchesStart && matchesEnd
      })
    : []

  // EXCEL EXPORT HANDLER
  const handleExportExcel = () => {
    if (!data) return

    let worksheetData: any[] = []
    const dateTag = todayDateStr || new Date().toISOString().slice(0, 10)
    const filename = `Royal_Taj_Electronic_${reportType}_${dateTag}.xlsx`

    if (reportType === 'sales') {
      worksheetData = filteredSales.map((s: any) => ({
        'Invoice Number': s.invoiceNumber,
        'Date': new Date(s.saleDate).toLocaleDateString('en-GB'),
        'Customer': s.customer?.name || 'Cash Customer',
        'Sale Type': s.saleType,
        'Total Amount (BDT)': Number(s.totalAmount),
        'Paid Amount (BDT)': Number(s.paidAmount),
        'Due Amount (BDT)': Number(s.dueAmount),
        'Gross Profit (BDT)': Number(s.grossProfit || 0),
      }))
    } else if (reportType === 'installments') {
      worksheetData = filteredInstallments.map((p: any) => {
        const paid = (p.installments || []).reduce((sum: number, i: any) => sum + Number(i.paidAmount), 0)
        const due = (p.installments || []).reduce((sum: number, i: any) => sum + Number(i.outstandingAmount), 0)
        return {
          'Plan ID': p.reference,
          'Customer': p.customer?.name,
          'Phone': p.customer?.phone,
          'Product': p.sale?.items?.[0]?.product?.name || '-',
          'Total Payable (BDT)': Number(p.totalPayable),
          'Down Payment (BDT)': Number(p.downPayment),
          'Installments Paid (BDT)': paid,
          'Remaining Due (BDT)': due,
          'Installments Count': p.numberOfInstallments,
          'Status': p.status,
        }
      })
    } else if (reportType === 'stock-valuation' && data?.items) {
      worksheetData = data.items.map((item: any) => ({
        'SKU': item.sku,
        'Product Name': item.name,
        'Brand': item.brand,
        'Category': item.category,
        'In Stock Qty': item.quantity,
        'Avg Purchase Cost (BDT)': item.avgCost,
        'Selling Price (BDT)': item.sellingPrice,
        'Total Cost Value (BDT)': item.costValue,
        'Potential Retail Value (BDT)': item.retailValue,
        'Estimated Profit (BDT)': item.estimatedProfit,
      }))
    } else if (reportType === 'trial-balance' && data?.rows) {
      worksheetData = data.rows.map((r: any) => ({
        'Account Code': r.code,
        'Account Title': r.name,
        'Type': r.type,
        'Debit (BDT)': r.debit,
        'Credit (BDT)': r.credit,
        'Net Balance (BDT)': r.balance,
      }))
      worksheetData.push({
        'Account Code': 'TOTAL',
        'Account Title': 'Grand Total',
        'Type': '',
        'Debit (BDT)': data.totalDebit,
        'Credit (BDT)': data.totalCredit,
        'Net Balance (BDT)': data.isBalanced ? 0 : data.totalDebit - data.totalCredit,
      })
    } else if (reportType === 'profit-loss' && data) {
      worksheetData = [
        ...Object.entries(data.revenues || {}).map(([name, val]) => ({
          'Section': 'Revenue',
          'Account': name,
          'Amount (BDT)': val,
        })),
        { 'Section': 'Subtotal', 'Account': 'Total Revenue', 'Amount (BDT)': data.totalRevenue },
        ...Object.entries(data.expenses || {}).map(([name, val]) => ({
          'Section': 'Expense / COGS',
          'Account': name,
          'Amount (BDT)': val,
        })),
        { 'Section': 'Subtotal', 'Account': 'Total Expenses & COGS', 'Amount (BDT)': data.totalExpense },
        { 'Section': 'Net Result', 'Account': 'Gross Profit', 'Amount (BDT)': data.grossProfit },
        { 'Section': 'Net Result', 'Account': 'Net Operating Profit', 'Amount (BDT)': data.netProfit },
      ]
    } else if (reportType === 'balance-sheet' && data) {
      worksheetData = [
        ...Object.entries(data.assets || {}).map(([k, v]) => ({ 'Category': 'Asset', 'Account': k, 'Amount (BDT)': v })),
        { 'Category': 'Total Assets', 'Account': '---', 'Amount (BDT)': data.totalAssets },
        ...Object.entries(data.liabilities || {}).map(([k, v]) => ({ 'Category': 'Liability', 'Account': k, 'Amount (BDT)': v })),
        { 'Category': 'Total Liabilities', 'Account': '---', 'Amount (BDT)': data.totalLiabilities },
        ...Object.entries(data.equity || {}).map(([k, v]) => ({ 'Category': 'Equity', 'Account': k, 'Amount (BDT)': v })),
        { 'Category': 'Total Equity', 'Account': '---', 'Amount (BDT)': data.totalEquity },
      ]
    } else if (reportType === 'analytics' && data?.brandStockChart) {
      worksheetData = data.brandStockChart.map((b: any) => ({
        'Brand': b.name,
        'Current Stock Cost Value (BDT)': b.stockValue,
        'Sales Volume (BDT)': b.salesValue,
      }))
    }

    if (worksheetData.length === 0) {
      alert('এক্সপোর্ট করার মতো কোনো ডাটা পাওয়া যায়নি!')
      return
    }

    const ws = XLSX.utils.json_to_sheet(worksheetData)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Report')
    XLSX.writeFile(wb, filename)
  }

  // PDF DOWNLOAD HANDLER (ASCII/English labels for crisp jsPDF rendering)
  const handleExportPDF = () => {
    if (!data) return

    const doc = new jsPDF()
    const title = `ROYAL TAJ ELECTRONIC — ${reportType.toUpperCase()} REPORT`
    const dateRangeNote = startDate || endDate ? `Period: ${startDate || 'Start'} to ${endDate || 'Today'}` : 'Period: All Time'
    const generatedStr = `Generated on: ${new Date().toLocaleDateString('en-GB')} | ${dateRangeNote}`

    doc.setFontSize(14)
    doc.text(title, 14, 16)
    doc.setFontSize(9)
    doc.text(generatedStr, 14, 23)

    if (reportType === 'sales') {
      const tableRows = filteredSales.map((s: any) => [
        s.invoiceNumber,
        new Date(s.saleDate).toLocaleDateString('en-GB'),
        s.customer?.name || 'Cash Customer',
        s.saleType,
        `Tk. ${Number(s.totalAmount).toLocaleString()}`,
        `Tk. ${Number(s.paidAmount).toLocaleString()}`,
        `Tk. ${Number(s.dueAmount).toLocaleString()}`,
      ])
      autoTable(doc, {
        head: [['Invoice', 'Date', 'Customer', 'Type', 'Total', 'Paid', 'Due']],
        body: tableRows,
        startY: 28,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42] },
      })
    } else if (reportType === 'installments') {
      const tableRows = filteredInstallments.map((p: any) => {
        const paid = (p.installments || []).reduce((sum: number, i: any) => sum + Number(i.paidAmount), 0)
        const due = (p.installments || []).reduce((sum: number, i: any) => sum + Number(i.outstandingAmount), 0)
        return [
          p.reference,
          p.customer?.name || '-',
          p.customer?.phone || '-',
          `Tk. ${Number(p.totalPayable).toLocaleString()}`,
          `Tk. ${paid.toLocaleString()}`,
          `Tk. ${due.toLocaleString()}`,
          p.status,
        ]
      })
      autoTable(doc, {
        head: [['Plan Ref', 'Customer', 'Phone', 'Payable', 'Paid', 'Remaining', 'Status']],
        body: tableRows,
        startY: 28,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42] },
      })
    } else if (reportType === 'stock-valuation' && data?.items) {
      const tableRows = data.items.map((item: any) => [
        item.sku,
        item.name,
        item.brand,
        String(item.quantity),
        `Tk. ${item.avgCost.toLocaleString()}`,
        `Tk. ${item.costValue.toLocaleString()}`,
        `Tk. ${item.retailValue.toLocaleString()}`,
      ])
      autoTable(doc, {
        head: [['SKU', 'Product Model', 'Brand', 'Qty', 'Avg Cost', 'Stock Value', 'Retail Value']],
        body: tableRows,
        startY: 28,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42] },
      })
    } else if (reportType === 'trial-balance' && data?.rows) {
      const tableRows = data.rows.map((r: any) => [
        r.code,
        r.name.replace(/[^\x00-\x7F]/g, '').trim() || r.code,
        r.type,
        r.debit > 0 ? `Tk. ${r.debit.toLocaleString()}` : '-',
        r.credit > 0 ? `Tk. ${r.credit.toLocaleString()}` : '-',
      ])
      tableRows.push([
        'TOTAL',
        'Grand Total',
        data.isBalanced ? 'BALANCED' : 'UNBALANCED',
        `Tk. ${data.totalDebit?.toLocaleString()}`,
        `Tk. ${data.totalCredit?.toLocaleString()}`,
      ])
      autoTable(doc, {
        head: [['Code', 'Account Title', 'Type', 'Debit', 'Credit']],
        body: tableRows,
        startY: 28,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42] },
      })
    } else if (reportType === 'profit-loss' && data) {
      const tableRows = [
        ['Total Sales Revenue', `Tk. ${data.totalRevenue?.toLocaleString()}`],
        ['Cost of Goods Sold (COGS)', `Tk. ${data.cogs?.toLocaleString()}`],
        ['Gross Profit', `Tk. ${data.grossProfit?.toLocaleString()}`],
        ['Operating Expenses', `Tk. ${(data.totalExpense - data.cogs)?.toLocaleString()}`],
        ['Net Operating Profit', `Tk. ${data.netProfit?.toLocaleString()}`],
      ]
      autoTable(doc, {
        head: [['Financial Line Item', 'Amount (BDT)']],
        body: tableRows,
        startY: 28,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42] },
      })
    } else if (reportType === 'balance-sheet' && data) {
      const tableRows: any[] = [
        ...Object.entries(data.assets || {}).map(([k, v]: any) => [
          'ASSET',
          k.replace(/[^\x00-\x7F]/g, '').trim() || k,
          `Tk. ${Number(v).toLocaleString()}`,
        ]),
        ['TOTAL', 'Total Assets', `Tk. ${data.totalAssets?.toLocaleString()}`],
        ...Object.entries(data.liabilities || {}).map(([k, v]: any) => [
          'LIABILITY',
          k.replace(/[^\x00-\x7F]/g, '').trim() || k,
          `Tk. ${Number(v).toLocaleString()}`,
        ]),
        ...Object.entries(data.equity || {}).map(([k, v]: any) => [
          'EQUITY',
          k.replace(/[^\x00-\x7F]/g, '').trim() || k,
          `Tk. ${Number(v).toLocaleString()}`,
        ]),
        [
          'TOTAL',
          'Total Liabilities + Equity',
          `Tk. ${((data.totalLiabilities || 0) + (data.totalEquity || 0)).toLocaleString()}`,
        ],
      ]
      autoTable(doc, {
        head: [['Section', 'Account', 'Amount (BDT)']],
        body: tableRows,
        startY: 28,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42] },
      })
    } else if (reportType === 'analytics' && data?.brandStockChart) {
      const tableRows = data.brandStockChart.map((b: any) => [
        b.name,
        `Tk. ${b.stockValue.toLocaleString()}`,
        `Tk. ${b.salesValue.toLocaleString()}`,
      ])
      autoTable(doc, {
        head: [['Brand', 'Stock Valuation', 'Total Sales']],
        body: tableRows,
        startY: 28,
        theme: 'grid',
        headStyles: { fillColor: [15, 23, 42] },
      })
    }

    const dateTag = todayDateStr || new Date().toISOString().slice(0, 10)
    doc.save(`Royal_Taj_Electronic_${reportType}_${dateTag}.pdf`)
  }

  // Sales summary totals
  const salesTotals = filteredSales.reduce(
    (acc, s: any) => {
      acc.total += Number(s.totalAmount)
      acc.paid += Number(s.paidAmount)
      acc.due += Number(s.dueAmount)
      acc.profit += Number(s.grossProfit || 0)
      return acc
    },
    { total: 0, paid: 0, due: 0, profit: 0 }
  )

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <FileText className="text-amber-500" size={26} />
              ব্যবসায়িক ও আর্থিক রিপোর্ট (Reports & Analytics)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              তারিখভিত্তিক বিক্রয়, স্টক ভ্যালুয়েশন, কিস্তি আদায়, ব্যালেন্স শিট ও গ্রাফ অ্যানালিটিক্স — Excel ও PDF এক্সপোর্টসহ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleExportExcel}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <FileSpreadsheet size={16} />
              এক্সেল (.XLSX)
            </button>
            <button
              onClick={handleExportPDF}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download size={16} />
              পিডিএফ (.PDF)
            </button>
            <button
              onClick={() => window.print()}
              className="bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black px-3.5 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Printer size={16} />
              প্রিন্ট করুন
            </button>
          </div>
        </div>

        {/* Date Filter & Presets Bar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col lg:flex-row gap-3 justify-between items-center">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
              <Calendar size={15} className="text-indigo-600" />
              সময়সীমা:
            </span>
            {[
              { id: 'ALL', label: 'সব সময়' },
              { id: 'TODAY', label: 'আজকের' },
              { id: 'MONTH', label: 'এই মাস' },
              { id: '30DAYS', label: 'গত ৩০ দিন' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => applyDatePreset(p.id as any)}
                className="text-xs font-bold px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-700 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="font-bold text-slate-600">শুরু:</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="p-1.5 rounded-lg border border-slate-300 font-semibold focus:outline-none"
            />
            <label className="font-bold text-slate-600">শেষ:</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="p-1.5 rounded-lg border border-slate-300 font-semibold focus:outline-none"
            />
            {(startDate || endDate) && (
              <button
                onClick={() => applyDatePreset('ALL')}
                className="text-rose-600 font-bold hover:underline px-2 cursor-pointer"
              >
                রিসেট
              </button>
            )}
          </div>
        </div>

        {/* Report Selector Tabs */}
        <div className="flex flex-wrap gap-2 bg-white p-2 rounded-xl border border-slate-200 shadow-sm">
          {[
            { id: 'sales', label: 'বিক্রয় রিপোর্ট (Sales)' },
            { id: 'installments', label: 'কিস্তি আদায় (Kisti)' },
            { id: 'stock-valuation', label: 'স্টক ভ্যালুয়েশন (Stock)' },
            { id: 'trial-balance', label: 'রেওয়ামিল (Trial Balance)' },
            { id: 'profit-loss', label: 'লাভ-ক্ষতি (P&L)' },
            { id: 'balance-sheet', label: 'উদ্বৃত্তপত্র (Balance Sheet)' },
            { id: 'analytics', label: 'গ্রাফ অ্যানালিটিক্স (Analytics)' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setReportType(tab.id as ReportTab)}
              className={`text-xs font-bold px-3.5 py-2 rounded-lg transition-all cursor-pointer ${
                reportType === tab.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Printable Report Content Area */}
        <div id="printable-report-area" className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          {loading && (
            <p className="text-xs text-slate-400 font-bold text-center py-10">
              রিপোর্ট তৈরি হচ্ছে... অনুগ্রহ করে অপেক্ষা করুন।
            </p>
          )}

          {/* 1. SALES REPORT */}
          {!loading && reportType === 'sales' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    বিক্রয় খাতা সারসংক্ষেপ (Sales & Profit Statement)
                  </h2>
                  <p className="text-xs text-slate-500">
                    মোট {filteredSales.length} টি ইনভয়েস • মোট বিক্রি: ৳{salesTotals.total.toLocaleString()} • মোট গ্রস লাভ: ৳{salesTotals.profit.toLocaleString()}
                  </p>
                </div>

                <select
                  value={saleTypeFilter}
                  onChange={(e) => setSaleTypeFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold bg-white focus:outline-none"
                >
                  <option value="ALL">সব বিক্রির ধরণ</option>
                  <option value="CASH">নগদ (CASH)</option>
                  <option value="CREDIT">বাকি (CREDIT)</option>
                  <option value="INSTALLMENT">কিস্তি (INSTALLMENT)</option>
                </select>
              </div>

              <div className="max-h-[540px] overflow-y-auto overflow-x-auto custom-scrollbar border border-slate-200 rounded-xl print:max-h-none print:overflow-visible">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-4">মেমো নম্বর</th>
                      <th className="py-2.5 px-4">তারিখ</th>
                      <th className="py-2.5 px-4">ক্রেতা</th>
                      <th className="py-2.5 px-4">ধরণ</th>
                      <th className="py-2.5 px-4 text-right">মোট বিল (৳)</th>
                      <th className="py-2.5 px-4 text-right">আদায় (৳)</th>
                      <th className="py-2.5 px-4 text-right">বাকি (৳)</th>
                      <th className="py-2.5 px-4 text-right">গ্রস লাভ (৳)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredSales.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-6 text-center text-slate-400 font-bold">
                          নির্বাচিত সময়ে কোনো বিক্রয়ের তথ্য পাওয়া যায়নি
                        </td>
                      </tr>
                    ) : (
                      filteredSales.map((s: any) => (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono font-bold text-indigo-700">
                            {s.invoiceNumber}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">
                            {new Date(s.saleDate).toLocaleDateString('en-GB')}
                          </td>
                          <td className="py-2.5 px-4 font-bold text-slate-900">
                            {s.customer?.name || 'সাধারণ নগদ ক্রেতা'}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100">
                              {s.saleType}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-black text-slate-900">
                            ৳{Number(s.totalAmount).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-emerald-700">
                            ৳{Number(s.paidAmount).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right font-black text-rose-600">
                            ৳{Number(s.dueAmount).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-indigo-700">
                            ৳{Number(s.grossProfit || 0).toLocaleString()}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {filteredSales.length > 0 && (
                    <tfoot className="bg-slate-100 font-black text-xs border-t-2 border-slate-900">
                      <tr>
                        <td colSpan={4} className="py-3 px-4 text-right">
                          সর্বমোট:
                        </td>
                        <td className="py-3 px-4 text-right text-slate-900">
                          ৳{salesTotals.total.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right text-emerald-700">
                          ৳{salesTotals.paid.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right text-rose-600">
                          ৳{salesTotals.due.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right text-indigo-700">
                          ৳{salesTotals.profit.toLocaleString()}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          )}

          {/* 2. INSTALLMENTS REPORT */}
          {!loading && reportType === 'installments' && (
            <div className="space-y-4">
              <div className="pb-3 border-b border-slate-100 flex justify-between items-center">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <CalendarCheck className="text-amber-500" size={18} />
                    কিস্তি আদায় ও বকেয়া রিপোর্ট (Installment Report)
                  </h2>
                  <p className="text-xs text-slate-500">
                    মোট {filteredInstallments.length} টি কিস্তি প্ল্যানের হিসাব
                  </p>
                </div>
              </div>

              <div className="max-h-[540px] overflow-y-auto overflow-x-auto custom-scrollbar border border-slate-200 rounded-xl print:max-h-none print:overflow-visible">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-4">প্ল্যান আইডি</th>
                      <th className="py-2.5 px-4">গ্রাহক ও মোবাইল</th>
                      <th className="py-2.5 px-4">পণ্য</th>
                      <th className="py-2.5 px-4 text-right">মোট কিস্তি বিল (৳)</th>
                      <th className="py-2.5 px-4 text-right">পরিশোধিত (৳)</th>
                      <th className="py-2.5 px-4 text-right">অবশিষ্ট বাকি (৳)</th>
                      <th className="py-2.5 px-4 text-center">অগ্রগতি</th>
                      <th className="py-2.5 px-4 text-center">স্ট্যাটাস</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredInstallments.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-6 text-center text-slate-400 font-bold">
                          কোনো কিস্তি প্ল্যান পাওয়া যায়নি
                        </td>
                      </tr>
                    ) : (
                      filteredInstallments.map((p: any) => {
                        const paid = (p.installments || []).reduce(
                          (sum: number, i: any) => sum + Number(i.paidAmount),
                          0
                        )
                        const due = (p.installments || []).reduce(
                          (sum: number, i: any) => sum + Number(i.outstandingAmount),
                          0
                        )
                        const paidCount = (p.installments || []).filter((i: any) => i.status === 'PAID').length

                        return (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-mono font-bold text-indigo-700">
                              {p.reference}
                            </td>
                            <td className="py-2.5 px-4">
                              <p className="font-bold text-slate-900">{p.customer?.name}</p>
                              <p className="text-[10px] text-slate-500">{p.customer?.phone}</p>
                            </td>
                            <td className="py-2.5 px-4 text-slate-700 font-medium">
                              {p.sale?.items?.[0]?.product?.name || '-'}
                            </td>
                            <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                              ৳{Number(p.totalPayable).toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 text-right font-black text-emerald-700">
                              ৳{paid.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 text-right font-black text-rose-600">
                              ৳{due.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-4 text-center font-bold text-slate-600">
                              {paidCount} / {p.numberOfInstallments}
                            </td>
                            <td className="py-2.5 px-4 text-center">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  p.status === 'COMPLETED'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-purple-100 text-purple-800'
                                }`}
                              >
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. STOCK VALUATION REPORT */}
          {!loading && reportType === 'stock-valuation' && data?.items && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Package className="text-amber-500" size={18} />
                    স্টক ভ্যালুয়েশন ও ব্র্যান্ড রিপোর্ট (Stock Valuation)
                  </h2>
                  <p className="text-xs text-slate-500">
                    মোট ইউনিট: {data.totalUnits} পিস • মোট ক্রয়মূল্য: ৳{data.totalCostValue?.toLocaleString()} • সম্ভাব্য বিক্রয়মূল্য: ৳{data.totalRetailValue?.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Brand Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {data.brandSummary?.map((b: any) => (
                  <div key={b.brand} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-indigo-700">{b.brand}</span>
                      <span className="font-black text-slate-800">{b.units} পিস</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      ক্রয়মূল্য: <strong className="text-slate-900">৳{b.costValue.toLocaleString()}</strong>
                    </p>
                  </div>
                ))}
              </div>

              <div className="max-h-[540px] overflow-y-auto overflow-x-auto custom-scrollbar border border-slate-200 rounded-xl print:max-h-none print:overflow-visible">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-4">SKU</th>
                      <th className="py-2.5 px-4">মডেল</th>
                      <th className="py-2.5 px-4">ব্র্যান্ড</th>
                      <th className="py-2.5 px-4 text-center">মজুদ</th>
                      <th className="py-2.5 px-4 text-right">গড় ক্রয়মূল্য (৳)</th>
                      <th className="py-2.5 px-4 text-right">মোট স্টক মূল্য (৳)</th>
                      <th className="py-2.5 px-4 text-right">সম্ভাব্য বিক্রয়মূল্য (৳)</th>
                      <th className="py-2.5 px-4 text-right">সম্ভাব্য লাভ (৳)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.items.map((item: any) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-600">{item.sku}</td>
                        <td className="py-2.5 px-4 font-bold text-slate-900">{item.name}</td>
                        <td className="py-2.5 px-4 text-indigo-700 font-bold">{item.brand}</td>
                        <td className="py-2.5 px-4 text-center font-black">{item.quantity} টি</td>
                        <td className="py-2.5 px-4 text-right">৳{item.avgCost.toLocaleString()}</td>
                        <td className="py-2.5 px-4 text-right font-black text-amber-700">
                          ৳{item.costValue.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                          ৳{item.retailValue.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold text-emerald-700">
                          ৳{item.estimatedProfit.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. TRIAL BALANCE */}
          {!loading && reportType === 'trial-balance' && data?.rows && (
            <div className="space-y-4">
              <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Scale className="text-indigo-600" size={18} />
                  রেওয়ামিল (Trial Balance Statement)
                </h2>
                <span
                  className={`text-xs font-black px-3 py-1 rounded-full ${
                    data.isBalanced ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {data.isBalanced ? '✓ ১০০% মিলেছে (Balanced)' : '⚠️ অমিল রয়েছে'}
                </span>
              </div>

              <div className="max-h-[540px] overflow-y-auto overflow-x-auto custom-scrollbar border border-slate-200 rounded-xl print:max-h-none print:overflow-visible">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-4">কোড</th>
                      <th className="py-2.5 px-4">হিসাবের নাম</th>
                      <th className="py-2.5 px-4">ধরণ</th>
                      <th className="py-2.5 px-4 text-right">ডেবিট (৳)</th>
                      <th className="py-2.5 px-4 text-right">ক্রেডিট (৳)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.rows.map((r: any) => (
                      <tr key={r.code} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono font-bold text-slate-700">{r.code}</td>
                        <td className="py-2.5 px-4 font-bold text-slate-900">{r.name}</td>
                        <td className="py-2.5 px-4 text-slate-500">{r.type}</td>
                        <td className="py-2.5 px-4 text-right font-medium">
                          {r.debit > 0 ? `৳${r.debit.toLocaleString()}` : '-'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-medium">
                          {r.credit > 0 ? `৳${r.credit.toLocaleString()}` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-100 font-black text-xs border-t-2 border-slate-900">
                    <tr>
                      <td colSpan={3} className="py-3 px-4 text-right">
                        সর্বমোট সমতা:
                      </td>
                      <td className="py-3 px-4 text-right text-indigo-700">
                        ৳{data.totalDebit?.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right text-indigo-700">
                        ৳{data.totalCredit?.toLocaleString()}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* 5. PROFIT & LOSS */}
          {!loading && reportType === 'profit-loss' && data && (
            <div className="space-y-4 max-w-2xl mx-auto">
              <h2 className="text-base font-bold text-slate-900 pb-2 border-b border-slate-100 text-center">
                লাভ-ক্ষতি বিবরণী (Profit & Loss Statement)
              </h2>

              <div className="space-y-2 text-xs">
                <p className="font-bold text-emerald-800 uppercase text-[11px]">আয়সমূহ (Revenues):</p>
                {Object.entries(data.revenues || {}).map(([name, val]: any) => (
                  <div key={name} className="flex justify-between py-1 border-b border-slate-100 pl-2">
                    <span className="text-slate-700">{name}</span>
                    <span className="font-bold text-slate-900">৳{Number(val).toLocaleString()}</span>
                  </div>
                ))}
                <div className="flex justify-between py-1.5 border-b border-slate-200 font-bold text-slate-900">
                  <span>মোট বিক্রয় রাজস্ব (Total Revenue):</span>
                  <span>৳{data.totalRevenue?.toLocaleString()}</span>
                </div>

                <p className="font-bold text-rose-800 uppercase text-[11px] pt-2">
                  বিক্রিত পণ্যের মূল্য ও খরচসমূহ (COGS & Expenses):
                </p>
                {Object.entries(data.expenses || {}).map(([name, val]: any) => (
                  <div key={name} className="flex justify-between py-1 border-b border-slate-100 pl-2 text-rose-700">
                    <span>{name}</span>
                    <span className="font-bold">- ৳{Number(val).toLocaleString()}</span>
                  </div>
                ))}

                <div className="flex justify-between py-1.5 border-b border-slate-200 font-bold text-teal-800 text-sm pt-2">
                  <span>মোট লাভ (Gross Profit = Revenue - COGS):</span>
                  <span>৳{data.grossProfit?.toLocaleString()}</span>
                </div>

                <div className="flex justify-between py-2.5 border-t-2 border-slate-900 font-black text-emerald-800 text-base">
                  <span>প্রকৃত নীট মুনাফা (Net Operating Profit):</span>
                  <span>৳{data.netProfit?.toLocaleString()}</span>
                </div>
              </div>
            </div>
          )}

          {/* 6. BALANCE SHEET */}
          {!loading && reportType === 'balance-sheet' && data && (
            <div className="space-y-6">
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 flex flex-col sm:flex-row justify-between items-center gap-2 text-xs">
                <span className="font-black text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 size={16} className="text-emerald-700" />
                  উদ্বৃত্তপত্র সমতা: মোট সম্পদ (৳{data.totalAssets?.toLocaleString()}) === মোট দায় ও মূলধন (৳
                  {((data.totalLiabilities || 0) + (data.totalEquity || 0)).toLocaleString()})
                </span>
                <span className="font-black bg-emerald-700 text-white px-3 py-1 rounded-full text-[11px]">
                  {data.isBalanced ? '✓ ১০০% ব্যালেন্সড' : '⚠️ অমিল'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2">
                  <h3 className="font-black text-sm text-slate-900 pb-2 border-b border-slate-200 flex items-center gap-1.5">
                    <Building size={16} className="text-indigo-600" />
                    সম্পদসমূহ (Assets)
                  </h3>
                  {Object.entries(data.assets || {}).map(([name, val]: any) => (
                    <div key={name} className="flex justify-between py-1.5 border-b border-slate-100">
                      <span className="font-semibold text-slate-700">{name}</span>
                      <span className="font-bold text-slate-900">৳{Number(val).toLocaleString()}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-3 border-t-2 border-slate-900 font-black text-sm text-indigo-800">
                    <span>সর্বমোট সম্পদ (Total Assets):</span>
                    <span>৳{data.totalAssets?.toLocaleString()}</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-3">
                  <h3 className="font-black text-sm text-slate-900 pb-2 border-b border-slate-200 flex items-center gap-1.5">
                    <Scale size={16} className="text-purple-600" />
                    দায় ও মালিকানাস্বত্ব (Liabilities & Equity)
                  </h3>
                  <p className="text-[10px] font-bold text-purple-700 uppercase">দায়সমূহ (Liabilities):</p>
                  {Object.entries(data.liabilities || {}).map(([name, val]: any) => (
                    <div key={name} className="flex justify-between py-1 border-b border-slate-100">
                      <span className="font-semibold text-slate-700">{name}</span>
                      <span className="font-bold text-slate-900">৳{Number(val).toLocaleString()}</span>
                    </div>
                  ))}
                  <p className="text-[10px] font-bold text-amber-800 uppercase pt-2">মালিকানাস্বত্ব (Equity):</p>
                  {Object.entries(data.equity || {}).map(([name, val]: any) => (
                    <div key={name} className="flex justify-between py-1 border-b border-slate-100">
                      <span className="font-semibold text-slate-700">{name}</span>
                      <span className="font-bold text-slate-900">৳{Number(val).toLocaleString()}</span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-3 border-t-2 border-slate-900 font-black text-sm text-slate-900">
                    <span>মোট দায় ও মূলধন:</span>
                    <span>
                      ৳{((data.totalLiabilities || 0) + (data.totalEquity || 0)).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 7. VISUAL ANALYTICS & CHARTS */}
          {!loading && reportType === 'analytics' && data?.summary && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">মোট বিক্রি</span>
                  <p className="text-lg font-black text-slate-900 mt-0.5">
                    ৳{data.summary.totalSales?.toLocaleString()}
                  </p>
                  <span className="text-[10px] text-slate-400">{data.summary.totalInvoices} টি ইনভয়েস</span>
                </div>
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase">গ্রস প্রফিট</span>
                  <p className="text-lg font-black text-emerald-800 mt-0.5">
                    ৳{data.summary.grossProfit?.toLocaleString()}
                  </p>
                </div>
                <div className="p-4 bg-rose-50 rounded-xl border border-rose-200">
                  <span className="text-[10px] font-bold text-rose-700 uppercase">পরিচালনা খরচ</span>
                  <p className="text-lg font-black text-rose-800 mt-0.5">
                    ৳{data.summary.operatingExpenses?.toLocaleString()}
                  </p>
                </div>
                <div className="p-4 bg-indigo-50 rounded-xl border border-indigo-200">
                  <span className="text-[10px] font-bold text-indigo-700 uppercase">নীট মুনাফা</span>
                  <p className="text-lg font-black text-indigo-800 mt-0.5">
                    ৳{data.summary.netProfit?.toLocaleString()}
                  </p>
                </div>
              </div>

              {mounted && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Brand-wise Stock vs Sales Bar Chart */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/30">
                    <h3 className="text-xs font-bold text-slate-800 mb-3 flex items-center gap-1.5">
                      <BarChart3 size={15} className="text-indigo-600" />
                      ব্র্যান্ডভিত্তিক স্টক মূল্য বনাম বিক্রয় (৳)
                    </h3>
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.brandStockChart || []}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Bar dataKey="stockValue" name="স্টক মূল্য (৳)" fill="#6366f1" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="salesValue" name="বিক্রয় (৳)" fill="#10b981" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Sales Type Breakdown Pie Chart */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/30">
                    <h3 className="text-xs font-bold text-slate-800 mb-3 flex items-center gap-1.5">
                      <TrendingUp size={15} className="text-amber-500" />
                      বিক্রির ধরণ অনুপাত (নগদ / বাকি / কিস্তি)
                    </h3>
                    <div className="h-64 w-full">
                      {data.saleTypeChart?.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={data.saleTypeChart}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              outerRadius={80}
                              label
                            >
                              {data.saleTypeChart.map((_: any, index: number) => (
                                <Cell
                                  key={`cell-${index}`}
                                  fill={PIE_COLORS[index % PIE_COLORS.length]}
                                />
                              ))}
                            </Pie>
                            <Tooltip />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                          </PieChart>
                        </ResponsiveContainer>
                      ) : (
                        <p className="text-xs text-slate-400 text-center pt-20">
                          নির্বাচিত সময়ে কোনো বিক্রয় ডাটা নেই
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </DashboardShell>
  )
}
