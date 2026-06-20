import { db } from '@/lib/db'
import type { NextRequest } from 'next/server'

export async function upsertUserSession(
  userId: string,
  sessionId: string,
  req: NextRequest
): Promise<void> {
  const userAgent = req.headers.get('user-agent') ?? null
  const ipAddress =
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    req.headers.get('x-real-ip') ??
    null

  await db.userSession.upsert({
    where: { sessionId },
    create: { userId, sessionId, userAgent, ipAddress },
    update: { lastSeenAt: new Date() },
  })
}

export async function listUserSessions(userId: string) {
  return db.userSession.findMany({
    where: { userId, revokedAt: null },
    orderBy: { lastSeenAt: 'desc' },
    select: {
      id: true, sessionId: true, userAgent: true,
      ipAddress: true, createdAt: true, lastSeenAt: true,
    },
  })
}

export async function revokeSession(id: string, userId: string): Promise<boolean> {
  const result = await db.userSession.updateMany({
    where: { id, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  return result.count > 0
}

export async function revokeAllSessions(userId: string, exceptSessionId?: string): Promise<number> {
  const where = exceptSessionId
    ? { userId, revokedAt: null, sessionId: { not: exceptSessionId } }
    : { userId, revokedAt: null }
  const result = await db.userSession.updateMany({ where, data: { revokedAt: new Date() } })
  return result.count
}
