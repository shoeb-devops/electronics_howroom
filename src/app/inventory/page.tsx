'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell, { useAuthPermissions } from '@/components/layout/DashboardShell'
import {
  Package,
  Search,
  Plus,
  X,
  AlertTriangle,
  Download,
  Printer,
  Edit,
  Eye,
  ShieldAlert,
  ArrowUpRight,
  TrendingUp,
  Tag,
  CheckCircle2,
} from 'lucide-react'
import * as XLSX from 'xlsx'

export default function InventoryPage() {
  const { isAdmin } = useAuthPermissions()
  const [products, setProducts] = useState<any[]>([])
  const [brandsList, setBrandsList] = useState<any[]>([])
  const [categoriesList, setCategoriesList] = useState<any[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedBrand, setSelectedBrand] = useState('ALL')
  const [loading, setLoading] = useState(true)

  // 1. Create New Product Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    brandId: '',
    categoryId: '',
    sku: '',
    purchasePrice: 0,
    sellingPrice: 0,
    initialStock: 1,
    warrantyMonths: 12,
    hasSerialNumber: true,
  })

  // 2. Add Stock to Existing Product Modal
  const [stockInModalOpen, setStockInModalOpen] = useState(false)
  const [selectedProductForStock, setSelectedProductForStock] = useState<any>(null)
  const [stockInData, setStockInData] = useState({
    quantity: 1,
    unitCost: 0,
    serialsText: '',
    reason: '',
  })

  // 3. Stock Adjustment / Damage Modal
  const [adjustModalOpen, setAdjustModalOpen] = useState(false)
  const [selectedProductForAdjust, setSelectedProductForAdjust] = useState<any>(null)
  const [adjustData, setAdjustData] = useState({
    adjustmentType: 'DAMAGE',
    quantity: 1,
    serialId: '',
    reason: '',
  })

  // 4. View Serials Modal
  const [serialsModalOpen, setSerialsModalOpen] = useState(false)
  const [selectedProductForSerials, setSelectedProductForSerials] = useState<any>(null)

  // 5. Edit Product Modal
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [selectedProductForEdit, setSelectedProductForEdit] = useState<any>(null)
  const [editData, setEditData] = useState({
    name: '',
    sellingPrice: 0,
    purchasePrice: 0,
    warrantyMonths: 12,
  })

  const loadData = () => {
    fetch('/api/products')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setProducts(res.data)
          if (res.brands) setBrandsList(res.brands)
          if (res.categories) setCategoriesList(res.categories)
          if (res.brands?.length > 0 && !formData.brandId) {
            setFormData((prev) => ({
              ...prev,
              brandId: res.brands[0].id,
              categoryId: res.categories[0]?.id || '',
            }))
          }
        }
        setLoading(false)
      })
  }

  useEffect(() => {
    loadData()
  }, [])

  // Create Product Handler
  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name || !formData.brandId || !formData.categoryId) {
      alert('অনুগ্রহ করে পণ্যের নাম, ব্র্যান্ড এবং ক্যাটাগরি পূরণ করুন!')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      })

      const data = await res.json()
      if (data.success) {
        alert('নতুন প্রোডাক্ট ও প্রাথমিক স্টক সফলভাবে যুক্ত হয়েছে!')
        setModalOpen(false)
        setFormData({
          name: '',
          brandId: brandsList[0]?.id || '',
          categoryId: categoriesList[0]?.id || '',
          sku: '',
          purchasePrice: 0,
          sellingPrice: 0,
          initialStock: 1,
          warrantyMonths: 12,
          hasSerialNumber: true,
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

  // Stock In (Add Stock to Existing) Handler
  const handleStockInSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedProductForStock) return

    setSubmitting(true)
    try {
      const serials = stockInData.serialsText
        ? stockInData.serialsText.split('\n').map((s) => s.trim()).filter(Boolean)
        : []

      const res = await fetch('/api/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ADD_STOCK',
          productId: selectedProductForStock.id,
          quantity: stockInData.quantity,
          unitCost: stockInData.unitCost,
          serials: serials.length > 0 ? serials : undefined,
          reason: stockInData.reason,
        }),
      })

      const data = await res.json()
      if (data.success) {
        alert(`সফলভাবে ${stockInData.quantity} পিস নতুন স্টক যুক্ত হয়েছে!`)
        setStockInModalOpen(false)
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

  // Adjust / Damage Stock Handler
  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedProductForAdjust) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ADJUST_STOCK',
          productId: selectedProductForAdjust.id,
          adjustmentType: adjustData.adjustmentType,
          quantity: adjustData.quantity,
          serialId: adjustData.serialId || undefined,
          reason: adjustData.reason,
        }),
      })

      const data = await res.json()
      if (data.success) {
        alert('স্টক সফলভাবে অ্যাডজাস্ট/ড্যামেজ হিসেবে সমন্বয় করা হয়েছে!')
        setAdjustModalOpen(false)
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

  // Edit Product Info Handler
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedProductForEdit) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/products', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'EDIT_PRODUCT',
          productId: selectedProductForEdit.id,
          name: editData.name,
          sellingPrice: editData.sellingPrice,
          purchasePrice: editData.purchasePrice,
          warrantyMonths: editData.warrantyMonths,
        }),
      })

      const data = await res.json()
      if (data.success) {
        alert('প্রোডাক্টের তথ্য সফলভাবে আপডেট হয়েছে!')
        setEditModalOpen(false)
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

  // Excel Export Handler
  const exportToExcel = () => {
    const exportData = filtered.map((p, idx) => ({
      'নং': idx + 1,
      'কোড (SKU)': p.sku,
      'মডেল ও বিবরণ': p.name,
      'কোম্পানি / ব্র্যান্ড': p.brand,
      'ক্যাটাগরি': p.category,
      'ক্রয়মূল্য (৳)': p.purchasePrice,
      'বিক্রয়মূল্য (৳)': p.sellingPrice,
      'মজুদ স্টক (পিস)': p.stockQuantity,
      'মোট ক্রয়মূল্য (৳)': p.stockValue,
      'উপলব্ধ সিরিয়ালসমূহ': p.availableSerials?.join(', ') || 'নেই',
    }))

    const ws = XLSX.utils.json_to_sheet(exportData)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Stock_Inventory')
    XLSX.writeFile(wb, `Royal_Taj_Electronic_Stock_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  const brandNames = ['ALL', 'Singer', 'Walton', 'Beko', 'Vision', 'Marcel', 'Jamuna', 'Minister']

  const filtered = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesBrand = selectedBrand === 'ALL' || p.brand === selectedBrand
    return matchesSearch && matchesBrand
  })

  const totalUnits = filtered.reduce((sum, p) => sum + p.stockQuantity, 0)
  const totalStockVal = filtered.reduce((sum, p) => sum + p.stockValue, 0)
  const lowStockCount = filtered.filter((p) => p.stockQuantity <= 1).length

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <Package className="text-amber-500" size={26} />
              শোরুম ইনভেন্টরি ও স্টক খাতা (Inventory)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Singer, Walton, Beko সহ সব ব্র্যান্ডের প্রতিটি আইটেমের সিরিয়াল নম্বর, মজুদ ও ডাবল-এন্ট্রি স্টক মূল্য
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={exportToExcel}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Download size={15} className="text-emerald-600" />
              এক্সেল শিট
            </button>
            <button
              onClick={() => window.print()}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Printer size={15} className="text-indigo-600" />
              প্রিন্ট খাতা
            </button>
            <button
              onClick={() => setModalOpen(true)}
              className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus size={16} />
              নতুন প্রোডাক্ট / মডেল যোগ
            </button>
          </div>
        </div>

        {/* Overview KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                মোট মজুদ মূল্য (Stock Value)
              </span>
              <p className="text-xl font-black text-indigo-700 mt-0.5">
                ৳{totalStockVal.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">মুভিং এভারেজ ক্রয়মূল্যের ভিত্তিতে</span>
            </div>
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
              <TrendingUp size={22} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                শোরুম মোট মজুদ (Total Units)
              </span>
              <p className="text-xl font-black text-slate-900 mt-0.5">{totalUnits} পিস</p>
              <span className="text-[10px] text-slate-400">
                মোট {filtered.length} টি অ্যাক্টিভ মডেল
              </span>
            </div>
            <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
              <Package size={22} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                লো স্টক সতর্কতা (Low Stock Alert)
              </span>
              <p
                className={`text-xl font-black mt-0.5 ${
                  lowStockCount > 0 ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {lowStockCount} টি আইটেম
              </p>
              <span className="text-[10px] text-slate-400">মজুদ ১ পিস বা শূন্যে নেমেছে</span>
            </div>
            <div
              className={`p-3 rounded-xl ${
                lowStockCount > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <AlertTriangle size={22} />
            </div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col md:flex-row gap-4 justify-between items-center shadow-sm">
          <div className="relative w-full md:w-80">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="মডেল নাম অথবা SKU দিয়ে খুঁজুন..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
            {brandNames.map((b) => (
              <button
                key={b}
                onClick={() => setSelectedBrand(b)}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg whitespace-nowrap transition-all ${
                  selectedBrand === b
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {b === 'ALL' ? 'সব ব্র্যান্ড (All)' : b}
              </button>
            ))}
          </div>
        </div>

        {/* Inventory Stock Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4">কোড / SKU</th>
                  <th className="py-3 px-4">প্রোডাক্ট মডেল ও বিবরণ</th>
                  <th className="py-3 px-4">ব্র্যান্ড</th>
                  <th className="py-3 px-4">ক্যাটাগরি</th>
                  <th className="py-3 px-4 text-right">ক্রয়মূল্য (৳)</th>
                  <th className="py-3 px-4 text-right">বিক্রয়মূল্য (৳)</th>
                  <th className="py-3 px-4 text-center">মজুদ স্টক</th>
                  <th className="py-3 px-4 text-right">মোট মূল্য (৳)</th>
                  <th className="py-3 px-4">সিরিয়াল ট্র্যাকিং</th>
                  <th className="py-3 px-4 text-center">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-slate-700">{item.sku}</td>
                    <td className="py-3 px-4 font-bold text-slate-900">
                      <div>{item.name}</div>
                      <div className="text-[10px] text-slate-400 font-normal">
                        ওয়ারেন্টি: {item.warrantyMonths} মাস
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                        {item.brand}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{item.category}</td>
                    <td className="py-3 px-4 text-right font-medium text-slate-600">
                      ৳{item.purchasePrice.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-slate-900">
                      ৳{item.sellingPrice.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-center">
                      {item.stockQuantity === 0 ? (
                        <span className="font-bold text-[10px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center gap-1 mx-auto w-fit">
                          <AlertTriangle size={12} /> স্টক শেষ
                        </span>
                      ) : item.stockQuantity === 1 ? (
                        <span className="font-bold text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center gap-1 mx-auto w-fit">
                          <AlertTriangle size={12} /> ১টি বাকি
                        </span>
                      ) : (
                        <span className="font-black text-xs px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                          {item.stockQuantity} টি
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-black text-amber-600">
                      ৳{item.stockValue.toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            setSelectedProductForSerials(item)
                            setSerialsModalOpen(true)
                          }}
                          className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-2 py-1 rounded-md border border-indigo-200 transition-colors"
                        >
                          <Eye size={12} />
                          সিরিয়াল ({item.availableSerials?.length || 0})
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        {isAdmin ? (
                          <>
                            {/* Quick Stock-In */}
                            <button
                              title="স্টক বৃদ্ধি করুন"
                              onClick={() => {
                                setSelectedProductForStock(item)
                                setStockInData({
                                  quantity: 1,
                                  unitCost: item.purchasePrice,
                                  serialsText: '',
                                  reason: 'চালান থেকে স্টক যোগ',
                                })
                                setStockInModalOpen(true)
                              }}
                              className="p-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg border border-emerald-200 transition-all font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                            >
                              <Plus size={13} />
                              <span>স্টক যোগ</span>
                            </button>

                            {/* Adjust / Damage */}
                            <button
                              title="ড্যামেজ বা নষ্ট স্টক প্রত্যাহার"
                              onClick={() => {
                                setSelectedProductForAdjust(item)
                                setAdjustData({
                                  adjustmentType: 'DAMAGE',
                                  quantity: 1,
                                  serialId: item.allSerials?.find((s: any) => s.status === 'IN_STOCK')?.id || '',
                                  reason: 'পরিবহনে ড্যামেজ / নষ্ট',
                                })
                                setAdjustModalOpen(true)
                              }}
                              disabled={item.stockQuantity === 0}
                              className="p-1.5 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-40 rounded-lg border border-rose-200 transition-all font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                            >
                              <ShieldAlert size={13} />
                              <span>ড্যামেজ</span>
                            </button>

                            {/* Edit Price / Info */}
                            <button
                              title="তথ্য ও দাম পরিবর্তন"
                              onClick={() => {
                                setSelectedProductForEdit(item)
                                setEditData({
                                  name: item.name,
                                  sellingPrice: item.sellingPrice,
                                  purchasePrice: item.purchasePrice,
                                  warrantyMonths: item.warrantyMonths,
                                })
                                setEditModalOpen(true)
                              }}
                              className="p-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg transition-all cursor-pointer"
                            >
                              <Edit size={13} />
                            </button>
                          </>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-1 rounded bg-slate-100 text-slate-500">
                            এডিট লকড
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ============================================================
            1. ADD NEW PRODUCT MODAL
        ============================================================ */}
        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Package size={20} className="text-amber-500" />
                  নতুন ইলেকট্রনিক্স প্রোডাক্ট / মডেল তৈরি
                </h3>
                <button
                  onClick={() => setModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateProduct} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    প্রোডাক্টের নাম ও মডেল <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="যেমন: Singer Refrigerator 230L বা Walton 43 Inch 4K TV"
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ব্র্যান্ড / কোম্পানি <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={formData.brandId}
                      onChange={(e) => setFormData({ ...formData, brandId: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white focus:outline-none"
                    >
                      {brandsList.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.nameBn || b.name})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ক্যাটাগরি <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={formData.categoryId}
                      onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white focus:outline-none"
                    >
                      {categoriesList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ক্রয়মূল্য (৳ Unit Purchase Cost)
                    </label>
                    <input
                      type="number"
                      required
                      value={formData.purchasePrice || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, purchasePrice: Number(e.target.value) })
                      }
                      placeholder="0"
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold text-slate-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      বিক্রয়মূল্য (৳ Selling Price)
                    </label>
                    <input
                      type="number"
                      required
                      value={formData.sellingPrice || ''}
                      onChange={(e) =>
                        setFormData({ ...formData, sellingPrice: Number(e.target.value) })
                      }
                      placeholder="0"
                      className="w-full p-2.5 rounded-lg border border-amber-300 bg-amber-50/50 font-black text-amber-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      প্রাথমিক স্টক পরিমাণ (Quantity)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={formData.initialStock}
                      onChange={(e) =>
                        setFormData({ ...formData, initialStock: Number(e.target.value) })
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-black text-slate-900 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ওয়ারেন্টির মেয়াদ (মাসে)
                    </label>
                    <input
                      type="number"
                      value={formData.warrantyMonths}
                      onChange={(e) =>
                        setFormData({ ...formData, warrantyMonths: Number(e.target.value) })
                      }
                      placeholder="12"
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold focus:outline-none"
                    />
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800">ℹ️ স্বয়ংক্রিয় সিরিয়াল নম্বর ব্যবস্থা:</p>
                  <p className="text-[11px]">
                    স্টকের প্রতিটি ইউনিটের জন্য স্বয়ংক্রিয় ইউনিক বারকোডেড সিরিয়াল নম্বর তৈরি হবে এবং বিক্রির সাথে সাথে ওয়ারেন্টি কার্ডে যুক্ত হয়ে যাবে।
                  </p>
                </div>

                <div className="flex gap-3 pt-3">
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
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 font-black text-slate-950 shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {submitting ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ ও স্টক চালু করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            2. QUICK STOCK-IN MODAL (বিদ্যমান মডেলে স্টক যোগ)
        ============================================================ */}
        {stockInModalOpen && selectedProductForStock && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Plus className="text-emerald-600" size={20} />
                    বিদ্যমান মডেলে স্টক বৃদ্ধি (Stock In)
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {selectedProductForStock.name} ({selectedProductForStock.brand})
                  </p>
                </div>
                <button
                  onClick={() => setStockInModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleStockInSubmit} className="space-y-3.5 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center">
                  <div>
                    <span className="text-[11px] text-slate-500 font-bold">বর্তমান স্টক:</span>
                    <p className="text-base font-black text-slate-900">
                      {selectedProductForStock.stockQuantity} পিস
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 font-bold">বর্তমান ক্রয়মূল্য:</span>
                    <p className="text-base font-black text-indigo-700">
                      ৳{selectedProductForStock.purchasePrice.toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      নতুন পরিমাণ (পিস) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={stockInData.quantity}
                      onChange={(e) =>
                        setStockInData({ ...stockInData, quantity: Number(e.target.value) })
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-black text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      একক ক্রয়মূল্য (৳ Unit Cost)
                    </label>
                    <input
                      type="number"
                      required
                      value={stockInData.unitCost}
                      onChange={(e) =>
                        setStockInData({ ...stockInData, unitCost: Number(e.target.value) })
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold text-slate-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    কাস্টম সিরিয়াল নম্বর (ঐচ্ছিক - প্রতি লাইনে একটি)
                  </label>
                  <textarea
                    rows={3}
                    value={stockInData.serialsText}
                    onChange={(e) =>
                      setStockInData({ ...stockInData, serialsText: e.target.value })
                    }
                    placeholder="খালি রাখলে স্বয়ংক্রিয় বারকোডেড সিরিয়াল তৈরি হবে..."
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-mono text-[11px] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">চালান / রেফারেন্স নোট</label>
                  <input
                    type="text"
                    value={stockInData.reason}
                    onChange={(e) => setStockInData({ ...stockInData, reason: e.target.value })}
                    placeholder="যেমন: Singer চালান নং INV-8890"
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                <div className="flex gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setStockInModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-black text-white shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {submitting ? 'যোগ হচ্ছে...' : 'স্টক যোগ নিশ্চিত করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            3. STOCK ADJUSTMENT / DAMAGE MODAL (ড্যামেজ বা নষ্ট স্টক)
        ============================================================ */}
        {adjustModalOpen && selectedProductForAdjust && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-rose-600 flex items-center gap-2">
                    <ShieldAlert size={20} />
                    ড্যামেজ বা নষ্ট স্টক প্রত্যাহার
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {selectedProductForAdjust.name}
                  </p>
                </div>
                <button
                  onClick={() => setAdjustModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleAdjustSubmit} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">অ্যাডজাস্টমেন্টের ধরন</label>
                  <select
                    value={adjustData.adjustmentType}
                    onChange={(e) =>
                      setAdjustData({ ...adjustData, adjustmentType: e.target.value })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white focus:outline-none"
                  >
                    <option value="DAMAGE">নষ্ট / ড্যামেজ পিস (Damage)</option>
                    <option value="RETURN">কোম্পানিকে রিটার্ন (Supplier Return)</option>
                    <option value="CORRECTION">ভুল স্টক সংশোধন (Correction)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    নির্দিষ্ট সিরিয়াল নম্বর চিহ্নিত করুন
                  </label>
                  <select
                    value={adjustData.serialId}
                    onChange={(e) => setAdjustData({ ...adjustData, serialId: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-mono font-bold bg-white focus:outline-none"
                  >
                    <option value="">প্রথম উপলব্ধ সিরিয়াল স্বয়ংক্রিয় কাটুন</option>
                    {selectedProductForAdjust.allSerials
                      ?.filter((s: any) => s.status === 'IN_STOCK')
                      .map((s: any) => (
                        <option key={s.id} value={s.id}>
                          {s.serial} (IN_STOCK)
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">পরিমাণ (Quantity)</label>
                  <input
                    type="number"
                    min={1}
                    max={selectedProductForAdjust.stockQuantity}
                    required
                    value={adjustData.quantity}
                    onChange={(e) =>
                      setAdjustData({ ...adjustData, quantity: Number(e.target.value) })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-black text-rose-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    নষ্ট হওয়ার কারণ / নোট <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={adjustData.reason}
                    onChange={(e) => setAdjustData({ ...adjustData, reason: e.target.value })}
                    placeholder="যেমন: ফ্রিজের দরজায় স্ক্র্যাচ বা কম্প্রেশার সমস্যা"
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                <div className="flex gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setAdjustModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 font-black text-white shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {submitting ? 'সমন্বয় হচ্ছে...' : 'ড্যামেজ নিশ্চিত করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            4. SERIAL NUMBERS AUDIT MODAL (সব সিরিয়াল দেখার খাতা)
        ============================================================ */}
        {serialsModalOpen && selectedProductForSerials && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Tag className="text-indigo-600" size={20} />
                    সিরিয়াল নম্বর অডিট খাতা (Serial Ledger)
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {selectedProductForSerials.name} • SKU: {selectedProductForSerials.sku}
                  </p>
                </div>
                <button
                  onClick={() => setSerialsModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Status Counters */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase">মজুদ (IN_STOCK)</span>
                  <p className="text-lg font-black text-emerald-800">
                    {selectedProductForSerials.allSerials?.filter((s: any) => s.status === 'IN_STOCK').length || 0} পিস
                  </p>
                </div>
                <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl text-center">
                  <span className="text-[10px] font-bold text-indigo-700 uppercase">বিক্রিত (SOLD)</span>
                  <p className="text-lg font-black text-indigo-800">
                    {selectedProductForSerials.allSerials?.filter((s: any) => s.status === 'SOLD').length || 0} পিস
                  </p>
                </div>
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-center">
                  <span className="text-[10px] font-bold text-rose-700 uppercase">ড্যামেজ / বাতিল</span>
                  <p className="text-lg font-black text-rose-800">
                    {selectedProductForSerials.allSerials?.filter((s: any) => s.status === 'DAMAGED').length || 0} পিস
                  </p>
                </div>
              </div>

              {/* Serial List */}
              <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-80">
                {selectedProductForSerials.allSerials?.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">কোনো সিরিয়াল নম্বর পাওয়া যায়নি</p>
                ) : (
                  selectedProductForSerials.allSerials?.map((s: any, idx: number) => (
                    <div
                      key={s.id || idx}
                      className="p-3 rounded-xl border border-slate-200 flex items-center justify-between hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-mono font-bold text-slate-400">
                          #{String(idx + 1).padStart(2, '0')}
                        </span>
                        <div>
                          <p className="font-mono font-bold text-xs text-slate-900">{s.serial}</p>
                          <span className="text-[10px] text-slate-400">
                            যোগ হয়েছে: {new Date(s.createdAt).toLocaleDateString('bn-BD')}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`font-bold text-[10px] px-2.5 py-1 rounded-full ${
                          s.status === 'IN_STOCK'
                            ? 'bg-emerald-100 text-emerald-800'
                            : s.status === 'SOLD'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {s.status === 'IN_STOCK'
                          ? '✓ শোরুমে মজুদ'
                          : s.status === 'SOLD'
                          ? '✓ বিক্রিত (Sold)'
                          : '✕ ড্যামেজ (Damaged)'}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end">
                <button
                  onClick={() => setSerialsModalOpen(false)}
                  className="px-5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold text-xs cursor-pointer"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            5. EDIT PRODUCT MODAL (পণ্য এডিট ও দাম পরিবর্তন)
        ============================================================ */}
        {editModalOpen && selectedProductForEdit && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Edit size={18} className="text-amber-500" />
                  পণ্যের তথ্য ও দাম পরিবর্তন
                </h3>
                <button
                  onClick={() => setEditModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleEditSubmit} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">পণ্যের নাম / মডেল</label>
                  <input
                    type="text"
                    required
                    value={editData.name}
                    onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">ক্রয়মূল্য (৳)</label>
                    <input
                      type="number"
                      required
                      value={editData.purchasePrice}
                      onChange={(e) =>
                        setEditData({ ...editData, purchasePrice: Number(e.target.value) })
                      }
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">বিক্রয়মূল্য (৳)</label>
                    <input
                      type="number"
                      required
                      value={editData.sellingPrice}
                      onChange={(e) =>
                        setEditData({ ...editData, sellingPrice: Number(e.target.value) })
                      }
                      className="w-full p-2.5 rounded-lg border border-amber-300 bg-amber-50/40 font-black text-amber-900 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ওয়ারেন্টির মেয়াদ (মাসে)</label>
                  <input
                    type="number"
                    value={editData.warrantyMonths}
                    onChange={(e) =>
                      setEditData({ ...editData, warrantyMonths: Number(e.target.value) })
                    }
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold focus:outline-none"
                  />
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
