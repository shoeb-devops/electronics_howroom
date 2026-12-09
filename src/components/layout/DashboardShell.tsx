'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  canAccessRoute,
  getRoleDisplayName,
  type ModuleKey,
} from '@/lib/roles'
import { useAuthPermissions } from '@/components/providers/AuthProvider'
import { useLanguage } from '@/components/providers/LanguageProvider'
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  CalendarCheck,
  Users,
  Building2,
  FileText,
  BadgeDollarSign,
  ShieldCheck,
  Settings,
  LogOut,
  Menu,
  X,
  Landmark,
  Store,
  RotateCcw,
  History,
  Languages,
} from 'lucide-react'

export { useAuthPermissions }

interface SidebarProps {
  children: React.ReactNode
}

export default function DashboardLayout({ children }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [unauthorizedAlert, setUnauthorizedAlert] = useState(false)
  const { user: currentUser, isAdmin, canCreate } = useAuthPermissions()
  const { lang, setLang } = useLanguage()

  useEffect(() => {
    setMounted(true)
    if (typeof window !== 'undefined' && window.location.search.includes('unauthorized=1')) {
      setUnauthorizedAlert(true)
    }
  }, [pathname])

  const handleLogout = async () => {
    await fetch('/api/auth', { method: 'DELETE' })
    router.push('/login')
    router.refresh()
  }

  const navItems: Array<{ label: string; href: string; key: ModuleKey; icon: any }> = [
    { key: 'dashboard', label: 'Dashboard (ড্যাশবোর্ড)', href: '/', icon: LayoutDashboard },
    { key: 'pos', label: 'Sales POS (বিক্রি ও ক্যাশ মেমো)', href: '/pos', icon: ShoppingCart },
    { key: 'inventory', label: 'Inventory (স্টক ও সিরিয়াল)', href: '/inventory', icon: Package },
    { key: 'installments', label: 'Installment / Kisti (কিস্তি হিসাব)', href: '/installments', icon: CalendarCheck },
    { key: 'customers', label: 'Customers & Due (বাকি খাতা)', href: '/customers', icon: Users },
    { key: 'purchases', label: 'Suppliers & Purchase (ক্রয়)', href: '/purchases', icon: Building2 },
    { key: 'accounting', label: 'Double-Entry Accounts (হিসাব)', href: '/accounting', icon: Landmark },
    { key: 'expenses', label: 'Expenses (দৈনিক খরচ)', href: '/expenses', icon: BadgeDollarSign },
    { key: 'reports', label: 'Financial Reports (রিপোর্ট)', href: '/reports', icon: FileText },
    { key: 'warranty', label: 'Warranty & Service (ওয়ারেন্টি)', href: '/warranty', icon: ShieldCheck },
    { key: 'returns', label: 'Returns & Policy (রিটার্ন ও পলিসি)', href: '/returns', icon: RotateCcw },
    { key: 'audit', label: 'Audit Log (অডিট ট্রেল)', href: '/audit', icon: History },
    { key: 'settings', label: 'Settings & Backup (ব্যাকআপ)', href: '/settings', icon: Settings },
  ]

  return (
    <div
      className="flex h-screen w-full overflow-hidden bg-slate-50/90 text-slate-900 font-sans"
      suppressHydrationWarning
    >
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px] lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Smart Light Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-white border-r border-slate-200/90 text-slate-800 flex flex-col shadow-xs transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-white via-indigo-50/40 to-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center shadow-sm">
              <Store size={19} />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-lg font-black text-slate-900 tracking-tight">ROYAL TAJ</span>
                <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 font-black px-2 py-0.5 rounded-md">
                  ERP
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium">
                Royal Taj Electronic
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto custom-scrollbar px-3 py-4 space-y-1">
          {navItems
            .filter(
              (item) =>
                !currentUser ||
                canAccessRoute(
                  currentUser.role,
                  item.href,
                  currentUser.permissions?.modules
                )
            )
            .map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsMobileOpen(false)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] transition-all ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 font-bold border border-indigo-200/80 shadow-2xs'
                      : 'text-slate-600 font-semibold hover:bg-slate-100/80 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  <Icon
                    size={18}
                    className={isActive ? 'text-indigo-600' : 'text-slate-400'}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              )
            })}
        </nav>

        {/* Clean Light User Card */}
        <div className="p-3.5 border-t border-slate-200/80 bg-slate-50/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 border border-indigo-200 flex items-center justify-center font-black text-sm shrink-0">
              {(currentUser?.fullName || 'S').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-900 truncate">
                {currentUser?.fullName || 'Loading...'}
              </p>
              <p className="text-[11px] text-indigo-600 font-bold truncate">
                {currentUser ? getRoleDisplayName(currentUser.role) : '...'}
              </p>
              {currentUser && (
                <p className="text-[10px] text-slate-500 truncate mt-0.5">
                  {isAdmin
                    ? 'পূর্ণ এডিট ও সেটিংস ক্ষমতা'
                    : canCreate
                    ? 'ভিউ ও এন্ট্রি (এডিট লকড)'
                    : 'শুধুমাত্র দেখার অনুমতি'}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="লগআউট (Logout)"
            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Frosted Light Navbar */}
        <header className="h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsMobileOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu size={20} />
            </button>
            <div className="hidden sm:flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Database: Active
              </span>
              <span className="text-xs text-slate-500 font-medium px-2.5 py-1 rounded-full bg-slate-100/80 border border-slate-200/60">
                Outlet: {currentUser?.branch || 'Royal Taj Electronic'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Bilingual Language Toggle (বাংলা / EN) */}
            <div
              data-no-i18n="true"
              className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 border border-slate-200/90 shadow-2xs"
              title="Switch Website Language (বাংলা / English)"
            >
              <Languages size={14} className="text-indigo-600 ml-2 mr-1.5 hidden sm:block" />
              <button
                type="button"
                onClick={() => setLang('bn')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                  lang === 'bn'
                    ? 'bg-white text-indigo-700 shadow-xs border border-slate-200/80'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-all cursor-pointer ${
                  lang === 'en'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                English
              </button>
            </div>

            <div className="text-right">
              <p className="text-xs font-bold text-slate-900">
                {mounted
                  ? new Date().toLocaleDateString('en-GB', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                  : 'ঢাকা, বাংলাদেশ'}
              </p>
              <p className="text-[11px] text-slate-500">Dhaka, Bangladesh</p>
            </div>
          </div>
        </header>

        {/* Page Children */}
        <main className="flex-1 overflow-y-scroll custom-scrollbar p-6 lg:p-8 bg-slate-50/70">
          <div className="max-w-7xl mx-auto">
            {unauthorizedAlert && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2">
                <span>
                  ⚠️ আপনার ইউজার রোলের জন্য ওই মডিউলে প্রবেশাধিকার নেই। অনুমতির জন্য শোরুম অ্যাডমিনের সাথে যোগাযোগ করুন।
                </span>
                <button
                  onClick={() => setUnauthorizedAlert(false)}
                  className="text-rose-600 hover:text-rose-900 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
