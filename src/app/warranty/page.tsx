'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell, { useAuthPermissions } from '@/components/layout/DashboardShell'
import {
  ShieldCheck,
  Search,
  Clock,
  CheckCircle2,
  Wrench,
  AlertTriangle,
  Plus,
  Printer,
  Download,
  X,
  PhoneCall,
  FileCheck,
  Edit,
} from 'lucide-react'
import * as XLSX from 'xlsx'

export default function WarrantyPage() {
  const { isAdmin } = useAuthPermissions()
  const [warranties, setWarranties] = useState<any[]>([])
  const [claims, setClaims] = useState<any[]>([])
  const [repairs, setRepairs] = useState<any[]>([])
  const [tab, setTab] = useState<'WARRANTIES' | 'CLAIMS' | 'SERVICE'>('WARRANTIES')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'CLAIMED' | 'EXPIRING' | 'EXPIRED'>('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(true)
  const [nowMs, setNowMs] = useState<number>(0)
  const [todayStr, setTodayStr] = useState('')

  // 1. Create Warranty Claim Modal
  const [claimModalOpen, setClaimModalOpen] = useState(false)
  const [selectedWarrantyForClaim, setSelectedWarrantyForClaim] = useState<any>(null)
  const [claimIssue, setClaimIssue] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // 2. Update Claim Modal
  const [updateClaimModalOpen, setUpdateClaimModalOpen] = useState(false)
  const [selectedClaim, setSelectedClaim] = useState<any>(null)
  const [claimUpdateData, setClaimUpdateData] = useState({
    status: 'IN_PROGRESS',
    resolution: '',
    cost: 0,
  })

  // 3. New Service Repair Modal
  const [serviceModalOpen, setServiceModalOpen] = useState(false)
  const [serviceForm, setServiceForm] = useState({
    customerName: '',
    customerPhone: '',
    productName: '',
    serialNumber: '',
    issue: '',
    estimatedCost: 0,
    notes: '',
  })

  // 4. Update Service Repair Modal
  const [updateServiceModalOpen, setUpdateServiceModalOpen] = useState(false)
  const [selectedRepair, setSelectedRepair] = useState<any>(null)
  const [repairUpdateData, setRepairUpdateData] = useState({
    status: 'DIAGNOSING',
    diagnosis: '',
    actualCost: 0,
    notes: '',
  })

  // 5. Printable Warranty Certificate / Service Slip Modal
  const [printModalOpen, setPrintModalOpen] = useState(false)
  const [printDocData, setPrintDocData] = useState<{ type: 'WARRANTY' | 'SERVICE'; item: any } | null>(null)

  const loadData = () => {
    fetch('/api/warranty')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setWarranties(res.data || [])
          setClaims(res.claims || [])
          setRepairs(res.repairs || [])
        }
        setLoading(false)
      })
  }

  useEffect(() => {
    const now = new Date()
    setNowMs(now.getTime())
    const yyyy = now.getFullYear()
    const mm = String(now.getMonth() + 1).padStart(2, '0')
    const dd = String(now.getDate()).padStart(2, '0')
    setTodayStr(`${yyyy}-${mm}-${dd}`)
    loadData()
  }, [])

  // Helpers
  const getDaysRemaining = (endDateStr: string) => {
    if (!nowMs) return 0
    return Math.ceil((new Date(endDateStr).getTime() - nowMs) / (1000 * 60 * 60 * 24))
  }

  const getCustomerInfo = (w: any) => {
    const sale = w.serialNumber?.saleItem?.sale
    return {
      name: sale?.customer?.name || 'সাধারণ নগদ ক্রেতা',
      phone: sale?.customer?.phone || '-',
      invoice: sale?.invoiceNumber || '-',
    }
  }

  // Handlers
  const handleCreateClaim = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedWarrantyForClaim || !claimIssue.trim()) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/warranty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_CLAIM',
          warrantyId: selectedWarrantyForClaim.id,
          issue: claimIssue,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert(`ওয়ারেন্টি ক্লেইম টিকিট (${data.data.reference}) সফলভাবে খোলা হয়েছে!`)
        setClaimModalOpen(false)
        setClaimIssue('')
        setTab('CLAIMS')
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

  const handleUpdateClaim = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedClaim) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/warranty', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_CLAIM',
          claimId: selectedClaim.id,
          ...claimUpdateData,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('ওয়ারেন্টি ক্লেইম স্ট্যাটাস সফলভাবে আপডেট হয়েছে!')
        setUpdateClaimModalOpen(false)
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

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const res = await fetch('/api/warranty', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_SERVICE',
          ...serviceForm,
        }),
      })
      const data = await res.json()
      if (data.success) {
        setServiceModalOpen(false)
        setServiceForm({
          customerName: '',
          customerPhone: '',
          productName: '',
          serialNumber: '',
          issue: '',
          estimatedCost: 0,
          notes: '',
        })
        setTab('SERVICE')
        setPrintDocData({ type: 'SERVICE', item: data.data })
        setPrintModalOpen(true)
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

  const handleUpdateService = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedRepair) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/warranty', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_SERVICE',
          repairId: selectedRepair.id,
          ...repairUpdateData,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('সার্ভিসিং জব সফলভাবে আপডেট হয়েছে!')
        setUpdateServiceModalOpen(false)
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

  // Filters
  const filteredWarranties = warranties.filter((w) => {
    const cust = getCustomerInfo(w)
    const q = searchTerm.toLowerCase()
    const matchesSearch =
      w.serialNumber?.serial?.toLowerCase().includes(q) ||
      w.serialNumber?.product?.name?.toLowerCase().includes(q) ||
      cust.name.toLowerCase().includes(q) ||
      cust.phone.includes(searchTerm) ||
      cust.invoice.toLowerCase().includes(q)

    const daysLeft = getDaysRemaining(w.endDate)
    const isExpired = daysLeft < 0 || w.status === 'EXPIRED'
    const isExpiringSoon = daysLeft >= 0 && daysLeft <= 30 && !isExpired

    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'ACTIVE' && !isExpired && w.status === 'ACTIVE') ||
      (statusFilter === 'CLAIMED' && w.status === 'CLAIMED') ||
      (statusFilter === 'EXPIRING' && isExpiringSoon) ||
      (statusFilter === 'EXPIRED' && isExpired)

    return matchesSearch && matchesStatus
  })

  const filteredClaims = claims.filter((c) => {
    const q = searchTerm.toLowerCase()
    const cust = c.warranty?.serialNumber?.saleItem?.sale?.customer
    return (
      c.reference.toLowerCase().includes(q) ||
      c.issue.toLowerCase().includes(q) ||
      c.warranty?.serialNumber?.serial?.toLowerCase().includes(q) ||
      c.warranty?.serialNumber?.product?.name?.toLowerCase().includes(q) ||
      cust?.name?.toLowerCase().includes(q)
    )
  })

  const filteredRepairs = repairs.filter((r) => {
    const q = searchTerm.toLowerCase()
    return (
      r.reference.toLowerCase().includes(q) ||
      r.customerName.toLowerCase().includes(q) ||
      r.customerPhone.includes(searchTerm) ||
      r.productName.toLowerCase().includes(q) ||
      (r.serialNumber && r.serialNumber.toLowerCase().includes(q))
    )
  })

  // KPI Counters
  const activeCount = warranties.filter((w) => getDaysRemaining(w.endDate) >= 0 && w.status === 'ACTIVE').length
  const expiringOrExpiredCount = warranties.filter((w) => getDaysRemaining(w.endDate) <= 30).length
  const openClaimsCount = claims.filter((c) => c.status === 'PENDING' || c.status === 'IN_PROGRESS').length
  const openRepairsCount = repairs.filter((r) => r.status !== 'DELIVERED' && r.status !== 'CANCELLED').length

  const exportToExcel = () => {
    const wb = XLSX.utils.book_new()
    if (tab === 'WARRANTIES') {
      const rows = filteredWarranties.map((w, idx) => {
        const cust = getCustomerInfo(w)
        return {
          'নং': idx + 1,
          'সিরিয়াল নম্বর': w.serialNumber?.serial,
          'পণ্য': w.serialNumber?.product?.name,
          'ব্র্যান্ড': w.serialNumber?.product?.brand?.name,
          'গ্রাহক': cust.name,
          'মোবাইল': cust.phone,
          'মেমো নং': cust.invoice,
          'শুরুর তারিখ': new Date(w.startDate).toLocaleDateString('en-GB'),
          'মেয়াদ শেষ': new Date(w.endDate).toLocaleDateString('en-GB'),
          'বাকি দিন': getDaysRemaining(w.endDate),
          'স্ট্যাটাস': w.status,
        }
      })
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Warranties')
    } else if (tab === 'CLAIMS') {
      const rows = filteredClaims.map((c, idx) => ({
        'নং': idx + 1,
        'ক্লেইম আইডি': c.reference,
        'সিরিয়াল': c.warranty?.serialNumber?.serial,
        'পণ্য': c.warranty?.serialNumber?.product?.name,
        'সমস্যা': c.issue,
        'সমাধান': c.resolution || '-',
        'খরচ (৳)': Number(c.cost),
        'স্ট্যাটাস': c.status,
      }))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Claims')
    } else {
      const rows = filteredRepairs.map((r, idx) => ({
        'নং': idx + 1,
        'সার্ভিস আইডি': r.reference,
        'গ্রাহক': r.customerName,
        'মোবাইল': r.customerPhone,
        'পণ্য': r.productName,
        'সমস্যা': r.issue,
        'আনুমানিক বিল (৳)': Number(r.estimatedCost),
        'চূড়ান্ত বিল (৳)': Number(r.actualCost),
        'স্ট্যাটাস': r.status,
      }))
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Service_Repairs')
    }
    XLSX.writeFile(wb, `Royal_Taj_Electronic_${tab}_${todayStr || 'export'}.xlsx`)
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <ShieldCheck className="text-amber-500" size={26} />
              ওয়ারেন্টি ও সার্ভিস ট্র্যাকিং (Warranty & Service)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              বিক্রি হওয়া পণ্যের সিরিয়ালভিত্তিক ওয়ারেন্টি কার্ড, ক্লেইম টিকিট ও সার্ভিসিং সেন্টার মেরামত ট্র্যাকিং
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={exportToExcel}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={15} className="text-emerald-600" />
              এক্সেল শিট
            </button>
            <button
              onClick={() => setServiceModalOpen(true)}
              className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Plus size={16} />
              নতুন সার্ভিস / মেরামত টিকিট
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase">সক্রিয় ওয়ারেন্টি</span>
              <p className="text-xl font-black text-emerald-700 mt-0.5">{activeCount} টি</p>
            </div>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
              <CheckCircle2 size={20} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase">চলমান ওয়ারেন্টি ক্লেইম</span>
              <p className="text-xl font-black text-amber-600 mt-0.5">{openClaimsCount} টি</p>
            </div>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl">
              <AlertTriangle size={20} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase">মেয়াদ শেষ / ৩০ দিনে শেষ</span>
              <p className="text-xl font-black text-rose-600 mt-0.5">{expiringOrExpiredCount} টি</p>
            </div>
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
              <Clock size={20} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase">সার্ভিস সেন্টার জব</span>
              <p className="text-xl font-black text-indigo-700 mt-0.5">{openRepairsCount} টি চলমান</p>
            </div>
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Wrench size={20} />
            </div>
          </div>
        </div>

        {/* Search & Tabs */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col lg:flex-row gap-3 justify-between items-center shadow-sm">
          <div className="relative w-full lg:w-80">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="সিরিয়াল, পণ্যের নাম, গ্রাহক বা মেমো নং..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
            {tab === 'WARRANTIES' && (
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-bold bg-white focus:outline-none"
              >
                <option value="ALL">সব স্ট্যাটাস</option>
                <option value="ACTIVE">সক্রিয় (Active)</option>
                <option value="CLAIMED">ক্লেইম চলমান (Claimed)</option>
                <option value="EXPIRING">৩০ দিনে শেষ হবে</option>
                <option value="EXPIRED">মেয়াদ উত্তীর্ণ (Expired)</option>
              </select>
            )}

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setTab('WARRANTIES')}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer ${
                  tab === 'WARRANTIES' ? 'bg-amber-400 text-slate-950 shadow-sm' : 'text-slate-600'
                }`}
              >
                ওয়ারেন্টি খাতা ({warranties.length})
              </button>
              <button
                onClick={() => setTab('CLAIMS')}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer ${
                  tab === 'CLAIMS' ? 'bg-rose-600 text-white shadow-sm' : 'text-rose-700'
                }`}
              >
                ক্লেইম ({claims.length})
              </button>
              <button
                onClick={() => setTab('SERVICE')}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer ${
                  tab === 'SERVICE' ? 'bg-indigo-600 text-white shadow-sm' : 'text-indigo-700'
                }`}
              >
                সার্ভিসিং জব ({repairs.length})
              </button>
            </div>
          </div>
        </div>

        {/* ============================================================
            TAB 1: WARRANTIES TABLE
        ============================================================ */}
        {tab === 'WARRANTIES' && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="max-h-[540px] overflow-y-auto overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-4">সিরিয়াল নম্বর</th>
                    <th className="py-3 px-4">পণ্য ও ব্র্যান্ড</th>
                    <th className="py-3 px-4">গ্রাহক ও মেমো</th>
                    <th className="py-3 px-4">শুরু — শেষ তারিখ</th>
                    <th className="py-3 px-4 text-center">বাকি সময়</th>
                    <th className="py-3 px-4 text-center">স্ট্যাটাস</th>
                    <th className="py-3 px-4 text-center">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                        লোড হচ্ছে...
                      </td>
                    </tr>
                  ) : filteredWarranties.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                        কোনো ওয়ারেন্টি তথ্য পাওয়া যায়নি
                      </td>
                    </tr>
                  ) : (
                    filteredWarranties.map((w) => {
                      const cust = getCustomerInfo(w)
                      const daysLeft = getDaysRemaining(w.endDate)
                      const isExpired = daysLeft < 0 || w.status === 'EXPIRED'

                      return (
                        <tr key={w.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                            {w.serialNumber?.serial}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{w.serialNumber?.product?.name}</p>
                            <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                              {w.serialNumber?.product?.brand?.name}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-800">{cust.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {cust.phone} • <span className="font-mono">{cust.invoice}</span>
                            </p>
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            <span className="block text-[11px]">
                              শুরু: {new Date(w.startDate).toLocaleDateString('en-GB')}
                            </span>
                            <span className="font-bold text-slate-900">
                              শেষ: {new Date(w.endDate).toLocaleDateString('en-GB')} ({w.warrantyMonths} মাস)
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {isExpired ? (
                              <span className="text-[10px] font-bold bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">
                                মেয়াদ শেষ
                              </span>
                            ) : daysLeft <= 30 ? (
                              <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                                {daysLeft} দিন বাকি
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full">
                                {daysLeft} দিন বাকি
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                isExpired
                                  ? 'bg-rose-100 text-rose-800'
                                  : w.status === 'CLAIMED'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {isExpired ? 'EXPIRED' : w.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              {!isExpired && (
                                <button
                                  onClick={() => {
                                    setSelectedWarrantyForClaim(w)
                                    setClaimIssue('')
                                    setClaimModalOpen(true)
                                  }}
                                  className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] rounded-lg border border-rose-200 cursor-pointer"
                                >
                                  ক্লেইম করুন
                                </button>
                              )}
                              <button
                                title="ওয়ারেন্টি কার্ড প্রিন্ট"
                                onClick={() => {
                                  setPrintDocData({ type: 'WARRANTY', item: w })
                                  setPrintModalOpen(true)
                                }}
                                className="p-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg border border-indigo-200 cursor-pointer"
                              >
                                <Printer size={13} />
                              </button>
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
        )}

        {/* ============================================================
            TAB 2: WARRANTY CLAIMS
        ============================================================ */}
        {tab === 'CLAIMS' && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="max-h-[540px] overflow-y-auto overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-4">ক্লেইম নং</th>
                    <th className="py-3 px-4">সিরিয়াল ও পণ্য</th>
                    <th className="py-3 px-4">গ্রাহক</th>
                    <th className="py-3 px-4">অভিযোগ / সমস্যা</th>
                    <th className="py-3 px-4">সমাধান নোট</th>
                    <th className="py-3 px-4 text-right">খরচ (৳)</th>
                    <th className="py-3 px-4 text-center">স্ট্যাটাস</th>
                    <th className="py-3 px-4 text-center">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredClaims.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                        কোনো ওয়ারেন্টি ক্লেইম রেকর্ড পাওয়া যায়নি
                      </td>
                    </tr>
                  ) : (
                    filteredClaims.map((c) => {
                      const cust = c.warranty?.serialNumber?.saleItem?.sale?.customer
                      return (
                        <tr key={c.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-bold text-rose-700">{c.reference}</td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">
                              {c.warranty?.serialNumber?.product?.name}
                            </p>
                            <p className="font-mono text-[10px] text-indigo-600">
                              {c.warranty?.serialNumber?.serial}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-800">{cust?.name || 'ক্রেতা'}</p>
                            <p className="text-[10px] text-slate-500">{cust?.phone || '-'}</p>
                          </td>
                          <td className="py-3 px-4 font-medium text-slate-700">{c.issue}</td>
                          <td className="py-3 px-4 text-slate-600">{c.resolution || '-'}</td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900">
                            ৳{Number(c.cost).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                c.status === 'RESOLVED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : c.status === 'IN_PROGRESS'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : c.status === 'REJECTED'
                                  ? 'bg-slate-200 text-slate-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            {isAdmin ? (
                              <button
                                onClick={() => {
                                  setSelectedClaim(c)
                                  setClaimUpdateData({
                                    status: c.status,
                                    resolution: c.resolution || '',
                                    cost: Number(c.cost || 0),
                                  })
                                  setUpdateClaimModalOpen(true)
                                }}
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] rounded-lg border border-indigo-200 flex items-center gap-1 mx-auto cursor-pointer"
                              >
                                <Edit size={12} />
                                আপডেট
                              </button>
                            ) : (
                              <span className="text-[10px] font-bold text-slate-400">শুধু অ্যাডমিন</span>
                            )}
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

        {/* ============================================================
            TAB 3: SERVICE & REPAIR JOBS
        ============================================================ */}
        {tab === 'SERVICE' && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="max-h-[540px] overflow-y-auto overflow-x-auto custom-scrollbar">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold sticky top-0 z-10">
                  <tr>
                    <th className="py-3 px-4">টিকিট নং</th>
                    <th className="py-3 px-4">গ্রাহক ও মোবাইল</th>
                    <th className="py-3 px-4">পণ্য ও সিরিয়াল</th>
                    <th className="py-3 px-4">সমস্যা ও ডায়াগনোসিস</th>
                    <th className="py-3 px-4 text-right">সম্ভাব্য / চূড়ান্ত বিল</th>
                    <th className="py-3 px-4 text-center">স্ট্যাটাস</th>
                    <th className="py-3 px-4 text-center">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRepairs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                        কোনো সার্ভিসিং জব পাওয়া যায়নি
                      </td>
                    </tr>
                  ) : (
                    filteredRepairs.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                          <p>{r.reference}</p>
                          <span className="text-[10px] text-slate-400 font-normal">
                            {new Date(r.receivedDate).toLocaleDateString('en-GB')}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{r.customerName}</p>
                          <a
                            href={`tel:${r.customerPhone}`}
                            className="text-[11px] text-indigo-600 font-mono flex items-center gap-1 hover:underline"
                          >
                            <PhoneCall size={11} /> {r.customerPhone}
                          </a>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-800">{r.productName}</p>
                          {r.serialNumber && (
                            <span className="font-mono text-[10px] text-slate-500">
                              SN: {r.serialNumber}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-800">{r.issue}</p>
                          {r.diagnosis && (
                            <p className="text-[11px] text-emerald-700 mt-0.5">
                              ডায়াগনোসিস: {r.diagnosis}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <p className="font-black text-slate-900">
                            ৳{Number(r.actualCost > 0 ? r.actualCost : r.estimatedCost).toLocaleString()}
                          </p>
                          <span className="text-[10px] text-slate-400">
                            {r.actualCost > 0 ? 'চূড়ান্ত বিল' : 'আনুমানিক'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                              r.status === 'DELIVERED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.status === 'READY'
                                ? 'bg-teal-100 text-teal-800'
                                : r.status === 'CANCELLED'
                                ? 'bg-slate-200 text-slate-600'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            {isAdmin && (
                              <button
                                onClick={() => {
                                  setSelectedRepair(r)
                                  setRepairUpdateData({
                                    status: r.status,
                                    diagnosis: r.diagnosis || '',
                                    actualCost: Number(r.actualCost || r.estimatedCost || 0),
                                    notes: r.notes || '',
                                  })
                                  setUpdateServiceModalOpen(true)
                                }}
                                className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] rounded-lg border border-indigo-200 cursor-pointer"
                              >
                                আপডেট
                              </button>
                            )}
                            <button
                              title="সার্ভিস স্লিপ প্রিন্ট"
                              onClick={() => {
                                setPrintDocData({ type: 'SERVICE', item: r })
                                setPrintModalOpen(true)
                              }}
                              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                            >
                              <Printer size={13} />
                            </button>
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
            MODAL 1: CREATE WARRANTY CLAIM
        ============================================================ */}
        {claimModalOpen && selectedWarrantyForClaim && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-rose-700 flex items-center gap-2">
                  <AlertTriangle size={18} />
                  নতুন ওয়ারেন্টি ক্লেইম এন্ট্রি
                </h3>
                <button onClick={() => setClaimModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateClaim} className="space-y-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <p className="font-bold text-slate-900">
                    {selectedWarrantyForClaim.serialNumber?.product?.name}
                  </p>
                  <p className="font-mono text-indigo-700 text-[11px]">
                    SN: {selectedWarrantyForClaim.serialNumber?.serial}
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    সমস্যার বিবরণ <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={claimIssue}
                    onChange={(e) => setClaimIssue(e.target.value)}
                    placeholder="যেমন: ফ্রিজের কম্প্রেশার কাজ করছে না / ডিসপ্লে লাইন এসেছে..."
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-400"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setClaimModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black shadow cursor-pointer"
                  >
                    {submitting ? 'সংরক্ষণ হচ্ছে...' : 'ক্লেইম টিকিট খুলুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            MODAL 2: UPDATE CLAIM STATUS
        ============================================================ */}
        {updateClaimModalOpen && selectedClaim && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900">
                  ক্লেইম আপডেট ({selectedClaim.reference})
                </h3>
                <button onClick={() => setUpdateClaimModalOpen(false)} className="text-slate-400">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleUpdateClaim} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">স্ট্যাটাস</label>
                  <select
                    value={claimUpdateData.status}
                    onChange={(e) => setClaimUpdateData({ ...claimUpdateData, status: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white"
                  >
                    <option value="PENDING">অপেক্ষমাণ (PENDING)</option>
                    <option value="IN_PROGRESS">কাজ চলছে / কোম্পানিতে পাঠানো হয়েছে (IN_PROGRESS)</option>
                    <option value="RESOLVED">সমাধান সম্পন্ন (RESOLVED)</option>
                    <option value="REJECTED">বাতিল (REJECTED)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">সমাধান / সার্ভিসিং নোট</label>
                  <textarea
                    rows={3}
                    value={claimUpdateData.resolution}
                    onChange={(e) =>
                      setClaimUpdateData({ ...claimUpdateData, resolution: e.target.value })
                    }
                    placeholder="যেমন: নতুন কম্প্রেশার পরিবর্তন করে ডেলিভারি দেওয়া হয়েছে"
                    className="w-full p-2.5 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">যাতায়াত / অতিরিক্ত খরচ (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={claimUpdateData.cost}
                    onChange={(e) =>
                      setClaimUpdateData({ ...claimUpdateData, cost: Number(e.target.value) })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setUpdateClaimModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black shadow cursor-pointer"
                  >
                    {submitting ? 'আপডেট হচ্ছে...' : 'আপডেট নিশ্চিত করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            MODAL 3: CREATE SERVICE REPAIR JOB
        ============================================================ */}
        {serviceModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Wrench className="text-amber-500" size={18} />
                  নতুন সার্ভিস ও মেরামত টিকিট (Service Job)
                </h3>
                <button onClick={() => setServiceModalOpen(false)} className="text-slate-400">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateService} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      গ্রাহকের নাম <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={serviceForm.customerName}
                      onChange={(e) => setServiceForm({ ...serviceForm, customerName: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      মোবাইল নম্বর <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={serviceForm.customerPhone}
                      onChange={(e) => setServiceForm({ ...serviceForm, customerPhone: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ডিভাইস / পণ্যের নাম <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={serviceForm.productName}
                      onChange={(e) => setServiceForm({ ...serviceForm, productName: e.target.value })}
                      placeholder="যেমন: Walton AC 1.5 Ton"
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">সিরিয়াল নম্বর (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      value={serviceForm.serialNumber}
                      onChange={(e) => setServiceForm({ ...serviceForm, serialNumber: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    সমস্যার বিবরণ <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={serviceForm.issue}
                    onChange={(e) => setServiceForm({ ...serviceForm, issue: e.target.value })}
                    placeholder="যেমন: ঠাণ্ডা কম হচ্ছে / গ্যাস রিফিল প্রয়োজন"
                    className="w-full p-2.5 rounded-lg border border-slate-300"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">আনুমানিক বিল (৳)</label>
                    <input
                      type="number"
                      min={0}
                      value={serviceForm.estimatedCost}
                      onChange={(e) =>
                        setServiceForm({ ...serviceForm, estimatedCost: Number(e.target.value) })
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-black"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">অতিরিক্ত নোট</label>
                    <input
                      type="text"
                      value={serviceForm.notes}
                      onChange={(e) => setServiceForm({ ...serviceForm, notes: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setServiceModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black shadow cursor-pointer"
                  >
                    {submitting ? 'তৈরি হচ্ছে...' : 'টিকিট ও স্লিপ তৈরি করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            MODAL 4: UPDATE SERVICE JOB
        ============================================================ */}
        {updateServiceModalOpen && selectedRepair && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900">
                  সার্ভিস জব আপডেট ({selectedRepair.reference})
                </h3>
                <button onClick={() => setUpdateServiceModalOpen(false)} className="text-slate-400">
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleUpdateService} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">জব স্ট্যাটাস</label>
                  <select
                    value={repairUpdateData.status}
                    onChange={(e) =>
                      setRepairUpdateData({ ...repairUpdateData, status: e.target.value })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white"
                  >
                    <option value="RECEIVED">গ্রহণ করা হয়েছে (RECEIVED)</option>
                    <option value="DIAGNOSING">পরীক্ষা চলছে (DIAGNOSING)</option>
                    <option value="REPAIRING">মেরামত চলছে (REPAIRING)</option>
                    <option value="READY">ডেলিভারির জন্য প্রস্তুত (READY)</option>
                    <option value="DELIVERED">ডেলিভারি সম্পন্ন (DELIVERED)</option>
                    <option value="CANCELLED">বাতিল (CANCELLED)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">টেকনিশিয়ান ডায়াগনোসিস</label>
                  <textarea
                    rows={2}
                    value={repairUpdateData.diagnosis}
                    onChange={(e) =>
                      setRepairUpdateData({ ...repairUpdateData, diagnosis: e.target.value })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">চূড়ান্ত সার্ভিস বিল (৳)</label>
                  <input
                    type="number"
                    min={0}
                    value={repairUpdateData.actualCost}
                    onChange={(e) =>
                      setRepairUpdateData({
                        ...repairUpdateData,
                        actualCost: Number(e.target.value),
                      })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-black"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setUpdateServiceModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black shadow cursor-pointer"
                  >
                    {submitting ? 'আপডেট হচ্ছে...' : 'আপডেট করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            MODAL 5: PRINTABLE WARRANTY CERTIFICATE / SERVICE SLIP
        ============================================================ */}
        {printModalOpen && printDocData && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FileCheck className="text-indigo-600" size={20} />
                  {printDocData.type === 'WARRANTY'
                    ? 'অফিসিয়াল ওয়ারেন্টি কার্ড'
                    : 'সার্ভিস সেন্টার জব স্লিপ'}
                </h3>
                <button onClick={() => setPrintModalOpen(false)} className="text-slate-400">
                  <X size={20} />
                </button>
              </div>

              <div
                id="printable-warranty-card"
                className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-indigo-50/10 space-y-3 text-xs"
              >
                <div className="text-center pb-2 border-b border-slate-300">
                  <h2 className="text-base font-black text-slate-900">Royal Taj Electronic</h2>
                  <p className="text-[10px] text-slate-500">
                    মাল্টি-ব্র্যান্ড ইলেকট্রনিক্স রিটেইল শোরুম ও সার্ভিস সেন্টার • ঢাকা
                  </p>
                  <span className="inline-block mt-1 bg-indigo-50 text-indigo-700 border border-indigo-200 font-black text-[10px] px-2.5 py-0.5 rounded">
                    {printDocData.type === 'WARRANTY'
                      ? 'WARRANTY CERTIFICATE'
                      : 'SERVICE JOB RECEIPT'}
                  </span>
                </div>

                {printDocData.type === 'WARRANTY' ? (
                  <div className="space-y-1.5 bg-white p-3 rounded-lg border border-slate-200">
                    <p>
                      <strong>সিরিয়াল নম্বর:</strong>{' '}
                      <span className="font-mono font-bold text-indigo-700">
                        {printDocData.item.serialNumber?.serial}
                      </span>
                    </p>
                    <p>
                      <strong>পণ্য ও ব্র্যান্ড:</strong> {printDocData.item.serialNumber?.product?.name} (
                      {printDocData.item.serialNumber?.product?.brand?.name})
                    </p>
                    <p>
                      <strong>গ্রাহক:</strong> {getCustomerInfo(printDocData.item).name} (
                      {getCustomerInfo(printDocData.item).phone})
                    </p>
                    <p>
                      <strong>মেমো নম্বর:</strong> {getCustomerInfo(printDocData.item).invoice}
                    </p>
                    <p>
                      <strong>মেয়াদ:</strong> {printDocData.item.warrantyMonths} মাস (
                      {new Date(printDocData.item.startDate).toLocaleDateString('en-GB')} হতে{' '}
                      {new Date(printDocData.item.endDate).toLocaleDateString('en-GB')})
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5 bg-white p-3 rounded-lg border border-slate-200">
                    <p>
                      <strong>টিকিট নং:</strong>{' '}
                      <span className="font-mono font-bold text-indigo-700">
                        {printDocData.item.reference}
                      </span>
                    </p>
                    <p>
                      <strong>গ্রাহক:</strong> {printDocData.item.customerName} (
                      {printDocData.item.customerPhone})
                    </p>
                    <p>
                      <strong>পণ্য:</strong> {printDocData.item.productName}{' '}
                      {printDocData.item.serialNumber && `(SN: ${printDocData.item.serialNumber})`}
                    </p>
                    <p>
                      <strong>সমস্যা:</strong> {printDocData.item.issue}
                    </p>
                    <p>
                      <strong>সম্ভাব্য / চূড়ান্ত বিল:</strong> ৳
                      {Number(
                        printDocData.item.actualCost > 0
                          ? printDocData.item.actualCost
                          : printDocData.item.estimatedCost
                      ).toLocaleString()}
                    </p>
                  </div>
                )}

                <div className="pt-8 flex justify-between text-[10px] text-slate-500 border-t border-slate-200">
                  <span className="border-t border-slate-400 pt-1">গ্রাহকের স্বাক্ষর</span>
                  <span className="border-t border-slate-400 pt-1">অথরাইজড স্বাক্ষর</span>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setPrintModalOpen(false)}
                  className="flex-1 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
                >
                  বন্ধ করুন
                </button>
                <button
                  onClick={() => window.print()}
                  className="flex-1 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer size={15} />
                  প্রিন্ট করুন
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  )
}
