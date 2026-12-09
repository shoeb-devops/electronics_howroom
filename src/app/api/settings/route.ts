import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { hashPassword, requireAuthorized } from '@/lib/auth'
import {
  ROLE_DEFINITIONS,
  isAdminRole,
  resolveEffectivePermissions,
  serializePermissions,
} from '@/lib/roles'
import { extractRequestIp, recordAuditLog } from '@/lib/audit'
import {
  NEON_FREE_STORAGE_LIMIT_BYTES,
  archiveAndPruneAuthLogs,
  getCleanupPreview,
  maybeRunOpportunisticCleanup,
  runDatabaseCleanup,
} from '@/lib/dbMaintenance'

const DEFAULT_SETTINGS: Record<string, { value: string; group: string; description: string }> = {
  showroomName: {
    value: 'Royal Taj Electronic',
    group: 'GENERAL',
    description: 'Showroom display name',
  },
  showroomAddress: {
    value: 'Dhaka, Bangladesh',
    group: 'GENERAL',
    description: 'Showroom physical address',
  },
  showroomPhone: {
    value: '01700-000000',
    group: 'GENERAL',
    description: 'Showroom hotline phone',
  },
  vatRate: {
    value: '0',
    group: 'VAT',
    description: 'Default VAT percentage',
  },
  installmentServiceCharge: {
    value: '0',
    group: 'INSTALLMENT',
    description: 'Default installment service charge %',
  },
  invoiceFooter: {
    value: 'ক্যাশ মেমো ও অরিজিনাল প্যাকেজিংসহ ৭ দিনের মধ্যে শোরুমে রিটার্ন/এক্সচেঞ্জ প্রযোজ্য। ওয়্যারেন্টি সেবার জন্য ক্যাশ মেমো সংরক্ষণ করুন।',
    group: 'INVOICE',
    description: 'Cash memo footer terms',
  },
  returnPolicyEnabled: {
    value: 'true',
    group: 'RETURN',
    description: 'Enable showroom return & exchange policy',
  },
  returnWindowDays: {
    value: '7',
    group: 'RETURN',
    description: 'Return eligibility window in days',
  },
  returnRestockingFeePercent: {
    value: '0',
    group: 'RETURN',
    description: 'Restocking fee % on returned products',
  },
  returnConditionText: {
    value: 'পণ্য অক্ষত, অরিজিনাল প্যাকেজিং ও ক্যাশ মেমোসহ নির্ধারিত সময়ের মধ্যে রিটার্ন/এক্সচেঞ্জযোগ্য। ফিজিক্যাল ড্যামেজ বা ব্যবহৃত পণ্য ফেরত নেওয়া হয় না।',
    group: 'RETURN',
    description: 'Return policy terms text',
  },
  smsGateway: {
    value: 'BulkSMSBD',
    group: 'SMS',
    description: 'SMS provider',
  },
  smsSenderId: {
    value: 'ROYAL-TAJ',
    group: 'SMS',
    description: 'SMS Sender ID',
  },
  autoPruneEnabled: {
    value: 'true',
    group: 'MAINTENANCE',
    description: 'Automatically prune old LOGIN/LOGOUT audit logs and expired sessions',
  },
  auditRetentionDays: {
    value: '90',
    group: 'MAINTENANCE',
    description: 'Retention days before pruning LOGIN/LOGOUT audit logs (90 or 180)',
  },
  lastAutoCleanupAt: {
    value: '',
    group: 'MAINTENANCE',
    description: 'Last automated database cleanup timestamp',
  },
  lastAutoCleanupSummary: {
    value: '',
    group: 'MAINTENANCE',
    description: 'Last automated database cleanup summary',
  },
}

