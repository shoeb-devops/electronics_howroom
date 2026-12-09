'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell, { useAuthPermissions } from '@/components/layout/DashboardShell'
import {
  RotateCcw,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Printer,
  ShieldCheck,
  Building2,
  Receipt,
  FileText,
  Save,
  X,
  Lock,
  AlertTriangle,
} from 'lucide-react'

export default function ReturnsPage() {
  const { isAdmin, canCreate } = useAuthPermissions()
  const [tab, setTab] = useState<'SALES' | 'PURCHASES' | 'POLICY'>('SALES')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const [policy, setPolicy] = useState({
    returnPolicyEnabled: true,
    returnWindowDays: 7,
    returnRestockingFeePercent: 0,
    returnConditionText: '',
    showroomName: 'Sultan Showroom Manager',
    showroomAddress: 'Dhaka, Bangladesh',
    showroomPhone: '01700-000000',
  })

  const [saleReturns, setSaleReturns] = useState<any[]>([])
  const [purchaseReturns, setPurchaseReturns] = useState<any[]>([])
  const [eligibleSales, setEligibleSales] = useState<any[]>([])
  const [eligiblePurchases, setEligiblePurchases] = useState<any[]>([])

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED' | 'REJECTED'>('ALL')

  // Sale Return Modal State
  const [saleModalOpen, setSaleModalOpen] = useState(false)
  const [selectedSaleId, setSelectedSaleId] = useState('')
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({})
  const [refundMethod, setRefundMethod] = useState<'ADJUSTMENT' | 'CASH' | 'CREDIT_NOTE'>('ADJUSTMENT')
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK' | 'BKASH' | 'NAGAD'>('CASH')
  const [returnReason, setReturnReason] = useState('')
  const [completeImmediately, setCompleteImmediately] = useState(true)
  const [overrideWindow, setOverrideWindow] = useState(false)

  // Purchase Return Modal State
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false)
  const [selectedPurchaseId, setSelectedPurchaseId] = useState('')
  const [purchaseReturnQtys, setPurchaseReturnQtys] = useState<Record<string, number>>({})
  const [purchaseReturnReason, setPurchaseReturnReason] = useState('')

  // Print Credit Note Voucher
  const [voucherModalOpen, setVoucherModalOpen] = useState(false)
  const [selectedVoucher, setSelectedVoucher] = useState<any>(null)

  // Policy Editor Form
  const [policyForm, setPolicyForm] = useState({
    returnPolicyEnabled: true,
    returnWindowDays: 7,
    returnRestockingFeePercent: 0,
    returnConditionText: '',
  })

  const loadData = () => {
    setLoading(true)
    fetch('/api/returns')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          const p = res.data.policy
          setPolicy(p)
          setPolicyForm({
            returnPolicyEnabled: p.returnPolicyEnabled,
            returnWindowDays: p.returnWindowDays,
            returnRestockingFeePercent: p.returnRestockingFeePercent,
            returnConditionText: p.returnConditionText,
          })
          setSaleReturns(res.data.saleReturns || [])
          setPurchaseReturns(res.data.purchaseReturns || [])
          setEligibleSales(res.data.eligibleSales || [])
          setEligiblePurchases(res.data.eligiblePurchases || [])
        }
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadData()
  }, [])

  const selectedSale = eligibleSales.find((s) => s.id === selectedSaleId)
  const selectedPurchase = eligiblePurchases.find((p) => p.id === selectedPurchaseId)

  const openNewSaleReturn = () => {
    const first = eligibleSales[0]
    setSelectedSaleId(first?.id || '')
    const initQtys: Record<string, number> = {}
    if (first?.items?.[0]) {
      initQtys[first.items[0].productId] = 1
    }
    setReturnQuantities(initQtys)
    setRefundMethod(first?.dueAmount > 0 ? 'ADJUSTMENT' : 'CASH')
    setPaymentMethod('CASH')
    setReturnReason('পণ্যে ত্রুটি / মডেল পরিবর্তন')
    setCompleteImmediately(isAdmin)
    setOverrideWindow(false)
    setSaleModalOpen(true)
  }

  const handleSelectSaleChange = (saleId: string) => {
    setSelectedSaleId(saleId)
    const found = eligibleSales.find((s) => s.id === saleId)
    const initQtys: Record<string, number> = {}
    if (found?.items?.[0]) {
      initQtys[found.items[0].productId] = 1
    }
    setReturnQuantities(initQtys)
    setRefundMethod(found?.dueAmount > 0 ? 'ADJUSTMENT' : 'CASH')
    setOverrideWindow(false)
  }

  const calculatedGross = (selectedSale?.items || []).reduce((sum: number, item: any) => {
    const qty = Number(returnQuantities[item.productId] || 0)
    return sum + qty * Number(item.unitPrice)
  }, 0)
  const calculatedFee = Math.round((calculatedGross * Number(policy.returnRestockingFeePercent || 0)) / 100)
  const calculatedNet = Math.max(0, calculatedGross - calculatedFee)

  const handleSubmitSaleReturn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedSale) return

    const items = selectedSale.items
      .map((item: any) => ({
        productId: item.productId,
        quantity: Number(returnQuantities[item.productId] || 0),
        serialNumbers: item.serials || [],
      }))
      .filter((i: any) => i.quantity > 0)

    if (items.length === 0) {
      alert('অন্তত একটি পণ্যের রিটার্ন পরিমাণ (১ বা তার বেশি) দিন')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SUBMIT_SALE_RETURN',
          saleId: selectedSale.id,
          items,
          refundMethod,
          paymentMethod,
          reason: returnReason,
          completeImmediately: isAdmin && completeImmediately,
          overridePolicyWindow: isAdmin && overrideWindow,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert(
          isAdmin && completeImmediately
            ? 'বিক্রয় রিটার্ন সফলভাবে সম্পন্ন হয়েছে — স্টক ও হিসাব আপডেট হয়েছে!'
            : 'রিটার্ন অনুরোধ তৈরি হয়েছে! অ্যাডমিনের অনুমোদনের পর স্টক ও হিসাব আপডেট হবে।'
        )
        setSaleModalOpen(false)
        loadData()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleApproveReturn = async (ret: any) => {
    if (!confirm(`রিটার্ন ${ret.reference} অনুমোদন ও প্রসেস করতে চান? এতে স্টক ফেরত যাবে এবং হিসাব সমন্বয় হবে।`)) {
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'APPROVE_SALE_RETURN',
          returnId: ret.id,
          overridePolicyWindow: true,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('রিটার্ন অনুমোদিত ও সম্পন্ন হয়েছে!')
        loadData()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleRejectReturn = async (ret: any) => {
    const reason = prompt(`রিটার্ন ${ret.reference} বাতিলের কারণ লিখুন:`, 'নীতিমালা বহির্ভূত / ক্ষতিগ্রস্ত পণ্য')
    if (reason === null) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'REJECT_SALE_RETURN',
          returnId: ret.id,
          reason,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('রিটার্ন অনুরোধটি বাতিল করা হয়েছে।')
        loadData()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const openNewPurchaseReturn = () => {
    const first = eligiblePurchases[0]
    setSelectedPurchaseId(first?.id || '')
    const initQtys: Record<string, number> = {}
    if (first?.items?.[0]) {
      initQtys[first.items[0].productId] = 1
    }
    setPurchaseReturnQtys(initQtys)
    setPurchaseReturnReason('ত্রুটিপূর্ণ লট সাপ্লায়ারকে ফেরত')
    setPurchaseModalOpen(true)
  }

  const handleSubmitPurchaseReturn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPurchase) return

    const items = selectedPurchase.items
      .map((item: any) => ({
        productId: item.productId,
        quantity: Number(purchaseReturnQtys[item.productId] || 0),
      }))
      .filter((i: any) => i.quantity > 0)

    if (items.length === 0) {
      alert('অন্তত একটি পণ্যের পরিমাণ দিন')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PROCESS_PURCHASE_RETURN',
          purchaseId: selectedPurchase.id,
          items,
          reason: purchaseReturnReason,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('সাপ্লায়ার ক্রয় রিটার্ন সফলভাবে সম্পন্ন হয়েছে!')
        setPurchaseModalOpen(false)
        loadData()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await fetch('/api/returns', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_POLICY',
          ...policyForm,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('শোরুমের রিটার্ন নীতিমালা সফলভাবে আপডেট হয়েছে!')
        loadData()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const filteredSaleReturns = saleReturns.filter((r) => {
    const q = searchTerm.trim().toLowerCase()
    const matchSearch =
      !q ||
      r.reference?.toLowerCase().includes(q) ||
      r.invoiceNumber?.toLowerCase().includes(q) ||
      r.customerName?.toLowerCase().includes(q)
    const matchStatus = statusFilter === 'ALL' || r.status === statusFilter
    return matchSearch && matchStatus
  })

  const completedSaleReturns = saleReturns.filter((r) => r.status === 'COMPLETED')
  const pendingCount = saleReturns.filter((r) => r.status === 'PENDING').length
  const totalRefundedAmount = completedSaleReturns.reduce((s, r) => s + Number(r.totalAmount || 0), 0)
  const totalPurchaseReturnAmount = purchaseReturns.reduce((s, r) => s + Number(r.totalAmount || 0), 0)

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <RotateCcw className="text-indigo-600" size={26} />
              রিটার্ন ও এক্সচেঞ্জ ম্যানেজমেন্ট (Returns &amp; Policy)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              বিক্রয় রিটার্ন, ক্রেডিট নোট, সাপ্লায়ার ক্রয় ফেরত এবং শোরুম রিটার্ন নীতিমালা নিয়ন্ত্রণ
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canCreate && (
              <button
                onClick={openNewSaleReturn}
                disabled={!policy.returnPolicyEnabled || eligibleSales.length === 0}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus size={15} />
                {isAdmin ? 'নতুন বিক্রয় রিটার্ন' : 'রিটার্ন অনুরোধ পাঠান'}
              </button>
            )}
            {isAdmin && (
              <button
                onClick={openNewPurchaseReturn}
                disabled={eligiblePurchases.length === 0}
                className="bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 border border-slate-300 text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Building2 size={15} className="text-indigo-600" />
                সাপ্লায়ার রিটার্ন
              </button>
            )}
          </div>
        </div>

        {/* Live Return Policy Summary Banner */}
        <div className="bg-gradient-to-r from-indigo-50/80 via-blue-50/60 to-white border border-indigo-200/80 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-3">
            <ShieldCheck size={20} className="text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-black text-slate-900">সক্রিয় শোরুম রিটার্ন পলিসি:</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    policy.returnPolicyEnabled
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {policy.returnPolicyEnabled ? '✓ চালু আছে' : '✕ বন্ধ আছে'}
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-700">
                  সময়সীমা: {policy.returnWindowDays > 0 ? `${policy.returnWindowDays} দিন` : 'সীমাহীন'}
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                  রিস্টকিং চার্জ: {policy.returnRestockingFeePercent}%
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-1">{policy.returnConditionText}</p>
            </div>
          </div>
          <button
            onClick={() => setTab('POLICY')}
            className="text-xs font-bold text-indigo-700 hover:underline shrink-0 cursor-pointer"
          >
            নীতিমালা দেখুন / কনফিগার →
          </button>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
            <p className="text-slate-500 font-bold">সম্পন্ন বিক্রয় রিটার্ন</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{completedSaleReturns.length} টি</p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
            <p className="text-slate-500 font-bold">মোট রিফান্ড / সমন্বয়</p>
            <p className="text-2xl font-black text-rose-600 mt-1">
              ৳{totalRefundedAmount.toLocaleString()}
            </p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
            <p className="text-slate-500 font-bold">অপেক্ষমাণ অনুমোদন (Pending)</p>
            <p className="text-2xl font-black text-amber-600 mt-1">{pendingCount} টি</p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
            <p className="text-slate-500 font-bold">সাপ্লায়ার ক্রয় রিটার্ন</p>
            <p className="text-2xl font-black text-indigo-700 mt-1">
              ৳{totalPurchaseReturnAmount.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-xl border border-slate-200 shadow-xs">
          {[
            { id: 'SALES', label: 'বিক্রয় রিটার্ন (Sales Returns)', icon: Receipt },
            { id: 'PURCHASES', label: 'সাপ্লায়ার রিটার্ন (Purchase Returns)', icon: Building2 },
            { id: 'POLICY', label: 'রিটার্ন নীতিমালা (Return Policy)', icon: FileText },
          ].map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as any)}
                className={`text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                  tab === item.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon size={15} />
                {item.label}
              </button>
            )
          })}
        </div>

        {/* ============================================================
            TAB 1: SALES RETURNS
        ============================================================ */}
        {tab === 'SALES' && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <div className="flex flex-col sm:flex-row gap-3 text-xs">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="রিটার্ন নং, মেমো নং বা কাস্টমারের নাম দিয়ে খুঁজুন..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-2 rounded-lg border border-slate-200 font-bold bg-white text-slate-700"
              >
                <option value="ALL">সকল স্ট্যাটাস</option>
                <option value="PENDING">অপেক্ষমাণ (PENDING)</option>
                <option value="COMPLETED">সম্পন্ন (COMPLETED)</option>
                <option value="REJECTED">বাতিল (REJECTED)</option>
              </select>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold">
                  <tr>
                    <th className="py-3 px-4">রিটার্ন ও মেমো নং</th>
                    <th className="py-3 px-4">গ্রাহক</th>
                    <th className="py-3 px-4">ফেরত পণ্য ও সিরিয়াল</th>
                    <th className="py-3 px-4 text-right">মোট / নেট রিফান্ড</th>
                    <th className="py-3 px-4 text-center">পদ্ধতি ও স্ট্যাটাস</th>
                    <th className="py-3 px-4 text-center">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                        লোড হচ্ছে...
                      </td>
                    </tr>
                  ) : filteredSaleReturns.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400 font-bold">
                        এখনো কোনো বিক্রয় রিটার্ন রেকর্ড নেই
                      </td>
                    </tr>
                  ) : (
                    filteredSaleReturns.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50 align-top">
                        <td className="py-3 px-4">
                          <p className="font-mono font-bold text-indigo-700">{r.reference}</p>
                          <p className="text-[11px] text-slate-600 font-mono">মেমো: {r.invoiceNumber}</p>
                          <p className="text-[10px] text-slate-400">
                            {new Date(r.returnDate).toLocaleDateString('en-GB')}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{r.customerName}</p>
                          {r.customerPhone && (
                            <p className="text-[11px] text-slate-500">{r.customerPhone}</p>
                          )}
                          {r.reason && (
                            <p className="text-[11px] text-slate-600 mt-1">কারণ: {r.reason}</p>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {r.items?.map((item: any) => (
                            <div key={item.id} className="mb-1">
                              <span className="font-bold text-slate-800">
                                {item.productName} ({item.quantity} টি)
                              </span>
                              {item.serialNumbers && (
                                <p className="text-[10px] font-mono text-slate-500">
                                  S/N: {item.serialNumbers}
                                </p>
                              )}
                            </div>
                          ))}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <p className="font-black text-slate-900">৳{Number(r.totalAmount).toLocaleString()}</p>
                          {r.restockingFee > 0 && (
                            <p className="text-[10px] text-rose-600 font-semibold">
                              চার্জ বাদ: ৳{r.restockingFee.toLocaleString()}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center space-y-1">
                          <div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {r.refundMethod === 'CASH'
                                ? 'নগদ ফেরত'
                                : r.refundMethod === 'CREDIT_NOTE'
                                ? 'ক্রেডিট নোট'
                                : 'বাকি সমন্বয়'}
                            </span>
                          </div>
                          <div>
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                r.status === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : r.status === 'REJECTED'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {r.status === 'COMPLETED' && <CheckCircle2 size={10} />}
                              {r.status === 'PENDING' && <Clock size={10} />}
                              {r.status === 'REJECTED' && <XCircle size={10} />}
                              {r.status}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            <button
                              title="ক্রেডিট নোট / ভাউচার প্রিন্ট"
                              onClick={() => {
                                setSelectedVoucher(r)
                                setVoucherModalOpen(true)
                              }}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                            >
                              <Printer size={13} />
                            </button>
                            {r.status === 'PENDING' && isAdmin && (
                              <>
                                <button
                                  onClick={() => handleApproveReturn(r)}
                                  disabled={submitting}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                                >
                                  অনুমোদন
                                </button>
                                <button
                                  onClick={() => handleRejectReturn(r)}
                                  disabled={submitting}
                                  className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
                                >
                                  বাতিল
                                </button>
                              </>
                            )}
                            {r.status === 'PENDING' && !isAdmin && (
                              <span className="text-[10px] font-bold text-amber-700">অ্যাডমিনের অপেক্ষায়</span>
                            )}
                          </div>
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
            TAB 2: PURCHASE RETURNS
        ============================================================ */}
        {tab === 'PURCHASES' && (
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold">
                  <tr>
                    <th className="py-3 px-4">রিটার্ন ও চালান নং</th>
                    <th className="py-3 px-4">সাপ্লায়ার</th>
                    <th className="py-3 px-4">ফেরত পণ্য ও সিরিয়াল</th>
                    <th className="py-3 px-4 text-right">মোট মূল্য</th>
                    <th className="py-3 px-4 text-center">স্ট্যাটাস</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {purchaseReturns.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400 font-bold">
                        এখনো কোনো সাপ্লায়ার ক্রয় রিটার্ন নেই
                      </td>
                    </tr>
                  ) : (
                    purchaseReturns.map((pr) => (
                      <tr key={pr.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <p className="font-mono font-bold text-indigo-700">{pr.reference}</p>
                          <p className="text-[11px] text-slate-500 font-mono">চালান: {pr.purchaseRef}</p>
                          <p className="text-[10px] text-slate-400">
                            {new Date(pr.returnDate).toLocaleDateString('en-GB')}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{pr.supplierName}</p>
                          {pr.reason && <p className="text-[11px] text-slate-500">কারণ: {pr.reason}</p>}
                        </td>
                        <td className="py-3 px-4">
                          {pr.items?.map((item: any) => (
                            <div key={item.id}>
                              <span className="font-bold text-slate-800">
                                {item.productName} ({item.quantity} টি)
                              </span>
                              {item.serialNumbers && (
                                <p className="text-[10px] font-mono text-slate-500">
                                  S/N: {item.serialNumbers}
                                </p>
                              )}
                            </div>
                          ))}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-slate-900">
                          ৳{Number(pr.totalAmount).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            ✓ {pr.status}
                          </span>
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
            TAB 3: RETURN POLICY CONFIGURATION & RULES
        ============================================================ */}
        {tab === 'POLICY' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-xs text-xs">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <ShieldCheck size={18} className="text-indigo-600" />
                সুলতান ইলেকট্রনিক্স শোরুম — রিটার্ন ও এক্সচেঞ্জ নীতিমালা
              </h2>
              <ul className="space-y-3 text-slate-700 leading-relaxed">
                <li className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <strong className="text-slate-900 block">১. রিটার্ন সময়সীমা (Return Window):</strong>
                  মূল ক্যাশ মেমোর তারিখ থেকে{' '}
                  <span className="font-black text-indigo-700">
                    {policy.returnWindowDays > 0 ? `${policy.returnWindowDays} দিনের মধ্যে` : 'নির্ধারিত অনুমোদন সাপেক্ষে'}
                  </span>{' '}
                  রিটার্ন বা মডেল এক্সচেঞ্জ আবেদন করা যাবে।
                </li>
                <li className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <strong className="text-slate-900 block">২. শর্তাবলি ও পণ্যের অবস্থা:</strong>
                  {policy.returnConditionText}
                </li>
                <li className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <strong className="text-slate-900 block">৩. রিফান্ড ও কিস্তি/বাকি সমন্বয়:</strong>
                  বাকি বা কিস্তি বিক্রয়ের ক্ষেত্রে রিটার্নকৃত পণ্যের মূল্য প্রথমে গ্রাহকের বকেয়া থেকে সমন্বয় করা হবে; নগদ ক্রয়ের ক্ষেত্রে অনুমোদিত ক্যাশ/ব্যাংক বা ক্রেডিট নোট দেওয়া হবে।
                </li>
                <li className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <strong className="text-slate-900 block">৪. অনুমোদন ও নিরাপত্তা নিয়ন্ত্রণ:</strong>
                  সেলস স্টাফ শুধুমাত্র রিটার্ন অনুরোধ (<span className="font-mono font-bold">PENDING</span>) জমা দিতে পারবেন। চূড়ান্ত অনুমোদন, স্টক পুনঃপ্রবেশ ও অর্থ ফেরত শুধুমাত্র <strong>অ্যাডমিন (Admin/Owner)</strong> সম্পন্ন করবেন।
                </li>
              </ul>
            </div>

            <form
              onSubmit={handleSavePolicy}
              className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-xs text-xs"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-black text-slate-900">পলিসি কনফিগারেশন</h3>
                {!isAdmin && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded bg-rose-50 text-rose-700 border border-rose-200">
                    <Lock size={11} /> শুধুমাত্র অ্যাডমিন এডিট করতে পারবেন
                  </span>
                )}
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!isAdmin}
                  checked={policyForm.returnPolicyEnabled}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, returnPolicyEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-indigo-600"
                />
                <span className="font-bold text-slate-800">শোরুম রিটার্ন ও এক্সচেঞ্জ পলিসি চালু রাখুন</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">রিটার্ন সময়সীমা (দিন)</label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    disabled={!isAdmin}
                    value={policyForm.returnWindowDays}
                    onChange={(e) =>
                      setPolicyForm({ ...policyForm, returnWindowDays: Number(e.target.value) })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">রিস্টকিং / সার্ভিস চার্জ (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    disabled={!isAdmin}
                    value={policyForm.returnRestockingFeePercent}
                    onChange={(e) =>
                      setPolicyForm({
                        ...policyForm,
                        returnRestockingFeePercent: Number(e.target.value),
                      })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  মেমো ও রসিদে প্রিন্টযোগ্য রিটার্ন শর্তাবলি
                </label>
                <textarea
                  rows={3}
                  disabled={!isAdmin}
                  value={policyForm.returnConditionText}
                  onChange={(e) =>
                    setPolicyForm({ ...policyForm, returnConditionText: e.target.value })
                  }
                  className="w-full p-2.5 rounded-lg border border-slate-300 font-medium disabled:bg-slate-100"
                />
              </div>

              {isAdmin && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save size={15} />
                  {submitting ? 'সংরক্ষণ হচ্ছে...' : 'রিটার্ন নীতিমালা সেভ করুন'}
                </button>
              )}
            </form>
          </div>
        )}

        {/* ============================================================
            MODAL 1: CREATE / SUBMIT SALE RETURN
        ============================================================ */}
        {saleModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 my-8 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-black text-slate-900">
                  {isAdmin ? 'নতুন বিক্রয় রিটার্ন প্রসেস / এন্ট্রি' : 'নতুন বিক্রয় রিটার্ন অনুরোধ'}
                </h3>
                <button onClick={() => setSaleModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSubmitSaleReturn} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">বিক্রয় ইনভয়েস / মেমো নির্বাচন করুন *</label>
                  <select
                    value={selectedSaleId}
                    onChange={(e) => handleSelectSaleChange(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white"
                  >
                    {eligibleSales.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.invoiceNumber} — {s.customerName} (৳{s.totalAmount.toLocaleString()} |{' '}
                        {s.daysSinceSale} দিন আগে)
                      </option>
                    ))}
                  </select>
                </div>

                {selectedSale && (
                  <>
                    <div
                      className={`p-3 rounded-xl border flex items-center justify-between ${
                        selectedSale.withinPolicy
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-amber-50 border-amber-200 text-amber-900'
                      }`}
                    >
                      <span className="font-bold flex items-center gap-1.5">
                        {selectedSale.withinPolicy ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                        {selectedSale.withinPolicy
                          ? `পলিসির ভেতরে (${selectedSale.daysSinceSale} দিন / সীমা ${policy.returnWindowDays} দিন)`
                          : `মেয়াদোত্তীর্ণ (${selectedSale.daysSinceSale} দিন পার হয়েছে / সীমা ${policy.returnWindowDays} দিন)`}
                      </span>
                      <span className="font-bold">বকেয়া: ৳{selectedSale.dueAmount.toLocaleString()}</span>
                    </div>

                    {!selectedSale.withinPolicy && isAdmin && (
                      <label className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 font-bold text-amber-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={overrideWindow}
                          onChange={(e) => setOverrideWindow(e.target.checked)}
                          className="w-4 h-4 accent-amber-600"
                        />
                        <span>অ্যাডমিন বিশেষ অনুমোদন: মেয়াদোত্তীর্ণ হলেও রিটার্ন গ্রহণ করুন</span>
                      </label>
                    )}

                    <div className="border border-slate-200 rounded-xl overflow-hidden">
                      <table className="w-full text-left">
                        <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3">পণ্য ও সিরিয়াল</th>
                            <th className="py-2 px-3 text-center">সর্বোচ্চ</th>
                            <th className="py-2 px-3 text-right">দর</th>
                            <th className="py-2 px-3 text-center w-24">রিটার্ন সংখ্যা</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {selectedSale.items.map((item: any) => (
                            <tr key={item.productId}>
                              <td className="py-2 px-3">
                                <p className="font-bold text-slate-900">{item.productName}</p>
                                {item.serials?.length > 0 && (
                                  <p className="text-[10px] font-mono text-slate-500">
                                    S/N: {item.serials.join(', ')}
                                  </p>
                                )}
                              </td>
                              <td className="py-2 px-3 text-center font-bold">{item.remainingQty} টি</td>
                              <td className="py-2 px-3 text-right font-bold">
                                ৳{Number(item.unitPrice).toLocaleString()}
                              </td>
                              <td className="py-2 px-3 text-center">
                                <input
                                  type="number"
                                  min={0}
                                  max={item.remainingQty}
                                  value={returnQuantities[item.productId] ?? 0}
                                  onChange={(e) =>
                                    setReturnQuantities({
                                      ...returnQuantities,
                                      [item.productId]: Math.min(
                                        item.remainingQty,
                                        Math.max(0, Number(e.target.value))
                                      ),
                                    })
                                  }
                                  className="w-20 p-1.5 text-center rounded-lg border border-slate-300 font-black"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">রিফান্ড / সমন্বয় পদ্ধতি</label>
                        <select
                          value={refundMethod}
                          onChange={(e) => setRefundMethod(e.target.value as any)}
                          className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white"
                        >
                          <option value="ADJUSTMENT">বাকি / কিস্তি সমন্বয় (Due Adjustment)</option>
                          <option value="CASH">নগদ / ব্যাংক / MFS ফেরত (Refund)</option>
                          <option value="CREDIT_NOTE">ক্রেডিট নোট / অগ্রিম জমা</option>
                        </select>
                      </div>
                      {refundMethod === 'CASH' && (
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">ফেরতের মাধ্যম</label>
                          <select
                            value={paymentMethod}
                            onChange={(e) => setPaymentMethod(e.target.value as any)}
                            className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white"
                          >
                            <option value="CASH">নগদ ক্যাশ ড্রয়ার</option>
                            <option value="BANK">ব্যাংক অ্যাকাউন্ট</option>
                            <option value="BKASH">বিকাশ</option>
                            <option value="NAGAD">নগদ (Nagad)</option>
                          </select>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">রিটার্নের কারণ *</label>
                      <input
                        type="text"
                        required
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                        className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold"
                      />
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-600 font-semibold">মোট রিটার্ন মূল্য:</span>
                        <span className="font-bold">৳{calculatedGross.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-rose-700">
                        <span>রিস্টকিং চার্জ ({policy.returnRestockingFeePercent}%):</span>
                        <span>- ৳{calculatedFee.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between pt-1 border-t border-slate-200 text-sm font-black text-indigo-700">
                        <span>নেট ফেরত / সমন্বয়যোগ্য:</span>
                        <span>৳{calculatedNet.toLocaleString()}</span>
                      </div>
                    </div>

                    {isAdmin && (
                      <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={completeImmediately}
                          onChange={(e) => setCompleteImmediately(e.target.checked)}
                          className="w-4 h-4 accent-indigo-600"
                        />
                        <span>সরাসরি স্টক ও অ্যাকাউন্টিং সমন্বয় করে সম্পন্ন করুন (Completed)</span>
                      </label>
                    )}
                  </>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSaleModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 cursor-pointer"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !selectedSale}
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow cursor-pointer"
                  >
                    {submitting
                      ? 'প্রসেস হচ্ছে...'
                      : isAdmin && completeImmediately
                      ? 'রিটার্ন সম্পন্ন করুন'
                      : 'রিটার্ন অনুরোধ পাঠান'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            MODAL 2: SUPPLIER PURCHASE RETURN (ADMIN ONLY)
        ============================================================ */}
        {purchaseModalOpen && isAdmin && (
          <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl border border-slate-200">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-black text-slate-900">সাপ্লায়ার ক্রয় রিটার্ন (Purchase Return)</h3>
                <button onClick={() => setPurchaseModalOpen(false)} className="text-slate-400">
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleSubmitPurchaseReturn} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ক্রয় চালান নির্বাচন করুন *</label>
                  <select
                    value={selectedPurchaseId}
                    onChange={(e) => {
                      const id = e.target.value
                      setSelectedPurchaseId(id)
                      const p = eligiblePurchases.find((item) => item.id === id)
                      const next: Record<string, number> = {}
                      if (p?.items?.[0]) next[p.items[0].productId] = 1
                      setPurchaseReturnQtys(next)
                    }}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white"
                  >
                    {eligiblePurchases.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.reference} — {p.supplierName} (৳{p.totalAmount.toLocaleString()})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedPurchase && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left">
                      <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">পণ্য</th>
                          <th className="py-2 px-3 text-center">সর্বোচ্চ</th>
                          <th className="py-2 px-3 text-right">ক্রয় দর</th>
                          <th className="py-2 px-3 text-center w-24">ফেরত সংখ্যা</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedPurchase.items.map((item: any) => (
                          <tr key={item.productId}>
                            <td className="py-2 px-3 font-bold text-slate-900">{item.productName}</td>
                            <td className="py-2 px-3 text-center">{item.remainingQty} টি</td>
                            <td className="py-2 px-3 text-right font-bold">
                              ৳{Number(item.unitPrice).toLocaleString()}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <input
                                type="number"
                                min={0}
                                max={item.remainingQty}
                                value={purchaseReturnQtys[item.productId] ?? 0}
                                onChange={(e) =>
                                  setPurchaseReturnQtys({
                                    ...purchaseReturnQtys,
                                    [item.productId]: Math.min(
                                      item.remainingQty,
                                      Math.max(0, Number(e.target.value))
                                    ),
                                  })
                                }
                                className="w-20 p-1.5 text-center rounded-lg border border-slate-300 font-black"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ফেরতের কারণ *</label>
                  <input
                    type="text"
                    required
                    value={purchaseReturnReason}
                    onChange={(e) => setPurchaseReturnReason(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setPurchaseModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 cursor-pointer"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !selectedPurchase}
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow cursor-pointer"
                  >
                    {submitting ? 'প্রসেস হচ্ছে...' : 'সাপ্লায়ার রিটার্ন সম্পন্ন করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            MODAL 3: PRINTABLE RETURN CREDIT NOTE VOUCHER
        ============================================================ */}
        {voucherModalOpen && selectedVoucher && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200">
              <div id="printable-return-voucher" className="space-y-4 text-xs text-slate-900">
                <div className="text-center border-b-2 border-slate-800 pb-3">
                  <h2 className="text-lg font-black">{policy.showroomName}</h2>
                  <p className="text-[11px] text-slate-600">{policy.showroomAddress}</p>
                  <p className="text-[11px] text-slate-600">মোবাইল: {policy.showroomPhone}</p>
                  <span className="inline-block mt-1.5 px-3 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-black uppercase text-[10px]">
                    রিটার্ন ক্রেডিট নোট / ভাউচার (RETURN VOUCHER)
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p>
                      <strong>রিটার্ন নং:</strong> <span className="font-mono">{selectedVoucher.reference}</span>
                    </p>
                    <p>
                      <strong>মূল মেমো নং:</strong>{' '}
                      <span className="font-mono">{selectedVoucher.invoiceNumber}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p>
                      <strong>গ্রাহক:</strong> {selectedVoucher.customerName}
                    </p>
                    <p>
                      <strong>তারিখ:</strong> {new Date(selectedVoucher.returnDate).toLocaleDateString('en-GB')}
                    </p>
                  </div>
                </div>

                <table className="w-full text-left border border-slate-300">
                  <thead className="bg-slate-100 border-b border-slate-300 font-bold">
                    <tr>
                      <th className="py-1.5 px-2">পণ্য ও সিরিয়াল</th>
                      <th className="py-1.5 px-2 text-center">পরিমাণ</th>
                      <th className="py-1.5 px-2 text-right">মোট (৳)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {selectedVoucher.items?.map((item: any) => (
                      <tr key={item.id}>
                        <td className="py-1.5 px-2">
                          <span className="font-bold">{item.productName}</span>
                          {item.serialNumbers && (
                            <span className="block text-[10px] font-mono text-slate-500">
                              S/N: {item.serialNumbers}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-center font-bold">{item.quantity}</td>
                        <td className="py-1.5 px-2 text-right font-bold">
                          ৳{Number(item.totalPrice).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="space-y-1 text-right border-t border-slate-300 pt-2">
                  <p>
                    মোট পণ্য মূল্য: <strong>৳{Number(selectedVoucher.grossAmount).toLocaleString()}</strong>
                  </p>
                  {selectedVoucher.restockingFee > 0 && (
                    <p className="text-rose-700">
                      রিস্টকিং চার্জ: - ৳{Number(selectedVoucher.restockingFee).toLocaleString()}
                    </p>
                  )}
                  <p className="text-sm font-black text-indigo-800">
                    নেট ফেরত / সমন্বয় ({selectedVoucher.refundMethod}): ৳
                    {Number(selectedVoucher.totalAmount).toLocaleString()}
                  </p>
                </div>

                <p className="text-[10px] text-slate-500 border-t border-slate-200 pt-2">
                  কারণ: {selectedVoucher.reason || '-'} • স্ট্যাটাস: {selectedVoucher.status}
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setVoucherModalOpen(false)}
                  className="flex-1 py-2 rounded-xl border border-slate-300 font-bold text-slate-700 text-xs cursor-pointer"
                >
                  বন্ধ করুন
                </button>
                <button
                  onClick={() => window.print()}
                  className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer size={14} /> প্রিন্ট করুন
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  )
}
