export type ModuleKey =
  | 'dashboard'
  | 'pos'
  | 'inventory'
  | 'installments'
  | 'customers'
  | 'purchases'
  | 'accounting'
  | 'expenses'
  | 'reports'
  | 'warranty'
  | 'returns'
  | 'audit'
  | 'settings'

export interface ModuleDefinition {
  key: ModuleKey
  href: string
  shortLabel: string
  label: string
  description: string
  adminOnly?: boolean
}

export interface UserPermissionsInput {
  modules: ModuleKey[]
  canCreate: boolean
  canExport: boolean
  canGiveDiscount: boolean
}

export interface EffectivePermissions extends UserPermissionsInput {
  canEdit: boolean
  isAdmin: boolean
  isCustom: boolean
}

export interface RoleDefinition {
  key: string
  label: string
  labelBn: string
  description: string
  isAdmin: boolean
  badgeClass: string
  defaultPermissions: UserPermissionsInput
}

export const APP_MODULES: ModuleDefinition[] = [
  {
    key: 'dashboard',
    href: '/',
    shortLabel: 'ড্যাশবোর্ড',
    label: 'Dashboard (ড্যাশবোর্ড)',
    description: 'আজকের বিক্রি, ক্যাশ ব্যালেন্স ও সারসংক্ষেপ',
  },
  {
    key: 'pos',
    href: '/pos',
    shortLabel: 'সেলস POS',
    label: 'Sales POS (বিক্রি ও মেমো)',
    description: 'নগদ, বাকি ও কিস্তিতে বিক্রি এবং মেমো তৈরি',
  },
  {
    key: 'inventory',
    href: '/inventory',
    shortLabel: 'ইনভেন্টরি',
    label: 'Inventory (স্টক ও সিরিয়াল)',
    description: 'পণ্য তালিকা, স্টক ও সিরিয়াল নম্বর দেখা',
  },
  {
    key: 'installments',
    href: '/installments',
    shortLabel: 'কিস্তি হিসাব',
    label: 'Installments (কিস্তি কালেকশন)',
    description: 'কিস্তি শিডিউল দেখা ও কিস্তি আদায়',
  },
  {
    key: 'customers',
    href: '/customers',
    shortLabel: 'কাস্টমার ও বাকি',
    label: 'Customers & Due (বাকি খাতা)',
    description: 'গ্রাহক যোগ করা ও বকেয়া টাকা আদায়',
  },
  {
    key: 'purchases',
    href: '/purchases',
    shortLabel: 'ক্রয় ও সাপ্লায়ার',
    label: 'Suppliers & Purchase (ক্রয়)',
    description: 'সাপ্লায়ার ক্রয় এন্ট্রি ও পরিশোধ',
  },
  {
    key: 'accounting',
    href: '/accounting',
    shortLabel: 'হিসাব (Accounts)',
    label: 'Double-Entry Accounts (হিসাব)',
    description: 'ট্রায়াল ব্যালেন্স, লেজার ও জার্নাল',
  },
  {
    key: 'expenses',
    href: '/expenses',
    shortLabel: 'দৈনিক খরচ',
    label: 'Expenses (দৈনিক খরচ)',
    description: 'শোরুমের দৈনিক খরচ এন্ট্রি ও তালিকা',
  },
  {
    key: 'reports',
    href: '/reports',
    shortLabel: 'রিপোর্ট',
    label: 'Financial Reports (রিপোর্ট)',
    description: 'বিক্রয়, স্টক ও লাভ-ক্ষতি রিপোর্ট',
  },
  {
    key: 'warranty',
    href: '/warranty',
    shortLabel: 'ওয়্যারেন্টি',
    label: 'Warranty & Service (ওয়্যারেন্টি)',
    description: 'ওয়্যারেন্টি ক্লেইম ও সার্ভিস জব রিসিভ',
  },
  {
    key: 'returns',
    href: '/returns',
    shortLabel: 'রিটার্ন ও পলিসি',
    label: 'Returns & Policy (রিটার্ন নীতিমালা)',
    description: 'বিক্রয়/ক্রয় রিটার্ন, ক্রেডিট নোট ও শোরুম রিটার্ন নীতিমালা',
  },
  {
    key: 'audit',
    href: '/audit',
    shortLabel: 'অডিট লগ',
    label: 'Audit Log (অডিট ট্রেল)',
    description: 'কোন ইউজার কখন কী কাজ করেছে তার পূর্ণাঙ্গ হিস্ট্রি ও ট্রেল',
    adminOnly: true,
  },
  {
    key: 'settings',
    href: '/settings',
    shortLabel: 'সেটিংস ও স্টাফ',
    label: 'Settings & Roles (ব্যাকআপ)',
    description: 'দোকানের তথ্য, স্টাফ পারমিশন ও ব্যাকআপ',
    adminOnly: true,
  },
]

const ALL_MODULE_KEYS: ModuleKey[] = APP_MODULES.map((m) => m.key)
const STAFF_MODULE_KEYS: ModuleKey[] = APP_MODULES.filter((m) => !m.adminOnly).map((m) => m.key)
const VALID_MODULE_SET = new Set<string>(ALL_MODULE_KEYS)

