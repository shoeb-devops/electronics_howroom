'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell, { useAuthPermissions } from '@/components/layout/DashboardShell'
import {
  APP_MODULES,
  ASSIGNABLE_ROLES,
  STAFF_ASSIGNABLE_MODULES,
  getDefaultPermissionsForRole,
  getRoleDefinition,
  isAdminRole,
  type ModuleKey,
} from '@/lib/roles'
import {
  Settings,
  Database,
  Shield,
  Users,
  Wallet,
  Save,
  Download,
  Plus,
  X,
  HardDrive,
  Building2,
  Lock,
  Edit3,
  KeyRound,
  Search,
  RotateCcw,
  Check,
  ShieldAlert,
  UserCheck,
  UserX,
  Trash2,
  Clock,
  Sparkles,
  CheckCircle2,
} from 'lucide-react'

export default function SettingsPage() {
  const { user: currentAuthUser } = useAuthPermissions()
  const [tab, setTab] = useState<'GENERAL' | 'ACCOUNTS' | 'USERS' | 'BACKUP'>('GENERAL')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // General Settings
  const [settings, setSettings] = useState({
    showroomName: 'Royal Taj Electronic',
    showroomAddress: 'Dhaka, Bangladesh',
    showroomPhone: '01700-000000',
    vatRate: '0',
    installmentServiceCharge: '0',
    invoiceFooter: '',
    returnPolicyEnabled: 'true',
    returnWindowDays: '7',
    returnRestockingFeePercent: '0',
    returnConditionText: '',
    smsGateway: 'BulkSMSBD',
    smsSenderId: 'ROYAL-TAJ',
    autoPruneEnabled: 'true',
    auditRetentionDays: '90',
    lastAutoCleanupAt: '',
    lastAutoCleanupSummary: '',
  })

  // Cash Accounts, Users, Backups & Stats
  const [cashAccounts, setCashAccounts] = useState<any[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [backups, setBackups] = useState<any[]>([])
  const [dbStats, setDbStats] = useState<any>(null)
  const [cleaning, setCleaning] = useState(false)
  const [staffSearch, setStaffSearch] = useState('')
  const [staffRoleFilter, setStaffRoleFilter] = useState('ALL')

  // Add Cash Account Modal
  const [accModalOpen, setAccModalOpen] = useState(false)
  const [accForm, setAccForm] = useState({
    name: '',
    type: 'BANK',
    accountNumber: '',
    balance: 0,
  })

  // Add / Edit User & Permissions Modal
  const [userModalOpen, setUserModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<any>(null)
  const [userForm, setUserForm] = useState<{
    fullName: string
    username: string
    phone: string
    email: string
    role: string
    password: string
    isActive: boolean
    modules: ModuleKey[]
    canCreate: boolean
    canExport: boolean
    canGiveDiscount: boolean
  }>({
    fullName: '',
    username: '',
    phone: '',
    email: '',
    role: 'SALES_EXECUTIVE',
    password: '',
    isActive: true,
    modules: getDefaultPermissionsForRole('SALES_EXECUTIVE').modules,
    canCreate: true,
    canExport: false,
    canGiveDiscount: false,
  })

  const loadSettings = () => {
    fetch('/api/settings')
      .then((res) => res.json())
      .then((res) => {
        if (res.success) {
          setSettings((prev) => ({ ...prev, ...res.data.settings }))
          setCashAccounts(res.data.cashAccounts || [])
          setUsers(res.data.users || [])
          setBackups(res.data.backups || [])
          setDbStats(res.data.dbStats || null)
        }
        setLoading(false)
      })
  }

  useEffect(() => {
    loadSettings()
  }, [])

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_SETTINGS',
          settings,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('শোরুমের সেটিংস ডাটাবেজে সফলভাবে সংরক্ষিত হয়েছে!')
        loadSettings()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleCreateServerBackup = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CREATE_BACKUP' }),
      })
      const data = await res.json()
      if (data.success) {
        alert(`নতুন ডাটাবেজ ব্যাকআপ (${data.data.filename}) সফলভাবে তৈরি হয়েছে!`)
        loadSettings()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যাকআপ ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleDownloadBackup = () => {
    window.location.href = '/api/settings?downloadBackup=1'
    setTimeout(() => loadSettings(), 1500)
  }

  const handleSaveRetention = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'SAVE_RETENTION_SETTINGS',
          autoPruneEnabled: settings.autoPruneEnabled === 'true',
          auditRetentionDays: Number(settings.auditRetentionDays || 90),
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('অটো-ডিলিট ও রিটেনশন পলিসি সফলভাবে সংরক্ষিত হয়েছে!')
        loadSettings()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleRunCleanupNow = async () => {
    const days = Number(settings.auditRetentionDays || 90)
    if (
      !confirm(
        `আপনি কি ${days} দিনের পুরোনো LOGIN/LOGOUT অডিট লগ, মেয়াদোত্তীর্ণ সেশন ও পুরোনো ব্যাকআপ হিস্ট্রি এখনই পরিষ্কার করতে চান? (বিক্রয়, কিস্তি ও হিসাবের কোনো তথ্য মুছবে না)`
      )
    ) {
      return
    }
    setCleaning(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'RUN_CLEANUP_NOW',
          retentionDays: days,
        }),
      })
      const data = await res.json()
      if (data.success) {
        const d = data.data
        alert(
          `ক্লিনআপ সম্পন্ন! মুছে ফেলা হয়েছে: ${d.deletedAuthLogs}টি LOGIN/LOGOUT লগ, ${d.deletedSessions}টি মেয়াদোত্তীর্ণ সেশন, ${d.deletedBackups}টি পুরোনো ব্যাকআপ লগ।`
        )
        loadSettings()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ক্লিনআপ ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setCleaning(false)
    }
  }

  const handleArchiveAndClean = () => {
    const days = Number(settings.auditRetentionDays || 90)
    if (
      !confirm(
        `${days} দিনের পুরোনো LOGIN/LOGOUT লগগুলো আগে JSON ফাইলে ডাউনলোড/আর্কাইভ হয়ে তারপর ডাটাবেজ থেকে পরিষ্কার হবে। এগোতে চান?`
      )
    ) {
      return
    }
    window.location.href = `/api/settings?archivePruneAudit=1&days=${days}`
    setTimeout(() => loadSettings(), 2000)
  }

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ADD_CASH_ACCOUNT',
          ...accForm,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('নতুন ব্যাংক/MFS অ্যাকাউন্ট যুক্ত হয়েছে!')
        setAccModalOpen(false)
        setAccForm({ name: '', type: 'BANK', accountNumber: '', balance: 0 })
        loadSettings()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const openCreateUserModal = () => {
    const preset = getDefaultPermissionsForRole('SALES_EXECUTIVE')
    setEditingUser(null)
    setUserForm({
      fullName: '',
      username: '',
      phone: '',
      email: '',
      role: 'SALES_EXECUTIVE',
      password: '',
      isActive: true,
      modules: preset.modules,
      canCreate: preset.canCreate,
      canExport: preset.canExport,
      canGiveDiscount: preset.canGiveDiscount,
    })
    setUserModalOpen(true)
  }

  const openEditUserModal = (u: any) => {
    const effective = u.effectivePermissions || getDefaultPermissionsForRole(u.role)
    setEditingUser(u)
    setUserForm({
      fullName: u.fullName || '',
      username: u.username || '',
      phone: u.phone || '',
      email: u.email || '',
      role: u.role || 'SALES_EXECUTIVE',
      password: '',
      isActive: Boolean(u.isActive),
      modules: [...(effective.modules || ['dashboard'])],
      canCreate: Boolean(effective.canCreate),
      canExport: Boolean(effective.canExport),
      canGiveDiscount: Boolean(effective.canGiveDiscount),
    })
    setUserModalOpen(true)
  }

  const handleRoleChangeInModal = (newRole: string) => {
    const preset = getDefaultPermissionsForRole(newRole)
    setUserForm((prev) => ({
      ...prev,
      role: newRole,
      modules: preset.modules,
      canCreate: preset.canCreate,
      canExport: preset.canExport,
      canGiveDiscount: preset.canGiveDiscount,
    }))
  }

  const toggleModuleInModal = (modKey: ModuleKey) => {
    setUserForm((prev) => {
      const exists = prev.modules.includes(modKey)
      const nextModules = exists
        ? prev.modules.filter((m) => m !== modKey)
        : [...prev.modules, modKey]
      return {
        ...prev,
        modules: nextModules.length > 0 ? nextModules : ['dashboard'],
      }
    })
  }

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const isEdit = Boolean(editingUser)
      const payload = isEdit
        ? {
            action: 'EDIT_USER',
            userId: editingUser.id,
            fullName: userForm.fullName,
            username: userForm.username,
            phone: userForm.phone,
            email: userForm.email,
            role: userForm.role,
            isActive: userForm.isActive,
            password: userForm.password.trim() ? userForm.password.trim() : undefined,
            modules: userForm.modules,
            canCreate: userForm.canCreate,
            canExport: userForm.canExport,
            canGiveDiscount: userForm.canGiveDiscount,
          }
        : {
            action: 'ADD_USER',
            fullName: userForm.fullName,
            username: userForm.username,
            phone: userForm.phone,
            email: userForm.email,
            role: userForm.role,
            password: userForm.password,
            modules: userForm.modules,
            canCreate: userForm.canCreate,
            canExport: userForm.canExport,
            canGiveDiscount: userForm.canGiveDiscount,
          }

      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (data.success) {
        alert(
          isEdit
            ? 'স্টাফের তথ্য ও মডিউল পারমিশন সফলভাবে আপডেট হয়েছে!'
            : 'নতুন স্টাফ/ইউজার ও পারমিশন সফলভাবে তৈরি হয়েছে!'
        )
        setUserModalOpen(false)
        setEditingUser(null)
        loadSettings()
      } else {
        alert(`ত্রুটি: ${data.error}`)
      }
    } catch (err: any) {
      alert(`ব্যর্থ হয়েছে: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleToggleUser = async (userId: string) => {
    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'TOGGLE_USER', userId }),
    })
    const data = await res.json()
    if (data.success) {
      loadSettings()
    } else {
      alert(`ত্রুটি: ${data.error}`)
    }
  }

  const filteredUsers = users.filter((u) => {
    const q = staffSearch.trim().toLowerCase()
    const matchesSearch =
      !q ||
      u.fullName?.toLowerCase().includes(q) ||
      u.username?.toLowerCase().includes(q) ||
      u.phone?.toLowerCase().includes(q)
    const matchesRole = staffRoleFilter === 'ALL' || u.role === staffRoleFilter
    return matchesSearch && matchesRole
  })

  const activeUsersCount = users.filter((u) => u.isActive).length
  const inactiveUsersCount = users.length - activeUsersCount
  const adminUsersCount = users.filter((u) => isAdminRole(u.role)).length

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 KB'
    return `${(bytes / 1024).toFixed(1)} KB`
  }

  return (
    <DashboardShell>
      <div className="space-y-6 max-w-5xl">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <Settings className="text-amber-500" size={26} />
            শোরুম সেটিংস ও ডাটা ব্যাকআপ (Settings & Backup)
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            দোকানের তথ্য, ভ্যাট ও কিস্তি নিয়মাবলি, ক্যাশ/ব্যাংক অ্যাকাউন্ট, স্টাফ পারমিশন এবং লাইভ ডাটাবেজ ব্যাকআপ
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-xl border border-slate-200 shadow-sm">
          {[
            { id: 'GENERAL', label: 'সাধারণ ও মেমো সেটিংস', icon: Building2 },
            { id: 'ACCOUNTS', label: 'ক্যাশ, ব্যাংক ও MFS খাতা', icon: Wallet },
            { id: 'USERS', label: 'স্টাফ ও ইউজার রোল', icon: Users },
            { id: 'BACKUP', label: 'ডাটাবেস ব্যাকআপ (PostgreSQL)', icon: Database },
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
            TAB 1: GENERAL & INVOICE SETTINGS
        ============================================================ */}
        {tab === 'GENERAL' && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 shadow-sm"
          >
            <div className="pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">
                সাধারণ ও ক্যাশ মেমো কনফিগারেশন (Showroom Configuration)
              </h2>
              <p className="text-xs text-slate-500">
                এখানে সংরক্ষিত তথ্য ডাটাবেজে সেভ থাকবে এবং শোরুম মেমো ও রিপোর্টে ব্যবহৃত হবে
              </p>
            </div>

            {loading ? (
              <p className="text-xs text-slate-400 font-bold py-6 text-center">লোড হচ্ছে...</p>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">শোরুমের নাম</label>
                    <input
                      type="text"
                      required
                      value={settings.showroomName}
                      onChange={(e) => setSettings({ ...settings, showroomName: e.target.value })}
                      className="w-full font-semibold p-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">হটলাইন / মোবাইল নম্বর</label>
                    <input
                      type="text"
                      value={settings.showroomPhone}
                      onChange={(e) => setSettings({ ...settings, showroomPhone: e.target.value })}
                      className="w-full font-semibold p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">শোরুমের ঠিকানা</label>
                    <input
                      type="text"
                      value={settings.showroomAddress}
                      onChange={(e) => setSettings({ ...settings, showroomAddress: e.target.value })}
                      className="w-full font-semibold p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ডিফল্ট ভ্যাট হার (% VAT)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={settings.vatRate}
                      onChange={(e) => setSettings({ ...settings, vatRate: e.target.value })}
                      className="w-full font-bold p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      ডিফল্ট কিস্তি সার্ভিস চার্জ (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.5"
                      value={settings.installmentServiceCharge}
                      onChange={(e) =>
                        setSettings({ ...settings, installmentServiceCharge: e.target.value })
                      }
                      className="w-full font-bold p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">SMS গেটওয়ে</label>
                    <select
                      value={settings.smsGateway}
                      onChange={(e) => setSettings({ ...settings, smsGateway: e.target.value })}
                      className="w-full font-bold p-2.5 rounded-lg border border-slate-300 focus:outline-none bg-white"
                    >
                      <option value="BulkSMSBD">BulkSMSBD API</option>
                      <option value="SSLWireless">SSL Wireless SMS</option>
                      <option value="Greenweb">Greenweb SMS</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">SMS Sender ID</label>
                    <input
                      type="text"
                      value={settings.smsSenderId}
                      onChange={(e) => setSettings({ ...settings, smsSenderId: e.target.value })}
                      className="w-full font-mono font-bold p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">
                      ক্যাশ মেমো শর্তাবলি / ফুটার নোট
                    </label>
                    <textarea
                      rows={2}
                      value={settings.invoiceFooter}
                      onChange={(e) => setSettings({ ...settings, invoiceFooter: e.target.value })}
                      className="w-full font-medium p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                    />
                  </div>

                  {/* Return Policy Settings inside General Configuration */}
                  <div className="md:col-span-2 pt-3 border-t border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-slate-900">
                        রিটার্ন ও এক্সচেঞ্জ পলিসি (Return Policy Settings)
                      </h3>
                      <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={settings.returnPolicyEnabled === 'true'}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              returnPolicyEnabled: e.target.checked ? 'true' : 'false',
                            })
                          }
                          className="w-4 h-4 accent-indigo-600"
                        />
                        <span>রিটার্ন পলিসি চালু</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          রিটার্ন সময়সীমা (দিন)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={settings.returnWindowDays}
                          onChange={(e) =>
                            setSettings({ ...settings, returnWindowDays: e.target.value })
                          }
                          className="w-full font-bold p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">
                          রিস্টকিং / সার্ভিস চার্জ (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          step="0.5"
                          value={settings.returnRestockingFeePercent}
                          onChange={(e) =>
                            setSettings({ ...settings, returnRestockingFeePercent: e.target.value })
                          }
                          className="w-full font-bold p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                        />
                      </div>

                      <div className="md:col-span-2">
                        <label className="block font-bold text-slate-700 mb-1">
                          রিটার্ন শর্তাবলি (ক্যাশ মেমো ও রিটার্ন পেজে প্রদর্শিত হবে)
                        </label>
                        <textarea
                          rows={2}
                          value={settings.returnConditionText}
                          onChange={(e) =>
                            setSettings({ ...settings, returnConditionText: e.target.value })
                          }
                          className="w-full font-medium p-2.5 rounded-lg border border-slate-300 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black px-5 py-2.5 rounded-xl shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Save size={16} />
                    {saving ? 'সংরক্ষণ হচ্ছে...' : 'ডাটাবেজে পরিবর্তন সংরক্ষণ করুন'}
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* ============================================================
            TAB 2: CASH, BANK & MFS ACCOUNTS
        ============================================================ */}
        {tab === 'ACCOUNTS' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  ক্যাশ ড্রয়ার, ব্যাংক ও মোবাইল ব্যাংকিং (MFS) অ্যাকাউন্ট
                </h2>
                <p className="text-xs text-slate-500">
                  শোরুমের সকল আর্থিক অ্যাকাউন্ট এবং রিয়েল-টাইম জের
                </p>
              </div>
              <button
                onClick={() => setAccModalOpen(true)}
                className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus size={15} />
                নতুন অ্যাকাউন্ট যোগ
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {cashAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-black px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                      {acc.type}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {acc.accountNumber || 'Cash Drawer'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{acc.name}</h3>
                  <p className="text-xl font-black text-emerald-700">
                    ৳{Number(acc.balance).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: SMART STAFF & ROLES ACCESS CONTROL
        ============================================================ */}
        {tab === 'USERS' && (
          <div className="space-y-6">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <p className="text-[11px] font-bold text-slate-500">মোট স্টাফ অ্যাকাউন্ট</p>
                <p className="text-2xl font-black text-slate-900 mt-1">{users.length} জন</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <p className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                  <UserCheck size={13} /> সক্রিয় ইউজার
                </p>
                <p className="text-2xl font-black text-emerald-700 mt-1">{activeUsersCount} জন</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <p className="text-[11px] font-bold text-rose-600 flex items-center gap-1">
                  <UserX size={13} /> নিষ্ক্রিয় ইউজার
                </p>
                <p className="text-2xl font-black text-rose-700 mt-1">{inactiveUsersCount} জন</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                <p className="text-[11px] font-bold text-amber-700 flex items-center gap-1">
                  <Shield size={13} /> অ্যাডমিন / ওনার
                </p>
                <p className="text-2xl font-black text-amber-600 mt-1">{adminUsersCount} জন</p>
              </div>
            </div>

            {/* Admin-Only Policy Banner */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-xs text-amber-950">
              <ShieldAlert size={18} className="text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-black text-amber-900">
                  অ্যাডমিন কন্ট্রোল ও এডিট সুরক্ষা নীতি (Strict Role & Edit Lock)
                </p>
                <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                  এখান থেকে অ্যাডমিন প্রতিটি স্টাফের মডিউল অ্যাক্সেস, নতুন এন্ট্রি করার ক্ষমতা (Create/View-Only), রিপোর্ট এক্সপোর্ট ও পাসওয়ার্ড নির্ধারণ বা এডিট করতে পারবেন।{' '}
                  <span className="font-bold underline">
                    অ্যাডমিন ছাড়া অন্য কোনো রোল (Manager, Sales, Cashier, Accountant, Store Manager বা Technician) কোনো তথ্য এডিট, আপডেট, স্টক সমন্বয়, খরচ বাতিল বা সেটিংস পরিবর্তন করতে পারবেন না।
                  </span>
                </p>
              </div>
            </div>

            {/* Staff Management Table Card */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    শোরুম স্টাফ ও ইউজার অ্যাক্সেস (Staff & Roles)
                  </h2>
                  <p className="text-xs text-slate-500">
                    প্রতিটি স্টাফের জন্য আলাদা মডিউল, কাজের সীমা ও রোল নিয়ন্ত্রণ করুন
                  </p>
                </div>
                <button
                  onClick={openCreateUserModal}
                  className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0"
                >
                  <Plus size={15} />
                  নতুন স্টাফ যোগ করুন
                </button>
              </div>

              {/* Search & Role Filter */}
              <div className="flex flex-col sm:flex-row gap-3 text-xs">
                <div className="relative flex-1">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="নাম, ইউজারনেম বা মোবাইল দিয়ে খুঁজুন..."
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <select
                  value={staffRoleFilter}
                  onChange={(e) => setStaffRoleFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-slate-200 font-bold bg-white text-slate-700"
                >
                  <option value="ALL">সকল পদবি / রোল</option>
                  <option value="SUPER_ADMIN">Super Admin</option>
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label} ({r.labelBn})
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 font-bold uppercase text-[11px]">
                    <tr>
                      <th className="py-3 px-4">স্টাফ ও যোগাযোগ</th>
                      <th className="py-3 px-4">পদবি / রোল</th>
                      <th className="py-3 px-4">অনুমোদিত মডিউল ও পারমিশন</th>
                      <th className="py-3 px-4 text-center">অবস্থা</th>
                      <th className="py-3 px-4 text-center">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredUsers.map((u) => {
                      const roleDef = getRoleDefinition(u.role)
                      const eff = u.effectivePermissions || getDefaultPermissionsForRole(u.role)
                      const isSelf = currentAuthUser?.id === u.id
                      const adminUser = isAdminRole(u.role)
                      const mods: ModuleKey[] = eff.modules || []

                      return (
                        <tr key={u.id} className="hover:bg-slate-50/80 align-top">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center font-black text-xs shrink-0">
                                {(u.fullName || 'U').charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-slate-900">{u.fullName}</span>
                                  {isSelf && (
                                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                      আপনি
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                                  <span className="font-mono font-bold text-indigo-700">@{u.username}</span>
                                  {u.phone && <span>• {u.phone}</span>}
                                </div>
                                {u.lastLogin && (
                                  <p className="text-[10px] text-slate-400 mt-0.5">
                                    শেষ লগইন: {new Date(u.lastLogin).toLocaleString('en-GB')}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full border ${roleDef.badgeClass}`}
                            >
                              {adminUser ? <Shield size={11} /> : null}
                              {roleDef.label}
                            </span>
                            <p className="text-[10px] text-slate-500 mt-1 font-medium">{roleDef.labelBn}</p>
                          </td>

                          <td className="py-3 px-4">
                            {adminUser ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  ✓ সকল মডিউল ({APP_MODULES.length}টি) ও পূর্ণ এডিট অধিকার
                                </span>
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap gap-1">
                                  {mods.slice(0, 5).map((mk) => {
                                    const m = APP_MODULES.find((item) => item.key === mk)
                                    return (
                                      <span
                                        key={mk}
                                        className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200"
                                      >
                                        {m?.shortLabel || mk}
                                      </span>
                                    )
                                  })}
                                  {mods.length > 5 && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
                                      +{mods.length - 5} আরও
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                  {eff.isCustom && (
                                    <span className="font-bold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
                                      কাস্টম সেটিং
                                    </span>
                                  )}
                                  <span
                                    className={`font-bold px-1.5 py-0.5 rounded ${
                                      eff.canCreate
                                        ? 'bg-blue-50 text-blue-700'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {eff.canCreate ? '✓ ভিউ + এন্ট্রি' : '👁 শুধু ভিউ'}
                                  </span>
                                  {eff.canExport && (
                                    <span className="font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                                      ✓ এক্সপোর্ট
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-0.5 font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700">
                                    <Lock size={9} /> এডিট লকড
                                  </span>
                                </div>
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4 text-center">
                            <span
                              className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                                u.isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {u.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => openEditUserModal(u)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs cursor-pointer"
                              >
                                <Edit3 size={12} />
                                এডিট ও পারমিশন
                              </button>
                              {u.role !== 'SUPER_ADMIN' && !isSelf && (
                                <button
                                  onClick={() => handleToggleUser(u.id)}
                                  className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                                    u.isActive
                                      ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                      : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                  }`}
                                >
                                  {u.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Role Default Permission Reference Matrix */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 shadow-sm">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                  <Shield size={16} className="text-amber-500" />
                  রোল অনুযায়ী অনুমোদিত মডিউল ও কাজের সীমা (Role Permission Matrix)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  নতুন স্টাফ তৈরি করলে এই ডিফল্ট পারমিশন লোড হয়; এডিট বাটনে গিয়ে আপনি যেকোনো স্টাফের জন্য কাস্টম মডিউল পরিবর্তন করতে পারবেন
                </p>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-100 text-slate-700 font-black">
                    <tr>
                      <th className="py-2.5 px-3">রোল / পদবি</th>
                      <th className="py-2.5 px-3">অনুমোদিত মডিউল</th>
                      <th className="py-2.5 px-3 text-center">নতুন এন্ট্রি</th>
                      <th className="py-2.5 px-3 text-center">রিপোর্ট এক্সপোর্ট</th>
                      <th className="py-2.5 px-3 text-center">তথ্য এডিট / আপডেট</th>
                      <th className="py-2.5 px-3 text-center">সেটিংস ও ব্যাকআপ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {ASSIGNABLE_ROLES.map((r) => (
                      <tr key={r.key} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                          <div>{r.label}</div>
                          <div className="text-[10px] font-normal text-slate-500">{r.labelBn}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-1">
                            {r.isAdmin ? (
                              <span className="font-bold text-emerald-700">সকল মডিউল (পূর্ণ অ্যাক্সেস)</span>
                            ) : (
                              r.defaultPermissions.modules.map((mk) => {
                                const mod = APP_MODULES.find((item) => item.key === mk)
                                return (
                                  <span
                                    key={mk}
                                    className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold"
                                  >
                                    {mod?.shortLabel || mk}
                                  </span>
                                )
                              })
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold">
                          {r.defaultPermissions.canCreate ? (
                            <span className="text-emerald-700">✓ অনুমোদিত</span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold">
                          {r.defaultPermissions.canExport ? (
                            <span className="text-emerald-700">✓ অনুমোদিত</span>
                          ) : (
                            <span className="text-slate-400">সীমিত</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold">
                          {r.isAdmin ? (
                            <span className="text-emerald-700">✓ পূর্ণ অনুমতি</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-600">
                              <Lock size={11} /> লকড (Admin Only)
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-bold">
                          {r.isAdmin ? (
                            <span className="text-emerald-700">✓ পূর্ণ অনুমতি</span>
                          ) : (
                            <span className="text-rose-600">✕ বন্ধ</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 4: DATABASE BACKUP & SYSTEM STATS
        ============================================================ */}
        {tab === 'BACKUP' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6 shadow-sm">
            <div className="pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Database size={18} className="text-indigo-600" />
                ডাটাবেস ব্যাকআপ ও সিস্টেম হেলথ (PostgreSQL Backup)
              </h2>
              <p className="text-xs text-slate-500">
                আপনার শোরুমের সম্পূর্ণ PostgreSQL ডাটাবেজের JSON স্ন্যাপশট ডাউনলোড অথবা ব্যাকআপ লগে সংরক্ষণ করুন
              </p>
            </div>

            {dbStats && (() => {
              const limitBytes = dbStats.storageLimitBytes || 1024 * 1024 * 1024
              const usedBytes = Number(dbStats.sizeBytes || 0)
              const usedMb = (usedBytes / (1024 * 1024)).toFixed(1)
              const limitMb = Math.round(limitBytes / (1024 * 1024))
              const usedPct = Math.min(100, (usedBytes / limitBytes) * 100)
              const barColor =
                usedPct >= 85
                  ? 'bg-rose-600'
                  : usedPct >= 65
                  ? 'bg-amber-500'
                  : 'bg-emerald-600'
              const badgeColor =
                usedPct >= 85
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : usedPct >= 65
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'

              return (
                <div className="space-y-4">
                  {/* 1 GB Neon Free Storage Progress Bar */}
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-50 via-white to-indigo-50/40 border border-slate-200 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <HardDrive size={17} className="text-indigo-600" />
                        <span className="text-xs font-black text-slate-900">
                          Neon PostgreSQL ফ্রি স্টোরেজ ব্যবহার (১ GB লিমিট)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-black text-slate-800">
                          {usedMb} MB / {limitMb} MB
                        </span>
                        <span
                          className={`text-[11px] font-black px-2.5 py-0.5 rounded-full border ${badgeColor}`}
                        >
                          {usedPct.toFixed(1)}% Used
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-3 bg-slate-200/80 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                        style={{ width: `${Math.max(usedPct, 1.5)}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        বাকি ফ্রি স্পেস: <strong className="text-slate-700">{formatBytes(Math.max(0, limitBytes - usedBytes))}</strong>
                      </span>
                      <span>
                        {usedPct < 65
                          ? '✓ স্টোরেজ একদম নিরাপদ অবস্থায় আছে'
                          : usedPct < 85
                          ? '⚠️ স্টোরেজ মাঝারি পর্যায়ে — পুরোনো লগ আর্কাইভ ও ক্লিন করুন'
                          : '🚨 স্টোরেজ প্রায় পূর্ণ — এখনই অপ্রয়োজনীয় লগ পরিষ্কার করুন'}
                      </span>
                    </div>
                  </div>

                  {/* Table Record Counters */}
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500">ডাটাবেস সাইজ</span>
                      <p className="text-base font-black text-indigo-700 mt-0.5 flex items-center gap-1">
                        <HardDrive size={15} /> {formatBytes(dbStats.sizeBytes)}
                      </p>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500">পণ্য মডেল</span>
                      <p className="text-base font-black text-slate-900 mt-0.5">{dbStats.productsCount} টি</p>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500">মোট ইনভয়েস</span>
                      <p className="text-base font-black text-slate-900 mt-0.5">{dbStats.salesCount} টি</p>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500">নিবন্ধিত গ্রাহক</span>
                      <p className="text-base font-black text-slate-900 mt-0.5">{dbStats.customersCount} জন</p>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500">জার্নাল এন্ট্রি</span>
                      <p className="text-base font-black text-slate-900 mt-0.5">{dbStats.journalsCount} টি</p>
                    </div>
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <span className="text-[10px] font-bold text-slate-500">মোট অডিট লগ</span>
                      <p className="text-base font-black text-slate-900 mt-0.5">
                        {dbStats.cleanupPreview?.totalAuditLogs ?? 0} টি
                      </p>
                    </div>
                  </div>
                </div>
              )
            })()}

            {/* Automated Auto-Delete & Archive Control Panel */}
            <div className="p-5 rounded-2xl bg-indigo-50/40 border border-indigo-200/80 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                    <Sparkles size={16} className="text-indigo-600" />
                    স্বয়ংক্রিয় অটো-ডিলিট ও লগ আর্কাইভ সিস্টম (Auto-Prune Automation)
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    প্রতিদিন স্বয়ংক্রিয়ভাবে নির্ধারিত দিনের পুরোনো LOGIN / LOGOUT লগ, মেয়াদোত্তীর্ণ সেশন ও অতিরিক্ত ব্যাকআপ লগ পরিষ্কার করবে
                  </p>
                </div>

                <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-indigo-200 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={settings.autoPruneEnabled === 'true'}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        autoPruneEnabled: e.target.checked ? 'true' : 'false',
                      })
                    }
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span className="text-xs font-black text-slate-800">
                    অটো-ডিলিট চালু ({settings.autoPruneEnabled === 'true' ? 'Active' : 'Paused'})
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                  <label className="block text-[11px] font-bold text-slate-500 mb-1.5">
                    কত দিনের পুরোনো LOGIN/LOGOUT লগ মুছবে?
                  </label>
                  <select
                    value={settings.auditRetentionDays || '90'}
                    onChange={(e) =>
                      setSettings({ ...settings, auditRetentionDays: e.target.value })
                    }
                    className="w-full p-2 rounded-lg border border-slate-300 font-bold text-slate-800 bg-slate-50"
                  >
                    <option value="90">৯০ দিন (3 Months — প্রস্তাবিত)</option>
                    <option value="180">১৮০ দিন (6 Months)</option>
                  </select>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                  <span className="block text-[11px] font-bold text-slate-500">
                    ক্লিনের উপযোগী পুরোনো লগ
                  </span>
                  <p className="text-lg font-black text-indigo-700 mt-1">
                    {dbStats?.cleanupPreview?.prunableAuthLogs ?? 0} টি লগ
                  </p>
                  <p className="text-[10px] text-slate-500">
                    মোট LOGIN/LOGOUT: {dbStats?.cleanupPreview?.totalAuthLogs ?? 0} টি • মেয়াদোত্তীর্ণ সেশন:{' '}
                    {dbStats?.cleanupPreview?.expiredSessions ?? 0} টি
                  </p>
                </div>

                <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                  <span className="block text-[11px] font-bold text-slate-500 flex items-center gap-1">
                    <Clock size={12} className="text-indigo-500" /> সর্বশেষ অটো-ক্লিনআপ
                  </span>
                  <p className="text-xs font-bold text-slate-800 mt-1">
                    {settings.lastAutoCleanupAt
                      ? new Date(settings.lastAutoCleanupAt).toLocaleString('en-GB')
                      : 'এখনো চালানো হয়নি'}
                  </p>
                  {settings.lastAutoCleanupSummary && (
                    <p className="text-[10px] text-slate-500 mt-0.5 truncate" title={settings.lastAutoCleanupSummary}>
                      {settings.lastAutoCleanupSummary}
                    </p>
                  )}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-[11px] text-emerald-900 font-semibold flex items-start gap-2">
                <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  নিরাপত্তা নিশ্চয়তা: অটো-ডিলিট শুধুমাত্র পুরোনো LOGIN / LOGOUT লগ, মেয়াদোত্তীর্ণ সেশন ও ৩০টির বেশি পুরোনো ব্যাকআপ হিস্ট্রি পরিষ্কার করে — কোনো বিক্রয়, কিস্তি, বাকি, ডিসকাউন্ট, স্টক বা জার্নাল হিসাব কখনোই মুছবে না।
                </span>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveRetention}
                  disabled={saving}
                  className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  <Save size={15} />
                  অটো-ডিলিট পলিসি সেভ করুন
                </button>

                <button
                  type="button"
                  onClick={handleArchiveAndClean}
                  disabled={cleaning}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  <Download size={15} />
                  পুরোনো লগ আর্কাইভ ও ক্লিন করুন ({settings.auditRetentionDays}d)
                </button>

                <button
                  type="button"
                  onClick={handleRunCleanupNow}
                  disabled={cleaning}
                  className="bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  <Trash2 size={15} />
                  {cleaning ? 'ক্লিন হচ্ছে...' : 'এখনই ক্লিনআপ চালান'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleDownloadBackup}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow flex items-center gap-2 cursor-pointer"
              >
                <Download size={16} />
                কম্পিউটারে সম্পূর্ণ ব্যাকআপ ডাউনলোড করুন (.json)
              </button>
              <button
                onClick={handleCreateServerBackup}
                disabled={saving}
                className="bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-black px-4 py-2.5 rounded-xl shadow flex items-center gap-2 cursor-pointer"
              >
                <Database size={16} />
                {saving ? 'সংরক্ষণ হচ্ছে...' : 'সার্ভারে ব্যাকআপ স্ন্যাপশট সেভ করুন'}
              </button>
            </div>

            {/* Backup History Table */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-800">সাম্প্রতিক ব্যাকআপ লগ (Backup History):</h3>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 text-[11px] font-bold">
                    <tr>
                      <th className="py-2.5 px-4">ফাইলের নাম</th>
                      <th className="py-2.5 px-4">সাইজ</th>
                      <th className="py-2.5 px-4">ধরণ</th>
                      <th className="py-2.5 px-4">তারিখ ও সময়</th>
                      <th className="py-2.5 px-4 text-center">স্ট্যাটাস</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {backups.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400 font-bold">
                          এখনো কোনো ব্যাকআপ তৈরি করা হয়নি
                        </td>
                      </tr>
                    ) : (
                      backups.map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono font-bold text-indigo-700">{b.filename}</td>
                          <td className="py-2.5 px-4 text-slate-600">{formatBytes(b.size)}</td>
                          <td className="py-2.5 px-4 font-bold text-slate-700">{b.type}</td>
                          <td className="py-2.5 px-4 text-slate-600">
                            {new Date(b.createdAt).toLocaleString('en-GB')}
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              ✓ {b.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            ADD CASH/BANK ACCOUNT MODAL
        ============================================================ */}
        {accModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900">নতুন ব্যাংক / MFS অ্যাকাউন্ট যোগ</h3>
                <button onClick={() => setAccModalOpen(false)} className="text-slate-400">
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleAddAccount} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">অ্যাকাউন্টের নাম *</label>
                  <input
                    type="text"
                    required
                    value={accForm.name}
                    onChange={(e) => setAccForm({ ...accForm, name: e.target.value })}
                    placeholder="যেমন: Islami Bank Current A/C"
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">ধরণ</label>
                    <select
                      value={accForm.type}
                      onChange={(e) => setAccForm({ ...accForm, type: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white"
                    >
                      <option value="BANK">BANK</option>
                      <option value="BKASH">BKASH</option>
                      <option value="NAGAD">NAGAD</option>
                      <option value="CASH">CASH</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">প্রারম্ভিক জের (৳)</label>
                    <input
                      type="number"
                      min={0}
                      value={accForm.balance}
                      onChange={(e) => setAccForm({ ...accForm, balance: Number(e.target.value) })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-black"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">অ্যাকাউন্ট / মোবাইল নম্বর</label>
                  <input
                    type="text"
                    value={accForm.accountNumber}
                    onChange={(e) => setAccForm({ ...accForm, accountNumber: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setAccModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black shadow cursor-pointer"
                  >
                    যুক্ত করুন
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ============================================================
            SMART ADD / EDIT STAFF & PERMISSIONS MODAL
        ============================================================ */}
        {userModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl my-8 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                    <Shield size={18} className="text-amber-500" />
                    {editingUser
                      ? `স্টাফ ও পারমিশন এডিট (${editingUser.fullName})`
                      : 'নতুন স্টাফ অ্যাকাউন্ট ও মডিউল অ্যাক্সেস নির্ধারণ'}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    মডিউল অ্যাক্সেস, নতুন এন্ট্রি ক্ষমতা ও পাসওয়ার্ড সেট করুন
                  </p>
                </div>
                <button
                  onClick={() => {
                    setUserModalOpen(false)
                    setEditingUser(null)
                  }}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleSaveUser} className="space-y-4 text-xs">
                {/* Basic Info Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">পূর্ণ নাম *</label>
                    <input
                      type="text"
                      required
                      value={userForm.fullName}
                      onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                      placeholder="যেমন: মো. রাশেদ খান"
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">ইউজারনেম *</label>
                    <input
                      type="text"
                      required
                      value={userForm.username}
                      onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                      placeholder="rashed_sales"
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">মোবাইল</label>
                    <input
                      type="text"
                      value={userForm.phone}
                      onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                      placeholder="017XX-XXXXXX"
                      className="w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">ইমেইল (ঐচ্ছিক)</label>
                    <input
                      type="email"
                      value={userForm.email}
                      onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                      placeholder="staff@royaltajelectronic.com"
                      className="w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">পদবি / রোল *</label>
                    <select
                      value={userForm.role}
                      disabled={editingUser?.role === 'SUPER_ADMIN'}
                      onChange={(e) => handleRoleChangeInModal(e.target.value)}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white disabled:bg-slate-100"
                    >
                      {editingUser?.role === 'SUPER_ADMIN' && (
                        <option value="SUPER_ADMIN">Super Admin (সুপার অ্যাডমিন)</option>
                      )}
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r.key} value={r.key}>
                          {r.label} — {r.labelBn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <KeyRound size={12} />
                      {editingUser ? 'নতুন পাসওয়ার্ড (রিসেট করতে চাইলে)' : 'পাসওয়ার্ড *'}
                    </label>
                    <input
                      type="password"
                      required={!editingUser}
                      minLength={editingUser && !userForm.password ? undefined : 4}
                      value={userForm.password}
                      onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                      placeholder={editingUser ? 'অপরিবর্তিত রাখতে ফাঁকা রাখুন' : 'কমপক্ষে ৪ অক্ষর'}
                      className="w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>

                {/* Role Description */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-800">
                      {getRoleDefinition(userForm.role).labelBn}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {getRoleDefinition(userForm.role).description}
                    </p>
                  </div>
                  {editingUser && editingUser.role !== 'SUPER_ADMIN' && editingUser.id !== currentAuthUser?.id && (
                    <label className="flex items-center gap-2 shrink-0 cursor-pointer font-bold text-slate-700">
                      <input
                        type="checkbox"
                        checked={userForm.isActive}
                        onChange={(e) => setUserForm({ ...userForm, isActive: e.target.checked })}
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <span>অ্যাকাউন্ট সক্রিয়</span>
                    </label>
                  )}
                </div>

                {/* Granular Module & Action Permissions */}
                {isAdminRole(userForm.role) ? (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                    <p className="font-black flex items-center gap-1.5">
                      <Check size={16} className="text-emerald-600" />
                      অ্যাডমিন / ওনার পূর্ণ অ্যাক্সেস সক্রিয়
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      এই অ্যাকাউন্টটি শোরুমের সকল ১১টি মডিউল, স্টাফ পারমিশন, ডাটাবেস ব্যাকআপ এবং যেকোনো তথ্য এডিট ও আপডেট করার পূর্ণ ক্ষমতা রাখে।
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 border border-slate-200 rounded-xl p-4 bg-slate-50/50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-black text-slate-900">
                          মডিউল অ্যাক্সেস নির্ধারণ ({userForm.modules.length}/{STAFF_ASSIGNABLE_MODULES.length} টি)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          স্টাফ সাইডবারে যে মডিউলগুলো দেখতে ও ব্যবহার করতে পারবে সেগুলো টিক দিন
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleRoleChangeInModal(userForm.role)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw size={11} /> রোল ডিফল্ট
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setUserForm((prev) => ({
                              ...prev,
                              modules: STAFF_ASSIGNABLE_MODULES.map((m) => m.key),
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 text-[11px] font-bold cursor-pointer"
                        >
                          সব মডিউল
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {STAFF_ASSIGNABLE_MODULES.map((mod) => {
                        const checked = userForm.modules.includes(mod.key)
                        return (
                          <label
                            key={mod.key}
                            className={`flex items-start gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                              checked
                                ? 'bg-white border-amber-400 shadow-sm'
                                : 'bg-slate-100/60 border-slate-200 opacity-75 hover:opacity-100'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleModuleInModal(mod.key)}
                              className="mt-0.5 w-4 h-4 accent-amber-500"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 leading-tight">{mod.shortLabel}</p>
                              <p className="text-[10px] text-slate-500 leading-snug mt-0.5">
                                {mod.description}
                              </p>
                            </div>
                          </label>
                        )
                      })}

                      {/* Locked Admin-only Settings module */}
                      <div className="flex items-start gap-2.5 p-2.5 rounded-xl border border-rose-200 bg-rose-50/70 opacity-85 sm:col-span-2">
                        <Lock size={14} className="text-rose-600 mt-0.5 shrink-0" />
                        <div>
                          <p className="font-bold text-rose-900">
                            সেটিংস, স্টাফ পারমিশন ও ব্যাকআপ (অ্যাডমিন ছাড়া বন্ধ)
                          </p>
                          <p className="text-[10px] text-rose-700">
                            নিরাপত্তার জন্য নন-অ্যাডমিন স্টাফকে কখনোই সেটিংস বা স্টাফ রোল পরিবর্তন অ্যাক্সেস দেওয়া হয় না।
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Action Level Controls */}
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <p className="font-black text-slate-800">কাজের ক্ষমতা (Action Permissions)</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={userForm.canCreate}
                            onChange={(e) =>
                              setUserForm({ ...userForm, canCreate: e.target.checked })
                            }
                            className="w-4 h-4 accent-blue-600"
                          />
                          <div>
                            <p className="font-bold text-slate-900">নতুন এন্ট্রি / বিক্রি / কালেকশন</p>
                            <p className="text-[10px] text-slate-500">
                              বন্ধ করলে শুধু দেখতে পারবে (View Only)
                            </p>
                          </div>
                        </label>

                        <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white border border-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={userForm.canExport}
                            onChange={(e) =>
                              setUserForm({ ...userForm, canExport: e.target.checked })
                            }
                            className="w-4 h-4 accent-emerald-600"
                          />
                          <div>
                            <p className="font-bold text-slate-900">রিপোর্ট Excel / PDF এক্সপোর্ট</p>
                            <p className="text-[10px] text-slate-500">
                              ডেটা ডাউনলোড ও প্রিন্ট কপি সংরক্ষণ
                            </p>
                          </div>
                        </label>

                        <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white border border-amber-200 cursor-pointer sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={userForm.canGiveDiscount}
                            onChange={(e) =>
                              setUserForm({ ...userForm, canGiveDiscount: e.target.checked })
                            }
                            className="w-4 h-4 accent-amber-500"
                          />
                          <div>
                            <p className="font-bold text-slate-900">
                              বিক্রয় ও কিস্তি/বকেয়ায় ডিসকাউন্ট বা মওকুফ (Anytime Discount &amp; Waiver)
                            </p>
                            <p className="text-[10px] text-slate-500">
                              বিক্রির আগে/সময়, বকেয়া আদায়ে এবং কিস্তি পেমেন্টে বিশেষ ছাড় দিতে পারবে
                            </p>
                          </div>
                        </label>
                      </div>

                      <div className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-800 font-bold">
                        <Lock size={13} className="shrink-0 text-rose-600" />
                        <span>
                          তথ্য এডিট, আপডেট, স্টক সমন্বয় ও খরচ বাতিল: শুধুমাত্র অ্যাডমিন (Admin / Owner) অনুমোদিত — স্টাফের জন্য স্থায়ীভাবে লকড।
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUserModalOpen(false)
                      setEditingUser(null)
                    }}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700 cursor-pointer"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black shadow cursor-pointer"
                  >
                    {saving
                      ? 'সংরক্ষণ হচ্ছে...'
                      : editingUser
                      ? 'পরিবর্তন ও পারমিশন সেভ করুন'
                      : 'স্টাফ ও পারমিশন তৈরি করুন'}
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
