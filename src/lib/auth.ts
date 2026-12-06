import { cookies } from 'next/headers'
import bcryptjs from 'bcryptjs'
import { createToken, verifyToken, canAccessRoute, type JWTPayload } from './jwt'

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

// Permission map for specific actions
const ACTION_PERMISSIONS: Record<string, string[]> = {
  'sale.create': ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'SALES_EXECUTIVE', 'CASHIER'],
  'sale.return': ['SUPER_ADMIN', 'OWNER', 'MANAGER'],
  'sale.discount': ['SUPER_ADMIN', 'OWNER', 'MANAGER'],
  'purchase.create': ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'STORE_MANAGER'],
  'purchase.return': ['SUPER_ADMIN', 'OWNER', 'MANAGER'],
  'stock.adjust': ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'STORE_MANAGER'],
  'stock.transfer': ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'STORE_MANAGER'],
  'payment.collect': ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'CASHIER', 'SALES_EXECUTIVE'],
  'payment.supplier': ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'ACCOUNTANT'],
  'expense.create': ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'ACCOUNTANT'],
  'report.view': ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'ACCOUNTANT'],
  'report.financial': ['SUPER_ADMIN', 'OWNER', 'ACCOUNTANT'],
  'user.manage': ['SUPER_ADMIN', 'OWNER'],
  'settings.manage': ['SUPER_ADMIN', 'OWNER'],
  'backup.manage': ['SUPER_ADMIN', 'OWNER'],
  'accounting.journal': ['SUPER_ADMIN', 'OWNER', 'ACCOUNTANT'],
  'accounting.period': ['SUPER_ADMIN', 'OWNER'],
  'employee.manage': ['SUPER_ADMIN', 'OWNER', 'MANAGER'],
  'warranty.manage': ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'TECHNICIAN'],
}

export function canPerformAction(userRole: string, action: string): boolean {
  const allowedRoles = ACTION_PERMISSIONS[action]
  if (!allowedRoles) return hasPermission(userRole, 'MANAGER')
  return allowedRoles.includes(userRole)
}
