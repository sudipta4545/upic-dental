import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSocketServer } from '@/lib/socket'
import { AvailabilityToggleSchema } from '@/schemas/provider'

// POST /api/providers/availability/:token — token-authenticated (no ops login required)
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params

  const provider = await db.provider.findUnique({
    where: { availabilityToken: token },
    select: { id: true, active: true },
  })

  if (!provider) {
    return NextResponse.json({ error: 'invalid_token' }, { status: 404 })
  }

  if (!provider.active) {
    return NextResponse.json({ error: 'provider_inactive' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = AvailabilityToggleSchema.safeParse(body)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string
      if (!fields[key]) fields[key] = issue.message
    }
    return NextResponse.json({ error: 'validation_failed', fields }, { status: 422 })
  }

  const { available, note } = parsed.data

  const updated = await db.provider.update({
    where: { id: provider.id },
    data: {
      available,
      availabilityNotes: note ?? null,
      availableUpdatedAt: new Date(),
    },
    select: { id: true, available: true, updatedAt: true },
  })

  // Emit real-time event to ops dashboard
  try {
    const io = getSocketServer()
    io?.to('ops').emit('provider.availability_changed', {
      providerId: updated.id,
      available: updated.available,
    })
  } catch {
    // Non-fatal — ops will see the update on next poll
  }

  return NextResponse.json({
    provider_id: updated.id,
    available: updated.available,
    updated_at: updated.updatedAt.toISOString(),
  })
}
