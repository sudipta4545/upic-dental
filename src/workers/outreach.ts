import type { Job } from 'pg-boss'
import type { OutreachJobPayload } from '@/types'
import { db } from '@/lib/db'
import { generateToken } from '@/lib/tokens'
import { sendSMS } from '@/lib/twilio'
import { sendEmail } from '@/lib/sendgrid'
import { getSocketServer } from '@/lib/socket'
import { getSettings } from '@/lib/settings'

// ── Dev-mode credential check ─────────────────────────────────────────────────

function isPlaceholderTwilio() {
  const sid = process.env.TWILIO_ACCOUNT_SID ?? ''
  return sid.startsWith('ACxx') || sid === '' || sid.includes('xxxxxxx')
}

function isPlaceholderSendGrid() {
  const key = process.env.SENDGRID_API_KEY ?? ''
  return key.startsWith('SG.xxx') || key === '' || key.includes('xxxxxxx')
}

// ── Message builders ──────────────────────────────────────────────────────────

const URGENCY_LABEL: Record<string, string> = {
  urgent: 'URGENT',
  same_day: 'same-day',
  next_day: 'next-day',
}

function buildSmsBody(
  zip: string,
  urgency: string,
  issues: string[],
  acceptUrl: string,
  declineUrl: string,
  issueLabels: Record<string, string>,
  expiryMinutes: number
): string {
  const issueText = issues.map((i) => issueLabels[i] ?? i).join(', ')
  const urgencyText = URGENCY_LABEL[urgency] ?? urgency
  return (
    `UPIC Dental [${urgencyText}]: Patient in ${zip} needs ${issueText} care.\n` +
    `Accept: ${acceptUrl}\n` +
    `Decline: ${declineUrl}\n` +
    `Expires in ${expiryMinutes} min.`
  )
}