export const ROLE_DEFINITIONS: Record<string, RoleDefinition> = {
  SUPER_ADMIN: {
    key: 'SUPER_ADMIN',
    label: 'Showroom Admin',
    labelBn: 'সুপার অ্যাডমিন (মালিক)',
    description: 'সকল মডিউল, সেটিংস, স্টাফ পারমিশন এবং যেকোনো তথ্য এডিট ও আপডেট করার পূর্ণ ক্ষমতা।',
    isAdmin: true,
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    defaultPermissions: {
      modules: ALL_MODULE_KEYS,
      canCreate: true,
      canExport: true,
      canGiveDiscount: true,
    },
  },
  OWNER: {
    key: 'OWNER',
    label: 'Showroom Owner',
    labelBn: 'শোরুম ওনার (অ্যাডমিন)',
    description: 'পূর্ণ প্রশাসনিক ক্ষমতা — সকল মডিউল দেখা, এডিট, আপডেট এবং স্টাফ নিয়ন্ত্রণ।',
    isAdmin: true,
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    defaultPermissions: {
      modules: ALL_MODULE_KEYS,
      canCreate: true,
      canExport: true,
      canGiveDiscount: true,
    },
  },
  MANAGER: {
    key: 'MANAGER',
    label: 'Showroom Manager',
    labelBn: 'শোরুম ম্যানেজার',
    description: 'দৈনন্দিন বিক্রি, স্টক, কিস্তি, ক্রয়, খরচ, ডিসকাউন্ট/মওকুফ ও রিপোর্ট পরিচালনা (এডিট/সেটিংস লকড)।',
    isAdmin: false,
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    defaultPermissions: {
      modules: [
        'dashboard',
        'pos',
        'inventory',
        'installments',
        'customers',
        'purchases',
        'expenses',
        'reports',
        'warranty',
        'returns',
      ],
      canCreate: true,
      canExport: true,
      canGiveDiscount: true,
    },
  },
  ACCOUNTANT: {
    key: 'ACCOUNTANT',
    label: 'Accountant',
    labelBn: 'হিসাবরক্ষক',
    description: 'ডাবল-এন্ট্রি অ্যাকাউন্টিং, খরচ, সাপ্লায়ার হিসাব, রিটার্ন ও ফাইন্যান্সিয়াল রিপোর্ট।',
    isAdmin: false,
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    defaultPermissions: {
      modules: [
        'dashboard',
        'accounting',
        'expenses',
        'reports',
        'customers',
        'installments',
        'purchases',
        'returns',
      ],
      canCreate: true,
      canExport: true,
      canGiveDiscount: false,
    },
  },
  STORE_MANAGER: {
    key: 'STORE_MANAGER',
    label: 'Store Manager',
    labelBn: 'স্টোর ম্যানেজার',
    description: 'ইনভেন্টরি, সাপ্লায়ার ক্রয় এন্ট্রি, রিটার্ন ও ওয়্যারেন্টি স্টক দেখা।',
    isAdmin: false,
    badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    defaultPermissions: {
      modules: ['dashboard', 'inventory', 'purchases', 'warranty', 'returns'],
      canCreate: true,
      canExport: false,
      canGiveDiscount: false,
    },
  },
  SALES_EXECUTIVE: {
    key: 'SALES_EXECUTIVE',
    label: 'Sales Executive',
    labelBn: 'সেলস এক্সিকিউটিভ',
    description: 'ক্যাশ ও কিস্তি বিক্রি, স্টক দেখা, নতুন গ্রাহক, রিটার্ন অনুরোধ ও ওয়্যারেন্টি এন্ট্রি।',
    isAdmin: false,
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
    defaultPermissions: {
      modules: ['dashboard', 'pos', 'inventory', 'installments', 'customers', 'warranty', 'returns'],
      canCreate: true,
      canExport: false,
      canGiveDiscount: false,
    },
  },
  CASHIER: {
    key: 'CASHIER',
    label: 'Cashier',
    labelBn: 'ক্যাশিয়ার',
    description: 'POS বিলিং, কিস্তি ও বকেয়া কালেকশন, রিটার্ন অনুরোধ এবং দৈনিক খরচ এন্ট্রি।',
    isAdmin: false,
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-200',
    defaultPermissions: {
      modules: ['dashboard', 'pos', 'installments', 'customers', 'expenses', 'returns'],
      canCreate: true,
      canExport: false,
      canGiveDiscount: false,
    },
  },
  TECHNICIAN: {
    key: 'TECHNICIAN',
    label: 'Technician',
    labelBn: 'টেকনিশিয়ান',
    description: 'শুধুমাত্র ওয়্যারেন্টি ক্লেইম ও সার্ভিসিং জব গ্রহণ।',
    isAdmin: false,
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    defaultPermissions: {
      modules: ['dashboard', 'warranty'],
      canCreate: true,
      canExport: false,
      canGiveDiscount: false,
    },
  },
}

