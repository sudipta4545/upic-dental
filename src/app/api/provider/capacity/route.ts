import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { canManageAvailability } from '@/lib/providerRbac'

const CAPACITY_DEFAULTS = {
  daily_capacity: 10,
  weekly_capacity: 50,
  max_open_cases: 20,
  same_day_slots: 2,
  current_open_cases: 0,
}

const PatchSchema = z.object({
  daily_capacity: z.number().int().positive().optional(),
  weekly_capacity: z.number().int().positive().optional(),
  max_open_cases: z.number().int().positive().optional(),
  same_day_slots: z.number().int().min(0).optional(),
})

// GET /api/provider/capacity — return capacity for the logged-in provider
export async function GET() {
  const session = await auth()

  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const record = await db.providerCapacity.findUnique({
    where: { providerId: session.user.providerId },
    select: {
      dailyCapacity: true,
      weeklyCapacity: true,
      maxOpenCases: true,
      sameDaySlots: true,
      currentOpenCases: true,
    },
  })

  const capacity = record
    ? {
        daily_capacity: record.dailyCapacity,
        weekly_capacity: record.weeklyCapacity,
        max_open_cases: record.maxOpenCases,
        same_day_slots: record.sameDaySlots,
        current_open_cases: record.currentOpenCases,
      }
    : CAPACITY_DEFAULTS

  return NextResponse.json({ success: true, capacity })
}

// PATCH /api/provider/capacity — update capacity settings (current_open_cases is system-computed, not updatable)
export async function PATCH(req: NextRequest) {
  const session = await auth()

  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  if (!canManageAvailability(session.user.providerRole)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation_failed', issues: parsed.error.issues }, { status: 422 })
  }

  const d = parsed.data

  const record = await db.providerCapacity.upsert({
    where: { providerId: session.user.providerId },
    create: {
      providerId: session.user.providerId,
      ...(d.daily_capacity  !== undefined ? { dailyCapacity: d.daily_capacity }   : {}),
      ...(d.weekly_capacity !== undefined ? { weeklyCapacity: d.weekly_capacity } : {}),
      ...(d.max_open_cases  !== undefined ? { maxOpenCases: d.max_open_cases }    : {}),
      ...(d.same_day_slots  !== undefined ? { sameDaySlots: d.same_day_slots }    : {}),
    },
    update: {
      ...(d.daily_capacity  !== undefined ? { dailyCapacity: d.daily_capacity }   : {}),
      ...(d.weekly_capacity !== undefined ? { weeklyCapacity: d.weekly_capacity } : {}),
      ...(d.max_open_cases  !== undefined ? { maxOpenCases: d.max_open_cases }    : {}),
      ...(d.same_day_slots  !== undefined ? { sameDaySlots: d.same_day_slots }    : {}),
    },
    select: {
      dailyCapacity: true,
      weeklyCapacity: true,
      maxOpenCases: true,
      sameDaySlots: true,
      currentOpenCases: true,
    },
  })

  return NextResponse.json({
    success: true,
    capacity: {
      daily_capacity: record.dailyCapacity,
      weekly_capacity: record.weeklyCapacity,
      max_open_cases: record.maxOpenCases,
      same_day_slots: record.sameDaySlots,
      current_open_cases: record.currentOpenCases,
    },
  })
}
