import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const createSchema = z.object({
  provider_id: z.string().uuid(),
  first_name: z.string().trim().min(1).max(50),
  last_name: z.string().trim().min(1).max(50),
})

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const activeOnly = req.nextUrl.searchParams.get('active') !== 'false'

  const doctors = await db.doctor.findMany({
    where: activeOnly ? { active: true } : {},
    orderBy: [{ provider: { practiceName: 'asc' } }, { lastName: 'asc' }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      active: true,
      createdAt: true,
      provider: { select: { id: true, practiceName: true } },
    },
  })

  return NextResponse.json(
    doctors.map(d => ({
      id: d.id,
      first_name: d.firstName,
      last_name: d.lastName,
      active: d.active,
      created_at: d.createdAt.toISOString(),
      practice_name: d.provider.practiceName,
      provider_id: d.provider.id,
    }))
  )
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string
      if (!fields[key]) fields[key] = issue.message
    }
    return NextResponse.json({ error: 'validation_failed', fields }, { status: 422 })
  }

  const provider = await db.provider.findUnique({
    where: { id: parsed.data.provider_id },
    select: { id: true, practiceName: true },
  })
  if (!provider) {
    return NextResponse.json({ error: 'validation_failed', fields: { provider_id: 'Provider not found' } }, { status: 422 })
  }

  const doctor = await db.doctor.create({
    data: {
      providerId: parsed.data.provider_id,
      firstName: parsed.data.first_name,
      lastName: parsed.data.last_name,
    },
    select: { id: true, firstName: true, lastName: true, active: true, createdAt: true },
  })

  return NextResponse.json({
    id: doctor.id,
    first_name: doctor.firstName,
    last_name: doctor.lastName,
    active: doctor.active,
    created_at: doctor.createdAt.toISOString(),
    practice_name: provider.practiceName,
    provider_id: provider.id,
  }, { status: 201 })
}
