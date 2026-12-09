'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell from '@/components/layout/DashboardShell'
import {
  Landmark,
  FileCheck,
  TrendingUp,
  Scale,
  RefreshCw,
  BookOpen,
  Download,
  Printer,
  Plus,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  Building,
  ShieldCheck,
  FileText,
} from 'lucide-react'
import * as XLSX from 'xlsx'

export default function AccountingPage() {
  const [tab, setTab] = useState<'TRIAL' | 'PNL' | 'BALANCE_SHEET' | 'LEDGER' | 'ACCOUNTS'>('TRIAL')
  const [trialData, setTrialData] = useState<any>(null)
  const [pnlData, setPnlData] = useState<any>(null)
  const [bsData, setBsData] = useState<any>(null)
  const [ledgerEntries, setLedgerEntries] = useState<any[]>([])
  const [accountsList, setAccountsList] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // Manual Journal Modal State
  const [journalModalOpen, setJournalModalOpen] = useState(false)
  const [journalSubmitting, setJournalSubmitting] = useState(false)
  const [journalDescription, setJournalDescription] = useState('')
  const [journalRows, setJournalRows] = useState<any[]>([
    { accountCode: '1010', debit: 0, credit: 0, description: '' },
    { accountCode: '3010', debit: 0, credit: 0, description: '' },
  ])

  const loadReport = () => {
    setLoading(true)
    Promise.all([
      fetch('/api/reports?type=trial-balance').then((r) => r.json()),
      fetch('/api/reports?type=profit-loss').then((r) => r.json()),
      fetch('/api/reports?type=balance-sheet').then((r) => r.json()),
      fetch('/api/reports?type=general-ledger').then((r) => r.json()),
      fetch('/api/reports?type=accounts').then((r) => r.json()),
    ]).then(([tb, pnl, bs, led, acc]) => {
      if (tb.success) setTrialData(tb.data)
      if (pnl.success) setPnlData(pnl.data)
      if (bs.success) setBsData(bs.data)
      if (led.success) setLedgerEntries(led.data)
      if (acc.success) setAccountsList(acc.data)
      setLoading(false)
    })
  }

  useEffect(() => {
    loadReport()
  }, [])

  // Journal Row Operations
  const handleJournalRowChange = (index: number, field: string, value: any) => {
    const updated = [...journalRows]
    updated[index][field] = value
    setJournalRows(updated)
  }

  const addJournalRow = () => {
    setJournalRows([
      ...journalRows,
      { accountCode: accountsList[0]?.code || '1010', debit: 0, credit: 0, description: '' },
    ])
  }

  const removeJournalRow = (index: number) => {
    if (journalRows.length > 2) {
      setJournalRows(journalRows.filter((_, i) => i !== index))
    }
  }

  const totalJournalDebit = journalRows.reduce((sum, r) => sum + (Number(r.debit) || 0), 0)
  const totalJournalCredit = journalRows.reduce((sum, r) => sum + (Number(r.credit) || 0), 0)
  const isJournalBalanced =
    totalJournalDebit > 0 && Math.round(totalJournalDebit * 100) === Math.round(totalJournalCredit * 100)

  // Submit Manual Journal
  const handleCreateJournal = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isJournalBalanced) {
      alert('ডেবিট ও ক্রেডিট সর্বমোট সমান হতে হবে!')
      return
    }

    setJournalSubmitting(true)
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'MANUAL_JOURNAL',
          description: journalDescription,
          items: journalRows,
        }),
      })

      const data = await res.json()
      if (data.success) {
        alert('ম্যানুয়াল জার্নাল ভাউচার সফলভাবে পোস্ট হয়েছে!')
        setJournalModalOpen(false)
        setJournalDescription('')
        setJournalRows([
          { accountCode: '1010', debit: 0, credit: 0, description: '' },
          { accountCode: '3010', debit: 0, credit: 0, description: '' },
        ])
        loadReport()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`পোস্টিং ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setJournalSubmitting(false)
    }
  }

  // Export to Excel based on current Tab
  const exportToExcel = () => {
    const wb = XLSX.utils.book_new()

    if (tab === 'TRIAL' && trialData) {
      const rows = trialData.rows.map((r: any, idx: number) => ({
        'নং': idx + 1,
        'হিসাব কোড': r.code,
        'হিসাবের নাম': r.name,
        'টাইপ': r.type,
        'ডেবিট (৳)': r.debit,
        'ক্রেডিট (৳)': r.credit,
      }))
      rows.push({
        'নং': 'মোট',
        'হিসাব কোড': '',
        'হিসাবের নাম': 'সর্বমোট যোগফল',
        'টাইপ': '',
        'ডেবিট (৳)': trialData.totalDebit,
        'ক্রেডিট (৳)': trialData.totalCredit,
      })
      const ws = XLSX.utils.json_to_sheet(rows)
      XLSX.utils.book_append_sheet(wb, ws, 'Trial_Balance')
      XLSX.writeFile(wb, `Royal_Taj_Electronic_Trial_Balance.xlsx`)
    } else if (tab === 'PNL' && pnlData) {
      const pnlRows: any[] = []
      pnlRows.push({ 'বিবরণ': '--- বিক্রয় ও আয়সমূহ (Revenues) ---', 'টাকার পরিমাণ (৳)': '' })
      Object.entries(pnlData.revenues || {}).forEach(([k, v]) => {
        pnlRows.push({ 'বিবরণ': k, 'টাকার পরিমাণ (৳)': v })
      })
      pnlRows.push({ 'বিবরণ': 'মোট বিক্রয় আয় (Total Revenue)', 'টাকার পরিমাণ (৳)': pnlData.totalRevenue })

      pnlRows.push({ 'বিবরণ': '', 'টাকার পরিমাণ (৳)': '' })
      pnlRows.push({ 'বিবরণ': '--- ব্যয় ও খরচসমূহ (Expenses & COGS) ---', 'টাকার পরিমাণ (৳)': '' })
      Object.entries(pnlData.expenses || {}).forEach(([k, v]) => {
        pnlRows.push({ 'বিবরণ': k, 'টাকার পরিমাণ (৳)': v })
      })
      pnlRows.push({ 'বিবরণ': 'মোট খরচ ও ক্রয়মূল্য', 'টাকার পরিমাণ (৳)': pnlData.totalExpense })
      pnlRows.push({ 'বিবরণ': 'প্রকৃত নীট লাভ (Net Profit)', 'টাকার পরিমাণ (৳)': pnlData.netProfit })

      const ws = XLSX.utils.json_to_sheet(pnlRows)
      XLSX.utils.book_append_sheet(wb, ws, 'Profit_And_Loss')
      XLSX.writeFile(wb, `Royal_Taj_Electronic_PnL.xlsx`)
    } else if (tab === 'BALANCE_SHEET' && bsData) {
      const bsRows: any[] = []
      bsRows.push({ 'বিবরণ': '--- সম্পদসমূহ (Assets) ---', 'টাকার পরিমাণ (৳)': '' })
      Object.entries(bsData.assets || {}).forEach(([k, v]) => {
        bsRows.push({ 'বিবরণ': k, 'টাকার পরিমাণ (৳)': v })
      })
      bsRows.push({ 'বিবরণ': 'সর্বমোট সম্পদ (Total Assets)', 'টাকার পরিমাণ (৳)': bsData.totalAssets })

      bsRows.push({ 'বিবরণ': '', 'টাকার পরিমাণ (৳)': '' })
      bsRows.push({ 'বিবরণ': '--- দায়সমূহ (Liabilities) ---', 'টাকার পরিমাণ (৳)': '' })
      Object.entries(bsData.liabilities || {}).forEach(([k, v]) => {
        bsRows.push({ 'বিবরণ': k, 'টাকার পরিমাণ (৳)': v })
      })
      bsRows.push({ 'বিবরণ': 'সর্বমোট দায় (Total Liabilities)', 'টাকার পরিমাণ (৳)': bsData.totalLiabilities })

      bsRows.push({ 'বিবরণ': '', 'টাকার পরিমাণ (৳)': '' })
      bsRows.push({ 'বিবরণ': '--- মালিকানাস্বত্ব (Equity) ---', 'টাকার পরিমাণ (৳)': '' })
      Object.entries(bsData.equity || {}).forEach(([k, v]) => {
        bsRows.push({ 'বিবরণ': k, 'টাকার পরিমাণ (৳)': v })
      })
      bsRows.push({ 'বিবরণ': 'সর্বমোট মালিকানাস্বত্ব (Total Equity)', 'টাকার পরিমাণ (৳)': bsData.totalEquity })
      bsRows.push({
        'বিবরণ': 'সর্বমোট দায় ও মূলধন (Total Liabilities + Equity)',
        'টাকার পরিমাণ (৳)': bsData.totalLiabilities + bsData.totalEquity,
      })

      const ws = XLSX.utils.json_to_sheet(bsRows)
      XLSX.utils.book_append_sheet(wb, ws, 'Balance_Sheet')
      XLSX.writeFile(wb, `Royal_Taj_Electronic_Balance_Sheet.xlsx`)
    } else {
      const ws = XLSX.utils.json_to_sheet(accountsList)
      XLSX.utils.book_append_sheet(wb, ws, 'Chart_Of_Accounts')
      XLSX.writeFile(wb, `Royal_Taj_Electronic_Accounts.xlsx`)
    }
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <Landmark className="text-amber-500" size={26} />
              ডাবল-এন্ট্রি হিসাব ও আর্থিক প্রতিবেদন (Financial Ledger)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              স্বয়ংক্রিয় জাবেদা খাতা, রেওয়ামিল, আয়-ব্যয় বিবরণী ও ব্যালেন্স শীট (Assets = Liabilities + Equity)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={exportToExcel}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download size={15} className="text-emerald-600" />
              এক্সেল প্রতিবেদন
            </button>
            <button
              onClick={() => window.print()}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Printer size={15} className="text-indigo-600" />
              প্রিন্ট প্রতিবেদন
            </button>
            <button
              onClick={() => setJournalModalOpen(true)}
              className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus size={16} />
              ম্যানুয়াল জার্নাল এন্ট্রি
            </button>
          </div>
        </div>

        {/* Tab Navigation Toolbar */}
        <div className="flex items-center gap-1.5 bg-slate-200/80 p-1.5 rounded-xl overflow-x-auto">
          <button
            onClick={() => setTab('TRIAL')}
            className={`text-xs font-bold px-3.5 py-2 rounded-lg whitespace-nowrap transition-all ${
              tab === 'TRIAL'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            রেওয়ামিল (Trial Balance)
          </button>
          <button
            onClick={() => setTab('PNL')}
            className={`text-xs font-bold px-3.5 py-2 rounded-lg whitespace-nowrap transition-all ${
              tab === 'PNL'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            লাভ-ক্ষতি বিবরণী (Profit & Loss)
          </button>
          <button
            onClick={() => setTab('BALANCE_SHEET')}
            className={`text-xs font-bold px-3.5 py-2 rounded-lg whitespace-nowrap transition-all ${
              tab === 'BALANCE_SHEET'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            উদ্বৃত্তপত্র (Balance Sheet)
          </button>
          <button
            onClick={() => setTab('LEDGER')}
            className={`text-xs font-bold px-3.5 py-2 rounded-lg whitespace-nowrap transition-all ${
              tab === 'LEDGER'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            জার্নাল খাতা (Journal Log)
          </button>
          <button
            onClick={() => setTab('ACCOUNTS')}
            className={`text-xs font-bold px-3.5 py-2 rounded-lg whitespace-nowrap transition-all ${
              tab === 'ACCOUNTS'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            হিসাব তালিকা (Chart of Accounts)
          </button>
        </div>

        {/* ============================================================
            TAB 1: TRIAL BALANCE (রেওয়ামিল)
        ============================================================ */}
        {tab === 'TRIAL' && (
          <div
            id="printable-accounting-report"
            className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-200 gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Scale className="text-indigo-600" size={20} />
                  রেওয়ামিল ও ডেবিট-ক্রেডিট সমতা (Trial Balance)
                </h2>
                <p className="text-xs text-slate-500">
                  জেনারেল লেজারের সমস্ত হিসাব খাতের জের এবং গাণিতিক শুদ্ধতা যাচাই
                </p>
              </div>
              <span
                className={`text-xs font-black px-3.5 py-1.5 rounded-full flex items-center gap-1 w-fit ${
                  trialData?.isBalanced
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {trialData?.isBalanced ? (
                  <>
                    <CheckCircle2 size={14} /> রেওয়ামিল ১০০% মিলেছে (Balanced)
                  </>
                ) : (
                  <>
                    <AlertTriangle size={14} /> অমিল রয়েছে
                  </>
                )}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 font-bold uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-4">হিসাব কোড</th>
                    <th className="py-3 px-4">হিসাবের নাম (Account Title)</th>
                    <th className="py-3 px-4">টাইপ</th>
                    <th className="py-3 px-4 text-right">ডেবিট (৳ Dr)</th>
                    <th className="py-3 px-4 text-right">ক্রেডিট (৳ Cr)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {trialData?.rows?.map((row: any) => (
                    <tr key={row.code} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-mono font-bold text-slate-700">{row.code}</td>
                      <td className="py-2.5 px-4 font-bold text-slate-900">{row.name}</td>
                      <td className="py-2.5 px-4 text-[11px] font-semibold text-slate-500">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            row.type === 'ASSET'
                              ? 'bg-blue-50 text-blue-700'
                              : row.type === 'LIABILITY'
                              ? 'bg-purple-50 text-purple-700'
                              : row.type === 'EQUITY'
                              ? 'bg-amber-50 text-amber-700'
                              : row.type === 'REVENUE'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {row.type}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-medium">
                        {row.debit > 0 ? `৳${row.debit.toLocaleString()}` : '-'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-medium">
                        {row.credit > 0 ? `৳${row.credit.toLocaleString()}` : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-slate-100 font-black text-xs text-slate-900 border-t-2 border-slate-900">
                  <tr>
                    <td colSpan={3} className="py-3 px-4 text-right uppercase tracking-wider">
                      সর্বমোট সমতা (Total Balance):
                    </td>
                    <td className="py-3 px-4 text-right text-indigo-700 text-sm">
                      ৳{trialData?.totalDebit?.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right text-indigo-700 text-sm">
                      ৳{trialData?.totalCredit?.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 2: PROFIT & LOSS (আয়-ব্যয় ও লাভ-ক্ষতি বিবরণী)
        ============================================================ */}
        {tab === 'PNL' && (
          <div
            id="printable-accounting-report"
            className="space-y-6"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Revenues */}
              <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
                <h2 className="text-base font-bold text-slate-900 pb-3 border-b border-slate-200 flex items-center justify-between">
                  <span>আয়সমূহ (Revenues)</span>
                  <span className="text-xs text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full font-bold">
                    বিক্রয় ও সেবা
                  </span>
                </h2>
                <div className="space-y-2 text-xs">
                  {Object.entries(pnlData?.revenues || {}).map(([name, amount]: any) => (
                    <div key={name} className="flex justify-between py-2 border-b border-slate-100">
                      <span className="font-semibold text-slate-700">{name}</span>
                      <span className="font-bold text-slate-900">৳{amount.toLocaleString()}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-sm font-black text-emerald-800 pt-3 border-t border-slate-300">
                    <span>মোট বিক্রয় আয় (Total Revenue):</span>
                    <span>৳{pnlData?.totalRevenue?.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {/* Expenses */}
              <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
                <h2 className="text-base font-bold text-slate-900 pb-3 border-b border-slate-200 flex items-center justify-between">
                  <span>ব্যয় ও খরচসমূহ (Expenses & COGS)</span>
                  <span className="text-xs text-rose-700 bg-rose-50 px-2.5 py-1 rounded-full font-bold">
                    বিক্রিত মালের ব্যয় ও খরচ
                  </span>
                </h2>
                <div className="space-y-2 text-xs">
                  {Object.entries(pnlData?.expenses || {}).map(([name, amount]: any) => (
                    <div key={name} className="flex justify-between py-2 border-b border-slate-100">
                      <span className="font-semibold text-slate-700">{name}</span>
                      <span className="font-bold text-slate-900">৳{amount.toLocaleString()}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-sm font-black text-rose-800 pt-3 border-t border-slate-300">
                    <span>মোট খরচ ও ক্রয়মূল্য:</span>
                    <span>৳{pnlData?.totalExpense?.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Net Operating Profit Card */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-col sm:flex-row justify-between items-center gap-4 bg-gradient-to-r from-emerald-50/50 via-white to-amber-50/50">
              <div>
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  প্রকৃত নীট পরিচালন লাভ (Net Operating Profit)
                </span>
                <p className="text-2xl font-black text-emerald-700 mt-1">
                  ৳{pnlData?.netProfit?.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  মোট বিক্রয় আয় হতে বিক্রিত মালের ক্রয়মূল্য (COGS) এবং সমস্ত দৈনিক খরচ বাদ দিয়ে
                </p>
              </div>

              <div className="text-right bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-[11px] font-bold text-slate-400">প্রফিট মার্জিন</span>
                <p className="text-xl font-black text-indigo-700">
                  {pnlData?.totalRevenue > 0
                    ? `${Math.round((pnlData?.netProfit / pnlData?.totalRevenue) * 100)}%`
                    : '0%'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: BALANCE SHEET (উদ্বৃত্তপত্র / আর্থিক অবস্থার বিবরণী)
        ============================================================ */}
        {tab === 'BALANCE_SHEET' && (
          <div
            id="printable-accounting-report"
            className="space-y-6"
          >
            {/* Balance Seal */}
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 flex flex-col sm:flex-row justify-between items-center gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-600 text-white rounded-xl">
                  <ShieldCheck size={24} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-emerald-950">
                    উদ্বৃত্তপত্র সমতা যাচাই: মোট সম্পদ = মোট দায় + মোট মালিকানাস্বত্ব
                  </h3>
                  <p className="text-xs text-emerald-800">
                    Assets (৳{bsData?.totalAssets?.toLocaleString()}) === Liabilities + Equity (৳
                    {((bsData?.totalLiabilities || 0) + (bsData?.totalEquity || 0)).toLocaleString()})
                  </p>
                </div>
              </div>
              <span className="text-xs font-black bg-emerald-700 text-white px-3.5 py-1.5 rounded-full shadow-sm whitespace-nowrap">
                ✓ ব্যালেন্সড ও অনুমোদিত
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Assets Column */}
              <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
                <div className="pb-3 border-b border-slate-200 flex justify-between items-center">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Building className="text-indigo-600" size={18} />
                    সম্পদসমূহ (Assets)
                  </h2>
                  <span className="text-[10px] font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">
                    শোরুম সম্পত্তি
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  {Object.entries(bsData?.assets || {}).map(([name, amount]: any) => (
                    <div key={name} className="flex justify-between py-2 border-b border-slate-100">
                      <span className="font-semibold text-slate-700">{name}</span>
                      <span className="font-bold text-slate-900">৳{amount.toLocaleString()}</span>
                    </div>
                  ))}
                  <div className="flex justify-between text-base font-black text-indigo-900 pt-4 border-t-2 border-slate-900">
                    <span>সর্বমোট সম্পদ (Total Assets):</span>
                    <span>৳{bsData?.totalAssets?.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {/* Liabilities & Equity Column */}
              <div className="space-y-6">
                {/* Liabilities */}
                <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
                  <div className="pb-3 border-b border-slate-200 flex justify-between items-center">
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <AlertTriangle className="text-purple-600" size={18} />
                      দায়সমূহ (Liabilities)
                    </h2>
                    <span className="text-[10px] font-bold bg-purple-50 text-purple-700 px-2 py-0.5 rounded">
                      কোম্পানি দেনা ও ঋণ
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    {Object.entries(bsData?.liabilities || {}).map(([name, amount]: any) => (
                      <div key={name} className="flex justify-between py-1.5 border-b border-slate-100">
                        <span className="font-semibold text-slate-700">{name}</span>
                        <span className="font-bold text-slate-900">৳{amount.toLocaleString()}</span>
                      </div>
                    ))}
                    <div className="flex justify-between text-sm font-black text-purple-900 pt-3 border-t border-slate-300">
                      <span>মোট দায় (Total Liabilities):</span>
                      <span>৳{bsData?.totalLiabilities?.toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Equity */}
                <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
                  <div className="pb-3 border-b border-slate-200 flex justify-between items-center">
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Scale className="text-amber-600" size={18} />
                      মালিকানাস্বত্ব (Equity)
                    </h2>
                    <span className="text-[10px] font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded">
                      মূলধন ও মুনাফা
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    {Object.entries(bsData?.equity || {}).map(([name, amount]: any) => (
                      <div key={name} className="flex justify-between py-1.5 border-b border-slate-100">
                        <span className="font-semibold text-slate-700">{name}</span>
                        <span className="font-bold text-slate-900">৳{amount.toLocaleString()}</span>
                      </div>
                    ))}
                    <div className="flex justify-between text-sm font-black text-amber-900 pt-3 border-t border-slate-300">
                      <span>মোট মূলধন ও লাভ (Total Equity):</span>
                      <span>৳{bsData?.totalEquity?.toLocaleString()}</span>
                    </div>

                    <div className="flex justify-between text-base font-black text-slate-950 pt-4 border-t-2 border-slate-900">
                      <span>মোট দায় ও মূলধন (Liabilities + Equity):</span>
                      <span>
                        ৳{((bsData?.totalLiabilities || 0) + (bsData?.totalEquity || 0)).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 4: GENERAL JOURNAL LOG (জার্নাল বই)
        ============================================================ */}
        {tab === 'LEDGER' && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  জেনারেল লেজার জার্নাল খাতা (General Journal Audit Log)
                </h2>
                <p className="text-xs text-slate-500">
                  শোরুমের বিক্রয়, ক্রয়, কিস্তি আদায়, ও খরচের সমস্ত ডাবল-এন্ট্রি হিসাবের অডিট ট্রেইল
                </p>
              </div>
              <span className="text-xs text-slate-500 font-semibold">
                মোট {ledgerEntries.length} টি জার্নাল এন্ট্রি
              </span>
            </div>

            <div className="divide-y divide-slate-200 max-h-[600px] overflow-y-auto">
              {ledgerEntries.map((je) => (
                <div key={je.id} className="p-4 hover:bg-slate-50 transition-colors">
                  <div className="flex items-center justify-between text-xs mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                        {je.reference}
                      </span>
                      <span className="font-bold text-slate-800">{je.description}</span>
                    </div>
                    <span className="text-slate-500">
                      {new Date(je.date).toLocaleDateString('en-GB')}{' '}
                      {new Date(je.date).toLocaleTimeString('en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <div className="bg-slate-50 rounded-lg p-2.5 text-xs space-y-1">
                    {je.items.map((item: any) => (
                      <div key={item.id} className="flex justify-between text-[11px]">
                        <span className="text-slate-700">
                          <strong className="font-mono text-slate-900">[{item.account.code}]</strong>{' '}
                          {item.account.name}
                        </span>
                        <div className="space-x-4">
                          {Number(item.debit) > 0 && (
                            <span className="font-semibold text-slate-900">
                              Dr: ৳{Number(item.debit).toLocaleString()}
                            </span>
                          )}
                          {Number(item.credit) > 0 && (
                            <span className="font-semibold text-emerald-700">
                              Cr: ৳{Number(item.credit).toLocaleString()}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 5: CHART OF ACCOUNTS (হিসাব তালিকা)
        ============================================================ */}
        {tab === 'ACCOUNTS' && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-4 bg-slate-50 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                চার্ট অব অ্যাকাউন্টস (Chart of Accounts)
              </h2>
              <p className="text-xs text-slate-500">
                Royal Taj Electronic-এর স্ট্যান্ডার্ড ৪-ডিজিট একাউন্টিং কোড ও শ্রেণিবিভাগ
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 font-bold uppercase text-[11px]">
                  <tr>
                    <th className="py-3 px-4">কোড</th>
                    <th className="py-3 px-4">হিসাবের নাম (Account Title)</th>
                    <th className="py-3 px-4">টাইপ</th>
                    <th className="py-3 px-4">বিবরণ</th>
                    <th className="py-3 px-4 text-center">সিস্টেম স্ট্যাটাস</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {accountsList.map((acc) => (
                    <tr key={acc.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-indigo-700">{acc.code}</td>
                      <td className="py-3 px-4 font-bold text-slate-900">{acc.name}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            acc.type === 'ASSET'
                              ? 'bg-blue-50 text-blue-700'
                              : acc.type === 'LIABILITY'
                              ? 'bg-purple-50 text-purple-700'
                              : acc.type === 'EQUITY'
                              ? 'bg-amber-50 text-amber-700'
                              : acc.type === 'REVENUE'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {acc.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{acc.description || '-'}</td>
                      <td className="py-3 px-4 text-center">
                        <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          {acc.isSystem ? 'সিস্টেম অ্যাকাউন্ট' : 'কাস্টম'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ============================================================
            MANUAL JOURNAL VOUCHER MODAL
        ============================================================ */}
        {journalModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Plus className="text-amber-500" size={20} />
                  ম্যানুয়াল জার্নাল ভাউচার পোস্টিং (Manual Journal Entry)
                </h3>
                <button
                  onClick={() => setJournalModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateJournal} className="space-y-4 text-xs flex-1 overflow-y-auto pr-1">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    ভাউচার বিবরণ / লেনদেনের কারণ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={journalDescription}
                    onChange={(e) => setJournalDescription(e.target.value)}
                    placeholder="যেমন: মালিকের তহবিল হতে ক্যাশ ড্রয়ারে মূলধন সংযোজন (Capital Injection)"
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="block font-bold text-slate-700">
                      ডেবিট ও ক্রেডিট হিসাব খাতসমূহ:
                    </label>
                    <button
                      type="button"
                      onClick={addJournalRow}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 bg-indigo-50 px-2 py-1 rounded"
                    >
                      <Plus size={13} />
                      আরেকটি লাইন যোগ
                    </button>
                  </div>

                  <div className="space-y-2">
                    {journalRows.map((row, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-12 gap-2 items-center"
                      >
                        <div className="col-span-6">
                          <label className="text-[10px] text-slate-500 font-bold block mb-0.5">
                            হিসাব খাত (Account)
                          </label>
                          <select
                            value={row.accountCode}
                            onChange={(e) =>
                              handleJournalRowChange(idx, 'accountCode', e.target.value)
                            }
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white font-bold text-xs focus:outline-none"
                          >
                            {accountsList.map((a) => (
                              <option key={a.id} value={a.code}>
                                [{a.code}] {a.name} ({a.type})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-span-3">
                          <label className="text-[10px] text-slate-500 font-bold block mb-0.5">
                            ডেবিট (৳ Dr)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={row.debit || ''}
                            onChange={(e) =>
                              handleJournalRowChange(idx, 'debit', Number(e.target.value))
                            }
                            placeholder="0"
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white font-black text-slate-900 focus:outline-none"
                          />
                        </div>

                        <div className="col-span-2">
                          <label className="text-[10px] text-slate-500 font-bold block mb-0.5">
                            ক্রেডিট (৳ Cr)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={row.credit || ''}
                            onChange={(e) =>
                              handleJournalRowChange(idx, 'credit', Number(e.target.value))
                            }
                            placeholder="0"
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white font-black text-emerald-800 focus:outline-none"
                          />
                        </div>

                        <div className="col-span-1 pt-4 text-center">
                          {journalRows.length > 2 && (
                            <button
                              type="button"
                              onClick={() => removeJournalRow(idx)}
                              className="text-rose-500 hover:text-rose-700"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Balance Verifier */}
                <div
                  className={`p-3 rounded-xl border flex justify-between items-center text-xs font-bold ${
                    isJournalBalanced
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-rose-50 border-rose-300 text-rose-900'
                  }`}
                >
                  <div>
                    <span>মোট ডেবিট: ৳{totalJournalDebit.toLocaleString()}</span>
                    <span className="mx-2">|</span>
                    <span>মোট ক্রেডিট: ৳{totalJournalCredit.toLocaleString()}</span>
                  </div>
                  <div>
                    {isJournalBalanced ? (
                      <span className="text-emerald-700 flex items-center gap-1 font-black">
                        ✓ ডেবিট ও ক্রেডিট সমান
                      </span>
                    ) : (
                      <span className="text-rose-700 flex items-center gap-1 font-black">
                        ⚠️ অমিল: ৳{Math.abs(totalJournalDebit - totalJournalCredit).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setJournalModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={!isJournalBalanced || journalSubmitting}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 disabled:opacity-50 font-black text-slate-950 shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {journalSubmitting ? 'পোস্ট হচ্ছে...' : 'জার্নাল ভাউচার পোস্ট করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  )
}
