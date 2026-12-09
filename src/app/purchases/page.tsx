'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell from '@/components/layout/DashboardShell'
import {
  Building2,
  Search,
  Plus,
  Calendar,
  PackageCheck,
  DollarSign,
  Download,
  Printer,
  Eye,
  Trash2,
  X,
  Receipt,
  AlertTriangle,
  FileText,
  UserPlus,
  CheckCircle2,
} from 'lucide-react'
import * as XLSX from 'xlsx'

export default function PurchasesPage() {
  const [purchases, setPurchases] = useState<any[]>([])
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [products, setProducts] = useState<any[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [viewTab, setViewTab] = useState<'PURCHASES' | 'SUPPLIERS' | 'DUE'>('PURCHASES')
  const [loading, setLoading] = useState(true)

  // 1. New Purchase Modal
  const [purchaseModalOpen, setPurchaseModalOpen] = useState(false)
  const [purchaseSubmitting, setPurchaseSubmitting] = useState(false)
  const [selectedSupplierId, setSelectedSupplierId] = useState('')
  const [purchaseItems, setPurchaseItems] = useState<any[]>([
    { productId: '', quantity: 1, unitPrice: 0 },
  ])
  const [paidAmount, setPaidAmount] = useState<number>(0)
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK'>('CASH')
  const [purchaseNotes, setPurchaseNotes] = useState('')

  // 2. New Supplier Modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false)
  const [supplierSubmitting, setSupplierSubmitting] = useState(false)
  const [supplierFormData, setSupplierFormData] = useState({
    name: '',
    company: '',
    phone: '',
    email: '',
    address: '',
    openingBalance: 0,
  })

  // 3. Pay Supplier Modal
  const [payModalOpen, setPayModalOpen] = useState(false)
  const [paySubmitting, setPaySubmitting] = useState(false)
  const [selectedSupplierForPay, setSelectedSupplierForPay] = useState<any>(null)
  const [supplierPayAmount, setSupplierPayAmount] = useState<number>(0)
  const [supplierPayMethod, setSupplierPayMethod] = useState<'CASH' | 'BANK'>('CASH')
  const [supplierPayNotes, setSupplierPayNotes] = useState('')

  // 4. View Invoice Details Modal
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false)
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null)

  // 5. Supplier Statement Modal
  const [statementModalOpen, setStatementModalOpen] = useState(false)
  const [selectedSupplierForStatement, setSelectedSupplierForStatement] = useState<any>(null)

  const loadData = () => {
    fetch('/api/purchases')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setPurchases(res.data.purchases)
          setSuppliers(res.data.suppliers)
          setProducts(res.data.products)
          if (res.data.suppliers.length > 0 && !selectedSupplierId) {
            setSelectedSupplierId(res.data.suppliers[0].id)
          }
          if (res.data.products.length > 0 && !purchaseItems[0].productId) {
            setPurchaseItems([
              {
                productId: res.data.products[0].id,
                quantity: 1,
                unitPrice: Number(res.data.products[0].purchasePrice || 0),
              },
            ])
          }
        }
        setLoading(false)
      })
  }

  useEffect(() => {
    loadData()
  }, [])

  // Calculate Subtotal for New Purchase
  const newPurchaseSubtotal = purchaseItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
    0
  )
  const newPurchaseDue = Math.max(0, newPurchaseSubtotal - paidAmount)

  // Handle Multi-item change
  const handleItemChange = (index: number, field: string, value: any) => {
    const updated = [...purchaseItems]
    updated[index][field] = value

    if (field === 'productId') {
      const prod = products.find((p) => p.id === value)
      if (prod) {
        updated[index].unitPrice = Number(prod.purchasePrice || 0)
      }
    }

    setPurchaseItems(updated)
  }

  const addItemRow = () => {
    if (products.length > 0) {
      setPurchaseItems([
        ...purchaseItems,
        {
          productId: products[0].id,
          quantity: 1,
          unitPrice: Number(products[0].purchasePrice || 0),
        },
      ])
    }
  }

  const removeItemRow = (index: number) => {
    if (purchaseItems.length > 1) {
      setPurchaseItems(purchaseItems.filter((_, i) => i !== index))
    }
  }

  // Submit New Purchase / Stock-In
  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedSupplierId || purchaseItems.length === 0) {
      alert('সাপ্লায়ার এবং অন্তত একটি আইটেম নির্বাচন করুন!')
      return
    }

    setPurchaseSubmitting(true)
    try {
      const res = await fetch('/api/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: selectedSupplierId,
          items: purchaseItems.map((item) => ({
            productId: item.productId,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice),
          })),
          paidAmount,
          paymentMethod,
          notes: purchaseNotes,
        }),
      })

      const data = await res.json()
      if (data.success) {
        alert('কোম্পানি চালান ও স্টক ইন সফলভাবে সম্পন্ন হয়েছে!')
        setPurchaseModalOpen(false)
        loadData()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setPurchaseSubmitting(false)
    }
  }

  // Create Supplier
  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supplierFormData.name) {
      alert('সাপ্লায়ারের নাম দিন!')
      return
    }

    setSupplierSubmitting(true)
    try {
      const res = await fetch('/api/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_SUPPLIER',
          ...supplierFormData,
        }),
      })

      const data = await res.json()
      if (data.success) {
        alert('নতুন সাপ্লায়ার / কোম্পানি সফলভাবে যুক্ত হয়েছে!')
        setSupplierModalOpen(false)
        setSupplierFormData({
          name: '',
          company: '',
          phone: '',
          email: '',
          address: '',
          openingBalance: 0,
        })
        loadData()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setSupplierSubmitting(false)
    }
  }

  // Pay Supplier
  const handlePaySupplier = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedSupplierForPay || supplierPayAmount <= 0) {
      alert('সঠিক টাকার পরিমাণ দিন!')
      return
    }

    setPaySubmitting(true)
    try {
      const res = await fetch('/api/purchases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'PAY_SUPPLIER',
          supplierId: selectedSupplierForPay.id,
          amount: supplierPayAmount,
          paymentMethod: supplierPayMethod,
          notes: supplierPayNotes,
        }),
      })

      const data = await res.json()
      if (data.success) {
        alert('কোম্পানিকে বকেয়া পরিশোধ সফলভাবে সম্পন্ন হয়েছে!')
        setPayModalOpen(false)
        loadData()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`পরিশোধ ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setPaySubmitting(false)
    }
  }

  // Export Purchases to Excel
  const exportToExcel = () => {
    const exportData = filteredPurchases.map((p, idx) => ({
      'নং': idx + 1,
      'চালান রেফারেন্স': p.reference,
      'তারিখ': new Date(p.purchaseDate).toLocaleDateString('en-GB'),
      'সাপ্লায়ার / কোম্পানি': p.supplier?.company || p.supplier?.name,
      'আইটেমস': p.items?.map((i: any) => `${i.product?.name} (${i.quantity} টি)`).join(', '),
      'মোট ক্রয়বিল (৳)': Number(p.totalAmount),
      'পরিশোধ (৳)': Number(p.paidAmount),
      'কোম্পানি বাকি (৳)': Number(p.dueAmount),
      'অবস্থা': p.status,
    }))

    const ws = XLSX.utils.json_to_sheet(exportData)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Purchases_Challan')
    XLSX.writeFile(wb, `Royal_Taj_Electronic_Purchases_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  const totalPurchaseAmount = purchases.reduce((sum, p) => sum + Number(p.totalAmount), 0)
  const totalDueToSuppliers = suppliers.reduce((sum, s) => sum + Number(s.totalDue), 0)
  const duePurchasesCount = purchases.filter((p) => Number(p.dueAmount) > 0).length

  const filteredPurchases = purchases.filter((p) => {
    const matchesSearch =
      p.reference.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.supplier?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.supplier?.company?.toLowerCase().includes(searchTerm.toLowerCase())

    if (viewTab === 'DUE') {
      return matchesSearch && Number(p.dueAmount) > 0
    }
    return matchesSearch
  })

  const filteredSuppliers = suppliers.filter(
    (s) =>
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.company?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.phone?.includes(searchTerm)
  )

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
              <Building2 className="text-amber-500" size={26} />
              কোম্পানি ক্রয় ও সাপ্লায়ার খাতা (Purchases & Suppliers)
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Singer, Walton, Beko হতে নতুন চালান এন্ট্রি, ওয়্যারেন্টি সিরিয়াল ইন, ও কোম্পানি দেনা (Accounts Payable 2010)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={exportToExcel}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Download size={15} className="text-emerald-600" />
              এক্সেল চালান শিট
            </button>
            <button
              onClick={() => window.print()}
              className="bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs px-3.5 py-2 rounded-xl border border-slate-200 shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Printer size={15} className="text-indigo-600" />
              প্রিন্ট খাতা
            </button>
            <button
              onClick={() => setSupplierModalOpen(true)}
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs px-3.5 py-2 rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <UserPlus size={15} />
              নতুন সাপ্লায়ার
            </button>
            <button
              onClick={() => {
                setPaidAmount(0)
                setPurchaseNotes('')
                setPurchaseModalOpen(true)
              }}
              className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <Plus size={16} />
              নতুন চালান / স্টক ক্রয় এন্ট্রি
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                মোট কোম্পানি ক্রয় (Total Purchases)
              </span>
              <p className="text-xl font-black text-slate-900 mt-0.5">
                ৳{totalPurchaseAmount.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">মোট {purchases.length} টি সফল চালান এন্ট্রি</span>
            </div>
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl">
              <PackageCheck size={22} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                কোম্পানি দেনা বাকি (Accounts Payable)
              </span>
              <p className="text-xl font-black text-purple-700 mt-0.5">
                ৳{totalDueToSuppliers.toLocaleString()}
              </p>
              <span className="text-[10px] text-slate-400">সিঙ্গার, ওয়ালটন সহ মোট দেনা (2010)</span>
            </div>
            <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
              <DollarSign size={22} />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                সাপ্লায়ার ও কোম্পানি সংখ্যা
              </span>
              <p className="text-xl font-black text-emerald-700 mt-0.5">
                {suppliers.length} টি কোম্পানি
              </p>
              <span className="text-[10px] text-slate-400">বকেয়া চালান: {duePurchasesCount} টি</span>
            </div>
            <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl">
              <Building2 size={22} />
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
              placeholder="চালান রেফারেন্স অথবা কোম্পানির নাম..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-full md:w-auto">
            <button
              onClick={() => setViewTab('PURCHASES')}
              className={`text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all ${
                viewTab === 'PURCHASES'
                  ? 'bg-amber-400 text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              চালান তালিকা ({purchases.length})
            </button>
            <button
              onClick={() => setViewTab('SUPPLIERS')}
              className={`text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all ${
                viewTab === 'SUPPLIERS'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-indigo-600 hover:bg-indigo-50'
              }`}
            >
              কোম্পানি খাতা ({suppliers.length})
            </button>
            <button
              onClick={() => setViewTab('DUE')}
              className={`text-xs font-bold px-3.5 py-1.5 rounded-lg transition-all flex items-center gap-1 ${
                viewTab === 'DUE'
                  ? 'bg-purple-700 text-white shadow-sm'
                  : 'text-purple-700 hover:bg-purple-50'
              }`}
            >
              ⚠️ কোম্পানি বাকি চালান ({duePurchasesCount})
            </button>
          </div>
        </div>

        {/* ============================================================
            TAB 1: PURCHASES INVOICE TABLE
        ============================================================ */}
        {(viewTab === 'PURCHASES' || viewTab === 'DUE') && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 uppercase text-[11px] font-bold">
                <tr>
                  <th className="py-3 px-4">চালান রেফারেন্স</th>
                  <th className="py-3 px-4">তারিখ</th>
                  <th className="py-3 px-4">সাপ্লায়ার / কোম্পানি</th>
                  <th className="py-3 px-4">ক্রয়কৃত আইটেম</th>
                  <th className="py-3 px-4 text-right">মোট বিল (৳)</th>
                  <th className="py-3 px-4 text-right">পরিশোধ (৳)</th>
                  <th className="py-3 px-4 text-right">কোম্পানি বাকি (৳)</th>
                  <th className="py-3 px-4 text-center">স্ট্যাটাস</th>
                  <th className="py-3 px-4 text-center">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPurchases.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400 font-bold">
                      কোনো ক্রয়ের চালান পাওয়া যায়নি
                    </td>
                  </tr>
                ) : (
                  filteredPurchases.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                        {p.reference}
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-medium">
                        {new Date(p.purchaseDate).toLocaleDateString('en-GB')}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{p.supplier?.company || p.supplier?.name}</p>
                        <p className="text-[11px] text-slate-500">{p.supplier?.phone || '-'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          {p.items?.map((item: any) => (
                            <p key={item.id} className="text-slate-800 font-semibold">
                              {item.product?.name} ({item.quantity} পিস)
                            </p>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-black text-slate-900">
                        ৳{Number(p.totalAmount).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-700">
                        ৳{Number(p.paidAmount).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-black text-purple-700">
                        ৳{Number(p.dueAmount).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                            Number(p.dueAmount) === 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-purple-100 text-purple-800'
                          }`}
                        >
                          {Number(p.dueAmount) === 0 ? '✓ পরিশোধিত' : '⚠️ বাকি আছে'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          onClick={() => {
                            setSelectedInvoice(p)
                            setInvoiceModalOpen(true)
                          }}
                          className="text-indigo-600 bg-indigo-50 hover:bg-indigo-100 text-[11px] font-bold px-2.5 py-1 rounded-md border border-indigo-200 transition-colors flex items-center gap-1 mx-auto cursor-pointer"
                        >
                          <Eye size={12} />
                          চালান মেমো
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ============================================================
            TAB 2: SUPPLIERS LEDGER
        ============================================================ */}
        {viewTab === 'SUPPLIERS' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredSuppliers.map((s) => (
              <div
                key={s.id}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between pb-2 border-b border-slate-100">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{s.company || s.name}</h3>
                      <p className="text-xs text-slate-500 font-semibold">{s.name}</p>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        s.totalDue > 0
                          ? 'bg-purple-100 text-purple-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {s.totalDue > 0 ? 'দেনা বাকি' : 'পরিশোধিত'}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <p className="text-slate-700">
                      <strong>ফোন:</strong> {s.phone || 'নেই'}
                    </p>
                    <p className="text-slate-500 text-[11px]">
                      <strong>ঠিকানা:</strong> {s.address || 'ঠিকানা দেওয়া নেই'}
                    </p>
                    <p className="text-slate-500 text-[11px]">
                      <strong>মোট চালান সংখ্যা:</strong> {s.totalInvoices} টি
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase">মোট ক্রয়</span>
                      <p className="text-sm font-bold text-slate-900">
                        ৳{s.totalPurchases.toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 font-bold uppercase">কোম্পানি দেনা</span>
                      <p className="text-base font-black text-purple-700">
                        ৳{s.totalDue.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    {s.totalDue > 0 && (
                      <button
                        onClick={() => {
                          setSelectedSupplierForPay(s)
                          setSupplierPayAmount(s.totalDue)
                          setSupplierPayMethod('CASH')
                          setSupplierPayNotes(`কোম্পানি দেনা পরিশোধ - ${s.company || s.name}`)
                          setPayModalOpen(true)
                        }}
                        className="flex-1 py-1.5 bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs rounded-lg shadow-sm flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <DollarSign size={13} />
                        দেনা পরিশোধ
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setSelectedSupplierForStatement(s)
                        setStatementModalOpen(true)
                      }}
                      className="flex-1 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs rounded-lg border border-indigo-200 flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileText size={13} />
                      বিবরণী খাতা
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ============================================================
            1. NEW PURCHASE / STOCK-IN MODAL
        ============================================================ */}
        {purchaseModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <PackageCheck className="text-amber-500" size={20} />
                  নতুন কোম্পানি চালান / স্টক ক্রয় এন্ট্রি (Stock In)
                </h3>
                <button
                  onClick={() => setPurchaseModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreatePurchase} className="space-y-4 text-xs flex-1 overflow-y-auto pr-1">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    সাপ্লায়ার / ডিস্ট্রিবিউটর কোম্পানি <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedSupplierId}
                    onChange={(e) => setSelectedSupplierId(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white focus:outline-none"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.company || s.name} ({s.name})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Multi-item Row Adder */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="block font-bold text-slate-700">
                      চালানের পণ্য তালিকা (Items in Challan):
                    </label>
                    <button
                      type="button"
                      onClick={addItemRow}
                      className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 bg-indigo-50 px-2 py-1 rounded"
                    >
                      <Plus size={13} />
                      আরেকটি মডেল যোগ
                    </button>
                  </div>

                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {purchaseItems.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-12 gap-2 items-center"
                      >
                        <div className="col-span-5">
                          <label className="text-[10px] text-slate-500 font-bold block mb-0.5">
                            প্রোডাক্ট মডেল
                          </label>
                          <select
                            value={item.productId}
                            onChange={(e) => handleItemChange(idx, 'productId', e.target.value)}
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white font-semibold text-xs focus:outline-none"
                          >
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.brand?.name || 'ব্র্যান্ড'})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="col-span-2">
                          <label className="text-[10px] text-slate-500 font-bold block mb-0.5">
                            পরিমাণ (পিস)
                          </label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={item.quantity}
                            onChange={(e) =>
                              handleItemChange(idx, 'quantity', Number(e.target.value))
                            }
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white font-black text-slate-900 focus:outline-none"
                          />
                        </div>

                        <div className="col-span-3">
                          <label className="text-[10px] text-slate-500 font-bold block mb-0.5">
                            একক ক্রয়মূল্য (৳)
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={item.unitPrice}
                            onChange={(e) =>
                              handleItemChange(idx, 'unitPrice', Number(e.target.value))
                            }
                            className="w-full p-2 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 focus:outline-none"
                          />
                        </div>

                        <div className="col-span-2 flex items-center justify-between pt-4">
                          <span className="font-bold text-slate-800 text-[11px]">
                            ৳{(item.quantity * item.unitPrice).toLocaleString()}
                          </span>
                          {purchaseItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeItemRow(idx)}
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

                {/* Subtotal, Paid, Due */}
                <div className="p-3 bg-slate-100 rounded-xl border border-slate-200 grid grid-cols-3 gap-3">
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold">মোট চালানের বিল:</span>
                    <p className="text-base font-black text-slate-900">
                      ৳{newPurchaseSubtotal.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-600 font-bold block mb-0.5">
                      নগদ / ব্যাংক প্রদান:
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={newPurchaseSubtotal}
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(Number(e.target.value))}
                      className="w-full p-1.5 rounded-lg border border-emerald-400 bg-white font-black text-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-bold">কোম্পানি বাকি:</span>
                    <p className="text-base font-black text-purple-700">
                      ৳{newPurchaseDue.toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">পেমেন্ট মেথড</label>
                    <select
                      value={paymentMethod}
                      onChange={(e: any) => setPaymentMethod(e.target.value)}
                      className="w-full p-2.5 rounded-lg border border-slate-300 bg-white font-bold focus:outline-none"
                    >
                      <option value="CASH">💵 নগদ (Cash Drawer)</option>
                      <option value="BANK">🏦 ব্যাংক একাউন্ট (Bank Transfer/Check)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">চালান নম্বর / নোট</label>
                    <input
                      type="text"
                      value={purchaseNotes}
                      onChange={(e) => setPurchaseNotes(e.target.value)}
                      placeholder="যেমন: Singer চালান নং INV-9988"
                      className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-[11px] text-amber-900 space-y-1">
                  <p className="font-bold">ℹ️ অটোমেটিক সিরিয়াল ও মুভিং এভারেজ কস্ট (WAC):</p>
                  <p>
                    চালান এন্ট্রি নিশ্চিত করার সাথে সাথে স্টকের প্রতিটি ইউনিটের জন্য বারকোডেড সিরিয়াল নম্বর তৈরি হবে এবং ইনভেন্টরির গড় ক্রয়মূল্য আপডেট হবে।
                  </p>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setPurchaseModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={purchaseSubmitting}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 font-black text-slate-950 shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {purchaseSubmitting ? 'সংরক্ষণ ও স্টক ইন হচ্ছে...' : 'সংরক্ষণ ও স্টক ইন নিশ্চিত করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            2. NEW SUPPLIER MODAL
        ============================================================ */}
        {supplierModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Building2 size={20} className="text-amber-500" />
                  নতুন কোম্পানি / সাপ্লায়ার নিবন্ধন
                </h3>
                <button
                  onClick={() => setSupplierModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCreateSupplier} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    কোম্পানির নাম <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={supplierFormData.company}
                    onChange={(e) =>
                      setSupplierFormData({ ...supplierFormData, company: e.target.value })
                    }
                    placeholder="যেমন: Walton Hi-Tech Industries PLC"
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-bold focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    যোগাযোগকারী ব্যক্তি / ডিপোর নাম <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={supplierFormData.name}
                    onChange={(e) =>
                      setSupplierFormData({ ...supplierFormData, name: e.target.value })
                    }
                    placeholder="যেমন: Walton Plaza Distribution Hub"
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">হটলাইন / মোবাইল</label>
                    <input
                      type="text"
                      value={supplierFormData.phone}
                      onChange={(e) =>
                        setSupplierFormData({ ...supplierFormData, phone: e.target.value })
                      }
                      placeholder="০৯৬০৬..."
                      className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">ইমেইল</label>
                    <input
                      type="email"
                      value={supplierFormData.email}
                      onChange={(e) =>
                        setSupplierFormData({ ...supplierFormData, email: e.target.value })
                      }
                      placeholder="info@company.com"
                      className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ওয়্যারহাউজ বা অফিসের ঠিকানা</label>
                  <input
                    type="text"
                    value={supplierFormData.address}
                    onChange={(e) =>
                      setSupplierFormData({ ...supplierFormData, address: e.target.value })
                    }
                    placeholder="যেমন: চন্দ্রা, গাজীপুর"
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSupplierModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={supplierSubmitting}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 font-black text-slate-950 shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {supplierSubmitting ? 'সংরক্ষণ হচ্ছে...' : 'সাপ্লায়ার যুক্ত করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            3. PAY SUPPLIER MODAL (কোম্পানি দেনা পরিশোধ)
        ============================================================ */}
        {payModalOpen && selectedSupplierForPay && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <DollarSign size={20} className="text-purple-700" />
                  কোম্পানি দেনা পরিশোধ (Pay Supplier)
                </h3>
                <button
                  onClick={() => setPayModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 flex justify-between items-center text-xs">
                <div>
                  <span className="text-[10px] text-purple-700 font-bold">কোম্পানি:</span>
                  <p className="text-sm font-bold text-slate-900">
                    {selectedSupplierForPay.company || selectedSupplierForPay.name}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-purple-700 font-bold">বর্তমান দেনা:</span>
                  <p className="text-base font-black text-purple-700">
                    ৳{selectedSupplierForPay.totalDue.toLocaleString()}
                  </p>
                </div>
              </div>

              <form onSubmit={handlePaySupplier} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    পরিশোধের পরিমাণ (৳) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={selectedSupplierForPay.totalDue}
                    required
                    value={supplierPayAmount}
                    onChange={(e) => setSupplierPayAmount(Number(e.target.value))}
                    className="w-full text-lg font-black p-2.5 rounded-lg border border-purple-400 bg-purple-50 text-purple-900 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">পেমেন্ট মেথড</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSupplierPayMethod('CASH')}
                      className={`p-2.5 rounded-lg font-bold border transition-all ${
                        supplierPayMethod === 'CASH'
                          ? 'bg-amber-400 text-slate-950 border-amber-500 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      💵 ক্যাশ ড্রয়ার (Cash)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSupplierPayMethod('BANK')}
                      className={`p-2.5 rounded-lg font-bold border transition-all ${
                        supplierPayMethod === 'BANK'
                          ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      🏦 ব্যাংক চেক/ট্রান্সফার
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ভাউচার নোট / চেক নং</label>
                  <input
                    type="text"
                    value={supplierPayNotes}
                    onChange={(e) => setSupplierPayNotes(e.target.value)}
                    placeholder="যেমন: চেক নং #CHQ-8890 বা ব্যাংক ডিপোজিট"
                    className="w-full p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600 space-y-1">
                  <p className="font-bold text-slate-800">ℹ️ ডাবল-এন্ট্রি লেজার পোস্টিং:</p>
                  <p>
                    ডেবিট: Accounts Payable (2010) • ক্রেডিট: Cash/Bank (1010/1020)। কোম্পানি দেনা কমবে এবং ব্যালেন্স শিট সমন্বয় হবে।
                  </p>
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setPayModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={paySubmitting}
                    className="flex-1 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 font-black text-white shadow flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {paySubmitting ? 'পরিশোধ হচ্ছে...' : 'পেমেন্ট নিশ্চিত করুন'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            4. VIEW INVOICE MODAL (চালান মেমো ও সিরিয়াল ভিউ)
        ============================================================ */}
        {invoiceModalOpen && selectedInvoice && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Receipt className="text-indigo-600" size={20} />
                  চালান মেমো বিস্তারিত (Purchase Invoice)
                </h3>
                <button
                  onClick={() => setInvoiceModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Printable Voucher */}
              <div
                id="printable-purchase-voucher"
                className="p-4 border border-slate-200 rounded-xl bg-slate-50 space-y-3 text-xs"
              >
                <div className="flex justify-between items-start pb-2 border-b border-slate-300">
                  <div>
                    <h2 className="text-sm font-black text-slate-900">Royal Taj Electronic</h2>
                    <p className="text-[10px] text-slate-500">কোম্পানি চালান ও স্টক রিসিট ভাউচার</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold text-indigo-700 text-xs">
                      {selectedInvoice.reference}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      তারিখ: {new Date(selectedInvoice.purchaseDate).toLocaleDateString('en-GB')}
                    </p>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">সাপ্লায়ার / কোম্পানি:</span>
                  <p className="font-bold text-slate-900">
                    {selectedInvoice.supplier?.company || selectedInvoice.supplier?.name}
                  </p>
                </div>

                {/* Items */}
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 font-bold text-[10px]">
                      <tr>
                        <th className="py-2 px-2.5">মডেল ও বিবরণ</th>
                        <th className="py-2 px-2.5 text-center">পরিমাণ</th>
                        <th className="py-2 px-2.5 text-right">দর (৳)</th>
                        <th className="py-2 px-2.5 text-right">মোট (৳)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {selectedInvoice.items?.map((item: any) => (
                        <tr key={item.id}>
                          <td className="py-2 px-2.5 font-bold text-slate-900">
                            {item.product?.name}
                            {item.serialNumbers && (
                              <span className="block font-mono font-normal text-[9px] text-slate-400">
                                সিরিয়াল: {item.serialNumbers}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2.5 text-center font-bold">{item.quantity} টি</td>
                          <td className="py-2 px-2.5 text-right">
                            ৳{Number(item.unitPrice).toLocaleString()}
                          </td>
                          <td className="py-2 px-2.5 text-right font-black">
                            ৳{Number(item.totalPrice).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="p-2.5 bg-slate-100 rounded-lg space-y-1 text-[11px]">
                  <div className="flex justify-between font-bold">
                    <span>মোট চালানের মূল্য:</span>
                    <span>৳{Number(selectedInvoice.totalAmount).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>পরিশোধিত টাকা:</span>
                    <span>৳{Number(selectedInvoice.paidAmount).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-purple-700 font-black">
                    <span>কোম্পানি বকেয়া:</span>
                    <span>৳{Number(selectedInvoice.dueAmount).toLocaleString()}</span>
                  </div>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setInvoiceModalOpen(false)}
                  className="flex-1 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  বন্ধ করুন
                </button>
                <button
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
            5. SUPPLIER STATEMENT MODAL (কোম্পানি খাতা বিবরণী)
        ============================================================ */}
        {statementModalOpen && selectedSupplierForStatement && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <FileText className="text-indigo-600" size={20} />
                    কোম্পানি লেজার খাতা বিবরণী (Supplier Statement)
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {selectedSupplierForStatement.company || selectedSupplierForStatement.name}
                  </p>
                </div>
                <button
                  onClick={() => setStatementModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">মোট ক্রয়</span>
                  <p className="text-base font-black text-slate-900">
                    ৳{selectedSupplierForStatement.totalPurchases.toLocaleString()}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">মোট পরিশোধ</span>
                  <p className="text-base font-black text-emerald-700">
                    ৳{(selectedSupplierForStatement.totalPurchases - selectedSupplierForStatement.totalDue).toLocaleString()}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">বর্তমান দেনা বাকি</span>
                  <p className="text-base font-black text-purple-700">
                    ৳{selectedSupplierForStatement.totalDue.toLocaleString()}
                  </p>
                </div>
              </div>

              {/* Payments History */}
              <div className="flex-1 overflow-y-auto max-h-72 space-y-2 pr-1">
                <h4 className="font-bold text-xs text-slate-800">কোম্পানিকে পরিশোধের ইতিহাস (Payment Vouchers):</h4>
                {selectedSupplierForStatement.payments?.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">কোনো পেমেন্ট ভাউচার পাওয়া যায়নি</p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-700 font-bold text-[11px]">
                        <tr>
                          <th className="py-2 px-3">তারিখ</th>
                          <th className="py-2 px-3">ভাউচার নং</th>
                          <th className="py-2 px-3 text-right">পরিশোধ (৳)</th>
                          <th className="py-2 px-3 text-center">মাধ্যম</th>
                          <th className="py-2 px-3">নোট</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {selectedSupplierForStatement.payments?.map((pm: any) => (
                          <tr key={pm.id}>
                            <td className="py-2 px-3 text-slate-600">
                              {new Date(pm.paymentDate).toLocaleDateString('en-GB')}
                            </td>
                            <td className="py-2 px-3 font-mono font-bold text-purple-700">
                              {pm.reference}
                            </td>
                            <td className="py-2 px-3 text-right font-black text-emerald-700">
                              ৳{pm.amount.toLocaleString()}
                            </td>
                            <td className="py-2 px-3 text-center font-bold text-slate-700">
                              {pm.paymentMethod}
                            </td>
                            <td className="py-2 px-3 text-slate-500">{pm.notes || '-'}</td>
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
      </div>
    </DashboardShell>
  )
}
