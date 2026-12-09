import { handleSchedule } from '@vercel/schedules'
import prisma from '@/lib/prisma'
import { getMaintenanceConfig, runDatabaseCleanup } from '@/lib/dbMaintenance'

export const POST = handleSchedule(async (metadata) => {
  const config = await getMaintenanceConfig()
  if (!config.autoPruneEnabled) {
    console.log(
      `[Schedule ${metadata.name}] Auto-cleanup skipped because autoPruneEnabled is disabled.`
    )
    return
  }

  const adminUser = await prisma.user.findFirst({
    where: { role: { in: ['SUPER_ADMIN', 'OWNER'] }, isActive: true },
    select: { id: true },
  })

  const result = await runDatabaseCleanup({
    retentionDays: config.auditRetentionDays,
    userId: adminUser?.id || null,
    triggerSource: 'VERCEL_SCHEDULE',
  })

  console.log(
    `[Schedule ${metadata.name}] run=${metadata.executionId} retention=${result.retentionDays}d deletedAuthLogs=${result.deletedAuthLogs} deletedSessions=${result.deletedSessions} deletedBackups=${result.deletedBackups}`
  )
})
