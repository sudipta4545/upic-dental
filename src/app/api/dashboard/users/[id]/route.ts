import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const patchSchema = z.object({
  active: z.boolean(),
})

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { id } = await params

  const body = await req.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten().fieldErrors }, { status: 422 })
  }

  // Prevent self-deactivation
  if (!parsed.data.active && session.user.id === id) {
    return NextResponse.json({ error: 'Cannot deactivate your own account' }, { status: 409 })
  }

  const target = await db.user.findUnique({
    where: { id, role: 'ops' },
    select: { id: true },
  })
  if (!target) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  const user = await db.user.update({
    where: { id },
    data: { active: parsed.data.active },
    select: { id: true, email: true, name: true, active: true, createdAt: true },
  })

  return NextResponse.json(user)
}
