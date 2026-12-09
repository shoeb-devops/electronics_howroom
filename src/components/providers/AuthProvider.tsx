'use client'

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {
  canAccessRoute,
  isAdminRole,
  type EffectivePermissions,
  type ModuleKey,
} from '@/lib/roles'

export interface SessionUser {
  id: string
  username: string
  fullName: string
  role: string
  branch?: string
  permissions?: EffectivePermissions
}

interface AuthContextValue {
  user: SessionUser | null
  loaded: boolean
  isAdmin: boolean
  canCreate: boolean
  canEdit: boolean
  canExport: boolean
  canGiveDiscount: boolean
  modules: ModuleKey[]
  refreshAuth: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loaded: false,
  isAdmin: false,
  canCreate: false,
  canEdit: false,
  canExport: false,
  canGiveDiscount: false,
  modules: [],
  refreshAuth: async () => {},
})

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loaded, setLoaded] = useState(false)

  const fetchAuth = useCallback(async () => {
    if (pathname === '/login') {
      setLoaded(true)
      return
    }
    try {
      const res = await fetch('/api/auth')
      if (!res.ok) {
        setUser(null)
        return
      }
      const data = await res.json()
      if (data?.authenticated && data.user) {
        setUser(data.user)
        const allowedModules = data.user.permissions?.modules
        if (!canAccessRoute(data.user.role, pathname, allowedModules)) {
          router.replace('/?unauthorized=1')
        }
      } else {
        setUser(null)
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoaded(true)
    }
  }, [pathname, router])

  useEffect(() => {
    fetchAuth()
  }, [fetchAuth])

  const isAdmin = Boolean(user && isAdminRole(user.role))
  const modules: ModuleKey[] = user?.permissions?.modules || []
  const canCreate = isAdmin || Boolean(user?.permissions?.canCreate)
  const canEdit = isAdmin
  const canExport = isAdmin || Boolean(user?.permissions?.canExport)
  const canGiveDiscount = isAdmin || Boolean(user?.permissions?.canGiveDiscount)

  return (
    <AuthContext.Provider
      value={{
        user,
        loaded,
        isAdmin,
        canCreate,
        canEdit,
        canExport,
        canGiveDiscount,
        modules,
        refreshAuth: fetchAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuthPermissions(): AuthContextValue {
  return useContext(AuthContext)
}
