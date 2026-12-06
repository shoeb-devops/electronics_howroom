'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Lock, User, Eye, EyeOff, ShieldCheck, LogIn, AlertCircle } from 'lucide-react'

export default function LoginPage() {
  const router = useRouter()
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
    <div
      className="min-h-screen relative flex items-center justify-center p-4 bg-slate-950 bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "url('/images/showroom-bg.jpg')" }}
    >
      {/* Atmospheric Dark Gradient Overlay */}
      <div className="absolute inset-0 bg-gradient-to-br from-slate-950/80 via-slate-900/65 to-indigo-950/80 backdrop-blur-[2px]" />

      <div className="relative z-10 w-full max-w-md bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl overflow-hidden border border-white/20">
        {/* Header Banner */}
        <div className="bg-slate-900 p-7 text-center border-b border-slate-800">
          <div className="inline-flex items-center gap-2 mb-2">
            <span className="text-3xl font-black text-amber-400 tracking-tight">SULTAN</span>
            <span className="text-xs bg-amber-400 text-slate-950 font-black px-2.5 py-0.5 rounded">
              ERP
            </span>
          </div>
          <h1 className="text-base font-bold text-white">
            সুলতান শোরুম ম্যানেজার — নিরাপদ লগইন
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            মাল্টি-ব্র্যান্ড ইলেকট্রনিক্স রিটেইল, স্টক ও কিস্তি ERP
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleLogin} className="p-7 space-y-4">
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
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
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
                className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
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
            className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-500 disabled:opacity-60 text-slate-950 font-black text-xs shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <LogIn size={16} />
            {loading ? 'যাচাই করা হচ্ছে...' : 'সিস্টেমে প্রবেশ করুন (Login)'}
          </button>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between">
            <span className="flex items-center gap-1 text-emerald-700 font-semibold">
              <ShieldCheck size={14} /> JWT &amp; Encrypted Session
            </span>
            <span>সুলতান ইলেকট্রনিক্স ERP</span>
          </div>
        </form>
      </div>
    </div>
  )
}
