'use client'

import React, { useEffect, useState } from 'react'
import DashboardShell from '@/components/layout/DashboardShell'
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
  CheckCircle2,
  HardDrive,
  Building2,
} from 'lucide-react'

export default function SettingsPage() {
  const [tab, setTab] = useState<'GENERAL' | 'ACCOUNTS' | 'USERS' | 'BACKUP'>('GENERAL')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // General Settings
  const [settings, setSettings] = useState({
    showroomName: 'Sultan Showroom Manager',
    showroomAddress: 'Dhaka, Bangladesh',
    showroomPhone: '01700-000000',
    vatRate: '0',
    installmentServiceCharge: '0',
    invoiceFooter: '',
    smsGateway: 'BulkSMSBD',
    smsSenderId: 'SULTAN-ERP',
  })

  // Cash Accounts, Users, Backups & Stats
  const [cashAccounts, setCashAccounts] = useState<any[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [backups, setBackups] = useState<any[]>([])
  const [dbStats, setDbStats] = useState<any>(null)

  // Add Cash Account Modal
  const [accModalOpen, setAccModalOpen] = useState(false)
  const [accForm, setAccForm] = useState({
    name: '',
    type: 'BANK',
    accountNumber: '',
    balance: 0,
  })

  // Add User Modal
  const [userModalOpen, setUserModalOpen] = useState(false)
  const [userForm, setUserForm] = useState({
    fullName: '',
    username: '',
    phone: '',
    role: 'SALES_EXECUTIVE',
    password: '',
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

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ADD_USER',
          ...userForm,
        }),
      })
      const data = await res.json()
      if (data.success) {
        alert('নতুন স্টাফ/ইউজার সফলভাবে তৈরি হয়েছে!')
        setUserModalOpen(false)
        setUserForm({ fullName: '', username: '', phone: '', role: 'SALES_EXECUTIVE', password: '' })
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
                    ? 'bg-slate-900 text-white shadow'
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
            TAB 3: STAFF & USERS MANAGEMENT
        ============================================================ */}
        {tab === 'USERS' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  শোরুম স্টাফ ও ইউজার অ্যাক্সেস (Staff & Roles)
                </h2>
                <p className="text-xs text-slate-500">
                  ম্যানেজার, সেলস এক্সিকিউটিভ, ক্যাশিয়ার ও টেকনিশিয়ান অ্যাকাউন্ট নিয়ন্ত্রণ
                </p>
              </div>
              <button
                onClick={() => setUserModalOpen(true)}
                className="bg-amber-400 hover:bg-amber-500 text-slate-950 font-black text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus size={15} />
                নতুন স্টাফ যোগ করুন
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-white font-bold uppercase text-[11px]">
                  <tr>
                    <th className="py-2.5 px-4">নাম</th>
                    <th className="py-2.5 px-4">ইউজারনেম</th>
                    <th className="py-2.5 px-4">মোবাইল</th>
                    <th className="py-2.5 px-4">পদবি / রোল</th>
                    <th className="py-2.5 px-4 text-center">অবস্থা</th>
                    <th className="py-2.5 px-4 text-center">অ্যাকশন</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-bold text-slate-900">{u.fullName}</td>
                      <td className="py-2.5 px-4 font-mono text-indigo-700">{u.username}</td>
                      <td className="py-2.5 px-4 text-slate-600">{u.phone || '-'}</td>
                      <td className="py-2.5 px-4">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                          {u.role}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            u.isActive
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {u.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        {u.role !== 'SUPER_ADMIN' && (
                          <button
                            onClick={() => handleToggleUser(u.id)}
                            className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                          >
                            {u.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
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

            {dbStats && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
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
              </div>
            )}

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
                  <thead className="bg-slate-900 text-white text-[11px] font-bold">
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
            ADD STAFF/USER MODAL
        ============================================================ */}
        {userModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-900">নতুন স্টাফ অ্যাকাউন্ট তৈরি</h3>
                <button onClick={() => setUserModalOpen(false)} className="text-slate-400">
                  <X size={20} />
                </button>
              </div>
              <form onSubmit={handleAddUser} className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">পূর্ণ নাম *</label>
                  <input
                    type="text"
                    required
                    value={userForm.fullName}
                    onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-slate-300 font-semibold"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">ইউজারনেম *</label>
                    <input
                      type="text"
                      required
                      value={userForm.username}
                      onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">মোবাইল</label>
                    <input
                      type="text"
                      value={userForm.phone}
                      onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">পদবি (Role)</label>
                    <select
                      value={userForm.role}
                      onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300 font-bold bg-white"
                    >
                      <option value="MANAGER">Manager</option>
                      <option value="ACCOUNTANT">Accountant</option>
                      <option value="SALES_EXECUTIVE">Sales Executive</option>
                      <option value="CASHIER">Cashier</option>
                      <option value="TECHNICIAN">Technician</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">পাসওয়ার্ড *</label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={userForm.password}
                      onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-slate-300"
                    />
                  </div>
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setUserModalOpen(false)}
                    className="flex-1 py-2.5 rounded-xl border border-slate-300 font-bold text-slate-700"
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 font-black shadow cursor-pointer"
                  >
                    তৈরি করুন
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
