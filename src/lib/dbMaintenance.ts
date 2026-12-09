import prisma from './prisma'
import { recordAuditLog } from './audit'

export const NEON_FREE_STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024 // 1 GB (1,024 MB)
export const DEFAULT_RETENTION_DAYS = 90
const AUTO_CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000 // Run at most once per 24 hours

export interface CleanupPreview {
  retentionDays: number
  cutoffDate: string
  prunableAuthLogs: number
  totalAuthLogs: number
  totalAuditLogs: number
  expiredSessions: number
  oldBackupsCount: number
}

export interface CleanupResult {
  retentionDays: number
  deletedAuthLogs: number
  deletedSessions: number
  deletedBackups: number
  ranAt: string
  triggerSource: string
}

export async function getMaintenanceConfig() {
  const rows = await prisma.setting.findMany({
    where: {
      key: {
        in: [
          'autoPruneEnabled',
          'auditRetentionDays',
          'lastAutoCleanupAt',
          'lastAutoCleanupSummary',
        ],
      },
    },
  })

  const map: Record<string, string> = {}
  for (const r of rows) map[r.key] = r.value

  const autoPruneEnabled = map.autoPruneEnabled !== 'false'
  const rawDays = Number(map.auditRetentionDays || DEFAULT_RETENTION_DAYS)
  const auditRetentionDays = rawDays === 180 ? 180 : 90

  return {
    autoPruneEnabled,
    auditRetentionDays,
    lastAutoCleanupAt: map.lastAutoCleanupAt || '',
    lastAutoCleanupSummary: map.lastAutoCleanupSummary || '',
  }
}

export async function getCleanupPreview(retentionDaysInput?: number): Promise<CleanupPreview> {
  const config = await getMaintenanceConfig()
  const retentionDays =
    retentionDaysInput === 180 ? 180 : retentionDaysInput === 90 ? 90 : config.auditRetentionDays
  const cutoff = new Date(Date.now() - retentionDays * 86_400_000)

  const [prunableAuthLogs, totalAuthLogs, totalAuditLogs, expiredSessions, totalBackups] =
    await Promise.all([
      prisma.auditLog.count({
        where: {
          action: { in: ['LOGIN', 'LOGOUT'] },
          createdAt: { lt: cutoff },
        },
      }),
      prisma.auditLog.count({
        where: { action: { in: ['LOGIN', 'LOGOUT'] } },
      }),
      prisma.auditLog.count(),
      prisma.session.count({
        where: { expiresAt: { lt: new Date() } },
      }),
      prisma.backup.count(),
    ])

  return {
    retentionDays,
    cutoffDate: cutoff.toISOString(),
    prunableAuthLogs,
    totalAuthLogs,
    totalAuditLogs,
    expiredSessions,
    oldBackupsCount: Math.max(0, totalBackups - 30),
  }
}

/**
 * Safely deletes ONLY old LOGIN/LOGOUT audit logs, expired Session rows,
 * and Backup metadata logs beyond the latest 30 entries.
 * Never deletes sales, invoices, payments, installments, returns, or accounting entries.
 */
