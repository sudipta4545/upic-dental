import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

const bodySchema = z.object({
  body: z.string().trim().min(1).max(2000),
})

async function verifyProviderAccess(caseId: string, providerId: string) {
  return db.outreachLog.findFirst({
    where: { caseId, providerId },
    select: { id: true },
  })
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { caseId } = await params
  const providerId = session.user.providerId

  const log = await verifyProviderAccess(caseId, providerId)
  if (!log) return NextResponse.json({ error: 'not_your_case' }, { status: 403 })

  const notes = await db.caseNote.findMany({
    where: { caseId, internalOnly: true },
    select: {
      id: true,
      body: true,
      createdAt: true,
      author: { select: { name: true } },
    },
    orderBy: { createdAt: 'asc' },
  })

  return NextResponse.json({
    notes: notes.map((n) => ({
      id: n.id,
      body: n.body,
      author: n.author.name,
      created_at: n.createdAt.toISOString(),
    })),
  })
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ caseId: string }> }
) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { caseId } = await params
  const providerId = session.user.providerId

  const log = await verifyProviderAccess(caseId, providerId)
  if (!log) return NextResponse.json({ error: 'not_your_case' }, { status: 403 })

  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(raw)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string
      if (!fields[key]) fields[key] = issue.message
    }
    return NextResponse.json({ error: 'validation_failed', fields }, { status: 422 })
  }

  const note = await db.caseNote.create({
    data: {
      caseId,
      authorId: session.user.id,
      body: parsed.data.body,
      internalOnly: true,
    },
    select: { id: true, body: true, createdAt: true },
  })

  return NextResponse.json(
    { success: true, note: { id: note.id, body: note.body, created_at: note.createdAt.toISOString() } },
    { status: 201 }
  )
}
