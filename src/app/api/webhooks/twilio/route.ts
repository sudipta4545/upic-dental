import { NextRequest, NextResponse } from 'next/server'
import { validateTwilioSignature } from '@/lib/twilio'
import { db } from '@/lib/db'
import { notifyNextProvider } from '@/lib/outreachCascade'
import { notificationQueue } from '@/lib/queue'

// ── Helpers ───────────────────────────────────────────────────────────────────

function isPlaceholderTwilio() {
  const sid = process.env.TWILIO_ACCOUNT_SID ?? ''
  return sid === '' || sid.startsWith('ACxx') || sid.includes('xxxxxxx')
}

/** Normalize any US phone format to E.164 (+1XXXXXXXXXX). */
function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length === 10) return `+1${digits}`
  if (digits.length === 11 && digits[0] === '1') return `+${digits}`
  return raw
}

/** Empty TwiML — tells Twilio "received OK, send no reply". */
function twiml(message?: string): NextResponse {
  const body = message
    ? `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(message)}</Message></Response>`
    : `<?xml version="1.0" encoding="UTF-8"?><Response/>`
  return new NextResponse(body, {
    status: 200,
    headers: { 'Content-Type': 'text/xml; charset=utf-8' },
  })
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function isYes(body: string): boolean {
  return /^y(es|eah|ep)?[.!]?\s*$/i.test(body)
}

function isNo(body: string): boolean {
  return /^no(pe|t really)?[.!]?\s*$/i.test(body)
}

function isAccept(body: string): boolean {
  return /^(accept|yes|y|1)[.!]?\s*$/i.test(body)
}

function isDecline(body: string): boolean {
  return /^(decline|no|n|0)[.!]?\s*$/i.test(body)
}

// ── Follow-up reply handler ───────────────────────────────────────────────────

/**
 * Patient replied YES/NO to the 24-hour follow-up message.
 * Look up their case by phone number (most recent handed_off case),
 * find the pending follow_up_responses row, and update received_care.
 * Any non-YES/NO reply is stored as feedback_text.
 */
async function handleFollowupReply(phone: string, body: string): Promise<boolean> {
  // Find most recent handed_off case for this patient phone
  const c = await db.case.findFirst({
    where: { patientPhone: phone, status: 'handed_off' },
    orderBy: { handedOffAt: 'desc' },
    select: { id: true, caseNumber: true },
  })
  if (!c) return false

  // Find the pending follow-up response (receivedCare = null means not yet replied)
  const pending = await db.followUpResponse.findFirst({
    where: { caseId: c.id, receivedCare: null },
    orderBy: { receivedAt: 'desc' },
    select: { id: true },
  })
  if (!pending) return false

  if (isYes(body)) {
    await db.followUpResponse.update({
      where: { id: pending.id },
      data: { receivedCare: true, rawReply: body },
    })
  } else if (isNo(body)) {
    await db.followUpResponse.update({
      where: { id: pending.id },
      data: { receivedCare: false, rawReply: body },
    })
  } else {
    // Treat any other text as feedback
    const feedbackText = body.length > 500 ? body.slice(0, 500) : body
    await db.followUpResponse.update({
      where: { id: pending.id },
      data: { feedbackText, rawReply: body },
    })
  }

  console.warn(
    JSON.stringify({
      level: 'info',
      event: 'webhook.followup_reply',
      caseId: c.id,
      phone,
      isYes: isYes(body),
      isNo: isNo(body),
    })
  )

  return true
}

// ── Provider reply handler ────────────────────────────────────────────────────

/**
 * Provider replied ACCEPT/DECLINE (or YES/NO) to an outreach SMS.
 * Some providers reply to the message thread instead of clicking the link.
 * Find the most recent sent+non-expired outreach log for this provider phone,
 * then trigger the same accept/decline logic as the token URL.
 */
async function handleProviderReply(phone: string, body: string): Promise<boolean> {
  const provider = await db.provider.findFirst({
    where: { phone },
    select: { id: true, practiceName: true },
  })
  if (!provider) return false

  // Find most recent pending outreach log for this provider
  const log = await db.outreachLog.findFirst({
    where: {
      providerId: provider.id,
      status: 'sent',
      tokenExpiresAt: { gt: new Date() },
    },
    orderBy: { sentAt: 'desc' },
    select: { id: true, caseId: true },
  })
  if (!log) return false

  if (isAccept(body)) {
    const caseRow = await db.case.findUnique({
      where: { id: log.caseId },
      select: { status: true, caseNumber: true },
    })

    // Skip if case already moved past this point
    if (!caseRow || caseRow.status !== 'matched_outreach_pending') return true

    await db.$transaction([
      db.outreachLog.update({
        where: { id: log.id },
        data: { status: 'accepted', respondedAt: new Date() },
      }),
      db.outreachLog.updateMany({
        where: { caseId: log.caseId, id: { not: log.id }, status: 'sent' },
        data: { status: 'filled' },
      }),
      db.case.update({
        where: { id: log.caseId },
        data: {
          status: 'provider_accepted',
          acceptedProviderId: provider.id,
          handedOffAt: new Date(),
        },
      }),
      db.caseStatusHistory.create({
        data: {
          caseId: log.caseId,
          fromStatus: 'matched_outreach_pending',
          toStatus: 'provider_accepted',
          changedBy: `provider:${provider.id}`,
          note: `Accepted via SMS reply by ${provider.practiceName}`,
        },
      }),
    ])

    await notificationQueue.add(
      'notify-patient',
      { caseId: log.caseId },
      { jobId: `notify-${log.caseId}` }
    )

    console.warn(
      JSON.stringify({
        level: 'info',
        event: 'webhook.provider_accepted',
        caseId: log.caseId,
        providerId: provider.id,
      })
    )
  } else if (isDecline(body)) {
    await db.outreachLog.update({
      where: { id: log.id },
      data: { status: 'declined', respondedAt: new Date() },
    })

    await notifyNextProvider(log.caseId).catch(() => null)

    console.warn(
      JSON.stringify({
        level: 'info',
        event: 'webhook.provider_declined',
        caseId: log.caseId,
        providerId: provider.id,
      })
    )
  } else {
    // Non-ACCEPT/DECLINE text from a provider — log and ignore
    console.warn(
      JSON.stringify({
        level: 'info',
        event: 'webhook.provider_unknown_reply',
        providerId: provider.id,
        body,
      })
    )
  }

  return true
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(req: NextRequest): Promise<NextResponse> {
  // Twilio sends application/x-www-form-urlencoded
  const rawBody = await req.text()
  const params = Object.fromEntries(new URLSearchParams(rawBody)) as Record<string, string>

  // Validate Twilio signature (skip when running with placeholder credentials)
  if (!isPlaceholderTwilio()) {
    const signature = req.headers.get('x-twilio-signature') ?? ''
    // Use the full canonical URL Twilio would have called
    const webhookUrl =
      process.env.TWILIO_WEBHOOK_URL ??
      `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/api/webhooks/twilio`

    if (!validateTwilioSignature(signature, webhookUrl, params)) {
      console.warn(
        JSON.stringify({ level: 'warn', event: 'webhook.invalid_signature', from: params.From })
      )
      return new NextResponse('Forbidden', { status: 403 })
    }
  }

  const from = normalizePhone(params.From ?? '')
  const body = (params.Body ?? '').trim()

  if (!from || !body) return twiml()

  console.warn(
    JSON.stringify({ level: 'info', event: 'webhook.inbound_sms', from, bodyLength: body.length })
  )

  // Route 1 — patient follow-up reply
  if (await handleFollowupReply(from, body)) return twiml()

  // Route 2 — provider accept/decline via SMS reply
  if (await handleProviderReply(from, body)) return twiml()

  // Unknown sender — always return 200 so Twilio doesn't retry
  return twiml()
}
