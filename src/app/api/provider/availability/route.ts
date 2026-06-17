import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { getSocketServer } from '@/lib/socket'
import { z } from 'zod'

const ToggleSchema = z.object({
  available: z.boolean(),
  note: z.string().max(200).optional(),
})

// POST /api/provider/availability — provider session auth required
export async function POST(req: NextRequest) {
  const session = await auth()

  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = ToggleSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed' }, { status: 422 })
  }

  const { available, note } = parsed.data

  const updated = await db.provider.update({
    where: { id: session.user.providerId },
    data: {
      available,
      availabilityNotes: note ?? null,
      availableUpdatedAt: new Date(),
    },
    select: { id: true, available: true, updatedAt: true },
  })

  try {
    const io = getSocketServer()
    io?.to('ops').emit('provider.availability_changed', {
      providerId: updated.id,
      available: updated.available,
    })
  } catch {
    // non-fatal
  }

  return NextResponse.json({
    available: updated.available,
    updated_at: updated.updatedAt.toISOString(),
  })
}
