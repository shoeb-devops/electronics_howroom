import type { NextRequest } from 'next/server'
import prisma from './prisma'
import type { TransactionClient } from './accounting'

export interface AuditLogInput {
  userId: string
  action: string
  entity: string
  entityId?: string | null
  oldValues?: unknown
  newValues?: unknown
  ipAddress?: string | null
}

function serializeAuditPayload(val: unknown): string | null {
  if (val === undefined || val === null) return null
  if (typeof val === 'string') return val
  try {
    return JSON.stringify(val, (key, value) => {
      if (key.toLowerCase().includes('password')) return '[REDACTED]'
      return value
    })
  } catch {
    return null
  }
}

export function extractRequestIp(req?: NextRequest | Request | null): string | null {
  if (!req) return null
  const forwarded = req.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  const realIp = req.headers.get('x-real-ip')
  if (realIp) return realIp.trim()
  return null
}

export async function recordAuditLog(
  input: AuditLogInput,
  txClient?: TransactionClient
): Promise<void> {
  if (!input.userId) return

  const data = {
    userId: input.userId,
    action: String(input.action).toUpperCase(),
    entity: input.entity,
    entityId: input.entityId ?? null,
    oldValues: serializeAuditPayload(input.oldValues),
    newValues: serializeAuditPayload(input.newValues),
    ipAddress: input.ipAddress ?? null,
  }

  if (txClient) {
    await txClient.auditLog.create({ data })
    return
  }

  try {
    await prisma.auditLog.create({ data })
  } catch (err) {
    console.error('Audit log error:', err)
  }
}
