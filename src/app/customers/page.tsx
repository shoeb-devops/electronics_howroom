'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell, { useAuthPermissions } from '@/components/layout/DashboardShell'
import {
  Users,
  Search,
  UserPlus,
  Phone,
  MapPin,
  ShieldAlert,
  CreditCard,
  DollarSign,
  Download,
  Printer,
  Eye,
  Send,
  Edit,
  X,
  Receipt,
  CheckCircle2,
  AlertTriangle,
  FileText,
} from 'lucide-react'
import * as XLSX from 'xlsx'

export default function CustomersPage() {
  const { isAdmin, canGiveDiscount } = useAuthPermissions()
  const [customers, setCustomers] = useState<any[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState<'ALL' | 'DUE' | 'PAID'>('ALL')
  const [loading, setLoading] = useState(true)

  // 1. Add Customer Modal
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    nid: '',
    address: '',
    area: '',
    guarantorName: '',
    guarantorPhone: '',
    guarantorRelation: 'ভাই/বন্ধু',
    guarantorNid: '',
  })

  // 2. Collect Due Modal
  const [collectModalOpen, setCollectModalOpen] = useState(false)
  const [selectedCustomerForPay, setSelectedCustomerForPay] = useState<any>(null)
  const [payAmount, setPayAmount] = useState<number>(0)
  const [discountAmount, setDiscountAmount] = useState<number>(0)
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BKASH' | 'BANK'>('CASH')
  const [payNotes, setPayNotes] = useState('')

  // 3. Statement / Ledger Modal
  const [statementModalOpen, setStatementModalOpen] = useState(false)
  const [selectedCustomerForStatement, setSelectedCustomerForStatement] = useState<any>(null)

  // 4. Money Receipt Modal
  const [receiptModalOpen, setReceiptModalOpen] = useState(false)
  const [lastReceiptData, setLastReceiptData] = useState<any>(null)

  // 5. SMS Modal
  const [smsModalOpen, setSmsModalOpen] = useState(false)
  const [selectedCustomerForSms, setSelectedCustomerForSms] = useState<any>(null)
  const [smsText, setSmsText] = useState('')

  // 6. Edit Customer Modal
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [selectedCustomerForEdit, setSelectedCustomerForEdit] = useState<any>(null)
  const [editData, setEditData] = useState({
    name: '',
    phone: '',
    nid: '',
    address: '',
    area: '',
    guarantorName: '',
    guarantorPhone: '',
    guarantorRelation: '',
  })

  const loadData = () => {
    fetch('/api/customers')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setCustomers(res.data)
        setLoading(false)
      })
  }

  useEffect(() => {
    loadData()
  }, [])

  // Create Customer
  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name || !formData.phone) {
      alert('অনুগ্রহ করে গ্রাহকের নাম ও মোবাইল নম্বর পূরণ করুন!')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          phone: formData.phone,
          nid: formData.nid,
          address: formData.address,
          area: formData.area,
          guarantor: formData.guarantorName
            ? {
                name: formData.guarantorName,
                phone: formData.guarantorPhone,
                relation: formData.guarantorRelation,
                nid: formData.guarantorNid,
              }
            : undefined,
        }),
      })

      const data = await res.json()
      if (data.success) {
        alert('নতুন গ্রাহক ও জামিনদার সফলভাবে যুক্ত হয়েছে!')
        setAddModalOpen(false)
        setFormData({
          name: '',
          phone: '',
          nid: '',
          address: '',
          area: '',
          guarantorName: '',
          guarantorPhone: '',
          guarantorRelation: 'ভাই/বন্ধু',
          guarantorNid: '',
        })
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

  // Collect Due & Post-Sale Discount
  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanPay = Math.max(0, Number(payAmount || 0))
    const cleanDisc = canGiveDiscount ? Math.max(0, Number(discountAmount || 0)) : 0
    if (!selectedCustomerForPay || cleanPay + cleanDisc <= 0) {
      alert('আদায়ের টাকা অথবা ডিসকাউন্টের পরিমাণ দিন!')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/customers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'COLLECT_DUE',
          customerId: selectedCustomerForPay.id,
          amount: cleanPay,
          discountAmount: cleanDisc,
          paymentMethod,
          notes: payNotes,
        }),
      })

      const data = await res.json()
      if (data.success) {
        setCollectModalOpen(false)
        loadData()

        setLastReceiptData({
          receiptNo: data.data.payment.reference,
          date: new Date().toLocaleDateString('bn-BD'),
          customerName: selectedCustomerForPay.name,
          customerPhone: selectedCustomerForPay.phone,
          customerAddress: selectedCustomerForPay.address || 'শোরুম এলাকা',
          amount: cleanPay,
          discountAmount: cleanDisc,
          method:
            paymentMethod === 'CASH'
              ? 'নগদ (Cash)'
              : paymentMethod === 'BKASH'
              ? 'বিকাশ / নগদ (MFS)'
              : 'ব্যাংক চেক/ট্রান্সফার',
          remainingDue: Math.max(0, selectedCustomerForPay.totalDue - (cleanPay + cleanDisc)),
        })
        setReceiptModalOpen(true)
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`আদায় ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setSubmitting(false)
    }
  }

  // Edit Customer
  const handleEditCustomer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedCustomerForEdit) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/customers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'EDIT_CUSTOMER',
          customerId: selectedCustomerForEdit.id,
          name: editData.name,
          phone: editData.phone,
          nid: editData.nid,
          address: editData.address,
          area: editData.area,
          guarantor: editData.guarantorName
            ? {
                name: editData.guarantorName,
                phone: editData.guarantorPhone,
                relation: editData.guarantorRelation,
              }
            : undefined,
        }),
      })

      const data = await res.json()
      if (data.success) {
        alert('গ্রাহকের তথ্য সফলভাবে আপডেট হয়েছে!')
        setEditModalOpen(false)
        loadData()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`আপডেট ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setSubmitting(false)
    }
  }

  // Export Customers to Excel
  const exportToExcel = () => {
    const exportData = filtered.map((c, idx) => ({
      'নং': idx + 1,
      'গ্রাহকের নাম': c.name,
      'মোবাইল নম্বর': c.phone,
      'জাতীয় পরিচয়পত্র (NID)': c.nid || 'নেই',
      'ঠিকানা': c.address || 'নেই',
      'মোট ক্রয় ইনভয়েস': c.totalSalesCount,
      'বর্তমান বাকি (৳)': c.totalDue,
      'চালু কিস্তি': c.activeInstallments,
      'জামিনদার': c.guarantor?.name || 'নেই',
      'জামিনদার মোবাইল': c.guarantor?.phone || 'নেই',
      'সম্পর্ক': c.guarantor?.relation || 'নেই',
    }))

    const ws = XLSX.utils.json_to_sheet(exportData)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Customer_Due_Ledger')
    XLSX.writeFile(wb, `Royal_Taj_Electronic_Customer_Ledger_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  // Filtered List
  const filtered = customers.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.phone.includes(searchTerm) ||
      (c.nid && c.nid.includes(searchTerm))

    const matchesFilter =
      filterType === 'ALL'
        ? true
        : filterType === 'DUE'
        ? c.totalDue > 0
        : c.totalDue === 0

    return matchesSearch && matchesFilter
  })

  const totalDueAll = customers.reduce((sum, c) => sum + c.totalDue, 0)
  const dueCustomersCount = customers.filter((c) => c.totalDue > 0).length

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <Users className="text-amber-500" size={26} />
              গ্রাহক খাতা ও বাকি খাতা (Customer Due Ledger)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              জাতীয় পরিচয়পত্র (NID), জামিনদার তথ্য, বকেয়া আদায়, নগদ রিসিট ও ট্যালিখাতা লেজার বিবরণী
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={exportToExcel}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download size={15} className="text-emerald-600" />
              এক্সেল খাতা
            </button>
            <button
              onClick={() => window.print()}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Printer size={15} className="text-indigo-600" />
              প্রিন্ট খাতা
            </button>
            <button
              onClick={() => setAddModalOpen(true)}
              className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <UserPlus size={16} />
              নতুন গ্রাহক যোগ
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                মোট কাস্টমার বাকি (Total Due)
              </span>
              <p className="text-xl font-black text-rose-600 mt-0.5">
                ৳{totalDueAll.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">সাধারণ বাকি ও কিস্তি পাওনা মিলিয়ে</span>
            </div>
            <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
              <DollarSign size={22} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                বাকিদার গ্রাহক সংখ্যা
              </span>
              <p className="text-xl font-black text-slate-900 mt-0.5">
                {dueCustomersCount} জন
              </p>
              <span className="text-[10px] text-slate-400">যাদের কাছে শোরুমের টাকা পাওনা আছে</span>
            </div>
            <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
              <AlertTriangle size={22} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                মোট নিবন্ধিত গ্রাহক
              </span>
              <p className="text-xl font-black text-indigo-700 mt-0.5">
                {customers.length} জন
              </p>
              <span className="text-[10px] text-slate-400">সক্রিয় শোরুম গ্রাহক খাতা</span>
            </div>
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
              <Users size={22} />
            </div>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col md:flex-row gap-4 justify-between items-center shadow-sm">
          <div className="relative w-full md:w-80">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="গ্রাহকের নাম, মোবাইল বা NID দিয়ে খুঁজুন..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-full md:w-auto">
            <button
              onClick={() => setFilterType('ALL')}
              className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all ${
                filterType === 'ALL'
                  ? 'bg-amber-400 text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              সব গ্রাহক ({customers.length})
            </button>
            <button
              onClick={() => setFilterType('DUE')}
              className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                filterType === 'DUE'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-rose-600 hover:bg-rose-50'
              }`}
            >
              ⚠️ বাকি আছে ({dueCustomersCount})
            </button>
            <button
              onClick={() => setFilterType('PAID')}
              className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all ${
                filterType === 'PAID'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-emerald-700 hover:bg-emerald-50'
              }`}
            >
              পরিশোধিত ({customers.length - dueCustomersCount})
            </button>
          </div>
        </div>

        {/* Customer Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between space-y-4"
            >
              <div>
                <div className="flex items-start justify-between pb-2 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{c.name}</h3>
                    <p className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold mt-0.5">
                      <Phone size={13} className="text-slate-400" />
                      <a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a>
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                      c.totalDue > 0
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {c.totalDue > 0 ? '⚠️ বাকি আছে' : '✓ পরিশোধিত'}
                  </span>
                </div>

                <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                  {c.nid && (
                    <p className="text-[11px] text-slate-500">
                      NID: <span className="font-mono text-slate-800 font-bold">{c.nid}</span>
                    </p>
                  )}
                  {c.address && (
                    <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <MapPin size={13} className="text-slate-400 shrink-0" />
                      <span>{c.address}</span>
                    </p>
                  )}
                </div>

                {/* Guarantor Details */}
                {c.guarantor && (
                  <div className="mt-3 p-2.5 rounded-lg bg-amber-50/70 border border-amber-200 text-[11px]">
                    <span className="font-bold text-amber-900 block mb-0.5">
                      জামিনদার (Guarantor):
                    </span>
                    <p className="font-bold text-slate-900">{c.guarantor.name}</p>
                    <p className="text-slate-600 font-mono text-[10px]">
                      {c.guarantor.phone} {c.guarantor.relation && `(${c.guarantor.relation})`}
                    </p>
                  </div>
                )}
              </div>

              {/* Due Balance & Actions */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase">বর্তমান বাকি</span>
                    <p className="text-lg font-black text-rose-600">
                      ৳{c.totalDue.toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 font-bold uppercase">চালু কিস্তি</span>
                    <p className="text-sm font-bold text-indigo-700">{c.activeInstallments} টি প্ল্যান</p>
                  </div>
                </div>

                {/* Card Action Buttons */}
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {c.totalDue > 0 ? (
                    <button
                      onClick={() => {
                        setSelectedCustomerForPay(c)
                        setPayAmount(c.totalDue)
                        setDiscountAmount(0)
                        setPaymentMethod('CASH')
                        setPayNotes(`বকেয়া আদায় - ${c.name}`)
                        setCollectModalOpen(true)
                      }}
                      className="py-1.5 bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-[11px] rounded-lg shadow-sm flex items-center justify-center gap-1 transition-all cursor-pointer"
                    >
                      <DollarSign size={13} />
                      <span>জমা নিন</span>
                    </button>
                  ) : (
                    <button
                      disabled
                      className="py-1.5 bg-slate-100 text-slate-400 font-bold text-[11px] rounded-lg cursor-not-allowed text-center"
                    >
                      বাকি নেই
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setSelectedCustomerForStatement(c)
                      setStatementModalOpen(true)
                    }}
                    className="py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] rounded-lg border border-indigo-200 flex items-center justify-center gap-1 transition-all cursor-pointer"
                  >
                    <FileText size={13} />
                    <span>স্টেটমেন্ট</span>
                  </button>

                  <div className="flex gap-1">
                    {c.totalDue > 0 && (
                      <button
                        title="তাগাদা SMS পাঠান"
                        onClick={() => {
                          setSelectedCustomerForSms(c)
                          setSmsText(
                            `সম্মানিত গ্রাহক ${c.name}, Royal Taj Electronic থেকে আপনার বকেয়া ৳${c.totalDue.toLocaleString()} টাকা দ্রুত পরিশোধের জন্য অনুরোধ করা হচ্ছে। হটলাইন: ০১৭০০-০০০০০০`
                          )
                          setSmsModalOpen(true)
                        }}
                        className="flex-1 p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg border border-rose-200 flex items-center justify-center transition-all cursor-pointer"
                      >
                        <Send size={13} />
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        title="গ্রাহকের তথ্য এডিট (শুধু অ্যাডমিন)"
                        onClick={() => {
                          setSelectedCustomerForEdit(c)
                          setEditData({
                            name: c.name,
                            phone: c.phone,
                            nid: c.nid || '',
                            address: c.address || '',
                            area: c.area || '',
                            guarantorName: c.guarantor?.name || '',
                            guarantorPhone: c.guarantor?.phone || '',
                            guarantorRelation: c.guarantor?.relation || 'ভাই/বন্ধু',
                          })
                          setEditModalOpen(true)
                        }}
                        className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center justify-center transition-all cursor-pointer"
                      >
                        <Edit size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ============================================================
            1. ADD NEW CUSTOMER MODAL
        ============================================================ */}
        {addModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus className="text-amber-500" size={20} />
                  নতুন গ্রাহক ও জামিনদার এন্ট্রি
                </h3>
                <button
                  onClick={() => setAddModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateCustomer} className="space-y-3.5 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      গ্রাহকের নাম <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="যেমন: আলহাজ্ব মো: রফিকুল ইসলাম"
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      মোবাইল নম্বর <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="০১৭১২-৩৪৫৬৭৮"
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      জাতীয় পরিচয়পত্র (NID নম্বর)
                    </label>
                    <input
                      type="text"
                      value={formData.nid}
                      onChange={(e) => setFormData({ ...formData, nid: e.target.value })}
                      placeholder="১৯৮৮২৬৯..."
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-mono focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">এলাকা / থানা</label>
                    <input
                      type="text"
                      value={formData.area}
                      onChange={(e) => setFormData({ ...formData, area: e.target.value })}
                      placeholder="যেমন: মিরপুর-১০, ঢাকা"
                      className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">পূর্ণ ঠিকানা</label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="গ্রাম/বাড়ি নং, রোড নং..."
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                {/* Guarantor Section */}
                <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200 space-y-2.5">
                  <span className="font-bold text-amber-900 block text-xs">
                    🤝 জামিনদার তথ্য (ইলেকট্রনিক্স কিস্তির জন্য):
                  </span>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <input
                        type="text"
                        value={formData.guarantorName}
                        onChange={(e) => setFormData({ ...formData, guarantorName: e.target.value })}
                        placeholder="জামিনদারের নাম"
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white font-semibold focus:outline-none"
                      />
                    </div>
                    <div>
                      <input
                        type="text"
                        value={formData.guarantorPhone}
                        onChange={(e) => setFormData({ ...formData, guarantorPhone: e.target.value })}
                        placeholder="জামিনদারের মোবাইল"
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <input
                        type="text"
                        value={formData.guarantorRelation}
                        onChange={(e) => setFormData({ ...formData, guarantorRelation: e.target.value })}
                        placeholder="সম্পর্ক (যেমন: পিতা/ভাই)"
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <input
                        type="text"
                        value={formData.guarantorNid}
                        onChange={(e) => setFormData({ ...formData, guarantorNid: e.target.value })}
                        placeholder="জামিনদারের NID"
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 font-black text-slate-950 shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {submitting ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            2. COLLECT DUE MODAL
        ============================================================ */}
        {collectModalOpen && selectedCustomerForPay && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <DollarSign className="text-emerald-600" size={20} />
                  গ্রাহকের বকেয়া টাকা আদায় (Due Collection)
                </h3>
                <button
                  onClick={() => setCollectModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 font-bold">গ্রাহক:</span>
                  <p className="text-sm font-bold text-slate-900">{selectedCustomerForPay.name}</p>
                  <p className="text-[11px] text-slate-500">{selectedCustomerForPay.phone}</p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 font-bold">মোট বকেয়া:</span>
                  <p className="text-base font-black text-rose-600">
                    ৳{selectedCustomerForPay.totalDue.toLocaleString()}
                  </p>
                </div>
              </div>

              <form onSubmit={handleCollectDue} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    নগদ / ব্যাংক জমার পরিমাণ (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={selectedCustomerForPay.totalDue}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Math.max(0, Number(e.target.value)))}
                    className="w-full text-lg font-black p-2.5 rounded-lg border border-emerald-400 bg-emerald-50 text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {canGiveDiscount && (
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="font-bold text-amber-950">
                        বিশেষ ডিসকাউন্ট / বাকি মওকুফ (৳)
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setDiscountAmount(
                            Math.max(0, Number(selectedCustomerForPay.totalDue || 0) - Number(payAmount || 0))
                          )
                        }}
                        className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400 hover:bg-amber-500 text-slate-950 cursor-pointer"
                      >
                        বাকি পুরোটা মওকুফ
                      </button>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={Math.max(0, Number(selectedCustomerForPay.totalDue || 0) - Number(payAmount || 0))}
                      value={discountAmount || ''}
                      onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value)))}
                      placeholder="যেমন: 3000 (ছাড় না দিলে ফাঁকা রাখুন)"
                      className="w-full text-sm font-black p-2 rounded-lg border border-amber-300 bg-white text-amber-900 focus:outline-none"
                    />
                    <div className="flex justify-between text-[11px] font-bold pt-1 border-t border-amber-200/60">
                      <span className="text-slate-700">মোট সমন্বয় (জমা + ডিসকাউন্ট):</span>
                      <span className="text-indigo-700">
                        ৳{(Number(payAmount || 0) + Number(discountAmount || 0)).toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="text-slate-600">সমন্বয়ের পর নতুন বকেয়া:</span>
                      <span className="text-rose-600">
                        ৳
                        {Math.max(
                          0,
                          Number(selectedCustomerForPay.totalDue || 0) -
                            (Number(payAmount || 0) + Number(discountAmount || 0))
                        ).toLocaleString()}
                      </span>
                    </div>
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
                  <label className="block font-bold text-slate-700 mb-1">নোট / মন্তব্য</label>
                  <input
                    type="text"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="যেমন: পুরাতন চালানের বকেয়া জমা"
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800">ℹ️ ডাবল-এন্ট্রি হিসাব নিশ্চয়তা:</p>
                  <p>
                    টাকা জমা নেওয়ার সাথে সাথে ক্যাশ ড্রয়ার বৃদ্ধি পাবে এবং গ্রাহকের পাওনা খাতা স্বয়ংক্রিয় কমবে।
                  </p>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setCollectModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-black text-white shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {submitting ? 'জমা হচ্ছে...' : 'টাকা জমা ও রশিদ তৈরি'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            3. CUSTOMER STATEMENT / LEDGER MODAL (ট্যালিখাতা লেজার বিবরণী)
        ============================================================ */}
        {statementModalOpen && selectedCustomerForStatement && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <FileText className="text-indigo-600" size={20} />
                    গ্রাহক হিসাব বিবরণী ও লেনদেন খাতা (Customer Statement)
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {selectedCustomerForStatement.name} • {selectedCustomerForStatement.phone}
                  </p>
                </div>
                <button
                  onClick={() => setStatementModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Customer Profile Summary */}
              <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">গ্রাহকের ঠিকানা</span>
                  <p className="font-semibold text-slate-800 mt-0.5">
                    {selectedCustomerForStatement.address || 'ঠিকানা দেওয়া নেই'}
                  </p>
                  <p className="text-[11px] text-slate-500">NID: {selectedCustomerForStatement.nid || 'নেই'}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">জামিনদার</span>
                  <p className="font-semibold text-slate-800 mt-0.5">
                    {selectedCustomerForStatement.guarantor?.name || 'কোনো জামিনদার নেই'}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {selectedCustomerForStatement.guarantor?.phone || ''}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">বর্তমান অবশিষ্ট বাকি</span>
                  <p className="text-lg font-black text-rose-600 mt-0.5">
                    ৳{selectedCustomerForStatement.totalDue.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Invoices & Purchases History */}
              <div className="flex-1 overflow-y-auto max-h-80 space-y-3 pr-1">
                <h4 className="font-bold text-xs text-slate-800 flex items-center gap-1.5">
                  <CreditCard size={14} className="text-indigo-600" />
                  বিক্রয় চালান ও ক্রয়কৃত পণ্যসমূহ:
                </h4>

                {selectedCustomerForStatement.sales?.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center">কোনো চালানের তথ্য পাওয়া যায়নি</p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 font-bold text-[11px]">
                        <tr>
                          <th className="py-2.5 px-3">তারিখ</th>
                          <th className="py-2.5 px-3">মেমো নং</th>
                          <th className="py-2.5 px-3">পণ্য ও বিবরণ</th>
                          <th className="py-2.5 px-3 text-right">মোট বিল (৳)</th>
                          <th className="py-2.5 px-3 text-right">জমা (৳)</th>
                          <th className="py-2.5 px-3 text-right">বাকি (৳)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedCustomerForStatement.sales?.map((s: any) => (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3 text-slate-600 font-medium">
                              {new Date(s.saleDate).toLocaleDateString('en-GB')}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-indigo-700">
                              {s.invoiceNumber}
                            </td>
                            <td className="py-2.5 px-3">
                              {s.items?.map((item: any, idx: number) => (
                                <div key={idx} className="font-bold text-slate-800">
                                  {item.productName} ({item.quantity} পিস)
                                  {item.serialNumbers && (
                                    <span className="block font-mono font-normal text-[10px] text-slate-400">
                                      SN: {item.serialNumbers}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </td>
                            <td className="py-2.5 px-3 text-right font-medium">
                              ৳{s.totalAmount.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-black text-emerald-700">
                              ৳{s.paidAmount.toLocaleString()}
                            </td>
                            <td className="py-2.5 px-3 text-right font-black text-rose-600">
                              ৳{s.dueAmount.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Payments History */}
                <h4 className="font-bold text-xs text-slate-800 flex items-center gap-1.5 pt-2">
                  <Receipt size={14} className="text-emerald-600" />
                  গ্রাহকের টাকা জমার ইতিহাস (Payment Receipts):
                </h4>

                {selectedCustomerForStatement.payments?.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2 text-center">কোনো পৃথক পেমেন্ট রিসিট পাওয়া যায়নি</p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 font-bold text-[11px]">
                        <tr>
                          <th className="py-2 px-3">তারিখ</th>
                          <th className="py-2 px-3">রশিদ নং</th>
                          <th className="py-2 px-3 text-right">জমা টাকা (৳)</th>
                          <th className="py-2 px-3 text-center">মেথড</th>
                          <th className="py-2 px-3">নোট</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedCustomerForStatement.payments?.map((p: any) => (
                          <tr key={p.id}>
                            <td className="py-2 px-3 text-slate-600">
                              {new Date(p.paymentDate).toLocaleDateString('en-GB')}
                            </td>
                            <td className="py-2 px-3 font-mono font-bold text-slate-900">
                              {p.reference}
                            </td>
                            <td className="py-2 px-3 text-right font-black text-emerald-700">
                              ৳{p.amount.toLocaleString()}
                            </td>
                            <td className="py-2 px-3 text-center font-bold text-slate-600">
                              {p.paymentMethod}
                            </td>
                            <td className="py-2 px-3 text-slate-500">{p.notes || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end">
                <button
                  onClick={() => setStatementModalOpen(false)}
                  className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold text-xs cursor-pointer"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            4. MONEY RECEIPT MODAL (বকেয়া আদায় মানি রিসিট)
        ============================================================ */}
        {receiptModalOpen && lastReceiptData && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Receipt className="text-emerald-600" size={20} />
                  বকেয়া আদায়ের মানি রিসিট (Payment Receipt)
                </h3>
                <button
                  onClick={() => setReceiptModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Printable Receipt Paper */}
              <div
                id="printable-customer-receipt"
                className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-amber-50/20 space-y-3 text-xs"
              >
                <div className="text-center pb-2 border-b border-slate-300">
                  <h2 className="text-base font-black text-slate-900 tracking-tight">
                    Royal Taj Electronic
                  </h2>
                  <p className="text-[10px] text-slate-500">
                    মাল্টি-ব্র্যান্ড ইলেকট্রনিক্স রিটেইল শোরুম • ঢাকা, বাংলাদেশ
                  </p>
                  <span className="inline-block mt-1 bg-amber-400 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded">
                    বকেয়া আদায় মানি রিসিট (Money Receipt)
                  </span>
                </div>

                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>
                    রশিদ নং: <strong>{lastReceiptData.receiptNo}</strong>
                  </span>
                  <span>
                    তারিখ: <strong>{lastReceiptData.date}</strong>
                  </span>
                </div>

                <div className="space-y-1 bg-white p-2.5 rounded-lg border border-slate-200">
                  <p>
                    <strong>গ্রাহকের নাম:</strong> {lastReceiptData.customerName}
                  </p>
                  <p>
                    <strong>মোবাইল:</strong> {lastReceiptData.customerPhone}
                  </p>
                  <p>
                    <strong>ঠিকানা:</strong> {lastReceiptData.customerAddress}
                  </p>
                </div>

                <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-200 flex justify-between items-center">
                  <div>
                    <span className="text-[10px] text-emerald-800 font-bold">আদায়কৃত টাকা:</span>
                    <p className="text-base font-black text-emerald-900">
                      ৳{lastReceiptData.amount.toLocaleString()}
                    </p>
                    {Number(lastReceiptData.discountAmount || 0) > 0 && (
                      <p className="text-[11px] font-bold text-amber-700">
                        বিশেষ ডিসকাউন্ট / মওকুফ: ৳{Number(lastReceiptData.discountAmount).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-white px-2 py-1 rounded border border-emerald-300">
                    {lastReceiptData.method}
                  </span>
                </div>

                <div className="flex justify-between text-[11px] text-slate-600 pt-1">
                  <span>বর্তমান অবশিষ্ট বাকি:</span>
                  <span className="font-bold text-rose-600">
                    ৳{lastReceiptData.remainingDue.toLocaleString()}
                  </span>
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
            5. SMS TAGADA MODAL
        ============================================================ */}
        {smsModalOpen && selectedCustomerForSms && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Send className="text-rose-600" size={18} />
                  বকেয়া তাগাদা SMS পাঠান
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
                  <p className="font-bold text-slate-900">
                    {selectedCustomerForSms.name} ({selectedCustomerForSms.phone})
                  </p>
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
                    alert(`তাগাদা SMS সফলভাবে ${selectedCustomerForSms.phone} নম্বরে পাঠানো হয়েছে!`)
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

        {/* ============================================================
            6. EDIT CUSTOMER MODAL
        ============================================================ */}
        {editModalOpen && selectedCustomerForEdit && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Edit size={18} className="text-amber-500" />
                  গ্রাহক ও জামিনদারের তথ্য পরিবর্তন
                </h3>
                <button
                  onClick={() => setEditModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleEditCustomer} className="space-y-3.5 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">গ্রাহকের নাম</label>
                    <input
                      type="text"
                      required
                      value={editData.name}
                      onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">মোবাইল নম্বর</label>
                    <input
                      type="text"
                      required
                      value={editData.phone}
                      onChange={(e) => setEditData({ ...editData, phone: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">NID নম্বর</label>
                    <input
                      type="text"
                      value={editData.nid}
                      onChange={(e) => setEditData({ ...editData, nid: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-mono focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">এলাকা</label>
                    <input
                      type="text"
                      value={editData.area}
                      onChange={(e) => setEditData({ ...editData, area: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">পূর্ণ ঠিকানা</label>
                  <input
                    type="text"
                    value={editData.address}
                    onChange={(e) => setEditData({ ...editData, address: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                {/* Guarantor Info */}
                <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200 space-y-2.5">
                  <span className="font-bold text-amber-900 block text-xs">জামিনদার পরিবর্তন:</span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <input
                        type="text"
                        value={editData.guarantorName}
                        onChange={(e) => setEditData({ ...editData, guarantorName: e.target.value })}
                        placeholder="জামিনদারের নাম"
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white font-semibold focus:outline-none"
                      />
                    </div>
                    <div>
                      <input
                        type="text"
                        value={editData.guarantorPhone}
                        onChange={(e) => setEditData({ ...editData, guarantorPhone: e.target.value })}
                        placeholder="জামিনদারের মোবাইল"
                        className="w-full p-2 rounded-lg border border-slate-300 bg-white font-mono focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 font-black text-slate-950 shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {submitting ? 'আপডেট হচ্ছে...' : 'আপডেট সম্পন্ন করুন'}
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
