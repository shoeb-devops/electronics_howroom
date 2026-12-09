'use client'

import React, { useCallback, useEffect, useState } from 'react'
import DashboardShell from '@/components/layout/DashboardShell'
import { getRoleDisplayName } from '@/lib/roles'
import {
  History,
  Search,
  Download,
  RefreshCw,
  Users,
  Activity,
  ShieldAlert,
  Clock,
  Eye,
  X,
  Filter,
  RotateCcw,
  Globe,
} from 'lucide-react'
import * as XLSX from 'xlsx'

interface AuditLogRow {
  id: string
  userId: string
  user: {
    id: string
    fullName: string
    username: string
    role: string
  } | null
  action: string
  entity: string
  entityId: string | null
  oldValues: Record<string, any> | null
  newValues: Record<string, any> | null
  ipAddress: string | null
  createdAt: string
}

interface AuditUserOption {
  id: string
  fullName: string
  username: string
  role: string
  isActive: boolean
  lastLogin: string | null
}

interface UserActivityItem {
  userId: string
  fullName: string
  username: string
  role: string
  totalActions: number
  todayActions: number
}

const ACTION_LABELS: Record<string, { label: string; badge: string }> = {
  LOGIN: { label: 'লগইন (Login)', badge: 'bg-sky-50 text-sky-700 border-sky-200' },
  LOGOUT: { label: 'লগআউট (Logout)', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
  CREATE: { label: 'নতুন তৈরি (Create)', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CREATE_WITH_DISCOUNT: { label: 'ডিসকাউন্টসহ বিক্রি', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  UPDATE: { label: 'আপডেট/এডিট (Update)', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  PAYMENT: { label: 'পেমেন্ট আদায়/প্রদান', badge: 'bg-teal-50 text-teal-700 border-teal-200' },
  DISCOUNT: { label: 'ডিসকাউন্ট / মওকুফ', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  STOCK_IN: { label: 'স্টক ইন (Stock In)', badge: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
  STOCK_ADJUST: { label: 'স্টক অ্যাডজাস্ট/ড্যামেজ', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  REQUEST_RETURN: { label: 'রিটার্ন অনুরোধ', badge: 'bg-orange-50 text-orange-700 border-orange-200' },
  APPROVE: { label: 'অনুমোদন (Approve)', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECT: { label: 'বাতিল/প্রত্যাখ্যান', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  REVERSE: { label: 'রিভার্স (Reverse)', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  ACTIVATE: { label: 'ইউজার সক্রিয়', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  DEACTIVATE: { label: 'ইউজার নিষ্ক্রিয়', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
  BACKUP: { label: 'ডাটা ব্যাকআপ', badge: 'bg-violet-50 text-violet-700 border-violet-200' },
  CLEANUP: { label: 'অটো ক্লিনআপ (Cleanup)', badge: 'bg-teal-50 text-teal-700 border-teal-200' },
}

const ENTITY_LABELS: Record<string, string> = {
  Auth: 'লগইন সেশন (Auth)',
  Sale: 'বিক্রয় / POS (Sale)',
  Purchase: 'ক্রয় চালান (Purchase)',
  Supplier: 'সাপ্লায়ার (Supplier)',
  SupplierPayment: 'সাপ্লায়ার পেমেন্ট',
  Customer: 'গ্রাহক প্রোফাইল (Customer)',
  CustomerDue: 'গ্রাহক বাকি আদায়',
  InstallmentPlan: 'কিস্তি আদায় (Installment)',
  Product: 'পণ্য তালিকা (Product)',
  Stock: 'ইনভেন্টরি স্টক (Stock)',
  Expense: 'দৈনিক খরচ (Expense)',
  ExpenseCategory: 'খরচের খাত',
  WarrantyClaim: 'ওয়্যারেন্টি ক্লেইম',
  ServiceRepair: 'সার্ভিসিং / মেরামত',
  SaleReturn: 'বিক্রয় রিটার্ন',
  PurchaseReturn: 'ক্রয় রিটার্ন',
  User: 'স্টাফ ও রোল (User)',
  Setting: 'শোরুম সেটিংস (Setting)',
  CashAccount: 'ক্যাশ/ব্যাংক অ্যাকাউন্ট',
  Backup: 'ডাটাবেজ ব্যাকআপ',
  Maintenance: 'ডাটাবেজ মেইনটেন্যান্স',
}

function summarizeDetails(log: AuditLogRow): string {
  const v = log.newValues || log.oldValues
  if (!v) return log.entityId ? `ID: ${log.entityId}` : '-'

  const parts: string[] = []
  if (v.invoiceNumber) parts.push(`ইনভয়েস: ${v.invoiceNumber}`)
  if (v.reference) parts.push(`রেফারেন্স: ${v.reference}`)
  if (v.planRef) parts.push(`প্ল্যান: ${v.planRef}`)
  if (v.name) parts.push(`নাম: ${v.name}`)
  if (v.customerName) parts.push(`গ্রাহক: ${v.customerName}`)
  if (v.username) parts.push(`@${v.username}`)
  if (v.category) parts.push(`খাত: ${v.category}`)
  if (v.totalAmount !== undefined) parts.push(`মোট: ৳${Number(v.totalAmount).toLocaleString()}`)
  if (v.amount !== undefined) parts.push(`টাকা: ৳${Number(v.amount).toLocaleString()}`)
  if (v.cashPaid !== undefined) parts.push(`আদায়: ৳${Number(v.cashPaid).toLocaleString()}`)
  if (v.discount !== undefined && Number(v.discount) > 0) {
    parts.push(`ডিসকাউন্ট: ৳${Number(v.discount).toLocaleString()}`)
  }
  if (v.discountAmount !== undefined && Number(v.discountAmount) > 0) {
    parts.push(`মওকুফ: ৳${Number(v.discountAmount).toLocaleString()}`)
  }
  if (v.quantityAdded !== undefined) parts.push(`যোগ: +${v.quantityAdded} পিস`)
  if (v.adjustedQuantity !== undefined) parts.push(`সমন্বয়: ${v.adjustedQuantity} পিস`)
  if (v.status) parts.push(`স্ট্যাটাস: ${v.status}`)
  if (v.role) parts.push(`রোল: ${v.role}`)
  if (v.filename) parts.push(`ফাইল: ${v.filename}`)
  if (v.reason) parts.push(`কারণ: ${v.reason}`)
  if (v.description) parts.push(`${v.description}`)

  if (parts.length > 0) return parts.join(' • ')
  const fallbackKeys = Object.entries(v)
    .slice(0, 3)
    .map(([k, val]) => `${k}: ${String(val)}`)
  return fallbackKeys.join(' • ') || '-'
}

export default function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogRow[]>([])
  const [users, setUsers] = useState<AuditUserOption[]>([])
  const [userActivity, setUserActivity] = useState<UserActivityItem[]>([])
  const [actions, setActions] = useState<string[]>([])
  const [entities, setEntities] = useState<string[]>([])
  const [summary, setSummary] = useState({
    totalLogs: 0,
    filteredCount: 0,
    todayCount: 0,
    activeUsersToday: 0,
    criticalCount: 0,
  })
  const [loading, setLoading] = useState(true)

  // Filters
  const [selectedUserId, setSelectedUserId] = useState('ALL')
  const [selectedAction, setSelectedAction] = useState('ALL')
  const [selectedEntity, setSelectedEntity] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  // Detail modal
  const [inspectingLog, setInspectingLog] = useState<AuditLogRow | null>(null)

  const fetchAuditLogs = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (selectedUserId !== 'ALL') params.set('userId', selectedUserId)
      if (selectedAction !== 'ALL') params.set('action', selectedAction)
      if (selectedEntity !== 'ALL') params.set('entity', selectedEntity)
      if (searchTerm.trim()) params.set('search', searchTerm.trim())
      if (startDate) params.set('startDate', startDate)
      if (endDate) params.set('endDate', endDate)

      const res = await fetch(`/api/audit?${params.toString()}`)
      const json = await res.json()
      if (json.success) {
        setLogs(json.data.logs || [])
        setUsers(json.data.users || [])
        setUserActivity(json.data.userActivity || [])
        setActions(json.data.actions || [])
        setEntities(json.data.entities || [])
        if (json.data.summary) setSummary(json.data.summary)
      }
    } catch (err) {
      console.error('Failed to load audit logs:', err)
    } finally {
      setLoading(false)
    }
  }, [selectedUserId, selectedAction, selectedEntity, searchTerm, startDate, endDate])

  useEffect(() => {
    const t = setTimeout(() => {
      fetchAuditLogs()
    }, 200)
    return () => clearTimeout(t)
  }, [fetchAuditLogs])

  const resetFilters = () => {
    setSelectedUserId('ALL')
    setSelectedAction('ALL')
    setSelectedEntity('ALL')
    setSearchTerm('')
    setStartDate('')
    setEndDate('')
  }

  const handleExportExcel = () => {
    const rows = logs.map((l) => ({
      সময়: new Date(l.createdAt).toLocaleString('en-GB'),
      ইউজার: l.user?.fullName || 'System',
      ইউজারনেম: l.user?.username || '-',
      রোল: l.user ? getRoleDisplayName(l.user.role) : '-',
      অ্যাকশন: ACTION_LABELS[l.action]?.label || l.action,
      মডিউল: ENTITY_LABELS[l.entity] || l.entity,
      বিবরণ: summarizeDetails(l),
      'IP Address': l.ipAddress || '-',
      'Entity ID': l.entityId || '-',
    }))
    const ws = XLSX.utils.json_to_sheet(rows)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Audit Trail')
    XLSX.writeFile(wb, `Royal_Taj_Electronic_Audit_Log_${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/90 shadow-xs">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center">
                <History size={20} />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black text-slate-900">
                  অডিট লগ ও ইউজার অ্যাক্টিভিটি (Audit Trail)
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  কোন ইউজার কখন লগইন, বিক্রি, ক্রয়, কিস্তি আদায়, ডিসকাউন্ট, স্টক পরিবর্তন বা সেটিংস আপডেট করেছে তার সম্পূর্ণ রেকর্ড
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={fetchAuditLogs}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              রিফ্রেশ
            </button>
            <button
              onClick={handleExportExcel}
              disabled={logs.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors"
            >
              <Download size={15} />
              Excel রিপোর্ট
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
              <span>মোট অডিট রেকর্ড</span>
              <Activity size={16} className="text-indigo-500" />
            </div>
            <p className="text-2xl font-black text-slate-900 mt-2">
              {summary.totalLogs.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              ফিল্টারে প্রদর্শিত: {summary.filteredCount}টি
            </p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
              <span>আজকের কার্যক্রম</span>
              <Clock size={16} className="text-emerald-500" />
            </div>
            <p className="text-2xl font-black text-emerald-700 mt-2">
              {summary.todayCount.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">আজ সংঘটিত সকল লেনদেন ও লগ</p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
              <span>আজ সক্রিয় ইউজার</span>
              <Users size={16} className="text-sky-500" />
            </div>
            <p className="text-2xl font-black text-sky-700 mt-2">
              {summary.activeUsersToday.toLocaleString()} জন
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">মোট স্টাফ: {users.length} জন</p>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between text-slate-500 text-xs font-bold">
              <span>ডিসকাউন্ট / সেন্সিটিভ কাজ</span>
              <ShieldAlert size={16} className="text-amber-500" />
            </div>
            <p className="text-2xl font-black text-amber-700 mt-2">
              {summary.criticalCount.toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              ডিসকাউন্ট, রিভার্স, রিটার্ন ও স্টক সমন্বয়
            </p>
          </div>
        </div>

        {/* Per-User Quick Selector Strip */}
        {userActivity.length > 0 && (
          <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <Users size={14} className="text-indigo-600" />
                ইউজার ভিত্তিক অ্যাক্টিভিটি (ক্লিক করে ফিল্টার করুন)
              </p>
              {selectedUserId !== 'ALL' && (
                <button
                  onClick={() => setSelectedUserId('ALL')}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800"
                >
                  সকল ইউজার দেখান
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setSelectedUserId('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  selectedUserId === 'ALL'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                সকল ইউজার ({summary.totalLogs})
              </button>
              {userActivity.map((ua) => (
                <button
                  key={ua.userId}
                  onClick={() =>
                    setSelectedUserId(selectedUserId === ua.userId ? 'ALL' : ua.userId)
                  }
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                    selectedUserId === ua.userId
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <span>{ua.fullName}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                      selectedUserId === ua.userId
                        ? 'bg-white/20 text-white'
                        : 'bg-white text-slate-600 border border-slate-200'
                    }`}
                  >
                    {ua.totalActions}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-700 flex items-center gap-1.5">
              <Filter size={14} className="text-indigo-600" />
              অডিট ফিল্টার
            </span>
            <button
              onClick={resetFilters}
              className="flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              <RotateCcw size={13} />
              ফিল্টার রিসেট
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* Search */}
            <div className="relative lg:col-span-1">
              <Search size={15} className="absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="নাম, ইনভয়েস, আইপি বা বিবরণ..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* User Dropdown */}
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
            >
              <option value="ALL">সকল ইউজার (All Users)</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} (@{u.username})
                </option>
              ))}
            </select>

            {/* Action Dropdown */}
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
            >
              <option value="ALL">সকল অ্যাকশন (All Actions)</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {ACTION_LABELS[a]?.label || a}
                </option>
              ))}
            </select>

            {/* Entity Dropdown */}
            <select
              value={selectedEntity}
              onChange={(e) => setSelectedEntity(e.target.value)}
              className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
            >
              <option value="ALL">সকল মডিউল (All Modules)</option>
              {entities.map((ent) => (
                <option key={ent} value={ent}>
                  {ENTITY_LABELS[ent] || ent}
                </option>
              ))}
            </select>

            {/* Date Range */}
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
                title="শুরুর তারিখ"
              />
              <span className="text-slate-400 text-xs">-</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500"
                title="শেষ তারিখ"
              />
            </div>
          </div>
        </div>

        {/* Audit Logs Table */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-3.5 px-4">তারিখ ও সময়</th>
                  <th className="py-3.5 px-4">ইউজার ও পদবি</th>
                  <th className="py-3.5 px-4">কাজের ধরন (Action)</th>
                  <th className="py-3.5 px-4">মডিউল / খাত</th>
                  <th className="py-3.5 px-4">বিস্তারিত বিবরণ</th>
                  <th className="py-3.5 px-4 text-right">তথ্য / ডিফ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-semibold">
                      অডিট লগ লোড হচ্ছে...
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-semibold">
                      এই ফিল্টারে কোনো অডিট রেকর্ড পাওয়া যায়নি।
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const meta = ACTION_LABELS[log.action] || {
                      label: log.action,
                      badge: 'bg-slate-100 text-slate-700 border-slate-200',
                    }
                    return (
                      <tr
                        key={log.id}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                        onClick={() => setInspectingLog(log)}
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-bold text-slate-800">
                            {new Date(log.createdAt).toLocaleDateString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {new Date(log.createdAt).toLocaleTimeString('en-US', {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </div>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-bold text-slate-900">
                            {log.user?.fullName || 'Unknown'}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[11px] text-slate-500 font-mono">
                              @{log.user?.username || '-'}
                            </span>
                            {log.user?.role && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-bold">
                                {getRoleDisplayName(log.user.role)}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold border ${meta.badge}`}
                          >
                            {meta.label}
                          </span>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-semibold text-slate-700">
                            {ENTITY_LABELS[log.entity] || log.entity}
                          </span>
                          {log.ipAddress && (
                            <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5 font-mono">
                              <Globe size={10} />
                              {log.ipAddress}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 max-w-md">
                          <p className="text-slate-700 font-medium line-clamp-2">
                            {summarizeDetails(log)}
                          </p>
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setInspectingLog(log)
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-[11px] font-bold transition-colors"
                          >
                            <Eye size={13} />
                            দেখুন
                          </button>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Detailed Diff Modal */}
      {inspectingLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  অডিট বিস্তারিত বিবরণ (Audit Event Detail)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {inspectingLog.user?.fullName} (@{inspectingLog.user?.username}) •{' '}
                  {new Date(inspectingLog.createdAt).toLocaleString('en-GB')}
                </p>
              </div>
              <button
                onClick={() => setInspectingLog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">অ্যাকশন</span>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {ACTION_LABELS[inspectingLog.action]?.label || inspectingLog.action}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">মডিউল</span>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {ENTITY_LABELS[inspectingLog.entity] || inspectingLog.entity}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Entity ID</span>
                  <p className="font-mono font-semibold text-slate-700 mt-0.5 break-all">
                    {inspectingLog.entityId || '-'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase">IP Address</span>
                  <p className="font-mono font-semibold text-slate-700 mt-0.5">
                    {inspectingLog.ipAddress || '-'}
                  </p>
                </div>
              </div>

              {inspectingLog.oldValues && (
                <div>
                  <p className="text-[11px] font-black text-rose-700 uppercase mb-1.5">
                    পূর্ববর্তী তথ্য (Old Values)
                  </p>
                  <pre className="bg-rose-50/60 border border-rose-200/70 rounded-xl p-3 text-[11px] font-mono text-slate-800 overflow-x-auto">
                    {JSON.stringify(inspectingLog.oldValues, null, 2)}
                  </pre>
                </div>
              )}

              <div>
                <p className="text-[11px] font-black text-emerald-700 uppercase mb-1.5">
                  নতুন / পরিবর্তিত তথ্য (New Values)
                </p>
                <pre className="bg-emerald-50/60 border border-emerald-200/70 rounded-xl p-3 text-[11px] font-mono text-slate-800 overflow-x-auto">
                  {inspectingLog.newValues
                    ? JSON.stringify(inspectingLog.newValues, null, 2)
                    : 'No additional payload'}
                </pre>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/70 flex justify-end">
              <button
                onClick={() => setInspectingLog(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  )
}