export async function runDatabaseCleanup(options?: {
  retentionDays?: number
  userId?: string | null
  triggerSource?: 'MANUAL' | 'ARCHIVE_AND_CLEAN' | 'VERCEL_SCHEDULE' | 'AUTO_DAILY'
}): Promise<CleanupResult> {
  const config = await getMaintenanceConfig()
  const retentionDays =
    options?.retentionDays === 180
      ? 180
      : options?.retentionDays === 90
      ? 90
      : config.auditRetentionDays
  const triggerSource = options?.triggerSource || 'MANUAL'
  const now = new Date()
  const cutoff = new Date(now.getTime() - retentionDays * 86_400_000)

  const [authDel, sessionDel] = await Promise.all([
    prisma.auditLog.deleteMany({
      where: {
        action: { in: ['LOGIN', 'LOGOUT'] },
        createdAt: { lt: cutoff },
      },
    }),
    prisma.session.deleteMany({
      where: {
        expiresAt: { lt: now },
      },
    }),
  ])

  let deletedBackups = 0
  const recentBackups = await prisma.backup.findMany({
    orderBy: { createdAt: 'desc' },
    take: 30,
    select: { id: true },
  })
  if (recentBackups.length === 30) {
    const keepIds = recentBackups.map((b) => b.id)
    const oldBackupsDel = await prisma.backup.deleteMany({
      where: { id: { notIn: keepIds } },
    })
    deletedBackups = oldBackupsDel.count
  }

  const ranAt = now.toISOString()
  const summaryText = `Auth logs: -${authDel.count}, Expired sessions: -${sessionDel.count}, Backup logs: -${deletedBackups} (${retentionDays}d, ${triggerSource})`

  await Promise.all([
    prisma.setting.upsert({
      where: { key: 'lastAutoCleanupAt' },
      update: { value: ranAt },
      create: {
        key: 'lastAutoCleanupAt',
        value: ranAt,
        group: 'MAINTENANCE',
        description: 'Last automated database cleanup timestamp',
      },
    }),
    prisma.setting.upsert({
      where: { key: 'lastAutoCleanupSummary' },
      update: { value: summaryText },
      create: {
        key: 'lastAutoCleanupSummary',
        value: summaryText,
        group: 'MAINTENANCE',
        description: 'Last automated database cleanup summary',
      },
    }),
  ])

  if (options?.userId && (authDel.count > 0 || sessionDel.count > 0 || deletedBackups > 0 || triggerSource !== 'AUTO_DAILY')) {
    await recordAuditLog({
      userId: options.userId,
      action: 'CLEANUP',
      entity: 'Maintenance',
      newValues: {
        triggerSource,
        retentionDays,
        deletedAuthLogs: authDel.count,
        deletedSessions: sessionDel.count,
        deletedBackups,
      },
    })
  }

  return {
    retentionDays,
    deletedAuthLogs: authDel.count,
    deletedSessions: sessionDel.count,
    deletedBackups,
    ranAt,
    triggerSource,
  }
}

/**
 * Generates a downloadable JSON archive of old LOGIN/LOGOUT audit logs and then prunes them.
 */
export async function archiveAndPruneAuthLogs(retentionDaysInput: number, userId: string) {
  const retentionDays = retentionDaysInput === 180 ? 180 : 90
  const cutoff = new Date(Date.now() - retentionDays * 86_400_000)

  const logsToArchive = await prisma.auditLog.findMany({
    where: {
      action: { in: ['LOGIN', 'LOGOUT'] },
      createdAt: { lt: cutoff },
    },
    include: {
      user: {
        select: { username: true, fullName: true, role: true },
      },
    },
    orderBy: { createdAt: 'asc' },
  })

  const archivePayload = {
    app: 'Royal Taj Electronic',
    exportedAt: new Date().toISOString(),
    retentionDays,
    cutoffDate: cutoff.toISOString(),
    archivedCount: logsToArchive.length,
    logs: logsToArchive,
  }

  const cleanup = await runDatabaseCleanup({
    retentionDays,
    userId,
    triggerSource: 'ARCHIVE_AND_CLEAN',
  })

  return {
    archiveJson: JSON.stringify(archivePayload, null, 2),
    archivedCount: logsToArchive.length,
    cleanup,
  }
}

/**
 * Opportunistic background maintenance: runs at most once per 24h when autoPruneEnabled is active.
 */
export async function maybeRunOpportunisticCleanup(userId?: string | null): Promise<CleanupResult | null> {
  try {
    const config = await getMaintenanceConfig()
    if (!config.autoPruneEnabled) return null

    if (config.lastAutoCleanupAt) {
      const lastMs = new Date(config.lastAutoCleanupAt).getTime()
      if (Number.isFinite(lastMs) && Date.now() - lastMs < AUTO_CLEANUP_INTERVAL_MS) {
        return null
      }
    }

    let actorId = userId || null
    if (!actorId) {
      const adminUser = await prisma.user.findFirst({
        where: { role: { in: ['SUPER_ADMIN', 'OWNER'] }, isActive: true },
        select: { id: true },
      })
      actorId = adminUser?.id || null
    }

    return await runDatabaseCleanup({
      retentionDays: config.auditRetentionDays,
      userId: actorId,
      triggerSource: 'AUTO_DAILY',
    })
  } catch (err) {
    console.error('Opportunistic cleanup skipped:', err)
    return null
  }
}
