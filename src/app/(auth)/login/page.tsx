'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Lock, User, Eye, EyeOff, ShieldCheck, LogIn, AlertCircle, Store, Languages } from 'lucide-react'
import { useLanguage } from '@/components/providers/LanguageProvider'

export default function LoginPage() {
  const router = useRouter()
  const { lang, setLang } = useLanguage()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })

      const data = await res.json()
      if (res.ok && data.success) {
        router.push('/')
        router.refresh()
      } else {
        setError(data.error || 'লগইন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।')
      }
    } catch {
      setError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 bg-gradient-to-br from-slate-50 via-blue-50/80 to-indigo-100/70 overflow-hidden">
      {/* Subtle Light Decorative Glows */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-blue-200/35 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-indigo-200/35 blur-3xl" />

      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-xl shadow-slate-200/70 overflow-hidden border border-slate-200/90">
        {/* Top Language Switcher on Login */}
        <div
          data-no-i18n="true"
          className="absolute top-4 right-4 z-20 inline-flex items-center p-0.5 rounded-xl bg-white/90 border border-slate-200 shadow-xs"
        >
          <Languages size={13} className="text-indigo-600 ml-1.5 mr-1" />
          <button
            type="button"
            onClick={() => setLang('bn')}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-black transition-all cursor-pointer ${
              lang === 'bn'
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2 py-0.5 rounded-lg text-[10px] font-black transition-all cursor-pointer ${
              lang === 'en'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            EN
          </button>
        </div>

        {/* Crisp Light Header Banner */}
        <div className="bg-gradient-to-b from-indigo-50/80 via-blue-50/30 to-white px-7 pt-8 pb-6 text-center border-b border-slate-100">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white flex items-center justify-center mx-auto mb-3 shadow-md shadow-indigo-200">
            <Store size={24} />
          </div>
          <div className="inline-flex items-center gap-2 mb-1.5">
            <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">ROYAL TAJ</span>
            <span className="text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200 font-black px-2.5 py-0.5 rounded-lg">
              ELECTRONIC
            </span>
          </div>
          <h1 className="text-base font-extrabold text-slate-900">
            Royal Taj Electronic — নিরাপদ লগইন
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            মাল্টি-ব্র্যান্ড ইলেকট্রনিক্স রিটেইল, স্টক ও কিস্তি ERP
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleLogin} className="p-7 space-y-4 bg-white">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              ইউজারনেম অথবা ইমেইল
            </label>
            <div className="relative">
              <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                autoFocus
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="যেমন: admin বা manager"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50/60 border border-slate-300 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">পাসওয়ার্ড</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50/60 border border-slate-300 text-xs font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-black text-xs shadow-md shadow-indigo-200 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <LogIn size={16} />
            {loading ? 'যাচাই করা হচ্ছে...' : 'সিস্টেমে প্রবেশ করুন (Login)'}
          </button>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span className="flex items-center gap-1 text-emerald-700 font-semibold">
              <ShieldCheck size={14} /> JWT &amp; Encrypted Session
            </span>
            <span className="font-semibold text-slate-600">Royal Taj Electronic ERP</span>
          </div>
        </form>
      </div>
    </div>
  )
}
