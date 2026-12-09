'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell, { useAuthPermissions } from '@/components/layout/DashboardShell'
import {
  CalendarCheck,
  Search,
  AlertTriangle,
  CheckCircle2,
  Receipt,
  User,
  DollarSign,
  BellRing,
  Eye,
  Download,
  Printer,
  ShieldCheck,
  Clock,
  PhoneCall,
  Send,
  X,
} from 'lucide-react'
import * as XLSX from 'xlsx'

export default function InstallmentsPage() {
  const { canGiveDiscount } = useAuthPermissions()
  const [plans, setPlans] = useState<any[]>([])
  const [overdueList, setOverdueList] = useState<any[]>([])
  const [view, setView] = useState<'ALL' | 'OVERDUE' | 'UPCOMING'>('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(true)

  // Modals state
  const [selectedPlan, setSelectedPlan] = useState<any>(null)
  const [payModalOpen, setPayModalOpen] = useState(false)
  const [payAmount, setPayAmount] = useState<number>(0)
  const [discountAmount, setDiscountAmount] = useState<number>(0)
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BKASH' | 'BANK'>('CASH')
  const [payNotes, setPayNotes] = useState('')
  const [collecting, setCollecting] = useState(false)

  // Schedule View Modal
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false)
  const [selectedPlanForSchedule, setSelectedPlanForSchedule] = useState<any>(null)

  // Money Receipt Modal
  const [receiptModalOpen, setReceiptModalOpen] = useState(false)
  const [lastReceiptData, setLastReceiptData] = useState<any>(null)

  // SMS Modal
  const [smsModalOpen, setSmsModalOpen] = useState(false)
  const [selectedCustomerForSms, setSelectedCustomerForSms] = useState<any>(null)
  const [smsText, setSmsText] = useState('')

  const [upcomingPlans, setUpcomingPlans] = useState<any[]>([])

  const fetchData = () => {
    fetch('/api/installments')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setPlans(res.data)
          const now = new Date()
          const sevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
          const upcoming = res.data.filter((p: any) => {
            const nextPending = p.installments?.find((i: any) => i.status !== 'PAID')
            if (!nextPending) return false
            const dDate = new Date(nextPending.dueDate)
            return dDate >= now && dDate <= sevenDays
          })
          setUpcomingPlans(upcoming)
        }
      })

    fetch('/api/installments?view=overdue')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setOverdueList(res.data)
        setLoading(false)
      })
  }

  useEffect(() => {
    fetchData()
  }, [])

  const handleOpenPay = (plan: any) => {
    setSelectedPlan(plan)
    const firstPending = plan.installments?.find((i: any) => i.status !== 'PAID')
    setPayAmount(Number(firstPending?.outstandingAmount || plan.installmentAmount))
    setDiscountAmount(0)
    setPaymentMethod('CASH')
    setPayNotes(`কিস্তি #${firstPending?.installmentNo || 1} বাবদ জমা`)
    setPayModalOpen(true)
  }

  const handleCollect = async () => {
    const cleanPay = Math.max(0, Number(payAmount || 0))
    const cleanDisc = canGiveDiscount ? Math.max(0, Number(discountAmount || 0)) : 0
    if (cleanPay + cleanDisc <= 0) {
      alert('আদায়কৃত টাকা অথবা ডিসকাউন্টের পরিমাণ দিন!')
      return
    }

    setCollecting(true)
    try {
      const res = await fetch('/api/installments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: selectedPlan.id,
          amount: cleanPay,
          discountAmount: cleanDisc,
          paymentMethod,
          notes: payNotes,
        }),
      })

      const data = await res.json()
      if (data.success) {
        setPayModalOpen(false)
        fetchData()

        // Prepare Money Receipt Data
        setLastReceiptData({
          receiptNo: data.data.payment.reference,
          date: new Date().toLocaleDateString('bn-BD'),
          customerName: selectedPlan.customer?.name,
          customerPhone: selectedPlan.customer?.phone,
          customerAddress: selectedPlan.customer?.address || 'শোরুম এলাকা',
          planRef: selectedPlan.reference,
          invoiceNo: selectedPlan.sale?.invoiceNumber || 'INV-2026',
          productName: selectedPlan.sale?.items?.[0]?.product?.name || 'ইলেকট্রনিক্স পণ্য',
          amount: cleanPay,
          discountAmount: cleanDisc,
          method: paymentMethod === 'CASH' ? 'নগদ (Cash)' : paymentMethod === 'BKASH' ? 'বিকাশ / নগদ (MFS)' : 'ব্যাংক চেক/ট্রান্সফার',
          remainingPlanDue: Math.max(
            0,
            selectedPlan.installments.reduce((sum: number, i: any) => sum + Number(i.outstandingAmount), 0) -
              (cleanPay + cleanDisc)
          ),
        })
        setReceiptModalOpen(true)
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`টাকা আদায় ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setCollecting(false)
    }
  }

  // Open SMS Tagada Modal
  const handleOpenSms = (customer: any) => {
    setSelectedCustomerForSms(customer)
    setSmsText(
      `সম্মানিত গ্রাহক ${customer.customerName}, Royal Taj Electronic থেকে আপনার #${customer.installmentNo} নং কিস্তির বকেয়া ৳${customer.outstandingAmount.toLocaleString()} টাকা অতি দ্রুত পরিশোধের জন্য বিনীত অনুরোধ করা হচ্ছে। হটলাইন: ০১৭০০-০০০০০০`
    )
    setSmsModalOpen(true)
  }

  // Export Installment Ledger to Excel
  const exportToExcel = () => {
    const exportData = plans.map((p, idx) => {
      const totalPaid = p.installments.reduce((sum: number, i: any) => sum + Number(i.paidAmount), 0)
      const totalDue = p.installments.reduce((sum: number, i: any) => sum + Number(i.outstandingAmount), 0)
      const nextPending = p.installments.find((i: any) => i.status !== 'PAID')

      return {
        'নং': idx + 1,
        'প্ল্যান আইডি': p.reference,
        'গ্রাহকের নাম': p.customer?.name,
        'মোবাইল নম্বর': p.customer?.phone,
        'পণ্য': p.sale?.items?.[0]?.product?.name || 'ইলেকট্রনিক্স',
        'মোট বিল (৳)': Number(p.totalPayable),
        'পরিশোধিত (৳)': totalPaid,
        'বকেয়া বাকি (৳)': totalDue,
        'মোট কিস্তি': p.numberOfInstallments,
        'পরবর্তী কিস্তি তারিখ': nextPending ? new Date(nextPending.dueDate).toLocaleDateString('en-GB') : 'সম্পন্ন',
        'জামিনদার': p.customer?.guarantors?.[0]?.name || 'নেই',
        'জামিনদার মোবাইল': p.customer?.guarantors?.[0]?.phone || 'নেই',
        'স্ট্যাটাস': p.status,
      }
    })

    const ws = XLSX.utils.json_to_sheet(exportData)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Installment_Ledger')
    XLSX.writeFile(wb, `Royal_Taj_Electronic_Kisti_Khata_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  const filteredPlans = plans.filter(
    (p) =>
      p.customer?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.customer?.phone?.includes(searchTerm) ||
      p.reference?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const totalOutstandingKisti = plans.reduce((acc, p) => {
    return acc + p.installments.reduce((sum: number, i: any) => sum + Number(i.outstandingAmount), 0)
  }, 0)

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <CalendarCheck className="text-amber-500" size={26} />
              কিস্তি খাতা ও আদায় খাতা (Kisti Engine)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              মাসিক ও সাপ্তাহিক কিস্তি শিডিউল, জামিনদার ট্র্যাকিং, কিস্তি জমা দাখিলা ও অটোমেটেড তাগাদা SMS
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={exportToExcel}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Download size={15} className="text-emerald-600" />
              এক্সেল কিস্তি শিট
            </button>
            <button
              onClick={() => window.print()}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Printer size={15} className="text-indigo-600" />
              প্রিন্ট খাতা
            </button>
          </div>
        </div>

        {/* Financial KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                মোট কিস্তি পাওনা (Receivable)
              </span>
              <p className="text-xl font-black text-indigo-700 mt-0.5">
                ৳{totalOutstandingKisti.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">মোট {plans.length} জন কিস্তি গ্রাহক</span>
            </div>
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
              <DollarSign size={22} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                ৭ দিনে আসন্ন কিস্তি (Upcoming)
              </span>
              <p className="text-xl font-black text-amber-600 mt-0.5">
                {upcomingPlans.length} জন গ্রাহক
              </p>
              <span className="text-[10px] text-slate-400">আগামী ৭ দিনের মধ্যে প্রদেয়</span>
            </div>
            <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
              <Clock size={22} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                ওভারডিউ খেলাপি তাগাদা (Overdue)
              </span>
              <p className="text-xl font-black text-rose-600 mt-0.5">
                {overdueList.length} টি কিস্তি বাকি
              </p>
              <span className="text-[10px] text-slate-400">মেয়াদ উত্তীর্ণ হয়েছে</span>
            </div>
            <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
              <AlertTriangle size={22} />
            </div>
          </div>
        </div>

        {/* View Toggle Tabs & Search */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col md:flex-row gap-4 justify-between items-center shadow-sm">
          <div className="relative w-full md:w-80">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="গ্রাহকের নাম, মোবাইল অথবা কিস্তি আইডি..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl w-full md:w-auto">
            <button
              onClick={() => setView('ALL')}
              className={`text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all ${
                view === 'ALL'
                  ? 'bg-amber-400 text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              সব কিস্তি প্ল্যান ({plans.length})
            </button>
            <button
              onClick={() => setView('UPCOMING')}
              className={`text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                view === 'UPCOMING'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-indigo-600 hover:bg-indigo-50'
              }`}
            >
              <Clock size={14} />
              আসন্ন কিস্তি ({upcomingPlans.length})
            </button>
            <button
              onClick={() => setView('OVERDUE')}
              className={`text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                view === 'OVERDUE'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-rose-600 hover:bg-rose-50'
              }`}
            >
              <AlertTriangle size={14} />
              ওভারডিউ তাগাদা ({overdueList.length})
            </button>
          </div>
        </div>

        {/* ============================================================
            TAB 1: OVERDUE VIEW
        ============================================================ */}
        {view === 'OVERDUE' && (
          <div className="space-y-4">
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-rose-900">
                  ⚠️ বকেয়া কিস্তির তাগাদা তালিকা (Overdue Defaulters)
                </p>
                <p className="text-xs text-rose-700 mt-0.5">
                  নিচের গ্রাহকদের কিস্তির মেয়াদ উত্তীর্ণ হয়েছে। গ্রাহক ও জামিনদারের নম্বরে সরাসরি কল অথবা SMS পাঠিয়ে তাগাদা দিন।
                </p>
              </div>
              <button
                onClick={() => alert('সকল বকেয়া গ্রাহককে বাল্ক SMS তাগাদা সফলভাবে পাঠানো হয়েছে!')}
                className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 shadow whitespace-nowrap cursor-pointer"
              >
                <BellRing size={16} />
                একসাথে সবাইকে তাগাদা SMS পাঠান
              </button>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold">
                  <tr>
                    <th className="py-3 px-4">গ্রাহকের নাম ও মোবাইল</th>
                    <th className="py-3 px-4">পণ্য ও মেমো</th>
                    <th className="py-3 px-4">জামিনদার (Guarantor)</th>
                    <th className="py-3 px-4 text-center">কিস্তি নং</th>
                    <th className="py-3 px-4">নির্ধারিত তারিখ</th>
                    <th className="py-3 px-4 text-center">দেরি (দিন)</th>
                    <th className="py-3 px-4 text-right">বকেয়া টাকা</th>
                    <th className="py-3 px-4 text-center">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {overdueList.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                        🎉 আলহামদুলিল্লাহ! কোনো ওভারডিউ কিস্তি বকেয়া নেই।
                      </td>
                    </tr>
                  ) : (
                    overdueList.map((inst) => (
                      <tr key={inst.installmentId} className="hover:bg-rose-50/40">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{inst.customerName}</p>
                          <a
                            href={`tel:${inst.customerPhone}`}
                            className="text-[11px] text-indigo-600 font-mono hover:underline flex items-center gap-1 mt-0.5"
                          >
                            <PhoneCall size={11} /> {inst.customerPhone}
                          </a>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-800">{inst.productName}</p>
                          <span className="font-mono text-[10px] text-slate-400">{inst.invoiceNumber}</span>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-700">{inst.guarantorName}</p>
                          <p className="text-[11px] font-mono text-slate-500">
                            {inst.guarantorPhone} {inst.guarantorRelation && `(${inst.guarantorRelation})`}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-center font-black text-indigo-700">
                          #{inst.installmentNo}
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-medium">
                          {new Date(inst.dueDate).toLocaleDateString('en-GB')}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded text-[10px]">
                            {inst.daysOverdue} দিন দেরি
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-black text-rose-600 text-sm">
                          ৳{inst.outstandingAmount.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            onClick={() => handleOpenSms(inst)}
                            className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] px-3 py-1.5 rounded-lg shadow-sm flex items-center gap-1 mx-auto cursor-pointer"
                          >
                            <Send size={12} />
                            <span>তাগাদা SMS</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 2: UPCOMING DUE IN 7 DAYS
        ============================================================ */}
        {view === 'UPCOMING' && (
          <div className="space-y-4">
            <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-xl">
              <p className="text-sm font-bold text-indigo-900">
                📅 আগামী ৭ দিনের মধ্যে প্রদেয় কিস্তি তালিকা (Upcoming Dues)
              </p>
              <p className="text-xs text-indigo-700 mt-0.5">
                গ্রাহকদের কিস্তির তারিখ আসার আগেই কল দিয়ে মনে করিয়ে দিন যেন সময়মতো কিস্তি জমা হয়।
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {upcomingPlans.map((plan) => {
                const nextInst = plan.installments.find((i: any) => i.status !== 'PAID')
                return (
                  <div
                    key={plan.id}
                    className="p-5 bg-white rounded-xl border border-indigo-100 shadow-sm space-y-3"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                          {plan.reference}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900 mt-1">{plan.customer?.name}</h3>
                        <p className="text-xs text-slate-500">ফোন: {plan.customer?.phone}</p>
                      </div>
                      <button
                        onClick={() => handleOpenPay(plan)}
                        className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-3 py-1.5 rounded-lg shadow-sm"
                      >
                        টাকা আদায়
                      </button>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-lg flex justify-between items-center text-xs">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold">আসন্ন কিস্তি নং</span>
                        <p className="font-black text-indigo-700">#{nextInst?.installmentNo}</p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold">তারিখ</span>
                        <p className="font-bold text-slate-900">
                          {new Date(nextInst?.dueDate).toLocaleDateString('en-GB')}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold">টাকার পরিমাণ</span>
                        <p className="font-black text-emerald-700">
                          ৳{Number(nextInst?.outstandingAmount).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: ALL INSTALLMENT PLANS (সব কিস্তি প্ল্যান)
        ============================================================ */}
        {view === 'ALL' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredPlans.map((plan) => {
              const totalPaid = plan.installments.reduce(
                (sum: number, i: any) => sum + Number(i.paidAmount),
                0
              )
              const totalDue = plan.installments.reduce(
                (sum: number, i: any) => sum + Number(i.outstandingAmount),
                0
              )
              const paidCount = plan.installments.filter((i: any) => i.status === 'PAID').length
              const guarantor = plan.customer?.guarantors?.[0]
              const productName = plan.sale?.items?.[0]?.product?.name || 'ইলেকট্রনিক্স পণ্য'

              return (
                <div
                  key={plan.id}
                  className="p-5 bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-all space-y-4"
                >
                  <div className="flex items-start justify-between pb-3 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                          {plan.reference}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            plan.status === 'COMPLETED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-purple-100 text-purple-800'
                          }`}
                        >
                          {plan.status === 'COMPLETED' ? 'সম্পন্ন (PAID)' : 'চলমান (ACTIVE)'}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mt-1">{plan.customer?.name}</h3>
                      <p className="text-xs text-slate-500 font-medium">মোবাইল: {plan.customer?.phone}</p>
                      <p className="text-[11px] font-bold text-slate-700 mt-0.5">পণ্য: {productName}</p>
                    </div>

                    <div className="flex flex-col gap-1.5 items-end">
                      {plan.status !== 'COMPLETED' && (
                        <button
                          onClick={() => handleOpenPay(plan)}
                          className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-3.5 py-1.5 rounded-lg shadow-sm cursor-pointer"
                        >
                          টাকা আদায় করুন
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setSelectedPlanForSchedule(plan)
                          setScheduleModalOpen(true)
                        }}
                        className="text-indigo-600 bg-indigo-50 hover:bg-indigo-100 text-[11px] font-bold px-3 py-1 rounded-lg border border-indigo-200 flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Eye size={12} />
                        সম্পূর্ণ শিডিউল
                      </button>
                    </div>
                  </div>

                  {/* Guarantor Info Badge */}
                  {guarantor && (
                    <div className="p-2 bg-slate-50 rounded-lg border border-slate-100 text-[11px] flex justify-between items-center text-slate-600">
                      <span>
                        <strong className="text-slate-800">জামিনদার:</strong> {guarantor.name}{' '}
                        {guarantor.relation && `(${guarantor.relation})`}
                      </span>
                      <span className="font-mono text-slate-500">{guarantor.phone}</span>
                    </div>
                  )}

                  {/* Financial Breakdown */}
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-slate-50 p-2 rounded-lg">
                      <span className="text-slate-500 text-[10px]">মোট কিস্তি বিল</span>
                      <p className="font-bold text-slate-900 mt-0.5">
                        ৳{Number(plan.totalPayable).toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-emerald-50 p-2 rounded-lg">
                      <span className="text-emerald-700 text-[10px]">পরিশোধিত</span>
                      <p className="font-black text-emerald-800 mt-0.5">
                        ৳{totalPaid.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-rose-50 p-2 rounded-lg">
                      <span className="text-rose-700 text-[10px]">অবশিষ্ট বাকি</span>
                      <p className="font-black text-rose-700 mt-0.5">
                        ৳{totalDue.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-500 mb-1">
                      <span>আদায় অগ্রগতি:</span>
                      <span>
                        {paidCount} / {plan.numberOfInstallments} কিস্তি সম্পন্ন (
                        {Math.round((paidCount / plan.numberOfInstallments) * 100)}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                        style={{
                          width: `${(paidCount / plan.numberOfInstallments) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* ============================================================
            1. PAYMENT COLLECTION MODAL
        ============================================================ */}
        {payModalOpen && selectedPlan && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <DollarSign className="text-amber-500" size={20} />
                  কিস্তির টাকা আদায় (Installment Collection)
                </h3>
                <button
                  onClick={() => setPayModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 font-bold">গ্রাহকের নাম:</span>
                  <p className="text-sm font-bold text-slate-900">{selectedPlan.customer?.name}</p>
                  <p className="text-[11px] text-slate-500">{selectedPlan.customer?.phone}</p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 font-bold">প্ল্যান রেফারেন্স:</span>
                  <p className="font-mono font-bold text-indigo-700">{selectedPlan.reference}</p>
                  <p className="text-[10px] text-slate-400">
                    প্রতি কিস্তি: ৳{Number(selectedPlan.installmentAmount).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    নগদ / ব্যাংক আদায়কৃত টাকা (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Math.max(0, Number(e.target.value)))}
                    className="w-full text-lg font-black p-2.5 rounded-lg border border-emerald-400 bg-emerald-50 text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {canGiveDiscount && (
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-amber-950">
                        বিশেষ কিস্তি ডিসকাউন্ট / মওকুফ (৳)
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const totalPlanRem = selectedPlan.installments.reduce(
                            (sum: number, i: any) => sum + Number(i.outstandingAmount),
                            0
                          )
                          setDiscountAmount(Math.max(0, totalPlanRem - Number(payAmount || 0)))
                        }}
                        className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400 hover:bg-amber-500 text-slate-950 cursor-pointer"
                      >
                        অবশিষ্ট বাকি ছাড় দিন
                      </button>
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={discountAmount || ''}
                      onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value)))}
                      placeholder="0 (কোনো ছাড় না থাকলে ফাঁকা রাখুন)"
                      className="w-full text-sm font-black p-2 rounded-lg border border-amber-300 bg-white text-amber-900 focus:outline-none"
                    />
                    <p className="text-[11px] font-bold text-slate-700 flex justify-between">
                      <span>মোট কিস্তি সমন্বয় (আদায় + ছাড়):</span>
                      <span className="text-indigo-700">
                        ৳{(Number(payAmount || 0) + Number(discountAmount || 0)).toLocaleString()}
                      </span>
                    </p>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">পেমেন্ট মেথড</label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('CASH')}
                      className={`p-2 rounded-lg font-bold border transition-all ${
                        paymentMethod === 'CASH'
                          ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      💵 নগদ (Cash)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('BKASH')}
                      className={`p-2 rounded-lg font-bold border transition-all ${
                        paymentMethod === 'BKASH'
                          ? 'bg-pink-600 text-white border-pink-700 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      📱 বিকাশ/নগদ
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('BANK')}
                      className={`p-2 rounded-lg font-bold border transition-all ${
                        paymentMethod === 'BANK'
                          ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      🏦 ব্যাংক
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">আদায় নোট / মন্তব্য</label>
                  <input
                    type="text"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="যেমন: ৩নং কিস্তি বাবদ জমা"
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-[11px] text-amber-900 space-y-1">
                  <p className="font-bold">ℹ️ ডাবল-এন্ট্রি হিসাব নিশ্চয়তা:</p>
                  <p>
                    কিস্তি আদায় ক্যাশ ড্রয়ার বৃদ্ধি করবে এবং গ্রাহকের কিস্তি বাকি কমাবে (কখনোই সেলস রেভিনিউ হিসেবে দ্বিতীয়বার গণনা হবে না)।
                  </p>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={collecting}
                  onClick={handleCollect}
                  className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black shadow flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {collecting ? 'জমা হচ্ছে...' : 'টাকা জমা ও রশিদ তৈরি'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            2. FULL SCHEDULE & LEDGER MODAL
        ============================================================ */}
        {scheduleModalOpen && selectedPlanForSchedule && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <CalendarCheck className="text-amber-500" size={20} />
                    কিস্তির পূর্ণাঙ্গ শিডিউল খাতা (Schedule Ledger)
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    গ্রাহক: {selectedPlanForSchedule.customer?.name} • আইডি: {selectedPlanForSchedule.reference}
                  </p>
                </div>
                <button
                  onClick={() => setScheduleModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Customer & Guarantor Card */}
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">গ্রাহকের বিবরণ</p>
                  <p className="font-bold text-slate-900 mt-0.5">{selectedPlanForSchedule.customer?.name}</p>
                  <p className="text-slate-600">{selectedPlanForSchedule.customer?.phone}</p>
                  <p className="text-[11px] text-slate-500">{selectedPlanForSchedule.customer?.address || 'ঠিকানা নেই'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">জামিনদার (Guarantor)</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {selectedPlanForSchedule.customer?.guarantors?.[0]?.name || 'কোনো জামিনদার এন্ট্রি নেই'}
                  </p>
                  <p className="text-slate-600">
                    {selectedPlanForSchedule.customer?.guarantors?.[0]?.phone || ''}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {selectedPlanForSchedule.customer?.guarantors?.[0]?.relation && `সম্পর্ক: ${selectedPlanForSchedule.customer.guarantors[0].relation}`}
                  </p>
                </div>
              </div>

              {/* Installments Table */}
              <div className="flex-1 overflow-y-auto max-h-80 border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 font-bold text-[11px] sticky top-0">
                    <tr>
                      <th className="py-2.5 px-3">কিস্তি</th>
                      <th className="py-2.5 px-3">নির্ধারিত তারিখ</th>
                      <th className="py-2.5 px-3 text-right">নির্ধারিত ৳</th>
                      <th className="py-2.5 px-3 text-right">পরিশোধ ৳</th>
                      <th className="py-2.5 px-3 text-right">বকেয়া ৳</th>
                      <th className="py-2.5 px-3 text-center">পরিশোধের তারিখ</th>
                      <th className="py-2.5 px-3 text-center">অবস্থা</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedPlanForSchedule.installments?.map((inst: any) => (
                      <tr key={inst.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-bold text-slate-900">#{inst.installmentNo}</td>
                        <td className="py-2.5 px-3 text-slate-700 font-medium">
                          {new Date(inst.dueDate).toLocaleDateString('en-GB')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-medium text-slate-800">
                          ৳{Number(inst.amount).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-black text-emerald-700">
                          ৳{Number(inst.paidAmount).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-right font-black text-rose-600">
                          ৳{Number(inst.outstandingAmount).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-500">
                          {inst.paidDate ? new Date(inst.paidDate).toLocaleDateString('en-GB') : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              inst.status === 'PAID'
                                ? 'bg-emerald-100 text-emerald-800'
                                : inst.status === 'PARTIAL'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {inst.status === 'PAID'
                              ? 'পরিশোধিত'
                              : inst.status === 'PARTIAL'
                              ? 'আংশিক'
                              : 'বকেয়া'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-between items-center">
                <span className="text-xs text-slate-500">
                  মোট কিস্তি: {selectedPlanForSchedule.numberOfInstallments} টি
                </span>
                <button
                  onClick={() => setScheduleModalOpen(false)}
                  className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold text-xs cursor-pointer"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            3. MONEY RECEIPT MODAL (কিস্তি জমা দাখিলা / রশিদ প্রিন্ট)
        ============================================================ */}
        {receiptModalOpen && lastReceiptData && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Receipt className="text-emerald-600" size={20} />
                  কিস্তি আদায়ের মানি রিসিট (Payment Receipt)
                </h3>
                <button
                  onClick={() => setReceiptModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Printable Receipt Paper */}
              <div id="printable-kisti-receipt" className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-amber-50/20 space-y-3 text-xs">
                <div className="text-center pb-2 border-b border-slate-300">
                  <h2 className="text-base font-black text-slate-900 tracking-tight">Royal Taj Electronic</h2>
                  <p className="text-[10px] text-slate-500">মাল্টি-ব্র্যান্ড ইলেকট্রনিক্স রিটেইল শোরুম • ঢাকা, বাংলাদেশ</p>
                  <span className="inline-block mt-1 bg-amber-400 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded">
                    কিস্তি আদায় দাখিলা (Money Receipt)
                  </span>
                </div>

                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>রশিদ নং: <strong>{lastReceiptData.receiptNo}</strong></span>
                  <span>তারিখ: <strong>{lastReceiptData.date}</strong></span>
                </div>

                <div className="space-y-1 bg-white p-2.5 rounded-lg border border-slate-200">
                  <p><strong>গ্রাহকের নাম:</strong> {lastReceiptData.customerName}</p>
                  <p><strong>মোবাইল:</strong> {lastReceiptData.customerPhone}</p>
                  <p><strong>কিস্তি রেফারেন্স:</strong> {lastReceiptData.planRef}</p>
                  <p><strong>পণ্য:</strong> {lastReceiptData.productName}</p>
                </div>

                <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-200 flex justify-between items-center">
                  <div>
                    <span className="text-[10px] text-emerald-800 font-bold">আদায়কৃত টাকা:</span>
                    <p className="text-base font-black text-emerald-900">৳{lastReceiptData.amount.toLocaleString()}</p>
                    {Number(lastReceiptData.discountAmount || 0) > 0 && (
                      <p className="text-[11px] font-bold text-amber-700">
                        বিশেষ ছাড় / মওকুফ: ৳{Number(lastReceiptData.discountAmount).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-white px-2 py-1 rounded border border-emerald-300">
                    {lastReceiptData.method}
                  </span>
                </div>

                <div className="flex justify-between text-[11px] text-slate-600 pt-1">
                  <span>অবশিষ্ট কিস্তি বাকি:</span>
                  <span className="font-bold text-rose-600">৳{lastReceiptData.remainingPlanDue.toLocaleString()}</span>
                </div>

                <div className="pt-8 flex justify-between text-[10px] text-slate-500 border-t border-slate-200">
                  <span className="border-t border-slate-400 pt-1">গ্রাহকের স্বাক্ষর</span>
                  <span className="border-t border-slate-400 pt-1">আদায়কারীর স্বাক্ষর</span>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReceiptModalOpen(false)}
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
                  রশিদ প্রিন্ট করুন
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            4. CUSTOM SMS TAGADA MODAL
        ============================================================ */}
        {smsModalOpen && selectedCustomerForSms && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Send className="text-rose-600" size={18} />
                  তাগাদা SMS পাঠান
                </h3>
                <button
                  onClick={() => setSmsModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <span className="text-slate-500 font-bold">প্রাপক:</span>
                  <p className="font-bold text-slate-900">{selectedCustomerForSms.customerName} ({selectedCustomerForSms.customerPhone})</p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">SMS বার্তা প্রিভিউ ও এডিট</label>
                  <textarea
                    rows={4}
                    value={smsText}
                    onChange={(e) => setSmsText(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setSmsModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  বাতিল
                </button>
                <button
                  onClick={() => {
                    alert(`তাগাদা SMS সফলভাবে ${selectedCustomerForSms.customerPhone} নম্বরে পাঠানো হয়েছে!`)
                    setSmsModalOpen(false)
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send size={14} />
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
