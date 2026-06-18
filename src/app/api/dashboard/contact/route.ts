import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

// GET /api/dashboard/contact?filter=all|unread
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const filter = req.nextUrl.searchParams.get('filter') ?? 'all'

  const messages = await db.contactMessage.findMany({
    where: filter === 'unread' ? { read: false } : undefined,
    orderBy: { createdAt: 'desc' },
  })

  const unreadCount = await db.contactMessage.count({ where: { read: false } })

  return NextResponse.json({ messages, unread_count: unreadCount })
}