export const ASSIGNABLE_ROLES: RoleDefinition[] = Object.values(ROLE_DEFINITIONS).filter(
  (r) => r.key !== 'SUPER_ADMIN'
)

export function isAdminRole(role?: string | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'OWNER'
}

export function getRoleDefinition(role: string): RoleDefinition {
  return (
    ROLE_DEFINITIONS[role] || {
      key: role,
      label: role,
      labelBn: role,
      description: 'কাস্টম স্টাফ রোল',
      isAdmin: false,
      badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
      defaultPermissions: {
        modules: ['dashboard'],
        canCreate: false,
        canExport: false,
      },
    }
  )
}

export function getRoleDisplayName(role: string): string {
  return getRoleDefinition(role).label
}

export function getDefaultPermissionsForRole(role: string): UserPermissionsInput {
  const def = getRoleDefinition(role)
  return {
    modules: [...def.defaultPermissions.modules],
    canCreate: def.defaultPermissions.canCreate,
    canExport: def.defaultPermissions.canExport,
    canGiveDiscount: def.defaultPermissions.canGiveDiscount,
  }
}

export function sanitizeModulesForRole(role: string, rawModules: unknown): ModuleKey[] {
  if (isAdminRole(role)) {
    return [...ALL_MODULE_KEYS]
  }
  const input = Array.isArray(rawModules) ? rawModules : []
  const filtered = input.filter(
    (m): m is ModuleKey =>
      typeof m === 'string' && VALID_MODULE_SET.has(m) && m !== 'settings' && m !== 'audit'
  )
  const unique = Array.from(new Set<ModuleKey>(filtered))
  return unique.length > 0 ? unique : ['dashboard']
}

/**
 * Resolves effective module & action capabilities for a user.
 * Non-admin roles NEVER receive edit/update/settings permissions regardless of stored JSON.
 */
export function resolveEffectivePermissions(
  role: string,
  rawPermissions?: string | UserPermissionsInput | null
): EffectivePermissions {
  const admin = isAdminRole(role)
  if (admin) {
    return {
      modules: [...ALL_MODULE_KEYS],
      canCreate: true,
      canExport: true,
      canGiveDiscount: true,
      canEdit: true,
      isAdmin: true,
      isCustom: false,
    }
  }

  const preset = getDefaultPermissionsForRole(role)
  if (!rawPermissions) {
    return {
      ...preset,
      canEdit: false,
      isAdmin: false,
      isCustom: false,
    }
  }

  let parsed: Partial<UserPermissionsInput> | null = null
  if (typeof rawPermissions === 'string') {
    try {
      parsed = JSON.parse(rawPermissions)
    } catch {
      parsed = null
    }
  } else if (typeof rawPermissions === 'object') {
    parsed = rawPermissions
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ...preset,
      canEdit: false,
      isAdmin: false,
      isCustom: false,
    }
  }

  return {
    modules: Array.isArray(parsed.modules)
      ? sanitizeModulesForRole(role, parsed.modules)
      : preset.modules,
    canCreate: typeof parsed.canCreate === 'boolean' ? parsed.canCreate : preset.canCreate,
    canExport: typeof parsed.canExport === 'boolean' ? parsed.canExport : preset.canExport,
    canGiveDiscount:
      typeof parsed.canGiveDiscount === 'boolean'
        ? parsed.canGiveDiscount
        : preset.canGiveDiscount,
    canEdit: false,
    isAdmin: false,
    isCustom: true,
  }
}

export function serializePermissions(role: string, input: Partial<UserPermissionsInput>): string | null {
  if (isAdminRole(role)) {
    return null
  }
  const preset = getDefaultPermissionsForRole(role)
  const clean: UserPermissionsInput = {
    modules: sanitizeModulesForRole(role, input.modules),
    canCreate: typeof input.canCreate === 'boolean' ? input.canCreate : preset.canCreate,
    canExport: typeof input.canExport === 'boolean' ? input.canExport : preset.canExport,
    canGiveDiscount:
      typeof input.canGiveDiscount === 'boolean'
        ? input.canGiveDiscount
        : preset.canGiveDiscount,
  }
  return JSON.stringify(clean)
}

export function getModuleForPath(pathname: string): ModuleKey | null {
  if (pathname === '/') return 'dashboard'
  const match = APP_MODULES.find(
    (m) => m.href !== '/' && (pathname === m.href || pathname.startsWith(`${m.href}/`))
  )
  return match ? match.key : null
}

export function canAccessRoute(
  role: string,
  pathname: string,
  allowedModules?: ModuleKey[] | null
): boolean {
  if (isAdminRole(role)) return true
  if (pathname === '/') return true
  const mod = getModuleForPath(pathname)
  if (!mod) return false
  if (mod === 'settings' || mod === 'audit') return false
  const effectiveModules =
    Array.isArray(allowedModules) && allowedModules.length > 0
      ? allowedModules
      : getDefaultPermissionsForRole(role).modules
  return effectiveModules.includes(mod)
}

export const STAFF_ASSIGNABLE_MODULES: ModuleDefinition[] = APP_MODULES.filter((m) =>
  STAFF_MODULE_KEYS.includes(m.key)
)
