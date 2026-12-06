export const ROLE_ALLOWED_ROUTES: Record<string, string[]> = {
  SUPER_ADMIN: ['*'],
  OWNER: ['*'],
  MANAGER: [
    '/',
    '/pos',
    '/inventory',
    '/installments',
    '/customers',
    '/purchases',
    '/expenses',
    '/reports',
    '/warranty',
  ],
  ACCOUNTANT: ['/', '/accounting', '/expenses', '/reports', '/customers', '/installments', '/purchases'],
  STORE_MANAGER: ['/', '/inventory', '/purchases', '/warranty'],
  SALES_EXECUTIVE: ['/', '/pos', '/inventory', '/installments', '/customers', '/warranty'],
  CASHIER: ['/', '/pos', '/installments', '/customers', '/expenses'],
  TECHNICIAN: ['/', '/warranty'],
}

export function canAccessRoute(role: string, pathname: string): boolean {
  const allowed = ROLE_ALLOWED_ROUTES[role]
  if (!allowed) return pathname === '/'
  if (allowed.includes('*')) return true
  if (pathname === '/') return true
  return allowed.some((route) => route !== '/' && (pathname === route || pathname.startsWith(`${route}/`)))
}

export function getRoleDisplayName(role: string): string {
  switch (role) {
    case 'SUPER_ADMIN':
    case 'OWNER':
      return 'Showroom Owner'
    case 'MANAGER':
      return 'Showroom Manager'
    case 'ACCOUNTANT':
      return 'Accountant'
    case 'STORE_MANAGER':
      return 'Store Manager'
    case 'SALES_EXECUTIVE':
      return 'Sales Executive'
    case 'CASHIER':
      return 'Cashier'
    case 'TECHNICIAN':
      return 'Technician'
    default:
      return role
  }
}
