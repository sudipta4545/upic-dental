import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { outreachQueue } from '@/lib/queue'
import { generateToken, OUTREACH_TOKEN_TTL_MS } from '@/lib/tokens'

// POST /api/cases/:id/select-provider — patient selects a matched provider
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: caseId } = await params

  // ── Parse body ───────────────────────────────────────────────────────────────
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const { providerId } = body as Record<string, unknown>
  if (typeof providerId !== 'string' || !providerId.trim()) {
    return NextResponse.json({ error: 'providerId is required' }, { status: 422 })
  }

  // ── Fetch case ───────────────────────────────────────────────────────────────
  const caseRow = await db.case.findUnique({
    where: { id: caseId },
    select: { status: true },
  })
  if (!caseRow) return NextResponse.json({ error: 'not_found' }, { status: 404 })

  if (caseRow.status !== 'matched_outreach_pending') {
    return NextResponse.json({ error: 'case_not_selectable', status: caseRow.status }, { status: 409 })
  }

  // ── Fetch provider ───────────────────────────────────────────────────────────
  const provider = await db.provider.findUnique({
    where: { id: providerId },
    select: { id: true, active: true, practiceName: true },
  })
  if (!provider || !provider.active) {
    return NextResponse.json({ error: 'provider_not_available' }, { status: 422 })
  }

  // ── Idempotency — skip if already sent ───────────────────────────────────────
  const existing = await db.outreachLog.findFirst({
    where: { caseId, providerId, status: { not: 'failed' } },
    select: { id: true },
  })
  if (existing) {
    return NextResponse.json({ success: true, provider_name: provider.practiceName })
  }

  // ── Create outreach log ──────────────────────────────────────────────────────
  await db.outreachLog.create({
    data: {
      caseId,
      providerId,
      channel: 'sms',
      status: 'sent',
      acceptToken: generateToken(),
      declineToken: generateToken(),
      tokenExpiresAt: new Date(Date.now() + OUTREACH_TOKEN_TTL_MS),
    },
  })

  // ── Enqueue outreach job ─────────────────────────────────────────────────────
  await outreachQueue.add(
    'outreach-case',
    { caseId, providerIds: [providerId] },
    { jobId: `outreach-select-${caseId}-${providerId}` }
  )

  return NextResponse.json({ success: true, provider_name: provider.practiceName })
}
