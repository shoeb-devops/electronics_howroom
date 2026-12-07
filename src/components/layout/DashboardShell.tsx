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
    { key: 'settings', label: 'Settings & Backup (ব্যাকআপ)', href: '/settings', icon: Settings },
  ]

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-50 text-slate-900 font-sans" suppressHydrationWarning>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-slate-900 text-slate-100 flex flex-col transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-black text-amber-400 tracking-tight">SULTAN</span>
              <span className="text-xs bg-amber-400 text-slate-950 font-bold px-2 py-0.5 rounded">
                ERP
              </span>
            </div>
            <p className="text-xs text-slate-400 font-medium mt-0.5">
              Electronics Showroom Manager
            </p>
          </div>
          <button
            onClick={() => setIsMobileOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white"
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
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon size={18} className={isActive ? 'text-slate-950' : 'text-slate-400'} />
                  <span>{item.label}</span>
                </Link>
              )
            })}
        </nav>

        {/* User Card */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-amber-400/20 text-amber-400 flex items-center justify-center font-bold text-sm">
              {(currentUser?.fullName || 'S').charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-xs font-bold text-white">
                {currentUser?.fullName || 'Loading...'}
              </p>
              <p className="text-[11px] text-amber-400 font-medium">
                {currentUser ? getRoleDisplayName(currentUser.role) : '...'}
              </p>
              {currentUser && (
                <p className="text-[10px] text-slate-400 mt-0.5">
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
            className="p-1.5 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Navbar */}
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsMobileOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-md"
            >
              <Menu size={20} />
            </button>
            <div className="hidden sm:block">
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                🟢 Live Database: Active
              </span>
              <span className="ml-3 text-xs text-slate-500 font-medium">
                Outlet: {currentUser?.branch || 'Sultan Showroom (Main)'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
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
        <main className="flex-1 overflow-y-scroll custom-scrollbar p-6 lg:p-8 bg-slate-50">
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