function buildEmailHtml(
  zip: string,
  urgency: string,
  issues: string[],
  acceptUrl: string,
  declineUrl: string,
  issueLabels: Record<string, string>,
  expiryMinutes: number
): string {
  const issueText = issues.map((i) => issueLabels[i] ?? i).join(', ')
  const urgencyText = URGENCY_LABEL[urgency] ?? urgency
  const urgencyColor =
    urgency === 'urgent' ? '#dc2626' : urgency === 'same_day' ? '#d97706' : '#4b5563'

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;margin:0;padding:24px">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden">
    <div style="background:#0f766e;padding:20px 24px">
      <h1 style="color:#fff;margin:0;font-size:18px;font-weight:700">UPIC Emergency Dental Network</h1>
    </div>
    <div style="padding:24px">
      <p style="margin:0 0 16px;font-size:15px;color:#1e293b">
        A patient in <strong>ZIP ${zip}</strong> needs
        <span style="color:${urgencyColor};font-weight:700">${urgencyText}</span>
        dental care for: <strong>${issueText}</strong>.
      </p>
      <p style="margin:0 0 24px;font-size:14px;color:#64748b">
        Can your practice see this patient? Please respond within <strong>${expiryMinutes} minutes</strong>.
      </p>
      <div style="display:flex;gap:12px;flex-wrap:wrap">
        <a href="${acceptUrl}"
           style="display:inline-block;background:#0f766e;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
          ✓ Accept Case
        </a>
        <a href="${declineUrl}"
           style="display:inline-block;background:#f1f5f9;color:#475569;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px;border:1px solid #e2e8f0">
          ✕ Decline
        </a>
      </div>
      <p style="margin:24px 0 0;font-size:12px;color:#94a3b8">
        This offer expires in ${expiryMinutes} minutes. Do not reply to this email — use the buttons above.
        Questions? Contact <a href="mailto:ops@upic.com" style="color:#0f766e">ops@upic.com</a>.
      </p>
    </div>
  </div>
</body>
</html>`
}

function buildEmailText(
  zip: string,
  urgency: string,
  issues: string[],
  acceptUrl: string,
  declineUrl: string,
  issueLabels: Record<string, string>,
  expiryMinutes: number
): string {
  const issueText = issues.map((i) => issueLabels[i] ?? i).join(', ')
  const urgencyText = URGENCY_LABEL[urgency] ?? urgency
  return (
    `UPIC Emergency Dental Network\n\n` +
    `A patient in ZIP ${zip} needs ${urgencyText} dental care for: ${issueText}.\n\n` +
    `Accept Case: ${acceptUrl}\n` +
    `Decline:     ${declineUrl}\n\n` +
    `This offer expires in ${expiryMinutes} minutes.`
  )
}

// ── Socket emit (non-fatal) ───────────────────────────────────────────────────

function emitSocket(event: string, payload: Record<string, unknown>) {
  try {
    getSocketServer()?.to('ops').emit(event, payload)
  } catch {
    // no-op in worker context
  }
}

// ── Single-provider outreach ──────────────────────────────────────────────────

async function sendToProvider(
  providerId: string,
  providerPhone: string,
  providerEmail: string,
  caseId: string,
  zip: string,
  urgency: string,
  issues: string[],
  appUrl: string,
  issueLabels: Record<string, string>,
  expiryMs: number
): Promise<{ channel: string; externalMsgId: string | null; failed: boolean }> {
  const expiryMinutes = Math.round(expiryMs / 60000)
  // Reuse a pre-created log (from select-provider or cascade) if it exists and hasn't been sent yet.
  // This ensures the tokens embedded in the SMS/email match the ones stored in the DB.
  const preCreated = await db.outreachLog.findFirst({
    where: { caseId, providerId, status: 'sent', externalMsgId: null },
    select: { id: true, acceptToken: true, declineToken: true, tokenExpiresAt: true },
  })

  const acceptToken = preCreated?.acceptToken ?? generateToken()
  const declineToken = preCreated?.declineToken ?? generateToken()
  const tokenExpiresAt = preCreated?.tokenExpiresAt ?? new Date(Date.now() + expiryMs)

  const acceptUrl = `${appUrl}/api/outreach/accept/${acceptToken}`
  const declineUrl = `${appUrl}/api/outreach/decline/${declineToken}`

  const log = preCreated
    ? preCreated
    : await db.outreachLog.create({
        data: {
          caseId,
          providerId,
          channel: 'sms',
          status: 'sent',
          acceptToken,
          declineToken,
          tokenExpiresAt,
        },
      })

  // ── Try SMS ──────────────────────────────────────────────────────────────

  if (!isPlaceholderTwilio()) {
    try {
      const smsBody = buildSmsBody(zip, urgency, issues, acceptUrl, declineUrl, issueLabels, expiryMinutes)
      const sid = await sendSMS(providerPhone, smsBody)
      await db.outreachLog.update({
        where: { id: log.id },
        data: { externalMsgId: sid },
      })
      return { channel: 'sms', externalMsgId: sid, failed: false }
    } catch (err) {
      console.error(
        JSON.stringify({
          level: 'warn',
          event: 'outreach.sms_failed',
          caseId,
          providerId,
          error: (err as Error).message,
        })
      )
    }
  } else {
    // Dev mode — log message instead of sending
    const smsBody = buildSmsBody(zip, urgency, issues, acceptUrl, declineUrl, issueLabels, expiryMinutes)
    console.warn(
      JSON.stringify({
        level: 'info',
        event: 'outreach.sms_dev',
        caseId,
        providerId,
        to: providerPhone,
        body: smsBody,
      })
    )
    await db.outreachLog.update({ where: { id: log.id }, data: { externalMsgId: 'dev-sms-skip' } })
    return { channel: 'sms', externalMsgId: 'dev-sms-skip', failed: false }
  }

  // ── SMS failed — fall back to email ──────────────────────────────────────

  if (!isPlaceholderSendGrid()) {
    try {
      const subject = `[UPIC] ${URGENCY_LABEL[urgency] ?? urgency} Dental Case — Action Required`
      const html = buildEmailHtml(zip, urgency, issues, acceptUrl, declineUrl, issueLabels, expiryMinutes)
      const text = buildEmailText(zip, urgency, issues, acceptUrl, declineUrl, issueLabels, expiryMinutes)
      const msgId = await sendEmail({ to: providerEmail, subject, html, text })
      await db.outreachLog.update({
        where: { id: log.id },
        data: { channel: 'email', externalMsgId: msgId },
      })
      return { channel: 'email', externalMsgId: msgId, failed: false }
    } catch (err) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'outreach.email_failed',
          caseId,
          providerId,
          error: (err as Error).message,
        })
      )
    }
  } else {
    // Dev mode email fallback
    const subject = `[UPIC] ${URGENCY_LABEL[urgency] ?? urgency} Dental Case — Action Required`
    const text = buildEmailText(zip, urgency, issues, acceptUrl, declineUrl, issueLabels, expiryMinutes)
    console.warn(
      JSON.stringify({
        level: 'info',
        event: 'outreach.email_dev',
        caseId,
        providerId,
        to: providerEmail,
        subject,
        body: text,
      })
    )
    await db.outreachLog.update({ where: { id: log.id }, data: { channel: 'email', externalMsgId: 'dev-email-skip' } })
    return { channel: 'email', externalMsgId: 'dev-email-skip', failed: false }
  }

  // ── Both channels failed ──────────────────────────────────────────────────

  await db.outreachLog.update({ where: { id: log.id }, data: { status: 'failed' } })
  return { channel: 'sms', externalMsgId: null, failed: true }
}

// ── Main job handler ──────────────────────────────────────────────────────────

export async function runOutreachJob(job: Job<OutreachJobPayload>): Promise<void> {
  const { caseId, providerIds } = job.data
  const log = (msg: string, extra?: Record<string, unknown>) =>
    console.warn(JSON.stringify({ level: 'info', event: msg, caseId, jobId: job.id, ...extra }))

  log('outreach.start', { providers: providerIds.length })

  // ── 1. Fetch case ──────────────────────────────────────────────────────────

  const c = await db.case.findUnique({
    where: { id: caseId },
    select: {
      status: true,
      urgency: true,
      issueCategories: true,
      patientZip: true,
    },
  })

  if (!c) throw new Error(`Case ${caseId} not found`)

  const settings = await getSettings().catch(() => null)
  const issueLabels = settings ? (JSON.parse(settings.issue_labels) as Record<string, string>) : {}
  const expiryMs = settings ? settings.outreach_expiry_minutes * 60 * 1000 : 15 * 60 * 1000

  if (c.status !== 'matched_outreach_pending') {
    log('outreach.skip', { status: c.status })
    return
  }

  // ── 2. Check for existing outreach (idempotency on retry) ─────────────────
  // Only skip providers whose log has a non-null externalMsgId (actually delivered).
  // A pre-created log (externalMsgId = null) means "reserved but not yet sent" — process it.

  const existing = await db.outreachLog.findMany({
    where: {
      caseId,
      providerId: { in: providerIds },
      status: { not: 'failed' },
      externalMsgId: { not: null },
    },
    select: { providerId: true },
  })
  const alreadySent = new Set(existing.map((l) => l.providerId))

  const pending = providerIds.filter((id) => !alreadySent.has(id))
  if (pending.length === 0) {
    log('outreach.already_sent')
    return
  }

  // ── 3. Fetch provider contact details ─────────────────────────────────────

  const providers = await db.provider.findMany({
    where: { id: { in: pending }, active: true },
    select: { id: true, phone: true, email: true },
  })

  if (providers.length === 0) {
    log('outreach.no_providers')
    return
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? `http://localhost:${process.env.PORT ?? 3010}`

  // ── 4. Send to all providers simultaneously ────────────────────────────────

  const results = await Promise.allSettled(
    providers.map((p) =>
      sendToProvider(
        p.id,
        p.phone,
        p.email,
        caseId,
        c.patientZip,
        c.urgency,
        c.issueCategories as string[],
        appUrl,
        issueLabels,
        expiryMs
      )
    )
  )

  // ── 5. Tally results ───────────────────────────────────────────────────────

  let sentCount = 0
  let failedCount = 0

  results.forEach((r, i) => {
    const provider = providers[i]
    if (r.status === 'fulfilled') {
      if (r.value.failed) {
        failedCount++
        log('outreach.provider_failed', { providerId: provider?.id })
      } else {
        sentCount++
        log('outreach.provider_sent', { providerId: provider?.id, channel: r.value.channel })
      }
    } else {
      failedCount++
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'outreach.provider_error',
          caseId,
          providerId: provider?.id,
          error: r.reason?.message,
        })
      )
    }
  })

  // ── 6. Alert ops if all channels failed for every provider ─────────────────

  if (sentCount === 0 && failedCount > 0) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'outreach.all_failed',
        caseId,
        message: 'All outreach channels failed — ops intervention required',
      })
    )
    emitSocket('case.status_changed', {
      caseId,
      fromStatus: c.status,
      toStatus: 'matched_outreach_pending',
      alert: 'outreach_delivery_failed',
    })
  } else {
    emitSocket('case.status_changed', {
      caseId,
      fromStatus: c.status,
      toStatus: 'matched_outreach_pending',
    })
  }

  log('outreach.done', { sent: sentCount, failed: failedCount })
}