async function generateJsonSnapshot() {
  const [
    branches,
    brands,
    categories,
    products,
    stocks,
    serialNumbers,
    suppliers,
    purchases,
    purchaseReturns,
    customers,
    guarantors,
    sales,
    saleItems,
    saleReturns,
    payments,
    installmentPlans,
    installments,
    chartOfAccounts,
    journalEntries,
    journalItems,
    cashAccounts,
    expenses,
    warranties,
    settings,
  ] = await Promise.all([
    prisma.branch.findMany(),
    prisma.brand.findMany(),
    prisma.category.findMany(),
    prisma.product.findMany(),
    prisma.stock.findMany(),
    prisma.serialNumber.findMany(),
    prisma.supplier.findMany(),
    prisma.purchase.findMany(),
    prisma.purchaseReturn.findMany({ include: { items: true } }),
    prisma.customer.findMany(),
    prisma.guarantor.findMany(),
    prisma.sale.findMany(),
    prisma.saleItem.findMany(),
    prisma.saleReturn.findMany({ include: { items: true } }),
    prisma.payment.findMany(),
    prisma.installmentPlan.findMany(),
    prisma.installment.findMany(),
    prisma.chartOfAccount.findMany(),
    prisma.journalEntry.findMany(),
    prisma.journalItem.findMany(),
    prisma.cashAccount.findMany(),
    prisma.expense.findMany(),
    prisma.warranty.findMany(),
    prisma.setting.findMany(),
  ])

  const snapshot = {
    exportedAt: new Date().toISOString(),
    database: 'PostgreSQL',
    app: 'Royal Taj Electronic',
    data: {
      branches,
      brands,
      categories,
      products,
      stocks,
      serialNumbers,
      suppliers,
      purchases,
      purchaseReturns,
      customers,
      guarantors,
      sales,
      saleItems,
      saleReturns,
      payments,
      installmentPlans,
      installments,
      chartOfAccounts,
      journalEntries,
      journalItems,
      cashAccounts,
      expenses,
      warranties,
      settings,
    },
  }

  return JSON.stringify(snapshot, null, 2)
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ requireAdmin: true })
    if (!auth.ok) return auth.response

    const { searchParams } = new URL(req.url)
    const downloadBackup = searchParams.get('downloadBackup')
    const archivePruneAudit = searchParams.get('archivePruneAudit')

    // Archive old LOGIN/LOGOUT logs as JSON and prune them from DB in one click
    if (archivePruneAudit === '1') {
      const days = Number(searchParams.get('days') || 90) === 180 ? 180 : 90
      const archived = await archiveAndPruneAuthLogs(days, auth.user.id)
      const fileBuffer = Buffer.from(archived.archiveJson, 'utf-8')
      const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const filename = `royal_taj_auth_audit_archive_${days}d_${dateStr}.json`

      return new NextResponse(fileBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': String(fileBuffer.length),
          'X-Archived-Count': String(archived.archivedCount),
        },
      })
    }

    // Stream PostgreSQL full JSON snapshot for download (serverless-compatible)
    if (downloadBackup === '1') {
      const jsonStr = await generateJsonSnapshot()
      const fileBuffer = Buffer.from(jsonStr, 'utf-8')
      const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const filename = `royal_taj_electronic_pg_backup_${dateStr}.json`

      await prisma.backup.create({
        data: {
          filename,
          size: fileBuffer.length,
          type: 'MANUAL',
          status: 'COMPLETED',
        },
      })

      return new NextResponse(fileBuffer, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Content-Length': String(fileBuffer.length),
        },
      })
    }

    await maybeRunOpportunisticCleanup(auth.user.id)

    const [
      settingsRows,
      mainBranch,
      cashAccounts,
      users,
      backups,
      productsCount,
      salesCount,
      customersCount,
      journalsCount,
      cleanupPreview,
    ] = await Promise.all([
      prisma.setting.findMany(),
      prisma.branch.findFirst({ where: { isMain: true } }),
      prisma.cashAccount.findMany({ where: { isActive: true }, orderBy: { createdAt: 'asc' } }),
      prisma.user.findMany({
        select: {
          id: true,
          username: true,
          fullName: true,
          phone: true,
          email: true,
          role: true,
          permissions: true,
          isActive: true,
          lastLogin: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.backup.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
      prisma.product.count({ where: { isActive: true } }),
      prisma.sale.count(),
      prisma.customer.count({ where: { isActive: true } }),
      prisma.journalEntry.count(),
      getCleanupPreview(),
    ])

    const settingsMap: Record<string, string> = {}
    for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
      settingsMap[k] = def.value
    }
    if (mainBranch) {
      settingsMap.showroomName = mainBranch.name
      if (mainBranch.address) settingsMap.showroomAddress = mainBranch.address
      if (mainBranch.phone) settingsMap.showroomPhone = mainBranch.phone
    }
    for (const row of settingsRows) {
      settingsMap[row.key] = row.value
    }

    let dbSizeBytes = 0
    try {
      const sizeRows = await prisma.$queryRaw<Array<{ size: bigint | number }>>`
        SELECT pg_database_size(current_database()) AS size
      `
      dbSizeBytes = Number(sizeRows[0]?.size || 0)
    } catch {
      dbSizeBytes = 0
    }

    return NextResponse.json({
      success: true,
      data: {
        settings: settingsMap,
        branch: mainBranch,
        cashAccounts: cashAccounts.map((c) => ({
          ...c,
          balance: Number(c.balance),
        })),
        users: users.map((u) => ({
          id: u.id,
          username: u.username,
          fullName: u.fullName,
          phone: u.phone,
          email: u.email,
          role: u.role,
          isActive: u.isActive,
          lastLogin: u.lastLogin,
          createdAt: u.createdAt,
          effectivePermissions: resolveEffectivePermissions(u.role, u.permissions),
        })),
        backups,
        dbStats: {
          engine: 'PostgreSQL',
          sizeBytes: dbSizeBytes,
          storageLimitBytes: NEON_FREE_STORAGE_LIMIT_BYTES,
          productsCount,
          salesCount,
          customersCount,
          journalsCount,
          cleanupPreview,
        },
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ requireAdmin: true })
    if (!auth.ok) return auth.response

    const body = await req.json()
    const { action } = body

    if (action === 'SAVE_SETTINGS') {
      const incoming = body.settings || {}

      await prisma.$transaction(async (tx) => {
        for (const [key, val] of Object.entries(incoming)) {
          const def = DEFAULT_SETTINGS[key]
          await tx.setting.upsert({
            where: { key },
            update: { value: String(val ?? '') },
            create: {
              key,
              value: String(val ?? ''),
              group: def?.group || 'GENERAL',
              description: def?.description || key,
            },
          })
        }

        const mainBranch = await tx.branch.findFirst({ where: { isMain: true } })
        if (mainBranch && (incoming.showroomName || incoming.showroomAddress || incoming.showroomPhone)) {
          await tx.branch.update({
            where: { id: mainBranch.id },
            data: {
              name: incoming.showroomName ? String(incoming.showroomName) : mainBranch.name,
              address:
                incoming.showroomAddress !== undefined
                  ? String(incoming.showroomAddress)
                  : mainBranch.address,
              phone:
                incoming.showroomPhone !== undefined
                  ? String(incoming.showroomPhone)
                  : mainBranch.phone,
            },
          })
        }
      })

      await recordAuditLog({
        userId: auth.user.id,
        action: 'UPDATE',
        entity: 'Setting',
        ipAddress: extractRequestIp(req),
        newValues: incoming,
      })

      return NextResponse.json({ success: true })
    }

    if (action === 'CREATE_BACKUP') {
      const jsonStr = await generateJsonSnapshot()
      const sizeBytes = Buffer.byteLength(jsonStr, 'utf-8')
      const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
      const filename = `royal_taj_electronic_pg_snapshot_${dateStr}.json`

      const backup = await prisma.backup.create({
        data: {
          filename,
          size: sizeBytes,
          type: 'MANUAL',
          status: 'COMPLETED',
        },
      })

      await recordAuditLog({
        userId: auth.user.id,
        action: 'BACKUP',
        entity: 'Backup',
        entityId: backup.id,
        ipAddress: extractRequestIp(req),
        newValues: { filename: backup.filename, size: backup.size },
      })

      return NextResponse.json({ success: true, data: backup }, { status: 201 })
    }

    if (action === 'ADD_CASH_ACCOUNT') {
      const { name, type, accountNumber, balance } = body
      if (!name || !type) {
        return NextResponse.json({ error: 'অ্যাকাউন্টের নাম ও ধরন দিন' }, { status: 400 })
      }

      const mainBranch = await prisma.branch.findFirst({ where: { isMain: true } })
      if (!mainBranch) {
        return NextResponse.json({ error: 'Main branch not found' }, { status: 400 })
      }

      const acc = await prisma.cashAccount.create({
        data: {
          name: String(name).trim(),
          type: String(type).toUpperCase(),
          accountNumber: accountNumber ? String(accountNumber).trim() : null,
          balance: Number(balance || 0),
          branchId: mainBranch.id,
        },
      })

      await recordAuditLog({
        userId: auth.user.id,
        action: 'CREATE',
        entity: 'CashAccount',
        entityId: acc.id,
        ipAddress: extractRequestIp(req),
        newValues: {
          name: acc.name,
          type: acc.type,
          accountNumber: acc.accountNumber,
          balance: Number(acc.balance),
        },
      })

      return NextResponse.json({ success: true, data: acc }, { status: 201 })
    }

    if (action === 'ADD_USER') {
      const {
        username,
        fullName,
        phone,
        email,
        role,
        password,
        modules,
        canCreate,
        canExport,
        canGiveDiscount,
      } = body
      if (!username || !fullName || !password) {
        return NextResponse.json({ error: 'ইউজারনেম, পূর্ণ নাম ও পাসওয়ার্ড দিন' }, { status: 400 })
      }
      if (String(password).length < 4) {
        return NextResponse.json({ error: 'পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে' }, { status: 400 })
      }

      const targetRole = String(role || 'SALES_EXECUTIVE')
      if (!ROLE_DEFINITIONS[targetRole] || targetRole === 'SUPER_ADMIN') {
        return NextResponse.json({ error: 'সঠিক পদবি / রোল নির্বাচন করুন' }, { status: 400 })
      }

      const cleanUsername = String(username).trim()
      const cleanEmail = email ? String(email).trim() : null

      const existing = await prisma.user.findFirst({
        where: cleanEmail
          ? { OR: [{ username: cleanUsername }, { email: cleanEmail }] }
          : { username: cleanUsername },
      })
      if (existing) {
        return NextResponse.json({ error: 'এই ইউজারনেম বা ইমেইল ইতিমধ্যেই ব্যবহৃত হয়েছে' }, { status: 400 })
      }

      const mainBranch = await prisma.branch.findFirst({ where: { isMain: true } })
      const hashedPassword = await hashPassword(String(password))

      const hasCustomPerms =
        !isAdminRole(targetRole) &&
        (Array.isArray(modules) ||
          typeof canCreate === 'boolean' ||
          typeof canExport === 'boolean' ||
          typeof canGiveDiscount === 'boolean')
      const serializedPermissions = hasCustomPerms
        ? serializePermissions(targetRole, { modules, canCreate, canExport, canGiveDiscount })
        : null

      const user = await prisma.user.create({
        data: {
          username: cleanUsername,
          fullName: String(fullName).trim(),
          phone: phone ? String(phone).trim() : null,
          email: cleanEmail,
          role: targetRole,
          permissions: serializedPermissions,
          password: hashedPassword,
          branchId: mainBranch?.id,
        },
        select: {
          id: true,
          username: true,
          fullName: true,
          phone: true,
          email: true,
          role: true,
          permissions: true,
          isActive: true,
          createdAt: true,
        },
      })

      await prisma.auditLog.create({
        data: {
          userId: auth.user.id,
          action: 'CREATE',
          entity: 'User',
          entityId: user.id,
          newValues: JSON.stringify({
            username: user.username,
            role: user.role,
            customPermissions: Boolean(serializedPermissions),
          }),
        },
      })

      return NextResponse.json(
        {
          success: true,
          data: {
            ...user,
            effectivePermissions: resolveEffectivePermissions(user.role, user.permissions),
          },
        },
        { status: 201 }
      )
    }

    if (action === 'EDIT_USER') {
      const {
        userId,
        username,
        fullName,
        phone,
        email,
        role,
        password,
        isActive,
        modules,
        canCreate,
        canExport,
        canGiveDiscount,
        resetToDefault,
      } = body

      if (!userId) {
        return NextResponse.json({ error: 'User ID আবশ্যক' }, { status: 400 })
      }

      const target = await prisma.user.findUnique({ where: { id: String(userId) } })
      if (!target) {
        return NextResponse.json({ error: 'স্টাফ অ্যাকাউন্ট পাওয়া যায়নি' }, { status: 404 })
      }

      const nextRole = role ? String(role) : target.role
      if (!ROLE_DEFINITIONS[nextRole]) {
        return NextResponse.json({ error: 'সঠিক পদবি / রোল নির্বাচন করুন' }, { status: 400 })
      }

      if (target.role === 'SUPER_ADMIN' && nextRole !== 'SUPER_ADMIN') {
        return NextResponse.json(
          { error: 'মূল সুপার অ্যাডমিন রোল পরিবর্তন করা যাবে না' },
          { status: 400 }
        )
      }

      if (target.id === auth.user.id && !isAdminRole(nextRole)) {
        return NextResponse.json(
          { error: 'নিজের অ্যাডমিন অধিকার সরানো যাবে না' },
          { status: 400 }
        )
      }

      if (typeof isActive === 'boolean' && !isActive) {
        if (target.role === 'SUPER_ADMIN') {
          return NextResponse.json(
            { error: 'সুপার অ্যাডমিন অ্যাকাউন্ট নিষ্ক্রিয় করা যাবে না' },
            { status: 400 }
          )
        }
        if (target.id === auth.user.id) {
          return NextResponse.json(
            { error: 'নিজের সক্রিয় অ্যাকাউন্ট নিষ্ক্রিয় করা যাবে না' },
            { status: 400 }
          )
        }
      }

      const cleanUsername = username ? String(username).trim() : target.username
      const cleanEmail = email !== undefined ? (String(email).trim() || null) : target.email

      if (cleanUsername !== target.username) {
        const dupUser = await prisma.user.findUnique({ where: { username: cleanUsername } })
        if (dupUser && dupUser.id !== target.id) {
          return NextResponse.json({ error: 'এই ইউজারনেম ইতিমধ্যেই ব্যবহৃত হয়েছে' }, { status: 400 })
        }
      }

      if (cleanEmail && cleanEmail !== target.email) {
        const dupEmail = await prisma.user.findUnique({ where: { email: cleanEmail } })
        if (dupEmail && dupEmail.id !== target.id) {
          return NextResponse.json({ error: 'এই ইমেইল ইতিমধ্যেই ব্যবহৃত হয়েছে' }, { status: 400 })
        }
      }

      const updateData: Record<string, any> = {
        username: cleanUsername,
        fullName: fullName ? String(fullName).trim() : target.fullName,
        phone: phone !== undefined ? (String(phone).trim() || null) : target.phone,
        email: cleanEmail,
        role: nextRole,
        isActive: typeof isActive === 'boolean' ? isActive : target.isActive,
      }

      if (password && String(password).trim().length > 0) {
        if (String(password).trim().length < 4) {
          return NextResponse.json({ error: 'নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে' }, { status: 400 })
        }
        updateData.password = await hashPassword(String(password).trim())
      }

      if (isAdminRole(nextRole) || resetToDefault === true) {
        updateData.permissions = null
      } else if (
        Array.isArray(modules) ||
        typeof canCreate === 'boolean' ||
        typeof canExport === 'boolean' ||
        typeof canGiveDiscount === 'boolean'
      ) {
        const existingPerms = resolveEffectivePermissions(target.role, target.permissions)
        updateData.permissions = serializePermissions(nextRole, {
          modules: Array.isArray(modules) ? modules : existingPerms.modules,
          canCreate: typeof canCreate === 'boolean' ? canCreate : existingPerms.canCreate,
          canExport: typeof canExport === 'boolean' ? canExport : existingPerms.canExport,
          canGiveDiscount:
            typeof canGiveDiscount === 'boolean'
              ? canGiveDiscount
              : existingPerms.canGiveDiscount,
        })
      }

      const updated = await prisma.user.update({
        where: { id: target.id },
        data: updateData,
        select: {
          id: true,
          username: true,
          fullName: true,
          phone: true,
          email: true,
          role: true,
          permissions: true,
          isActive: true,
          lastLogin: true,
          createdAt: true,
        },
      })

      await recordAuditLog({
        userId: auth.user.id,
        action: 'UPDATE',
        entity: 'User',
        entityId: updated.id,
        ipAddress: extractRequestIp(req),
        oldValues: {
          username: target.username,
          role: target.role,
          isActive: target.isActive,
        },
        newValues: {
          username: updated.username,
          role: updated.role,
          isActive: updated.isActive,
        },
      })

      return NextResponse.json({
        success: true,
        data: {
          ...updated,
          effectivePermissions: resolveEffectivePermissions(updated.role, updated.permissions),
        },
      })
    }

    if (action === 'TOGGLE_USER') {
      const { userId } = body
      const target = await prisma.user.findUnique({ where: { id: userId } })
      if (!target) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 })
      }
      if (target.role === 'SUPER_ADMIN') {
        return NextResponse.json(
          { error: 'সুপার অ্যাডমিন অ্যাকাউন্ট নিষ্ক্রিয় করা যাবে না' },
          { status: 400 }
        )
      }
      if (target.id === auth.user.id) {
        return NextResponse.json(
          { error: 'নিজের সক্রিয় অ্যাকাউন্ট নিষ্ক্রিয় করা যাবে না' },
          { status: 400 }
        )
      }

      const updated = await prisma.user.update({
        where: { id: userId },
        data: { isActive: !target.isActive },
        select: {
          id: true,
          username: true,
          fullName: true,
          phone: true,
          email: true,
          role: true,
          permissions: true,
          isActive: true,
        },
      })

      await recordAuditLog({
        userId: auth.user.id,
        action: updated.isActive ? 'ACTIVATE' : 'DEACTIVATE',
        entity: 'User',
        entityId: updated.id,
        ipAddress: extractRequestIp(req),
        oldValues: { username: target.username, isActive: target.isActive },
        newValues: { username: updated.username, isActive: updated.isActive },
      })

      return NextResponse.json({
        success: true,
        data: {
          ...updated,
          effectivePermissions: resolveEffectivePermissions(updated.role, updated.permissions),
        },
      })
    }

    if (action === 'SAVE_RETENTION_SETTINGS') {
      const enabled = body.autoPruneEnabled === false || body.autoPruneEnabled === 'false' ? 'false' : 'true'
      const days = Number(body.auditRetentionDays) === 180 ? '180' : '90'

      await Promise.all([
        prisma.setting.upsert({
          where: { key: 'autoPruneEnabled' },
          update: { value: enabled },
          create: {
            key: 'autoPruneEnabled',
            value: enabled,
            group: 'MAINTENANCE',
            description: 'Automatically prune old LOGIN/LOGOUT audit logs and expired sessions',
          },
        }),
        prisma.setting.upsert({
          where: { key: 'auditRetentionDays' },
          update: { value: days },
          create: {
            key: 'auditRetentionDays',
            value: days,
            group: 'MAINTENANCE',
            description: 'Retention days before pruning LOGIN/LOGOUT audit logs (90 or 180)',
          },
        }),
      ])

      await recordAuditLog({
        userId: auth.user.id,
        action: 'UPDATE',
        entity: 'Maintenance',
        ipAddress: extractRequestIp(req),
        newValues: { autoPruneEnabled: enabled, auditRetentionDays: days },
      })

      return NextResponse.json({
        success: true,
        data: { autoPruneEnabled: enabled, auditRetentionDays: days },
      })
    }

    if (action === 'RUN_CLEANUP_NOW') {
      const days = Number(body.retentionDays) === 180 ? 180 : 90
      const result = await runDatabaseCleanup({
        retentionDays: days,
        userId: auth.user.id,
        triggerSource: 'MANUAL',
      })
      return NextResponse.json({ success: true, data: result })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 })
  }
}
