import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { requireAuthorized } from '@/lib/auth'

function safeParseJson(raw: string | null): Record<string, any> | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : { value: parsed }
  } catch {
    return { raw }
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthorized({ module: 'audit', requireAdmin: true })
    if (!auth.ok) return auth.response

    const { searchParams } = new URL(req.url)
    const userId = searchParams.get('userId')?.trim() || ''
    const action = searchParams.get('action')?.trim() || ''
    const entity = searchParams.get('entity')?.trim() || ''
    const search = searchParams.get('search')?.trim() || ''
    const startDate = searchParams.get('startDate')?.trim() || ''
    const endDate = searchParams.get('endDate')?.trim() || ''
    const limitParam = Number(searchParams.get('limit') || 200)
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 20), 500) : 200

    const where: any = {}
    if (userId && userId !== 'ALL') where.userId = userId
    if (action && action !== 'ALL') where.action = action
    if (entity && entity !== 'ALL') where.entity = entity

    if (startDate || endDate) {
      where.createdAt = {}
      if (startDate) {
        where.createdAt.gte = new Date(`${startDate}T00:00:00.000Z`)
      }
      if (endDate) {
        where.createdAt.lte = new Date(`${endDate}T23:59:59.999Z`)
      }
    }

    if (search) {
      where.OR = [
        { entityId: { contains: search, mode: 'insensitive' } },
        { entity: { contains: search, mode: 'insensitive' } },
        { action: { contains: search, mode: 'insensitive' } },
        { newValues: { contains: search, mode: 'insensitive' } },
        { oldValues: { contains: search, mode: 'insensitive' } },
        { ipAddress: { contains: search, mode: 'insensitive' } },
        { user: { fullName: { contains: search, mode: 'insensitive' } } },
        { user: { username: { contains: search, mode: 'insensitive' } } },
      ]
    }

    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    const [logs, totalLogs, todayCount, todayUserGroups, perUserGroups, distinctActions, distinctEntities, users] =
      await Promise.all([
        prisma.auditLog.findMany({
          where,
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                username: true,
                role: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: limit,
        }),
        prisma.auditLog.count(),
        prisma.auditLog.count({
          where: { createdAt: { gte: todayStart } },
        }),
        prisma.auditLog.groupBy({
          by: ['userId'],
          where: { createdAt: { gte: todayStart } },
          _count: { id: true },
        }),
        prisma.auditLog.groupBy({
          by: ['userId'],
          _count: { id: true },
          orderBy: { _count: { id: 'desc' } },
        }),
        prisma.auditLog.findMany({
          distinct: ['action'],
          select: { action: true },
          orderBy: { action: 'asc' },
        }),
        prisma.auditLog.findMany({
          distinct: ['entity'],
          select: { entity: true },
          orderBy: { entity: 'asc' },
        }),
        prisma.user.findMany({
          select: {
            id: true,
            fullName: true,
            username: true,
            role: true,
            isActive: true,
            lastLogin: true,
          },
          orderBy: { fullName: 'asc' },
        }),
      ])

    const userMap = new Map(users.map((u) => [u.id, u]))
    const todayUserCountMap = new Map(todayUserGroups.map((g) => [g.userId, g._count.id]))

    const userActivity = perUserGroups
      .map((g) => {
        const u = userMap.get(g.userId)
        return {
          userId: g.userId,
          fullName: u?.fullName || 'Unknown User',
          username: u?.username || '-',
          role: u?.role || 'STAFF',
          totalActions: g._count.id,
          todayActions: todayUserCountMap.get(g.userId) || 0,
        }
      })
      .sort((a, b) => b.totalActions - a.totalActions)

    const criticalCount = logs.filter((l) =>
      ['DISCOUNT', 'CREATE_WITH_DISCOUNT', 'STOCK_ADJUST', 'REVERSE', 'DEACTIVATE', 'REJECT', 'APPROVE', 'BACKUP'].includes(
        l.action
      )
    ).length

    return NextResponse.json({
      success: true,
      data: {
        logs: logs.map((l) => ({
          id: l.id,
          userId: l.userId,
          user: l.user,
          action: l.action,
          entity: l.entity,
          entityId: l.entityId,
          oldValues: safeParseJson(l.oldValues),
          newValues: safeParseJson(l.newValues),
          ipAddress: l.ipAddress,
          createdAt: l.createdAt,
        })),
        users,
        userActivity,
        actions: distinctActions.map((a) => a.action),
        entities: distinctEntities.map((e) => e.entity),
        summary: {
          totalLogs,
          filteredCount: logs.length,
          todayCount,
          activeUsersToday: todayUserGroups.length,
          criticalCount,
        },
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}
