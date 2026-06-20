import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { canManageAvailability } from '@/lib/providerRbac'

const ScheduleRowSchema = z.object({
  day_of_week: z.number().int().min(0).max(6),
  start_time: z.string().regex(/^\d{2}:\d{2}$/),
  end_time: z.string().regex(/^\d{2}:\d{2}$/),
  lunch_start: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  lunch_end: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  active: z.boolean(),
})

const PatchBodySchema = z.object({
  rows: z.array(ScheduleRowSchema).min(1),
})

async function getProviderSession() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return null
  }
  return session
}

// GET /api/provider/schedule — return all schedule rows for the logged-in provider
export async function GET() {
  const session = await getProviderSession()
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const rows = await db.providerSchedule.findMany({
    where: { providerId: session.user.providerId! },
    orderBy: { dayOfWeek: 'asc' },
  })

  const schedule = rows.map((r) => ({
    id: r.id,
    day_of_week: r.dayOfWeek,
    start_time: r.startTime,
    end_time: r.endTime,
    lunch_start: r.lunchStart ?? null,
    lunch_end: r.lunchEnd ?? null,
    active: r.active,
  }))

  return NextResponse.json({ schedule })
}

// PATCH /api/provider/schedule — upsert one or more schedule rows
export async function PATCH(req: NextRequest) {
  const session = await getProviderSession()
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!canManageAvailability(session.user.providerRole)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = PatchBodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body', details: parsed.error.flatten() }, { status: 400 })
  }

  const providerId = session.user.providerId!

  const upserted = await Promise.all(
    parsed.data.rows.map((row) =>
      db.providerSchedule.upsert({
        where: { providerId_dayOfWeek: { providerId, dayOfWeek: row.day_of_week } },
        create: {
          providerId,
          dayOfWeek: row.day_of_week,
          startTime: row.start_time,
          endTime: row.end_time,
          lunchStart: row.lunch_start ?? null,
          lunchEnd: row.lunch_end ?? null,
          active: row.active,
        },
        update: {
          startTime: row.start_time,
          endTime: row.end_time,
          lunchStart: row.lunch_start ?? null,
          lunchEnd: row.lunch_end ?? null,
          active: row.active,
        },
      })
    )
  )

  const schedule = upserted.map((r) => ({
    id: r.id,
    day_of_week: r.dayOfWeek,
    start_time: r.startTime,
    end_time: r.endTime,
    lunch_start: r.lunchStart ?? null,
    lunch_end: r.lunchEnd ?? null,
    active: r.active,
  }))

  return NextResponse.json({ success: true, schedule })
}
