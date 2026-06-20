import type { Job } from 'pg-boss'
import type { NotificationJobPayload } from '@/types'
import { db } from '@/lib/db'
import { enqueueFollowup } from '@/lib/queue'
import { sendSMS } from '@/lib/twilio'
import { sendEmail } from '@/lib/sendgrid'
import { getSocketServer } from '@/lib/socket'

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

function buildPatientSms(providerName: string, phone: string, address: string): string {
  return (
    `UPIC Dental: A provider accepted your emergency case!\n` +
    `Practice: ${providerName}\n` +
    `Phone: ${phone}\n` +
    `Address: ${address}\n` +
    `Contact them to confirm your appointment.`
  )
}

function buildPatientEmailHtml(
  caseNumber: string,
  providerName: string,
  dentistName: string,
  phone: string,
  email: string,
  address: string
): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;margin:0;padding:24px">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden">
    <div style="background:#0f766e;padding:20px 24px">
      <h1 style="color:#fff;margin:0;font-size:18px;font-weight:700">UPIC Emergency Dental — Provider Confirmed</h1>
    </div>
    <div style="padding:24px">
      <p style="margin:0 0 8px;font-size:15px;color:#1e293b">
        Great news! A dentist has accepted your case <strong>${caseNumber}</strong>.
      </p>
      <p style="margin:0 0 20px;font-size:14px;color:#64748b">
        Please contact the practice below to confirm your appointment time.
      </p>
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px 20px;margin-bottom:24px">
        <p style="margin:0 0 4px;font-size:16px;font-weight:700;color:#166534">${providerName}</p>
        <p style="margin:0 0 10px;font-size:14px;color:#15803d">${dentistName}</p>
        <p style="margin:0 0 2px;font-size:14px;color:#1e293b">📞 <a href="tel:${phone}" style="color:#0f766e;font-weight:600">${phone}</a></p>
        <p style="margin:2px 0 2px;font-size:14px;color:#1e293b">✉️ <a href="mailto:${email}" style="color:#0f766e">${email}</a></p>
        <p style="margin:8px 0 0;font-size:13px;color:#475569">📍 ${address}</p>
      </div>
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px 16px">
        <p style="margin:0;font-size:13px;color:#92400e;font-weight:600">Important</p>
        <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;color:#b45309;line-height:1.6">
          <li>Call or email the practice as soon as possible</li>
          <li>If your condition worsens, call 911 or go to an emergency room</li>
        </ul>
      </div>
      <p style="margin:20px 0 0;font-size:12px;color:#94a3b8;text-align:center">
        Case ${caseNumber} · UPIC Emergency Dental Network
      </p>
    </div>
  </div>
