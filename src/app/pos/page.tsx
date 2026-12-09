'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell, { useAuthPermissions } from '@/components/layout/DashboardShell'
import {
  ShoppingCart,
  Search,
  Plus,
  Trash2,
  Printer,
  CheckCircle2,
  Calendar,
  UserPlus,
  CreditCard,
  Barcode,
  Layers,
  X,
  ShieldCheck,
} from 'lucide-react'

export default function PosPage() {
  const { canGiveDiscount } = useAuthPermissions()
  const [products, setProducts] = useState<any[]>([])
  const [customers, setCustomers] = useState<any[]>([])
  const [selectedCustomer, setSelectedCustomer] = useState<string>('')
  const [saleType, setSaleType] = useState<'CASH' | 'CREDIT' | 'INSTALLMENT'>('CASH')
  const [selectedBrand, setSelectedBrand] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [cart, setCart] = useState<any[]>([])
  const [discountType, setDiscountType] = useState<'AMOUNT' | 'PERCENT'>('AMOUNT')
  const [discountInput, setDiscountInput] = useState<number>(0)
  const [paidAmount, setPaidAmount] = useState<number>(0)
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BKASH' | 'NAGAD' | 'BANK'>('CASH')

  // Installment Config
  const [installmentsCount, setInstallmentsCount] = useState<number>(12)
  const [frequency, setFrequency] = useState<'MONTHLY' | 'WEEKLY'>('MONTHLY')

  // Quick Add Customer Modal
  const [customerModalOpen, setCustomerModalOpen] = useState(false)
  const [newCustName, setNewCustName] = useState('')
  const [newCustPhone, setNewCustPhone] = useState('')
  const [newCustNid, setNewCustNid] = useState('')
  const [newCustAddress, setNewCustAddress] = useState('')
  const [guarantorName, setGuarantorName] = useState('')
  const [guarantorPhone, setGuarantorPhone] = useState('')
  const [guarantorRelation, setGuarantorRelation] = useState('')

  const [loading, setLoading] = useState(false)
  const [invoiceSuccess, setInvoiceSuccess] = useState<any>(null)
  const [memoModalOpen, setMemoModalOpen] = useState(false)
  const [completedItemsSnapshot, setCompletedItemsSnapshot] = useState<any[]>([])
  const [returnPolicy, setReturnPolicy] = useState<any>(null)

  const loadData = () => {
    fetch('/api/products')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) setProducts(res.data)
      })

    fetch('/api/customers')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setCustomers(res.data)
        }
      })

    fetch('/api/returns?policyOnly=1')
      .then((res) => res.json())
      .then((res) => {
        if (res.success && res.data?.policy) {
          setReturnPolicy(res.data.policy)
        }
      })
      .catch(() => {})
  }

  useEffect(() => {
    loadData()
  }, [])

  const addToCart = (product: any) => {
    if (product.stockQuantity <= 0) {
      alert('এই পণ্যটি বর্তমানে শোরুমে স্টকে নেই!')
      return
    }

    const existing = cart.find((i) => i.productId === product.id)
    if (existing) {
      if (existing.quantity >= product.stockQuantity) {
        alert('শোরুমের বর্তমান স্টকের চেয়ে বেশি সিলেক্ট করা সম্ভব নয়!')
        return
      }
      setCart(
        cart.map((i) =>
          i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i
        )
      )
    } else {
      setCart([
        ...cart,
        {
          productId: product.id,
          name: product.name,
          sku: product.sku,
          brand: product.brand,
          unitPrice: product.sellingPrice,
          quantity: 1,
          selectedSerial: product.availableSerials?.[0] || '',
          availableSerials: product.availableSerials || [],
          warrantyMonths: product.warrantyMonths || 0,
        },
      ])
    }
  }

  const updateQuantity = (productId: string, qty: number) => {
    if (qty <= 0) {
      setCart(cart.filter((i) => i.productId !== productId))
    } else {
      setCart(
        cart.map((i) => (i.productId === productId ? { ...i, quantity: qty } : i))
      )
    }
  }

  const updateSerial = (productId: string, serial: string) => {
    setCart(
      cart.map((i) => (i.productId === productId ? { ...i, selectedSerial: serial } : i))
    )
  }

  const subtotal = cart.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  const rawDiscount =
    discountType === 'PERCENT'
      ? Math.round((subtotal * Math.min(100, Math.max(0, Number(discountInput || 0)))) / 100)
      : Math.max(0, Number(discountInput || 0))
  const discount = canGiveDiscount ? Math.min(subtotal, rawDiscount) : 0
  const netTotal = Math.max(0, subtotal - discount)
  const due = Math.max(0, netTotal - paidAmount)

  // Auto-fill paidAmount
  useEffect(() => {
    if (saleType === 'CASH') {
      setPaidAmount(netTotal)
    } else if (saleType === 'INSTALLMENT') {
      setPaidAmount(Math.round(netTotal * 0.25)) // 25% down payment standard
    } else {
      setPaidAmount(0) // Credit sale initial 0
    }
  }, [saleType, netTotal])

  // Quick Customer Creation
  const handleQuickCustomerCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCustName || !newCustPhone) {
      alert('কাস্টমারের নাম ও মোবাইল নম্বর দেওয়া বাধ্যতামূলক!')
      return
    }

    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCustName,
          phone: newCustPhone,
          nid: newCustNid,
          address: newCustAddress,
          guarantor: guarantorName
            ? {
                name: guarantorName,
                phone: guarantorPhone,
                relation: guarantorRelation,
              }
            : undefined,
        }),
      })

      const result = await res.json()
      if (result.success) {
        alert('নতুন কাস্টমার সফলভাবে যুক্ত হয়েছে!')
        const safeCustomer = {
          ...result.data,
          totalDue: Number(result.data.totalDue || 0),
        }
        setCustomers((prev) => [safeCustomer, ...prev])
        setSelectedCustomer(safeCustomer.id)
        setCustomerModalOpen(false)
        setNewCustName('')
        setNewCustPhone('')
        setNewCustNid('')
        setNewCustAddress('')
        setGuarantorName('')
        setGuarantorPhone('')
        setGuarantorRelation('')
      } else {
        alert(`ত্রুটি: ${result.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    }
  }

  const handleCompleteSale = async () => {
    if (cart.length === 0) {
      alert('কার্টে কোনো পণ্য নেই!')
      return
    }

    if ((saleType === 'CREDIT' || saleType === 'INSTALLMENT') && !selectedCustomer) {
      alert('বাকি অথবা কিস্তিতে বিক্রির ক্ষেত্রে অবশ্যই কাস্টমার নির্বাচন করতে হবে!')
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: selectedCustomer || undefined,
          saleType,
          items: cart.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            serialNumbers: i.selectedSerial ? [i.selectedSerial] : undefined,
          })),
          discount,
          paidAmount,
          paymentMethod,
          installmentPlan:
            saleType === 'INSTALLMENT'
              ? {
                  numberOfInstallments: installmentsCount,
                  frequency,
                  serviceChargePercent: 0,
                }
              : undefined,
        }),
      })

      const data = await res.json()
      if (data.success) {
        setCompletedItemsSnapshot([...cart])
        setInvoiceSuccess(data.data)
        setMemoModalOpen(true) // Auto-open clean printable cash memo!
        setCart([])
        setDiscountInput(0)
        loadData() // Refresh stock counts
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`বিক্রি সম্পন্ন করতে ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  const brandOptions = ['ALL', 'Singer', 'Walton', 'Beko', 'Vision', 'Marcel', 'Jamuna', 'Minister']

  const filteredProducts = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.brand.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesBrand = selectedBrand === 'ALL' || p.brand === selectedBrand
    return matchesSearch && matchesBrand
  })

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Header & Sale Mode Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-black text-slate-900">
              বিক্রয় পয়েন্ট (Sales POS & Cash Memo)
            </h1>
            <p className="text-xs text-slate-500">
              নগদ বিক্রি, বাকি খাতা বা সহজ কিস্তিতে পণ্য বিক্রয় ও মেমো প্রস্তুতকারক
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-200/90 p-1.5 rounded-xl shadow-inner self-start sm:self-auto">
            {(['CASH', 'CREDIT', 'INSTALLMENT'] as const).map((type) => (
              <button
                key={type}
                onClick={() => setSaleType(type)}
                className={`text-xs font-black px-4 py-2 rounded-lg transition-all ${
                  saleType === type
                    ? 'bg-amber-400 text-slate-950 shadow-md scale-102'
                    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                }`}
              >
                {type === 'CASH'
                  ? '💵 নগদ (Cash)'
                  : type === 'CREDIT'
                  ? '📝 বাকি (Credit)'
                  : '📅 কিস্তি (Installment)'}
              </button>
            ))}
          </div>
        </div>

        {/* Invoice Success Alert & View Memo Button */}
        {invoiceSuccess && (
          <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-300 flex items-center justify-between shadow-sm animate-in fade-in">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700">
                <CheckCircle2 size={24} />
              </div>
              <div>
                <p className="text-sm font-black text-emerald-950">
                  বিক্রি সফলভাবে সম্পন্ন হয়েছে! মেমো নম্বর: #{invoiceSuccess.invoiceNumber}
                </p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  মোট বিল: ৳{invoiceSuccess.totalAmount.toLocaleString()} • জমা: ৳
                  {invoiceSuccess.paidAmount.toLocaleString()} • বাকি: ৳
                  {invoiceSuccess.dueAmount.toLocaleString()}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setMemoModalOpen(true)}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black px-4 py-2.5 rounded-xl shadow transition-all cursor-pointer"
              >
                <Printer size={16} />
                ক্যাশ মেমো দেখুন ও প্রিন্ট করুন
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Product Catalog Selection (7 cols) */}
          <div className="lg:col-span-7 space-y-3.5">
            {/* Search & Barcode Input */}
            <div className="relative">
              <Search
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="মডেল নাম, বারকোড অথবা ব্র্যান্ড (Singer, Walton) দিয়ে সার্চ করুন..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white shadow-sm"
              />
            </div>

            {/* Brand Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {brandOptions.map((brand) => (
                <button
                  key={brand}
                  onClick={() => setSelectedBrand(brand)}
                  className={`text-xs font-bold px-3 py-1.5 rounded-lg whitespace-nowrap transition-all ${
                    selectedBrand === brand
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {brand === 'ALL' ? 'সব ব্র্যান্ড' : brand}
                </button>
              ))}
            </div>

            {/* Product Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[560px] overflow-y-auto pr-1">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className="p-3.5 bg-white rounded-xl border border-slate-200 hover:border-amber-400 hover:shadow-md cursor-pointer transition-all flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1">
                      <span className="text-indigo-600 font-extrabold">{p.brand}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] ${
                          p.stockQuantity > 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        স্টক: {p.stockQuantity} টি
                      </span>
                    </div>
                    <h3 className="text-xs font-bold text-slate-900 line-clamp-2 group-hover:text-amber-600 transition-colors">
                      {p.name}
                    </h3>
                  </div>

                  <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100">
                    <p className="text-sm font-black text-slate-900">
                      ৳{p.sellingPrice.toLocaleString()}
                    </p>
                    <span className="w-7 h-7 rounded-lg bg-amber-50 group-hover:bg-amber-400 text-slate-700 group-hover:text-slate-950 flex items-center justify-center text-sm font-black transition-all">
                      +
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Cart & Billing Engine (5 cols) */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between shadow-sm space-y-4">
            <div className="space-y-3.5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShoppingCart size={18} className="text-amber-500" />
                  বিক্রয় কার্ট ও ক্যাশ মেমো
                </h2>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  {cart.length} টি পণ্য
                </span>
              </div>

              {/* Customer Selector & Quick Add Button */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">
                    ক্রেতা নির্বাচন (Customer)
                    {(saleType === 'CREDIT' || saleType === 'INSTALLMENT') && (
                      <span className="text-rose-600 ml-1">*বাধ্যতামূলক</span>
                    )}
                  </label>
                  <button
                    onClick={() => setCustomerModalOpen(true)}
                    className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus size={13} />
                    নতুন কাস্টমার যোগ
                  </button>
                </div>
                <select
                  value={selectedCustomer}
                  onChange={(e) => setSelectedCustomer(e.target.value)}
                  className="w-full text-xs font-bold p-2.5 rounded-xl border border-slate-300 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  <option value="">সাধারণ নগদ ক্রেতা (Cash Customer)</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone}) - বর্তমান বাকি: ৳{Number(c.totalDue || 0).toLocaleString()}
                    </option>
                  ))}
                </select>
              </div>

              {/* Cart Items with Serial Selector */}
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {cart.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-xs border-2 border-dashed border-slate-200 rounded-xl">
                    বাম পাশ থেকে প্রোডাক্টে ক্লিক করে কার্টে যোগ করুন
                  </div>
                ) : (
                  cart.map((item) => (
                    <div
                      key={item.productId}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1 pr-2">
                          <p className="text-xs font-bold text-slate-900 truncate">{item.name}</p>
                          <p className="text-[11px] text-slate-500">
                            ৳{item.unitPrice.toLocaleString()} × {item.quantity} ={' '}
                            <span className="font-bold text-slate-900">
                              ৳{(item.unitPrice * item.quantity).toLocaleString()}
                            </span>
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                            className="w-6 h-6 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center text-xs font-bold"
                          >
                            -
                          </button>
                          <span className="text-xs font-bold text-slate-900 px-1">
                            {item.quantity}
                          </span>
                          <button
                            onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                            className="w-6 h-6 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center text-xs font-bold"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      {/* Serial Number Picker for High Value Electronics */}
                      {item.availableSerials?.length > 0 && (
                        <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60 text-[11px]">
                          <span className="text-slate-500 font-semibold flex items-center gap-1">
                            <Barcode size={13} />
                            সিরিয়াল:
                          </span>
                          <select
                            value={item.selectedSerial}
                            onChange={(e) => updateSerial(item.productId, e.target.value)}
                            className="flex-1 text-[11px] font-mono font-bold p-1 rounded border border-slate-300 bg-white"
                          >
                            {item.availableSerials.map((s: string) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Installment Plan Customizer */}
              {saleType === 'INSTALLMENT' && (
                <div className="p-3 rounded-xl bg-purple-50/80 border border-purple-200 space-y-2.5">
                  <p className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                    <Calendar size={14} />
                    কিস্তি প্ল্যান নির্ধারণ (Installment Schedule)
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-[11px] font-semibold text-purple-800">
                        কিস্তির সংখ্যা
                      </label>
                      <select
                        value={installmentsCount}
                        onChange={(e) => setInstallmentsCount(Number(e.target.value))}
                        className="w-full text-xs font-bold p-1.5 rounded-lg border border-purple-300 bg-white"
                      >
                        <option value={3}>৩ মাস (3 Months)</option>
                        <option value={6}>৬ মাস (6 Months)</option>
                        <option value={9}>৯ মাস (9 Months)</option>
                        <option value={12}>১২ মাস (12 Months)</option>
                        <option value={18}>১৮ মাস (18 Months)</option>
                        <option value={24}>২৪ মাস (24 Months)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-purple-800">
                        প্রতি কিস্তির টাকা
                      </label>
                      <div className="p-1.5 bg-white rounded-lg border border-purple-300 text-xs font-black text-purple-900 text-center">
                        ৳{due > 0 ? Math.ceil(due / installmentsCount).toLocaleString() : 0}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Payment Method Selector */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  পেমেন্ট মাধ্যম (Payment Method)
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['CASH', 'BKASH', 'NAGAD', 'BANK'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`text-[11px] font-bold py-1.5 rounded-lg border transition-all ${
                        paymentMethod === method
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {method === 'CASH'
                        ? 'ক্যাশ'
                        : method === 'BKASH'
                        ? 'বিকাশ'
                        : method === 'NAGAD'
                        ? 'নগদ MFS'
                        : 'ব্যাংক'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Calculation Summary */}
              <div className="pt-2 border-t border-slate-200 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>মোট বিক্রয় মূল্য (Subtotal):</span>
                  <span className="font-bold text-slate-900">৳{subtotal.toLocaleString()}</span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-slate-600 gap-2">
                    <span className="font-semibold">ডিসকাউন্ট (ছাড়):</span>
                    {canGiveDiscount ? (
                      <div className="flex items-center gap-1">
                        <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden text-[10px] font-bold">
                          <button
                            type="button"
                            onClick={() => setDiscountType('AMOUNT')}
                            className={`px-2 py-1 cursor-pointer ${
                              discountType === 'AMOUNT'
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white text-slate-600'
                            }`}
                          >
                            ৳
                          </button>
                          <button
                            type="button"
                            onClick={() => setDiscountType('PERCENT')}
                            className={`px-2 py-1 cursor-pointer ${
                              discountType === 'PERCENT'
                                ? 'bg-indigo-600 text-white'
                                : 'bg-white text-slate-600'
                            }`}
                          >
                            %
                          </button>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={discountType === 'PERCENT' ? 100 : subtotal}
                          value={discountInput || ''}
                          onChange={(e) => setDiscountInput(Math.max(0, Number(e.target.value)))}
                          className="w-20 text-right p-1 rounded-lg border border-slate-300 font-bold text-slate-900 focus:outline-none"
                          placeholder="0"
                        />
                      </div>
                    ) : (
                      <span className="text-[10px] font-bold text-slate-400">
                        ম্যানেজার/অ্যাডমিন অনুমোদিত
                      </span>
                    )}
                  </div>
                  {discount > 0 && discountType === 'PERCENT' && (
                    <p className="text-[10px] text-right font-bold text-rose-600">
                      ছাড় পরিমাণ: - ৳{discount.toLocaleString()}
                    </p>
                  )}
                </div>

                <div className="flex justify-between text-sm font-black text-slate-900 pt-1 border-t border-slate-100">
                  <span>সর্বমোট বিল (Net Total):</span>
                  <span className="text-amber-600">৳{netTotal.toLocaleString()}</span>
                </div>

                <div className="flex items-center justify-between text-slate-600 pt-1">
                  <span className="font-bold text-emerald-800">
                    {saleType === 'INSTALLMENT' ? 'ডাউন পেমেন্ট (জমা):' : 'নগদ জমা (Paid):'}
                  </span>
                  <input
                    type="number"
                    value={paidAmount || ''}
                    onChange={(e) => setPaidAmount(Number(e.target.value))}
                    className="w-28 text-right p-1.5 rounded-lg border border-emerald-400 font-black text-emerald-800 bg-emerald-50 focus:outline-none"
                  />
                </div>

                <div className="flex justify-between text-xs font-bold text-rose-600 pt-1">
                  <span>অবশিষ্ট বাকি / কিস্তি পাওনা:</span>
                  <span>৳{due.toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* Confirm Sale Button */}
            <button
              onClick={handleCompleteSale}
              disabled={loading || cart.length === 0}
              className={`w-full py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all ${
                cart.length > 0 && !loading
                  ? 'bg-amber-400 hover:bg-amber-500 text-slate-950 shadow-md cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              {loading ? 'প্রসেসিং হচ্ছে...' : 'বিক্রি সম্পন্ন ও মেমো তৈরি করুন (Confirm)'}
            </button>
          </div>
        </div>

        {/* QUICK ADD CUSTOMER MODAL */}
        {customerModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <UserPlus size={18} className="text-indigo-600" />
                  নতুন গ্রাহক এন্ট্রি (Customer Entry)
                </h3>
                <button
                  onClick={() => setCustomerModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 font-bold"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleQuickCustomerCreate} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    গ্রাহকের নাম <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    placeholder="যেমন: মোঃ রফিকুল ইসলাম"
                    className="w-full p-2 rounded-lg border border-slate-300 font-semibold focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      মোবাইল নম্বর <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={newCustPhone}
                      onChange={(e) => setNewCustPhone(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full p-2 rounded-lg border border-slate-300 font-semibold focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">জাতীয় পরিচয়পত্র (NID)</label>
                    <input
                      type="text"
                      value={newCustNid}
                      onChange={(e) => setNewCustNid(e.target.value)}
                      placeholder="NID নম্বর"
                      className="w-full p-2 rounded-lg border border-slate-300 font-mono focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">ঠিকানা</label>
                  <input
                    type="text"
                    value={newCustAddress}
                    onChange={(e) => setNewCustAddress(e.target.value)}
                    placeholder="গ্রাম/রোড, থানা, জেলা"
                    className="w-full p-2 rounded-lg border border-slate-300 focus:outline-none"
                  />
                </div>

                {/* Guarantor Details for Installments */}
                <div className="pt-2 border-t border-slate-200">
                  <p className="text-[11px] font-bold text-indigo-700 mb-2">
                    জামিনদার তথ্য (কিস্তির ক্ষেত্রে প্রয়োজনীয়):
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={guarantorName}
                      onChange={(e) => setGuarantorName(e.target.value)}
                      placeholder="জামিনদারের নাম"
                      className="p-1.5 rounded border border-slate-300 text-[11px]"
                    />
                    <input
                      type="text"
                      value={guarantorPhone}
                      onChange={(e) => setGuarantorPhone(e.target.value)}
                      placeholder="মোবাইল নম্বর"
                      className="p-1.5 rounded border border-slate-300 text-[11px]"
                    />
                    <input
                      type="text"
                      value={guarantorRelation}
                      onChange={(e) => setGuarantorRelation(e.target.value)}
                      placeholder="সম্পর্ক (ভাই/পিতা)"
                      className="p-1.5 rounded border border-slate-300 text-[11px]"
                    />
                  </div>
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setCustomerModalOpen(false)}
                    className="flex-1 py-2 rounded-lg border border-slate-300 font-bold text-slate-700 hover:bg-slate-100"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black shadow"
                  >
                    কাস্টমার সংরক্ষণ করুন
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        {/* DEDICATED PRINTABLE CASH MEMO MODAL */}
        {memoModalOpen && invoiceSuccess && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl relative">
              {/* Action Buttons (Hidden on Print) */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 print:hidden">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={20} className="text-emerald-600" />
                  <span className="font-bold text-sm text-slate-800">ক্যাশ মেমো প্রিভিউ</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-4 py-2 rounded-xl shadow flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer size={16} />
                    প্রিন্ট করুন (Print Memo)
                  </button>
                  <button
                    onClick={() => setMemoModalOpen(false)}
                    className="p-2 text-slate-400 hover:text-slate-600 rounded-lg font-bold"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* The Actual Clean Cash Memo Card (Targeted by #printable-cash-memo in print) */}
              <div
                id="printable-cash-memo"
                className="bg-white p-6 rounded-xl border border-slate-300 text-slate-900 font-sans space-y-4"
              >
                {/* Header with Showroom Identity */}
                <div className="text-center border-b-2 border-slate-900 pb-3">
                  <h1 className="text-2xl font-black tracking-tight text-slate-950">
                    Royal Taj Electronic
                  </h1>
                  <p className="text-xs font-semibold text-slate-600">ROYAL TAJ ELECTRONIC SHOWROOM</p>
                  <p className="text-xs text-slate-600">
                    ওয়ালটন, সিঙ্গার, বেকো, ভিশন ও মার্সেল পণ্যের অনুমোদিত বিক্রয় কেন্দ্র
                  </p>
                  <p className="text-xs text-slate-500">
                    দোকান # ১২-১৪, সেন্ট্রাল প্লাজা, ঢাকা • মোবাইল: ০১৭১১-১১১১১১, ০১৭০০-০০০০০০
                  </p>
                  <div className="inline-block mt-2 px-3 py-0.5 bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-black rounded uppercase">
                    {invoiceSuccess.sale?.saleType === 'INSTALLMENT'
                      ? 'কিস্তি ক্যাশ মেমো (INSTALLMENT MEMO)'
                      : invoiceSuccess.sale?.saleType === 'CREDIT'
                      ? 'বাকি বিক্রয় মেমো (CREDIT MEMO)'
                      : 'নগদ ক্যাশ মেমো (CASH MEMO)'}
                  </div>
                </div>

                {/* Customer & Invoice Meta Details */}
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <p>
                      <span className="font-bold text-slate-700">মেমো নং:</span>{' '}
                      <span className="font-mono font-black text-sm text-slate-900">
                        {invoiceSuccess.invoiceNumber}
                      </span>
                    </p>
                    <p>
                      <span className="font-bold text-slate-700">তারিখ:</span>{' '}
                      {new Date().toLocaleDateString('en-GB')}{' '}
                      {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                    <p>
                      <span className="font-bold text-slate-700">বিক্রয় প্রতিনিধি:</span> Royal Taj Electronic
                    </p>
                  </div>
                  <div className="text-right">
                    <p>
                      <span className="font-bold text-slate-700">ক্রেতার নাম:</span>{' '}
                      <span className="font-bold text-slate-900">
                        {customers.find((c) => c.id === selectedCustomer)?.name || 'নগদ ক্রেতা (Cash Customer)'}
                      </span>
                    </p>
                    <p>
                      <span className="font-bold text-slate-700">মোবাইল:</span>{' '}
                      {customers.find((c) => c.id === selectedCustomer)?.phone || 'N/A'}
                    </p>
                    <p>
                      <span className="font-bold text-slate-700">ঠিকানা:</span>{' '}
                      {customers.find((c) => c.id === selectedCustomer)?.address || 'শোরুম কাউন্টার'}
                    </p>
                  </div>
                </div>

                {/* Products Table with Serials */}
                <table className="w-full text-left text-xs border border-slate-300">
                  <thead className="bg-slate-100 text-slate-900 font-bold border-b border-slate-300">
                    <tr>
                      <th className="py-2 px-3 border-r border-slate-300 w-12 text-center">ক্র.নং</th>
                      <th className="py-2 px-3 border-r border-slate-300">পণ্যের বিবরণ ও সিরিয়াল নম্বর</th>
                      <th className="py-2 px-3 border-r border-slate-300 text-center w-16">পরিমাণ</th>
                      <th className="py-2 px-3 border-r border-slate-300 text-right w-24">দর (৳)</th>
                      <th className="py-2 px-3 text-right w-28">মোট (৳)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300">
                    {completedItemsSnapshot.map((item, idx) => (
                      <tr key={item.productId}>
                        <td className="py-2 px-3 border-r border-slate-300 text-center font-bold">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-300">
                          <p className="font-bold text-slate-900">{item.name}</p>
                          <p className="text-[11px] text-slate-600">
                            ব্র্যান্ড: {item.brand} • ওয়ারেন্টি: {item.warrantyMonths || 12} মাস
                          </p>
                          {item.selectedSerial && (
                            <p className="text-[11px] font-mono font-bold text-indigo-900 bg-slate-100 px-1.5 py-0.5 rounded inline-block mt-0.5">
                              S/N: {item.selectedSerial}
                            </p>
                          )}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-300 text-center font-bold">
                          {item.quantity} টি
                        </td>
                        <td className="py-2 px-3 border-r border-slate-300 text-right font-medium">
                          ৳{item.unitPrice.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-slate-900">
                          ৳{(item.unitPrice * item.quantity).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Financial Summary & Calculations */}
                <div className="flex justify-end pt-1">
                  <div className="w-64 space-y-1.5 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-200">
                      <span className="font-semibold text-slate-700">মোট বিক্রয় মূল্য:</span>
                      <span className="font-bold">
                        ৳{Number(invoiceSuccess.totalAmount + Number(invoiceSuccess.sale?.discount || 0)).toLocaleString()}
                      </span>
                    </div>
                    {Number(invoiceSuccess.sale?.discount || 0) > 0 && (
                      <div className="flex justify-between py-1 border-b border-slate-200 text-rose-700">
                        <span>বিশেষ ছাড় (Discount):</span>
                        <span>- ৳{Number(invoiceSuccess.sale?.discount || 0).toLocaleString()}</span>
                      </div>
                    )}
                    <div className="flex justify-between py-1.5 border-b border-slate-300 text-sm font-black text-slate-950">
                      <span>সর্বমোট বিল (Net Total):</span>
                      <span>৳{Number(invoiceSuccess.totalAmount).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200 text-emerald-800 font-bold">
                      <span>পরিশোধিত জমা (Paid):</span>
                      <span>৳{Number(invoiceSuccess.paidAmount).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between py-1.5 border-t border-slate-300 text-sm font-black text-rose-700">
                      <span>বাকি / কিস্তির টাকা:</span>
                      <span>৳{Number(invoiceSuccess.dueAmount).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Installment Schedule Box (if Installment Sale) */}
                {invoiceSuccess.installmentPlan && (
                  <div className="p-3 bg-slate-50 border border-slate-300 rounded-lg text-xs space-y-1">
                    <p className="font-bold text-slate-900">
                      কিস্তি পরিশোধের নিয়ম ও শর্তাবলী ({invoiceSuccess.installmentPlan.numberOfInstallments} মাস):
                    </p>
                    <p className="text-slate-600">
                      প্রতি মাসের নির্ধারিত তারিখে ৳{invoiceSuccess.installmentPlan.installmentAmount?.toLocaleString()} টাকা করে
                      পরিশোধ করতে হবে।
                    </p>
                  </div>
                )}

                {/* Return & Exchange Policy Box on Cash Memo */}
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700 space-y-0.5">
                  <p className="font-bold text-slate-900">
                    রিটার্ন ও এক্সচেঞ্জ পলিসি (
                    {returnPolicy?.returnPolicyEnabled === false
                      ? 'বর্তমানে বন্ধ'
                      : `${returnPolicy?.returnWindowDays ?? 7} দিনের মধ্যে প্রযোজ্য`}
                    ):
                  </p>
                  <p>
                    {returnPolicy?.returnConditionText ||
                      'পণ্য অক্ষত, অরিজিনাল প্যাকেজিং ও ক্যাশ মেমোসহ নির্ধারিত সময়ের মধ্যে রিটার্ন/এক্সচেঞ্জযোগ্য। ফিজিক্যাল ড্যামেজ বা ব্যবহৃত পণ্য ফেরত নেওয়া হয় না।'}
                    {Number(returnPolicy?.returnRestockingFeePercent || 0) > 0
                      ? ` (রিস্টকিং চার্জ: ${returnPolicy.returnRestockingFeePercent}%)`
                      : ''}
                  </p>
                </div>

                {/* Signatures & Footer Terms */}
                <div className="pt-8 grid grid-cols-2 gap-8 text-xs text-center border-t border-slate-200">
                  <div>
                    <div className="border-t border-dashed border-slate-400 w-40 mx-auto pt-1 font-bold text-slate-700">
                      ক্রেতার স্বাক্ষর
                    </div>
                  </div>
                  <div>
                    <div className="border-t border-dashed border-slate-400 w-40 mx-auto pt-1 font-bold text-slate-700">
                      কর্তৃপক্ষের স্বাক্ষর
                    </div>
                  </div>
                </div>

                <p className="text-center text-[10px] text-slate-500 pt-1">
                  * ওয়্যারেন্টি ও রিটার্ন সেবার জন্য এই ক্যাশ মেমোটি সংরক্ষণ করুন। আমাদের শোরুমে আসার জন্য ধন্যবাদ!
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardShell>
  )
}
