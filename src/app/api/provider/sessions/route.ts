import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { upsertUserSession, listUserSessions, revokeAllSessions } from '@/lib/sessionTracking'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (session.user.sessionId) {
    await upsertUserSession(session.user.id, session.user.sessionId, req)
  }
  const sessions = await listUserSessions(session.user.id)
  return NextResponse.json({ sessions: sessions.map(s => ({ ...s, is_current: s.sessionId === session.user.sessionId })) })
}

export async function DELETE(_req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  const count = await revokeAllSessions(session.user.id, session.user.sessionId)
  return NextResponse.json({ revoked: count })
}
