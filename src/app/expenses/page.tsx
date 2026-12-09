'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell, { useAuthPermissions } from '@/components/layout/DashboardShell'
import {
  BadgeDollarSign,
  Plus,
  Calendar,
  DollarSign,
  Tag,
  Search,
  Download,
  Printer,
  RotateCcw,
  Receipt,
  X,
  TrendingDown,
  Wallet,
  FolderPlus,
} from 'lucide-react'
import * as XLSX from 'xlsx'

export default function ExpensesPage() {
  const { isAdmin } = useAuthPermissions()
  const [expenses, setExpenses] = useState<any[]>([])
  const [categories, setCategories] = useState<any[]>([])
  const [cashAccounts, setCashAccounts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('ALL')
  const [periodFilter, setPeriodFilter] = useState<'ALL' | 'TODAY' | 'MONTH'>('ALL')
  const [todayRange, setTodayRange] = useState<{ startMs: number; monthStartMs: number; todayStr: string }>({
    startMs: 0,
    monthStartMs: 0,
    todayStr: '',
  })

  // Create Expense Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [categoryId, setCategoryId] = useState('')
  const [amount, setAmount] = useState<number>(0)
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BKASH' | 'NAGAD' | 'BANK'>('CASH')
  const [expenseDate, setExpenseDate] = useState('')
  const [description, setDescription] = useState('')

  // New Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false)
  const [newCatName, setNewCatName] = useState('')
  const [catSubmitting, setCatSubmitting] = useState(false)

  // Expense Voucher Modal
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [selectedExpenseForVoucher, setSelectedExpenseForVoucher] = useState<any>(null)

  // Reverse Expense Modal
  const [reverseModalOpen, setReverseModalOpen] = useState(false)
  const [selectedExpenseForReverse, setSelectedExpenseForReverse] = useState<any>(null)
  const [reverseReason, setReverseReason] = useState('ভুল এন্ট্রি সংশোধন')
  const [reversing, setReversing] = useState(false)

  const loadExpenses = () => {
    fetch('/api/expenses')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setExpenses(res.data.expenses || [])
          setCategories(res.data.categories || [])
          setCashAccounts(res.data.cashAccounts || [])
          if (res.data.categories?.length > 0 && !categoryId) {
            setCategoryId(res.data.categories[0].id)
          }
        }
        setLoading(false)
      })
  }

  useEffect(() => {
    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
    const yyyy = now.getFullYear()
    const mm = String(now.getMonth() + 1).padStart(2, '0')
    const dd = String(now.getDate()).padStart(2, '0')
    const todayStr = `${yyyy}-${mm}-${dd}`

    setTodayRange({ startMs: startOfToday, monthStartMs: startOfMonth, todayStr })
    setExpenseDate(todayStr)
    loadExpenses()
  }, [])

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault()
    if (amount <= 0 || !description.trim() || !categoryId) {
      alert('অনুগ্রহ করে খরচের খাত, সঠিক টাকা এবং বিবরণ পূরণ করুন!')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoryId,
          amount,
          paymentMethod,
          date: expenseDate || undefined,
          description: description.trim(),
        }),
      })
      const data = await res.json()
      if (data.success) {
        setModalOpen(false)
        setAmount(0)
        setDescription('')
        setSelectedExpenseForVoucher(data.data)
        setVoucherModalOpen(true)
        loadExpenses()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCatName.trim()) return

    setCatSubmitting(true)
    try {
      const res = await fetch('/api/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_CATEGORY',
          name: newCatName.trim(),
        }),
      })
      const data = await res.json()
      if (data.success) {
        setNewCatName('')
        setCatModalOpen(false)
        setCategoryId(data.data.id)
        loadExpenses()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setCatSubmitting(false)
    }
  }

  const handleReverseExpense = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedExpenseForReverse) return

    setReversing(true)
    try {
      const res = await fetch('/api/expenses', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REVERSE_EXPENSE',
          expenseId: selectedExpenseForReverse.id,
          reason: reverseReason,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('খরচটি সফলভাবে বাতিল ও রিভার্স করা হয়েছে এবং ক্যাশ/ব্যাংক ব্যালেন্স ফেরত দেওয়া হয়েছে!')
        setReverseModalOpen(false)
        loadExpenses()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setReversing(false)
    }
  }

  // Filter Expenses
  const filteredExpenses = expenses.filter((e) => {
    const matchesSearch =
      e.reference.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.category?.name?.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesCategory =
      selectedCategoryFilter === 'ALL' || e.categoryId === selectedCategoryFilter

    const expMs = new Date(e.date).getTime()
    const matchesPeriod =
      periodFilter === 'ALL' ||
      (periodFilter === 'TODAY' && expMs >= todayRange.startMs) ||
      (periodFilter === 'MONTH' && expMs >= todayRange.monthStartMs)

    return matchesSearch && matchesCategory && matchesPeriod
  })

  // KPI Metrics (Approved only)
  const approvedExpenses = expenses.filter((e) => e.status !== 'REJECTED')
  const todayTotal = approvedExpenses
    .filter((e) => new Date(e.date).getTime() >= todayRange.startMs)
    .reduce((sum, e) => sum + Number(e.amount), 0)
  const monthTotal = approvedExpenses
    .filter((e) => new Date(e.date).getTime() >= todayRange.monthStartMs)
    .reduce((sum, e) => sum + Number(e.amount), 0)
  const filteredApprovedTotal = filteredExpenses
    .filter((e) => e.status !== 'REJECTED')
    .reduce((sum, e) => sum + Number(e.amount), 0)

  // Category Breakdown
  const categoryTotals: Record<string, number> = {}
  approvedExpenses.forEach((e) => {
    const catName = e.category?.name || 'অন্যান্য'
    categoryTotals[catName] = (categoryTotals[catName] || 0) + Number(e.amount)
  })
  const sortedCategories = Object.entries(categoryTotals).sort((a, b) => b[1] - a[1])
  const topCategory = sortedCategories[0]

  const exportToExcel = () => {
    const rows = filteredExpenses.map((e, idx) => ({
      'নং': idx + 1,
      'ভাউচার রেফারেন্স': e.reference,
      'তারিখ': new Date(e.date).toLocaleDateString('en-GB'),
      'খরচের খাত': e.category?.name,
      'বিবরণ': e.description,
      'পেমেন্ট মাধ্যম': e.paymentMethod || 'CASH',
      'এন্ট্রি করেছেন': e.user?.fullName || '-',
      'টাকার পরিমাণ (৳)': Number(e.amount),
      'স্ট্যাটাস': e.status === 'REJECTED' ? 'বাতিল (Reversed)' : 'অনুমোদিত',
    }))

    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Showroom_Expenses')
    XLSX.writeFile(wb, `Royal_Taj_Electronic_Expenses_${todayRange.todayStr || 'report'}.xlsx`)
  }

  const getPaymentMethodLabel = (method: string) => {
    switch (method) {
      case 'BANK':
        return { label: '🏦 ব্যাংক', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' }
      case 'BKASH':
        return { label: '📱 বিকাশ', cls: 'bg-pink-50 text-pink-700 border-pink-200' }
      case 'NAGAD':
        return { label: '📱 নগদ MFS', cls: 'bg-orange-50 text-orange-700 border-orange-200' }
      default:
        return { label: '💵 ক্যাশ', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
    }
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <BadgeDollarSign className="text-amber-500" size={26} />
              শোরুম ব্যয় ও খরচ খাতা (Operating Expenses)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              শোরুম ভাড়া, বিদ্যুৎ বিল, কর্মচারী বেতন, পরিবহন ও দৈনন্দিন খরচ — ক্যাশ/ব্যাংক ও ডাবল-এন্ট্রি অটো লেজার
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={exportToExcel}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download size={15} className="text-emerald-600" />
              এক্সেল শিট
            </button>
            <button
              onClick={() => setCatModalOpen(true)}
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs px-3.5 py-2 rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <FolderPlus size={15} className="text-indigo-600" />
              নতুন খাত
            </button>
            <button
              onClick={() => {
                setAmount(0)
                setDescription('')
                setModalOpen(true)
              }}
              className="bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={16} />
              নতুন খরচ এন্ট্রি করুন
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                আজকের খরচ (Today)
              </span>
              <p className="text-xl font-black text-rose-600 mt-0.5">
                ৳{todayTotal.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">আজ অনুমোদিত দৈনিক ব্যয়</span>
            </div>
            <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
              <TrendingDown size={22} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                চলতি মাসের খরচ (This Month)
              </span>
              <p className="text-xl font-black text-slate-900 mt-0.5">
                ৳{monthTotal.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">চলতি মাসের ১ তারিখ হতে আজ পর্যন্ত</span>
            </div>
            <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
              <Calendar size={22} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                ফিল্টারকৃত মোট / শীর্ষ খাত
              </span>
              <p className="text-xl font-black text-indigo-700 mt-0.5">
                ৳{filteredApprovedTotal.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400 truncate block max-w-[200px]">
                {topCategory
                  ? `সর্বোচ্চ: ${topCategory[0]} (৳${topCategory[1].toLocaleString()})`
                  : 'কোনো খরচ এন্ট্রি নেই'}
              </span>
            </div>
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
              <Wallet size={22} />
            </div>
          </div>
        </div>

        {/* Category Breakdown Strip */}
        {sortedCategories.length > 0 && (
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              খাতভিত্তিক খরচের হিসাব (Category Summary):
            </span>
            <div className="flex flex-wrap gap-2">
              {sortedCategories.map(([catName, catAmount]) => (
                <div
                  key={catName}
                  className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs flex items-center gap-2"
                >
                  <span className="font-bold text-slate-700">{catName}:</span>
                  <span className="font-black text-rose-600">৳{catAmount.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Search & Filter Toolbar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col lg:flex-row gap-3 justify-between items-center shadow-sm">
          <div className="relative w-full lg:w-72">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ভাউচার নং, খাত অথবা বিবরণ..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
            <select
              value={selectedCategoryFilter}
              onChange={(e) => setSelectedCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold bg-white focus:outline-none"
            >
              <option value="ALL">সব খরচের খাত (All Categories)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              <button
                onClick={() => setPeriodFilter('ALL')}
                className={`text-xs font-bold px-3 py-1 rounded-md transition-all cursor-pointer ${
                  periodFilter === 'ALL' ? 'bg-amber-400 text-slate-950 shadow-sm' : 'text-slate-600'
                }`}
              >
                সব সময়
              </button>
              <button
                onClick={() => setPeriodFilter('MONTH')}
                className={`text-xs font-bold px-3 py-1 rounded-md transition-all cursor-pointer ${
                  periodFilter === 'MONTH' ? 'bg-amber-400 text-slate-950 shadow-sm' : 'text-slate-600'
                }`}
              >
                এই মাস
              </button>
              <button
                onClick={() => setPeriodFilter('TODAY')}
                className={`text-xs font-bold px-3 py-1 rounded-md transition-all cursor-pointer ${
                  periodFilter === 'TODAY' ? 'bg-amber-400 text-slate-950 shadow-sm' : 'text-slate-600'
                }`}
              >
                আজকের
              </button>
            </div>
          </div>
        </div>

        {/* Expenses Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold">
                <tr>
                  <th className="py-3 px-4">ভাউচার নং</th>
                  <th className="py-3 px-4">তারিখ</th>
                  <th className="py-3 px-4">খরচের খাত</th>
                  <th className="py-3 px-4">বিবরণ (Description)</th>
                  <th className="py-3 px-4 text-center">পেমেন্ট মাধ্যম</th>
                  <th className="py-3 px-4">এন্ট্রি করেছেন</th>
                  <th className="py-3 px-4 text-right">টাকার পরিমাণ (৳)</th>
                  <th className="py-3 px-4 text-center">অবস্থা</th>
                  <th className="py-3 px-4 text-center">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400 font-bold">
                      লোড হচ্ছে...
                    </td>
                  </tr>
                ) : filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400 font-bold">
                      কোনো খরচের তথ্য পাওয়া যায়নি
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((e) => {
                    const pm = getPaymentMethodLabel(e.paymentMethod)
                    const isReversed = e.status === 'REJECTED'

                    return (
                      <tr
                        key={e.id}
                        className={`hover:bg-slate-50 transition-colors ${
                          isReversed ? 'opacity-60 bg-slate-50' : ''
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                          {e.reference}
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-medium">
                          {new Date(e.date).toLocaleDateString('en-GB')}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                            {e.category?.name}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 font-medium text-slate-700 ${
                            isReversed ? 'line-through' : ''
                          }`}
                        >
                          {e.description}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded border ${pm.cls}`}
                          >
                            {pm.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500">{e.user?.fullName || '-'}</td>
                        <td
                          className={`py-3 px-4 text-right font-black text-sm ${
                            isReversed ? 'text-slate-400 line-through' : 'text-rose-600'
                          }`}
                        >
                          ৳{Number(e.amount).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isReversed
                                ? 'bg-slate-200 text-slate-600'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isReversed ? 'বাতিল (Reversed)' : '✓ অনুমোদিত'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              title="খরচের ভাউচার প্রিন্ট"
                              onClick={() => {
                                setSelectedExpenseForVoucher(e)
                                setVoucherModalOpen(true)
                              }}
                              className="p-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg border border-indigo-200 transition-all cursor-pointer"
                            >
                              <Receipt size={13} />
                            </button>

                            {isAdmin && !isReversed && (
                              <button
                                title="ভুল এন্ট্রি বাতিল ও রিভার্স করুন (শুধু অ্যাডমিন)"
                                onClick={() => {
                                  setSelectedExpenseForReverse(e)
                                  setReverseReason('ভুল এন্ট্রি সংশোধন')
                                  setReverseModalOpen(true)
                                }}
                                className="p-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-lg border border-rose-200 transition-all cursor-pointer"
                              >
                                <RotateCcw size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ============================================================
            1. CREATE EXPENSE MODAL
        ============================================================ */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <BadgeDollarSign className="text-amber-500" size={20} />
                  নতুন খরচ এন্ট্রি করুন (Debit Voucher)
                </h3>
                <button
                  onClick={() => setModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateExpense} className="space-y-3.5 text-xs">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="font-bold text-slate-700">
                      খরচের খাত নির্বাচন করুন <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setCatModalOpen(true)}
                      className="text-[11px] font-bold text-indigo-600 hover:underline flex items-center gap-0.5"
                    >
                      <Plus size={12} /> নতুন খাত যোগ
                    </button>
                  </div>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full font-bold p-2.5 rounded-lg border border-slate-300 bg-white focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    কোন অ্যাকাউন্ট থেকে খরচ হয়েছে?
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { id: 'CASH', label: '💵 ক্যাশ' },
                      { id: 'BKASH', label: '📱 বিকাশ' },
                      { id: 'NAGAD', label: '📱 নগদ' },
                      { id: 'BANK', label: '🏦 ব্যাংক' },
                    ].map((pm) => (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id as any)}
                        className={`p-2 rounded-lg font-bold border text-[11px] transition-all cursor-pointer ${
                          paymentMethod === pm.id
                            ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-sm'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {pm.label}
                      </button>
                    ))}
                  </div>
                  {cashAccounts.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[10px] text-slate-500">
                      {cashAccounts.map((ca) => (
                        <span key={ca.id} className="bg-slate-100 px-2 py-0.5 rounded">
                          {ca.type}: <strong>৳{Number(ca.balance).toLocaleString()}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      টাকার পরিমাণ (৳) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={amount || ''}
                      onChange={(e) => setAmount(Number(e.target.value))}
                      placeholder="0"
                      className="w-full text-base font-black p-2.5 rounded-lg border border-rose-300 bg-rose-50/50 text-rose-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">খরচের তারিখ</label>
                    <input
                      type="date"
                      value={expenseDate}
                      onChange={(e) => setExpenseDate(e.target.value)}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    খরচের বিবরণ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="যেমন: চলতি মাসের দোকান বিদ্যুৎ বিল বা কর্মচারী বেতন..."
                    className="w-full font-medium p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600 space-y-0.5">
                  <p className="font-bold text-slate-800">ℹ️ স্বয়ংক্রিয় ডাবল-এন্ট্রি লেজার:</p>
                  <p>
                    নির্বাচিত খরচের খাতটি সরাসরি লাভ-ক্ষতি (P&amp;L) বিবরণীতে সঠিক হেডে বসবে এবং ক্যাশ/ব্যাংক ব্যালেন্স সমন্বয় হবে।
                  </p>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black shadow cursor-pointer"
                  >
                    {submitting ? 'সংরক্ষণ হচ্ছে...' : 'খরচ সংরক্ষণ ও ভাউচার'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            2. NEW EXPENSE CATEGORY MODAL
        ============================================================ */}
        {catModalOpen && (
          <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FolderPlus className="text-indigo-600" size={18} />
                  নতুন খরচের খাত যোগ করুন
                </h3>
                <button
                  onClick={() => setCatModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateCategory} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    খরচের খাতের নাম <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="যেমন: ইন্টারনেট বিল বা প্রচার ও বিজ্ঞাপন"
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCatModalOpen(false)}
                    className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={catSubmitting}
                    className="flex-1 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black shadow cursor-pointer"
                  >
                    {catSubmitting ? 'যোগ হচ্ছে...' : 'যোগ করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            3. EXPENSE DEBIT VOUCHER MODAL (ভাউচার প্রিন্ট)
        ============================================================ */}
        {voucherModalOpen && selectedExpenseForVoucher && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Receipt className="text-indigo-600" size={20} />
                  ব্যয় ভাউচার (Expense Debit Voucher)
                </h3>
                <button
                  onClick={() => setVoucherModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <div
                id="printable-expense-voucher"
                className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-rose-50/10 space-y-3 text-xs"
              >
                <div className="text-center pb-2 border-b border-slate-300">
                  <h2 className="text-base font-black text-slate-900 tracking-tight">
                    Royal Taj Electronic
                  </h2>
                  <p className="text-[10px] text-slate-500">
                    মাল্টি-ব্র্যান্ড ইলেকট্রনিক্স রিটেইল শোরুম • ঢাকা, বাংলাদেশ
                  </p>
                  <span className="inline-block mt-1 bg-indigo-50 text-indigo-700 border border-indigo-200 font-black text-[10px] px-2.5 py-0.5 rounded">
                    খরচ ভাউচার (DEBIT VOUCHER)
                  </span>
                </div>

                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>
                    ভাউচার নং: <strong>{selectedExpenseForVoucher.reference}</strong>
                  </span>
                  <span>
                    তারিখ:{' '}
                    <strong>
                      {new Date(selectedExpenseForVoucher.date).toLocaleDateString('en-GB')}
                    </strong>
                  </span>
                </div>

                <div className="space-y-1.5 bg-white p-3 rounded-lg border border-slate-200">
                  <p>
                    <strong>খরচের খাত:</strong> {selectedExpenseForVoucher.category?.name}
                  </p>
                  <p>
                    <strong>খরচের বিবরণ:</strong> {selectedExpenseForVoucher.description}
                  </p>
                  <p>
                    <strong>প্রদানের মাধ্যম:</strong>{' '}
                    {selectedExpenseForVoucher.paymentMethod || 'CASH'}
                  </p>
                  <p>
                    <strong>অবস্থা:</strong>{' '}
                    {selectedExpenseForVoucher.status === 'REJECTED'
                      ? 'বাতিল (Reversed)'
                      : 'অনুমোদিত (Approved)'}
                  </p>
                </div>

                <div className="p-3 bg-rose-50 rounded-lg border border-rose-200 flex justify-between items-center">
                  <span className="text-xs font-bold text-rose-800">মোট প্রদত্ত টাকা:</span>
                  <span className="text-lg font-black text-rose-900">
                    ৳{Number(selectedExpenseForVoucher.amount).toLocaleString()}
                  </span>
                </div>

                <div className="pt-8 flex justify-between text-[10px] text-slate-500 border-t border-slate-200">
                  <span className="border-t border-slate-400 pt-1">গ্রহীতার স্বাক্ষর</span>
                  <span className="border-t border-slate-400 pt-1">হিসাবরক্ষক</span>
                  <span className="border-t border-slate-400 pt-1">অনুমোদনকারী</span>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setVoucherModalOpen(false)}
                  className="flex-1 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  বন্ধ করুন
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer size={15} />
                  ভাউচার প্রিন্ট করুন
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            4. REVERSE EXPENSE MODAL (ভুল এন্ট্রি বাতিল ও রিভার্সাল)
        ============================================================ */}
        {reverseModalOpen && selectedExpenseForReverse && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-rose-600 flex items-center gap-2">
                  <RotateCcw size={18} />
                  খরচের এন্ট্রি বাতিল ও রিভার্সাল
                </h3>
                <button
                  onClick={() => setReverseModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleReverseExpense} className="space-y-3 text-xs">
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1">
                  <p className="font-bold text-slate-900">
                    ভাউচার: {selectedExpenseForReverse.reference} (৳
                    {Number(selectedExpenseForReverse.amount).toLocaleString()})
                  </p>
                  <p className="text-slate-600">{selectedExpenseForReverse.description}</p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    বাতিল করার কারণ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={reverseReason}
                    onChange={(e) => setReverseReason(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                <p className="text-[11px] text-slate-500">
                  ℹ️ বাতিল করলে ক্যাশ/ব্যাংক ব্যালেন্স স্বয়ংক্রিয় ফেরত আসবে এবং অডিট ট্রেইল বজায় রেখে রিভার্সাল জার্নাল পোস্ট হবে।
                </p>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setReverseModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    ফিরে যান
                  </button>
                  <button
                    type="submit"
                    disabled={reversing}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black shadow cursor-pointer"
                  >
                    {reversing ? 'বাতিল হচ্ছে...' : 'বাতিল নিশ্চিত করুন'}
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