</body>
</html>`
}

function buildPatientEmailText(
  caseNumber: string,
  providerName: string,
  dentistName: string,
  phone: string,
  email: string,
  address: string
): string {
  return (
    `UPIC Emergency Dental — Case ${caseNumber} Accepted\n\n` +
    `A dentist has accepted your emergency case.\n\n` +
    `Practice: ${providerName}\n` +
    `Dentist: ${dentistName}\n` +
    `Phone: ${phone}\n` +
    `Email: ${email}\n` +
    `Address: ${address}\n\n` +
    `Please contact them as soon as possible to confirm your appointment.\n` +
    `If your condition worsens, call 911 or go to the nearest emergency room.`
  )
}

// ── Main job handler ──────────────────────────────────────────────────────────

export async function runNotifierJob(job: Job<NotificationJobPayload>): Promise<void> {
  const { caseId } = job.data
  const log = (msg: string, extra?: Record<string, unknown>) =>
    console.warn(JSON.stringify({ level: 'info', event: msg, caseId, jobId: job.id, ...extra }))

  log('notifier.start')

  // ── 1. Fetch case + accepted provider ─────────────────────────────────────

  const c = await db.case.findUnique({
    where: { id: caseId },
    select: {
      status: true,
      caseNumber: true,
      patientPhone: true,
      patientEmail: true,
      acceptedProvider: {
        select: {
          practiceName: true,
          phone: true,
          email: true,
          addressStreet: true,
          addressCity: true,
          addressState: true,
          addressZip: true,
          doctors: {
            where: { active: true },
            select: { firstName: true, lastName: true },
            orderBy: { createdAt: 'asc' },
            take: 1,
          },
        },
      },
      outreachLogs: {
        where: { status: 'accepted' },
        select: { doctor: { select: { firstName: true, lastName: true } } },
        take: 1,
      },
    },
  })

  if (!c) throw new Error(`Case ${caseId} not found`)

  if (c.status !== 'provider_accepted') {
    log('notifier.skip', { status: c.status })
    return
  }

  if (!c.acceptedProvider) {
    throw new Error(`Case ${caseId} has status provider_accepted but no acceptedProvider`)
  }

  // ── 2. Idempotency — skip if patient already notified ─────────────────────

  const existing = await db.consumerNotification.findFirst({
    where: { caseId, status: { not: 'failed' } },
    select: { id: true },
  })
  if (existing) {
    log('notifier.already_sent')
    return
  }

  const p = c.acceptedProvider
  const address = `${p.addressStreet}, ${p.addressCity}, ${p.addressState} ${p.addressZip}`
  const assignedDoc = c.outreachLogs[0]?.doctor ?? p.doctors[0]
  const dentistName = assignedDoc ? `Dr. ${assignedDoc.firstName} ${assignedDoc.lastName}` : p.practiceName

  let smsSent = false
  let emailSent = false

  // ── 3. SMS to patient ─────────────────────────────────────────────────────

  if (!isPlaceholderTwilio()) {
    try {
      const body = buildPatientSms(p.practiceName, p.phone, address)
      const sid = await sendSMS(c.patientPhone, body)
      await db.consumerNotification.create({
        data: { caseId, channel: 'sms', status: 'sent', externalMsgId: sid },
      })
      smsSent = true
      log('notifier.sms_sent', { sid })
    } catch (err) {
      console.error(JSON.stringify({
        level: 'error', event: 'notifier.sms_failed', caseId,
        error: (err as Error).message,
      }))
    }
  } else {
    const body = buildPatientSms(p.practiceName, p.phone, address)
    console.warn(JSON.stringify({
      level: 'info', event: 'notifier.sms_dev', caseId, to: c.patientPhone, body,
    }))
    await db.consumerNotification.create({
      data: { caseId, channel: 'sms', status: 'sent', externalMsgId: 'dev-sms-skip' },
    })
    smsSent = true
  }

  // ── 4. Email to patient ───────────────────────────────────────────────────

  if (!isPlaceholderSendGrid()) {
    try {
      const subject = `Your UPIC dentist is confirmed — ${p.practiceName}`
      const html = buildPatientEmailHtml(c.caseNumber, p.practiceName, dentistName, p.phone, p.email, address)
      const text = buildPatientEmailText(c.caseNumber, p.practiceName, dentistName, p.phone, p.email, address)
      const msgId = await sendEmail({ to: c.patientEmail, subject, html, text })
      await db.consumerNotification.create({
        data: { caseId, channel: 'email', status: 'sent', externalMsgId: msgId },
      })
      emailSent = true
      log('notifier.email_sent', { msgId })
    } catch (err) {
      console.error(JSON.stringify({
        level: 'error', event: 'notifier.email_failed', caseId,
        error: (err as Error).message,
      }))
    }
  } else {
    const subject = `Your UPIC dentist is confirmed — ${p.practiceName}`
    const text = buildPatientEmailText(c.caseNumber, p.practiceName, dentistName, p.phone, p.email, address)
    console.warn(JSON.stringify({
      level: 'info', event: 'notifier.email_dev', caseId, to: c.patientEmail, subject, body: text,
    }))
    await db.consumerNotification.create({
      data: { caseId, channel: 'email', status: 'sent', externalMsgId: 'dev-email-skip' },
    })
    emailSent = true
  }

  if (!smsSent && !emailSent) {
    throw new Error(`notifier: all delivery channels failed for case ${caseId}`)
  }

  // ── 5. Transition case → handed_off ──────────────────────────────────────

  await db.$transaction([
    db.case.update({
      where: { id: caseId },
      data: { status: 'handed_off', handedOffAt: new Date() },
    }),
    db.caseStatusHistory.create({
      data: {
        caseId,
        fromStatus: 'provider_accepted',
        toStatus: 'handed_off',
        changedBy: 'system',
        note: `Patient notified via ${[smsSent && 'SMS', emailSent && 'email'].filter(Boolean).join(' + ')}`,
      },
    }),
  ])

  // ── 6. Enqueue 24-hour follow-up ──────────────────────────────────────────

  await enqueueFollowup(caseId)

  // ── 7. Socket event ───────────────────────────────────────────────────────

  try {
    getSocketServer()?.to('ops').emit('case.handed_off', {
      caseId,
      caseNumber: c.caseNumber,
      providerName: p.practiceName,
    })
  } catch {
    // non-fatal in worker context
  }

  log('notifier.done', { sms: smsSent, email: emailSent })
}
