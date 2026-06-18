import type { Job } from 'pg-boss'
import type { FollowupJobPayload } from '@/types'
import { db } from '@/lib/db'
import { sendSMS } from '@/lib/twilio'
import { sendEmail } from '@/lib/sendgrid'

// ── Dev-mode credential guards ────────────────────────────────────────────────

function isPlaceholderTwilio() {
  const sid = process.env.TWILIO_ACCOUNT_SID ?? ''
  return sid === '' || sid.startsWith('ACxx') || sid.includes('xxxxxxx')
}

function isPlaceholderSendGrid() {
  const key = process.env.SENDGRID_API_KEY ?? ''
  return key === '' || key.startsWith('SG.xxx') || key.includes('xxxxxxx')
}

// ── Message builders ──────────────────────────────────────────────────────────

function buildFollowupSms(caseNumber: string, providerName: string): string {
  return (
    `UPIC Dental (Case ${caseNumber}): We matched you with ${providerName}.\n` +
    `Were you able to receive care? Reply YES or NO.\n` +
    `Any feedback? Reply with a short message or SKIP.`
  )
}

function buildFollowupEmailHtml(caseNumber: string, providerName: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;margin:0;padding:24px">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden">
    <div style="background:#0f766e;padding:20px 24px">
      <h1 style="color:#fff;margin:0;font-size:18px;font-weight:700">UPIC Emergency Dental — Follow-Up</h1>
    </div>
    <div style="padding:24px">
      <p style="margin:0 0 16px;font-size:15px;color:#1e293b">
        We recently connected you with <strong>${providerName}</strong> for your dental emergency (Case <strong>${caseNumber}</strong>).
      </p>
      <p style="margin:0 0 24px;font-size:14px;color:#64748b">
        We'd love to know how it went. Were you able to receive care?
      </p>
      <div style="display:flex;gap:12px;margin-bottom:24px">
        <a href="mailto:${process.env.FOLLOWUP_EMAIL ?? 'followup@upic.com'}?subject=Case+${caseNumber}+YES"
           style="display:inline-block;background:#0f766e;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
          YES, I received care
        </a>
        <a href="mailto:${process.env.FOLLOWUP_EMAIL ?? 'followup@upic.com'}?subject=Case+${caseNumber}+NO"
           style="display:inline-block;background:#dc2626;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;font-size:14px">
          NO, I did not
        </a>
      </div>
      <p style="margin:0 0 8px;font-size:13px;color:#64748b">
        You can also reply to this email with any feedback or questions.
      </p>
      <p style="margin:16px 0 0;font-size:12px;color:#94a3b8;text-align:center">
        Case ${caseNumber} · UPIC Emergency Dental Network
      </p>
    </div>
  </div>
</body>
</html>`
}

function buildFollowupEmailText(caseNumber: string, providerName: string): string {
  return (
    `UPIC Dental Follow-Up — Case ${caseNumber}\n\n` +
    `We recently connected you with ${providerName} for your dental emergency.\n\n` +
    `Were you able to receive care?\n` +
    `Reply to this email with YES or NO.\n\n` +
    `Any feedback or issues? Include a short message.\n\n` +
    `Case ${caseNumber} · UPIC Emergency Dental Network`
  )
}

// ── Main job handler ──────────────────────────────────────────────────────────

export async function runFollowupJob(job: Job<FollowupJobPayload>): Promise<void> {
  const { caseId } = job.data
  const log = (msg: string, extra?: Record<string, unknown>) =>
    console.warn(JSON.stringify({ level: 'info', event: msg, caseId, jobId: job.id, ...extra }))

  log('followup.start')

  // ── 1. Fetch case ─────────────────────────────────────────────────────────

  const c = await db.case.findUnique({
    where: { id: caseId },
    select: {
      status: true,
      caseNumber: true,
      patientPhone: true,
      patientEmail: true,
      acceptedProvider: {
        select: { practiceName: true },
      },
    },
  })

  if (!c) throw new Error(`followup: case ${caseId} not found`)

  if (c.status !== 'handed_off') {
    log('followup.skip', { reason: 'not_handed_off', status: c.status })
    return
  }

  const providerName = c.acceptedProvider?.practiceName ?? 'the dental provider'

  // ── 2. Idempotency — skip if already sent ─────────────────────────────────

  const existing = await db.followUpResponse.findFirst({
    where: { caseId },
    select: { id: true },
  })
  if (existing) {
    log('followup.skip', { reason: 'already_sent' })
    return
  }

  let smsSent = false
  let emailSent = false

  // ── 3. SMS follow-up ──────────────────────────────────────────────────────

  if (!isPlaceholderTwilio()) {
    try {
      const body = buildFollowupSms(c.caseNumber, providerName)
      const sid = await sendSMS(c.patientPhone, body)
      await db.followUpResponse.create({
        data: { caseId, channel: 'sms', receivedCare: null },
      })
      smsSent = true
      log('followup.sms_sent', { sid })
    } catch (err) {
      console.error(JSON.stringify({
        level: 'error', event: 'followup.sms_failed', caseId,
        error: (err as Error).message,
      }))
    }
  } else {
    const body = buildFollowupSms(c.caseNumber, providerName)
    console.warn(JSON.stringify({
      level: 'info', event: 'followup.sms_dev', caseId, to: c.patientPhone, body,
    }))
    await db.followUpResponse.create({
      data: { caseId, channel: 'sms', receivedCare: null },
    })
    smsSent = true
  }

  // ── 4. Email follow-up ────────────────────────────────────────────────────

  if (!isPlaceholderSendGrid()) {
    try {
      const subject = `How did your dental visit go? — Case ${c.caseNumber}`
      const html = buildFollowupEmailHtml(c.caseNumber, providerName)
      const text = buildFollowupEmailText(c.caseNumber, providerName)
      const msgId = await sendEmail({ to: c.patientEmail, subject, html, text })
      await db.followUpResponse.create({
        data: { caseId, channel: 'email', receivedCare: null },
      })
      emailSent = true
      log('followup.email_sent', { msgId })
    } catch (err) {
      console.error(JSON.stringify({
        level: 'error', event: 'followup.email_failed', caseId,
        error: (err as Error).message,
      }))
    }
  } else {
    const subject = `How did your dental visit go? — Case ${c.caseNumber}`
    const text = buildFollowupEmailText(c.caseNumber, providerName)
    console.warn(JSON.stringify({
      level: 'info', event: 'followup.email_dev', caseId, to: c.patientEmail, subject, body: text,
    }))
    await db.followUpResponse.create({
      data: { caseId, channel: 'email', receivedCare: null },
    })
    emailSent = true
  }

  if (!smsSent && !emailSent) {
    throw new Error(`followup: all channels failed for case ${caseId}`)
  }

  log('followup.done', { sms: smsSent, email: emailSent })
}
