'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import DashboardShell from '@/components/layout/DashboardShell'
import {
  TrendingUp,
  Package,
  AlertTriangle,
  Receipt,
  Users,
  Building2,
  DollarSign,
  ArrowUpRight,
  ShoppingCart,
  CalendarCheck,
  BadgeDollarSign,
  Send,
  X,
  RefreshCw,
} from 'lucide-react'

export default function DashboardPage() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  // SMS Modal for overdue installment reminder
  const [smsModalOpen, setSmsModalOpen] = useState(false)
  const [selectedOverdue, setSelectedOverdue] = useState<any>(null)
  const [smsText, setSmsText] = useState('')

  const loadDashboard = () => {
    setLoading(true)
    fetch('/api/dashboard')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setData(res.data)
        setLoading(false)
      })
      .catch((err) => {
        console.error(err)
        setLoading(false)
      })
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  const openSmsModal = (inst: any) => {
    setSelectedOverdue(inst)
    setSmsText(
      `সম্মানিত গ্রাহক ${inst.customerName}, Royal Taj Electronic থেকে আপনার #${inst.installmentNo} নং কিস্তির বকেয়া ৳${inst.outstandingAmount.toLocaleString()} টাকা দ্রুত পরিশোধের জন্য অনুরোধ করা হচ্ছে।`
    )
    setSmsModalOpen(true)
  }

  if (loading) {
    return (
      <DashboardShell>
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="w-12 h-12 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-sm font-semibold text-slate-600">
              লোড হচ্ছে... শোরুম হিসাব ডাটাবেস থেকে আসছে
            </p>
          </div>
        </div>
      </DashboardShell>
    )
  }

  const m = data?.metrics || {}

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Top Summary Banner (Smart Light Edition) */}
        <div className="bg-gradient-to-br from-white via-blue-50/60 to-indigo-50/80 rounded-2xl p-6 lg:p-7 text-slate-900 border border-indigo-100 shadow-sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200">
                  Royal Taj Electronic
                </span>
                <button
                  onClick={loadDashboard}
                  title="রিফ্রেশ করুন"
                  className="p-1.5 rounded-full bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 transition-colors cursor-pointer"
                >
                  <RefreshCw size={13} />
                </button>
              </div>
              <h1 className="text-2xl lg:text-3xl font-black text-slate-900 mt-3 tracking-tight">
                শোরুম ড্যাশবোর্ড ও আর্থিক অবস্থান
              </h1>
              <p className="text-slate-600 text-xs sm:text-sm mt-1">
                সহজ দৈনন্দিন হিসাব, মাল্টি-ব্র্যান্ড স্টক ও কিস্তি ম্যানেজমেন্ট এক নজরে
              </p>

              {/* Quick Action Buttons */}
              <div className="flex flex-wrap gap-2 mt-4">
                <Link
                  href="/pos"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm shadow-indigo-200 transition-all"
                >
                  <ShoppingCart size={14} />
                  নতুন বিক্রি (POS)
                </Link>
                <Link
                  href="/installments"
                  className="bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-bold px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 border border-slate-200 shadow-2xs transition-all"
                >
                  <CalendarCheck size={14} className="text-indigo-500" />
                  কিস্তি আদায়
                </Link>
                <Link
                  href="/expenses"
                  className="bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-bold px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 border border-slate-200 shadow-2xs transition-all"
                >
                  <BadgeDollarSign size={14} className="text-rose-500" />
                  দৈনিক খরচ
                </Link>
                <Link
                  href="/purchases"
                  className="bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-bold px-3.5 py-2.5 rounded-xl flex items-center gap-1.5 border border-slate-200 shadow-2xs transition-all"
                >
                  <Building2 size={14} className="text-emerald-600" />
                  চালান ক্রয়
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-indigo-100/90 shadow-xs min-w-[270px]">
              <p className="text-xs font-bold text-slate-500">মোট নগদ, ব্যাংক ও MFS ব্যালেন্স</p>
              <p className="text-2xl lg:text-3xl font-black text-emerald-600 mt-1">
                ৳{(m.totalLiquidCash || 0).toLocaleString()}
              </p>
              <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-700">
                <div>
                  <span className="text-slate-400 block text-[10px] font-semibold">ক্যাশ</span>
                  <strong className="font-black text-slate-900">৳{(m.totalCashInHand || 0).toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-semibold">ব্যাংক</span>
                  <strong className="font-black text-slate-900">৳{(m.totalBankBalance || 0).toLocaleString()}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-semibold">বিকাশ/নগদ</span>
                  <strong className="font-black text-slate-900">৳{(m.totalMfsBalance || 0).toLocaleString()}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Today's Cash Flow & Low Stock Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white px-4 py-3 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between text-xs">
            <div>
              <span className="text-slate-500 font-bold">আজকের মোট আদায় (Collections)</span>
              <p className="text-lg font-black text-emerald-700">
                ৳{(m.todayCollections || 0).toLocaleString()}
              </p>
            </div>
            <Link href="/customers" className="text-[11px] font-bold text-indigo-600 hover:underline">
              বাকি খাতা →
            </Link>
          </div>

          <div className="bg-white px-4 py-3 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between text-xs">
            <div>
              <span className="text-slate-500 font-bold">আজকের শোরুম খরচ (Expenses)</span>
              <p className="text-lg font-black text-rose-600">
                ৳{(m.todayExpenses || 0).toLocaleString()}
              </p>
            </div>
            <Link href="/expenses" className="text-[11px] font-bold text-indigo-600 hover:underline">
              খরচ খাতা →
            </Link>
          </div>

          <div className="bg-white px-4 py-3 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between text-xs">
            <div>
              <span className="text-slate-500 font-bold">লো স্টক সতর্কতা (Low Stock)</span>
              <p
                className={`text-lg font-black ${
                  (m.lowStockCount || 0) > 0 ? 'text-amber-600' : 'text-emerald-700'
                }`}
              >
                {m.lowStockCount || 0} টি মডেল
              </p>
            </div>
            <Link href="/inventory" className="text-[11px] font-bold text-indigo-600 hover:underline">
              ইনভেন্টরি →
            </Link>
          </div>
        </div>

        {/* 8 Critical Business Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Card 1: Today's Sales */}
          <Link
            href="/reports"
            className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-300 transition-all block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                আজকের বিক্রি (Sales)
              </span>
              <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <TrendingUp size={20} />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900 mt-3">
              ৳{(m.todaySalesAmount || 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              মোট ইনভয়েস: <span className="font-bold text-slate-800">{m.todaySalesCount || 0} টি</span>
            </p>
          </Link>

          {/* Card 2: Total Stock Value */}
          <Link
            href="/inventory"
            className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-300 transition-all block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                মোট স্টক মূল্য (Stock)
              </span>
              <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <Package size={20} />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900 mt-3">
              ৳{(m.totalStockValue || 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              মোট ইউনিট: <span className="font-bold text-slate-800">{m.totalUnitsInStock || 0} পিস</span>
            </p>
          </Link>

          {/* Card 3: Installment Outstanding */}
          <Link
            href="/installments"
            className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-300 transition-all block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                কিস্তি বাকি (Kisti Due)
              </span>
              <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Receipt size={20} />
              </div>
            </div>
            <p className="text-2xl font-black text-indigo-700 mt-3">
              ৳{(m.installmentOutstanding || 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">কাস্টমার কিস্তি প্ল্যানে পাওনা</p>
          </Link>

          {/* Card 4: Overdue Alert */}
          <Link
            href="/installments"
            className="bg-rose-50/50 rounded-xl p-5 border border-rose-200 shadow-sm hover:shadow-md transition-all block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-rose-700 uppercase tracking-wide">
                ওভারডিউ কিস্তি (Overdue)
              </span>
              <div className="w-9 h-9 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
                <AlertTriangle size={20} />
              </div>
            </div>
            <p className="text-2xl font-black text-rose-600 mt-3">
              ৳{(m.totalOverdueAmount || 0).toLocaleString()}
            </p>
            <p className="text-xs text-rose-600 font-semibold mt-1">
              {m.overdueCount || 0} টি কিস্তির তারিখ পার হয়েছে
            </p>
          </Link>

          {/* Card 5: Customer General Due */}
          <Link
            href="/customers"
            className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-300 transition-all block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                সাধারণ কাস্টমার বাকি (Due)
              </span>
              <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                <Users size={20} />
              </div>
            </div>
            <p className="text-2xl font-black text-slate-900 mt-3">
              ৳{(m.customerReceivables || 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">সাধারণ বাকি বিক্রয় পাওনা (কিস্তি ব্যতীত)</p>
          </Link>

          {/* Card 6: Supplier Payables */}
          <Link
            href="/purchases"
            className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-300 transition-all block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                কোম্পানি দেনা (Payables)
              </span>
              <div className="w-9 h-9 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
                <Building2 size={20} />
              </div>
            </div>
            <p className="text-2xl font-black text-purple-700 mt-3">
              ৳{(m.supplierPayables || 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">সিঙ্গার, ওয়ালটন, বেকো বকেয়া</p>
          </Link>

          {/* Card 7: Gross Profit */}
          <Link
            href="/accounting"
            className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-300 transition-all block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                মোট লাভ (Gross Profit)
              </span>
              <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                <DollarSign size={20} />
              </div>
            </div>
            <p className="text-2xl font-black text-teal-700 mt-3">
              ৳{(m.grossProfit || 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">বিক্রি - ক্রয়মূল্য (COGS)</p>
          </Link>

          {/* Card 8: Net Profit */}
          <Link
            href="/accounting"
            className="bg-white rounded-xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-amber-300 transition-all block"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                প্রকৃত লাভ (Net Profit)
              </span>
              <div className="w-9 h-9 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center">
                <ArrowUpRight size={20} />
              </div>
            </div>
            <p className="text-2xl font-black text-cyan-800 mt-3">
              ৳{(m.netProfit || 0).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">সব খরচ বাদ দিয়ে নীট আয়</p>
          </Link>
        </div>

        {/* Brand Stock Valuation Grid */}
        <div className="bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                কোম্পানি অনুযায়ী বর্তমান স্টক ও মূল্য
              </h2>
              <p className="text-xs text-slate-500">
                আপনার শোরুমে থাকা সব ব্র্যান্ডের প্রোডাক্ট সংখ্যা ও ক্রয়মূল্য
              </p>
            </div>
            <Link href="/inventory" className="text-xs font-bold text-indigo-600 hover:underline">
              পূর্ণ স্টক দেখুন →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            {data?.brandBreakdown?.map((brand: any) => (
              <div
                key={brand.brandName}
                className="bg-slate-50 rounded-lg p-3.5 border border-slate-200/80 text-center"
              >
                <p className="text-xs font-bold text-slate-900">{brand.brandName}</p>
                <p className="text-[11px] text-slate-500">{brand.nameBn || brand.brandName}</p>
                <p className="text-lg font-black text-indigo-700 mt-2">{brand.units} পিস</p>
                <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                  ৳{brand.value.toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Low Stock Alert Strip (when applicable) */}
        {data?.lowStockItems?.length > 0 && (
          <div className="bg-amber-50/70 rounded-xl p-5 border border-amber-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-600" />
                স্টক ঘাটতি সতর্কতা (Reorder Needed)
              </h2>
              <Link href="/purchases" className="text-xs font-bold text-amber-900 hover:underline">
                নতুন চালান অর্ডার দিন →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {data.lowStockItems.map((item: any) => (
                <div
                  key={item.id}
                  className="bg-white p-3 rounded-lg border border-amber-200 flex items-center justify-between"
                >
                  <div>
                    <p className="font-bold text-slate-900">{item.name}</p>
                    <span className="text-[10px] text-indigo-600 font-bold">{item.brand}</span>
                  </div>
                  <span
                    className={`font-black text-[11px] px-2.5 py-1 rounded-full ${
                      item.quantity === 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {item.quantity === 0 ? 'স্টক শেষ' : `${item.quantity} টি বাকি`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2-Column Section: Overdue Installments & Recent Invoices */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Overdue Installment Alerts */}
          <div className="bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <h2 className="text-base font-bold text-slate-900">
                  তাগাদা তালিকা (Overdue Kisti)
                </h2>
              </div>
              <Link
                href="/installments"
                className="text-xs font-bold text-rose-600 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-200 hover:bg-rose-100"
              >
                সব তাগাদা দেখুন →
              </Link>
            </div>

            <div className="space-y-3">
              {data?.overdueInstallments?.length > 0 ? (
                data.overdueInstallments.map((inst: any) => (
                  <div
                    key={inst.installmentId}
                    className="p-3.5 rounded-lg border border-rose-100 bg-rose-50/30 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{inst.customerName}</p>
                      <p className="text-xs text-slate-500">
                        মোবাইল:{' '}
                        <span className="font-semibold text-slate-700">{inst.customerPhone}</span>
                      </p>
                      <p className="text-[11px] text-rose-600 font-semibold mt-0.5">
                        {inst.daysOverdue} দিন লেট • কিস্তি #{inst.installmentNo}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-black text-rose-600">
                        ৳{inst.outstandingAmount.toLocaleString()}
                      </p>
                      <button
                        onClick={() => openSmsModal(inst)}
                        className="mt-1 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold px-2.5 py-1 rounded flex items-center gap-1 ml-auto cursor-pointer"
                      >
                        <Send size={11} />
                        SMS তাগাদা
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-slate-500 text-sm">
                  🎉 কোনো ওভারডিউ কিস্তি নেই! সব কাস্টমার নিয়মিত টাকা পরিশোধ করছেন।
                </div>
              )}
            </div>
          </div>

          {/* Recent Invoices */}
          <div className="bg-white rounded-xl p-6 border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">সর্বশেষ বিক্রয় মেমো (Recent Invoices)</h2>
              <Link href="/reports" className="text-xs font-bold text-indigo-600 hover:underline">
                সব মেমো →
              </Link>
            </div>

            <div className="space-y-3">
              {data?.recentSales?.map((sale: any) => (
                <div
                  key={sale.id}
                  className="p-3.5 rounded-lg border border-slate-200/80 hover:bg-slate-50 flex items-center justify-between transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-900">{sale.invoiceNumber}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                          sale.saleType === 'INSTALLMENT'
                            ? 'bg-purple-100 text-purple-700'
                            : sale.saleType === 'CASH'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {sale.saleType}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      ক্রেতা:{' '}
                      <span className="font-semibold text-slate-800">
                        {sale.customer?.name || 'সাধারণ নগদ ক্রেতা'}
                      </span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-slate-900">
                      ৳{Number(sale.totalAmount).toLocaleString()}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      জমা: ৳{Number(sale.paidAmount).toLocaleString()}{' '}
                      {Number(sale.dueAmount) > 0 && (
                        <span className="text-rose-600 font-semibold">
                          • বাকি ৳{Number(sale.dueAmount).toLocaleString()}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* SMS Reminder Modal */}
        {smsModalOpen && selectedOverdue && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Send className="text-rose-600" size={18} />
                  তাগাদা SMS পাঠান
                </h3>
                <button onClick={() => setSmsModalOpen(false)} className="text-slate-400">
                  <X size={20} />
                </button>
              </div>
              <div className="space-y-3 text-xs">
                <p className="font-bold text-slate-800">
                  গ্রাহক: {selectedOverdue.customerName} ({selectedOverdue.customerPhone})
                </p>
                <textarea
                  rows={4}
                  value={smsText}
                  onChange={(e) => setSmsText(e.target.value)}
                  className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setSmsModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  onClick={() => {
                    alert(`তাগাদা SMS পাঠানো হয়েছে ${selectedOverdue.customerPhone} নম্বরে!`)
                    setSmsModalOpen(false)
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold shadow cursor-pointer"
                >
                  SMS পাঠান
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  )
}
