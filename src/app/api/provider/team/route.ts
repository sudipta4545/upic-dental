import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { canManageUsers } from '@/lib/providerRbac'

const PostBodySchema = z.object({
  user_id: z.string().uuid(),
  role: z.enum(['owner', 'manager', 'front_desk', 'dentist']),
})

// GET /api/provider/team — list ProviderUser members for the logged-in provider
export async function GET() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const members = await db.providerUser.findMany({
    where: { providerId: session.user.providerId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      userId: true,
      role: true,
      active: true,
      createdAt: true,
      user: {
        select: { name: true, email: true },
      },
    },
  })

  return NextResponse.json({
    members: members.map((m) => ({
      id: m.id,
      user_id: m.userId,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      active: m.active,
      created_at: m.createdAt.toISOString(),
    })),
  })
}

// POST /api/provider/team — link an existing User to this provider with a role
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!canManageUsers(session.user.providerRole)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = PostBodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const { user_id, role } = parsed.data

  const user = await db.user.findUnique({ where: { id: user_id }, select: { id: true } })
  if (!user) {
    return NextResponse.json({ error: 'user_not_found' }, { status: 404 })
  }

  const member = await db.providerUser.upsert({
    where: { userId_providerId: { userId: user_id, providerId: session.user.providerId } },
    create: {
      userId: user_id,
      providerId: session.user.providerId,
      role,
      active: true,
    },
    update: { role, active: true },
    select: { id: true, role: true },
  })

  return NextResponse.json({ success: true, member: { id: member.id, role: member.role } }, { status: 201 })
}
