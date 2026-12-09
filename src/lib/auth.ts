import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import bcryptjs from 'bcryptjs'
import prisma from './prisma'
import { createToken, verifyToken, canAccessRoute, type JWTPayload } from './jwt'
import {
  isAdminRole,
  resolveEffectivePermissions,
  type EffectivePermissions,
  type ModuleKey,
} from './roles'

export { createToken, verifyToken, canAccessRoute, type JWTPayload }

export async function hashPassword(password: string): Promise<string> {
  return bcryptjs.hash(password, 12)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcryptjs.compare(password, hash)
}

export async function getSession(): Promise<JWTPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get('auth-token')?.value
  if (!token) return null
  return verifyToken(token)
}

export async function requireAuth(): Promise<JWTPayload> {
  const session = await getSession()
  if (!session) {
    throw new Error('Unauthorized')
  }
  return session
}

export interface AuthorizedUser {
  id: string
  username: string
  fullName: string
  role: string
  isActive: boolean
  branchId: string | null
  permissions: string | null
}

export type AuthCheckResult =
  | {
      ok: true
      user: AuthorizedUser
      permissions: EffectivePermissions
    }
  | {
      ok: false
      response: NextResponse
    }

/**
 * Validates the caller against live PostgreSQL user status, role, and module/action permissions.
 * Enforces that only Admin (SUPER_ADMIN / OWNER) can perform edit, update, or admin actions.
 */
export async function requireAuthorized(options?: {
  module?: ModuleKey
  anyModule?: ModuleKey[]
  requireCreate?: boolean
  requireEdit?: boolean
  requireAdmin?: boolean
  requireDiscount?: boolean
}): Promise<AuthCheckResult> {
  const session = await getSession()
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'অনুমোদিত নয় — অনুগ্রহ করে লগইন করুন' },
        { status: 401 }
      ),
    }
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      username: true,
      fullName: true,
      role: true,
      isActive: true,
      branchId: true,
      permissions: true,
    },
  })

  if (!user || !user.isActive) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'আপনার অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে বা পাওয়া যায়নি' },
        { status: 401 }
      ),
    }
  }

  const permissions = resolveEffectivePermissions(user.role, user.permissions)
  const admin = isAdminRole(user.role)

  if ((options?.requireAdmin || options?.requireEdit) && !admin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'শুধুমাত্র অ্যাডমিন (Admin / Owner) তথ্য এডিট, আপডেট বা পরিবর্তন করতে পারবেন' },
        { status: 403 }
      ),
    }
  }

  if (options?.module && !admin && !permissions.modules.includes(options.module)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'এই মডিউলে আপনার প্রবেশাধিকার নেই (Forbidden)' },
        { status: 403 }
      ),
    }
  }

  if (
    options?.anyModule &&
    options.anyModule.length > 0 &&
    !admin &&
    !options.anyModule.some((m) => permissions.modules.includes(m))
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'এই সেকশনে আপনার প্রবেশাধিকার নেই (Forbidden)' },
        { status: 403 }
      ),
    }
  }

  if (options?.requireCreate && !admin && !permissions.canCreate) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'আপনার অ্যাকাউন্টটি শুধুমাত্র দেখার জন্য (View Only) নির্ধারিত — নতুন এন্ট্রি অনুমোদিত নয়' },
        { status: 403 }
      ),
    }
  }

  if (options?.requireDiscount && !admin && !permissions.canGiveDiscount) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'ডিসকাউন্ট বা বকেয়া মওকুফ দেওয়ার অনুমতি আপনার অ্যাকাউন্টে নেই (Manager/Admin Only)' },
        { status: 403 }
      ),
    }
  }

  return { ok: true, user, permissions }
}

// Role hierarchy for permission checks
const ROLE_HIERARCHY: Record<string, number> = {
  SUPER_ADMIN: 100,
  OWNER: 90,
  MANAGER: 70,
  ACCOUNTANT: 60,
  STORE_MANAGER: 50,
  SALES_EXECUTIVE: 30,
  CASHIER: 20,
  TECHNICIAN: 10,
}

export function hasPermission(userRole: string, requiredRole: string): boolean {
  return (ROLE_HIERARCHY[userRole] || 0) >= (ROLE_HIERARCHY[requiredRole] || 0)
}
