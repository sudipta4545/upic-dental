import { sendSMS } from './twilio'
import { sendEmail } from './sendgrid'
import type { NotifyChannel } from './settings'

function isPlaceholderTwilio() {
  const sid = process.env.TWILIO_ACCOUNT_SID ?? ''
  return sid === '' || sid.startsWith('ACxx') || sid.includes('xxxxxxx')
}

function isPlaceholderSendGrid() {
  const key = process.env.SENDGRID_API_KEY ?? ''
  return key === '' || key.startsWith('SG.xxx') || key.includes('xxxxxxx')
}

function fmtAppt(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })
}

// ── Appointment Scheduled ─────────────────────────────────────────────────────

function apptScheduledSms(providerName: string, phone: string, appointmentAt: string): string {
  return (
    `UPIC Dental: Your appointment has been scheduled!\n` +
    `Practice: ${providerName}\n` +
    `When: ${fmtAppt(appointmentAt)}\n` +
    `Questions? Call ${phone}`
  )
}

function apptScheduledEmailHtml(
  caseNumber: string,
  providerName: string,
  dentistName: string,
  phone: string,
  appointmentAt: string
): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;margin:0;padding:24px">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden">
    <div style="background:#7c3aed;padding:20px 24px">
      <h1 style="color:#fff;margin:0;font-size:18px;font-weight:700">UPIC Emergency Dental — Appointment Confirmed</h1>
    </div>
    <div style="padding:24px">
      <p style="margin:0 0 8px;font-size:15px;color:#1e293b">
        Your appointment for case <strong>${caseNumber}</strong> has been scheduled.
      </p>
      <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:8px;padding:16px 20px;margin:16px 0">
        <p style="margin:0 0 4px;font-size:16px;font-weight:700;color:#5b21b6">${providerName}</p>
        <p style="margin:0 0 12px;font-size:14px;color:#7c3aed">${dentistName}</p>
        <p style="margin:0 0 4px;font-size:14px;color:#1e293b">🗓 <strong>${fmtAppt(appointmentAt)}</strong></p>
        <p style="margin:8px 0 0;font-size:14px;color:#1e293b">📞 <a href="tel:${phone}" style="color:#7c3aed;font-weight:600">${phone}</a></p>
      </div>
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px 16px">
        <p style="margin:0;font-size:13px;color:#92400e;font-weight:600">Important</p>
        <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;color:#b45309;line-height:1.6">
          <li>Please arrive on time for your appointment</li>
          <li>If you need to cancel or reschedule, contact the practice directly</li>
          <li>If your condition worsens before the appointment, call 911 or go to the ER</li>
        </ul>
      </div>
      <p style="margin:20px 0 0;font-size:12px;color:#94a3b8;text-align:center">Case ${caseNumber} · UPIC Emergency Dental Network</p>
    </div>
  </div>
</body>
</html>`
}

function apptScheduledEmailText(
  caseNumber: string,
  providerName: string,
  dentistName: string,
  phone: string,
  appointmentAt: string
): string {
  return (
    `UPIC Emergency Dental — Appointment Scheduled\n\n` +
    `Your appointment for case ${caseNumber} has been scheduled.\n\n` +
    `Practice: ${providerName}\n` +
    `Dentist: ${dentistName}\n` +
    `When: ${fmtAppt(appointmentAt)}\n` +
    `Phone: ${phone}\n\n` +
    `Please arrive on time. If you need to cancel, contact the practice directly.\n` +
    `If your condition worsens before the appointment, call 911 or go to the nearest emergency room.`
  )
}

// ── Appointment Rescheduled ───────────────────────────────────────────────────

function apptRescheduledSms(providerName: string, phone: string, newApptAt: string): string {
  return (
    `UPIC Dental: Your appointment has been rescheduled.\n` +
    `Practice: ${providerName}\n` +
    `New time: ${fmtAppt(newApptAt)}\n` +
    `Questions? Call ${phone}`
  )
}

function apptRescheduledEmailHtml(
  caseNumber: string,
  providerName: string,
  dentistName: string,
  phone: string,
  oldApptAt: string | null,
  newApptAt: string
): string {
  const oldBlock = oldApptAt
    ? `<p style="margin:0 0 8px;font-size:13px;color:#94a3b8;text-decoration:line-through">Was: ${fmtAppt(oldApptAt)}</p>`
    : ''
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;margin:0;padding:24px">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden">
    <div style="background:#d97706;padding:20px 24px">
      <h1 style="color:#fff;margin:0;font-size:18px;font-weight:700">UPIC Emergency Dental — Appointment Rescheduled</h1>
    </div>
    <div style="padding:24px">
      <p style="margin:0 0 8px;font-size:15px;color:#1e293b">
        Your appointment for case <strong>${caseNumber}</strong> has been rescheduled.
      </p>
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:16px 20px;margin:16px 0">
        <p style="margin:0 0 4px;font-size:16px;font-weight:700;color:#92400e">${providerName}</p>
        <p style="margin:0 0 12px;font-size:14px;color:#b45309">${dentistName}</p>
        ${oldBlock}
        <p style="margin:0 0 4px;font-size:14px;color:#1e293b">🗓 <strong>New time: ${fmtAppt(newApptAt)}</strong></p>
        <p style="margin:8px 0 0;font-size:14px;color:#1e293b">📞 <a href="tel:${phone}" style="color:#d97706;font-weight:600">${phone}</a></p>
      </div>
      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px 16px">
        <p style="margin:0;font-size:13px;color:#991b1b;font-weight:600">Please note the new time</p>
        <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;color:#b91c1c;line-height:1.6">
          <li>Please update your calendar with the new appointment time</li>
          <li>If this time doesn't work, contact the practice directly</li>
        </ul>
      </div>
      <p style="margin:20px 0 0;font-size:12px;color:#94a3b8;text-align:center">Case ${caseNumber} · UPIC Emergency Dental Network</p>
    </div>
  </div>
</body>
</html>`
}

function apptRescheduledEmailText(
  caseNumber: string,
  providerName: string,
  dentistName: string,
  phone: string,
  oldApptAt: string | null,
  newApptAt: string
): string {
  const oldLine = oldApptAt ? `Previous time: ${fmtAppt(oldApptAt)}\n` : ''
  return (
    `UPIC Emergency Dental — Appointment Rescheduled\n\n` +
    `Your appointment for case ${caseNumber} has been rescheduled.\n\n` +
    `Practice: ${providerName}\n` +
    `Dentist: ${dentistName}\n` +
    oldLine +
    `New time: ${fmtAppt(newApptAt)}\n` +
    `Phone: ${phone}\n\n` +
    `Please update your calendar. If this time doesn't work, contact the practice directly.`
  )
}

// ── Case Closed ───────────────────────────────────────────────────────────────

function closedSms(providerName: string): string {
  return (
    `UPIC Dental: Your emergency case has been marked as treated and closed by ${providerName}.\n` +
    `We hope you're feeling better! If you have any concerns, contact the practice directly.`
  )
}

function closedEmailHtml(caseNumber: string, providerName: string, dentistName: string, phone: string, email: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;margin:0;padding:24px">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden">
    <div style="background:#0f766e;padding:20px 24px">
      <h1 style="color:#fff;margin:0;font-size:18px;font-weight:700">UPIC Emergency Dental — Case Closed</h1>
    </div>
    <div style="padding:24px">
      <p style="margin:0 0 8px;font-size:15px;color:#1e293b">
        Your emergency case <strong>${caseNumber}</strong> has been marked as treated and closed.
      </p>
      <p style="margin:0 0 20px;font-size:14px;color:#64748b">
        We hope your visit went well and you're on the road to recovery!
      </p>
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:16px 20px;margin-bottom:24px">
        <p style="margin:0 0 4px;font-size:16px;font-weight:700;color:#166534">${providerName}</p>
        <p style="margin:0 0 10px;font-size:14px;color:#15803d">${dentistName}</p>
        <p style="margin:0 0 2px;font-size:14px;color:#1e293b">📞 <a href="tel:${phone}" style="color:#0f766e;font-weight:600">${phone}</a></p>
        <p style="margin:2px 0 0;font-size:14px;color:#1e293b">✉️ <a href="mailto:${email}" style="color:#0f766e">${email}</a></p>
      </div>
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px 16px">
        <p style="margin:0;font-size:13px;color:#92400e;font-weight:600">Follow-up care</p>
        <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;color:#b45309;line-height:1.6">
          <li>Follow any post-treatment instructions provided by your dentist</li>
          <li>If symptoms return or worsen, contact the practice or call 911</li>
          <li>Consider scheduling a follow-up appointment for continued care</li>
        </ul>
      </div>
      <p style="margin:20px 0 0;font-size:12px;color:#94a3b8;text-align:center">Case ${caseNumber} · UPIC Emergency Dental Network</p>
    </div>
  </div>
</body>
</html>`
}

function closedEmailText(caseNumber: string, providerName: string, dentistName: string, phone: string, email: string): string {
  return (
    `UPIC Emergency Dental — Case Closed\n\n` +
    `Your emergency case ${caseNumber} has been marked as treated and closed.\n\n` +
    `Practice: ${providerName}\n` +
    `Dentist: ${dentistName}\n` +
    `Phone: ${phone}\n` +
    `Email: ${email}\n\n` +
    `We hope your visit went well. Follow any post-treatment instructions from your dentist.\n` +
    `If symptoms return or worsen, contact the practice directly or call 911.`
  )
}

// ── Provider Contacted ────────────────────────────────────────────────────────

function contactedSms(providerName: string, phone: string): string {
  return (
    `UPIC Dental: ${providerName} has reached out about your emergency case.\n` +
    `They may call or message you directly.\n` +
    `You can also contact them at ${phone}`
  )
}

function contactedEmailHtml(caseNumber: string, providerName: string, dentistName: string, phone: string, email: string): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="font-family:system-ui,sans-serif;background:#f8fafc;margin:0;padding:24px">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;border:1px solid #e2e8f0;overflow:hidden">
    <div style="background:#2563eb;padding:20px 24px">
      <h1 style="color:#fff;margin:0;font-size:18px;font-weight:700">UPIC Emergency Dental — Provider Reached Out</h1>
    </div>
    <div style="padding:24px">
      <p style="margin:0 0 8px;font-size:15px;color:#1e293b">
        Your provider has reached out regarding case <strong>${caseNumber}</strong>.
      </p>
      <p style="margin:0 0 20px;font-size:14px;color:#64748b">
        They may contact you directly to discuss your care or schedule an appointment.
      </p>
      <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:16px 20px;margin-bottom:24px">
        <p style="margin:0 0 4px;font-size:16px;font-weight:700;color:#1d4ed8">${providerName}</p>
        <p style="margin:0 0 10px;font-size:14px;color:#2563eb">${dentistName}</p>
        <p style="margin:0 0 2px;font-size:14px;color:#1e293b">📞 <a href="tel:${phone}" style="color:#2563eb;font-weight:600">${phone}</a></p>
        <p style="margin:2px 0 0;font-size:14px;color:#1e293b">✉️ <a href="mailto:${email}" style="color:#2563eb">${email}</a></p>
      </div>
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:12px 16px">
        <p style="margin:0;font-size:13px;color:#92400e;font-weight:600">What to expect</p>
        <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;color:#b45309;line-height:1.6">
          <li>Keep your phone available — they may call you shortly</li>
          <li>If you haven't heard back within a few hours, call or email the practice directly</li>
          <li>If your condition worsens, call 911 or go to the nearest emergency room</li>
        </ul>
      </div>
      <p style="margin:20px 0 0;font-size:12px;color:#94a3b8;text-align:center">Case ${caseNumber} · UPIC Emergency Dental Network</p>
    </div>
  </div>
</body>
</html>`
}

function contactedEmailText(caseNumber: string, providerName: string, dentistName: string, phone: string, email: string): string {
  return (
    `UPIC Emergency Dental — Provider Reached Out\n\n` +
    `Your provider has reached out regarding case ${caseNumber}.\n\n` +
    `Practice: ${providerName}\n` +
    `Dentist: ${dentistName}\n` +
    `Phone: ${phone}\n` +
    `Email: ${email}\n\n` +
    `They may contact you directly to discuss your care or schedule an appointment.\n` +
    `If you haven't heard back within a few hours, contact the practice directly.\n` +
    `If your condition worsens, call 911 or go to the nearest emergency room.`
  )
}

// ── Public send functions ─────────────────────────────────────────────────────

export interface ContactedNotifyParams {
  caseNumber: string
  patientPhone: string
  patientEmail: string
  providerName: string
  dentistName: string
  providerPhone: string
  providerEmail: string
  channels?: NotifyChannel
}

export async function notifyPatientContacted(p: ContactedNotifyParams): Promise<void> {
  const ch = p.channels ?? 'both'
  if (ch === 'none') return
  const sends: Promise<void>[] = []

  if ((ch === 'both' || ch === 'sms') && !isPlaceholderTwilio()) {
    sends.push(
      sendSMS(p.patientPhone, contactedSms(p.providerName, p.providerPhone))
        .then(() => undefined)
        .catch((err: Error) => console.error(JSON.stringify({
          level: 'error', event: 'contacted_notify.sms_failed', caseNumber: p.caseNumber, error: err.message,
        })))
    )
  } else if (ch === 'both' || ch === 'sms') {
    console.warn(JSON.stringify({
      level: 'info', event: 'contacted_notify.sms_dev',
      body: contactedSms(p.providerName, p.providerPhone),
    }))
  }

  if ((ch === 'both' || ch === 'email') && !isPlaceholderSendGrid()) {
    sends.push(
      sendEmail({
        to: p.patientEmail,
        subject: `Your provider has reached out — ${p.providerName}`,
        html: contactedEmailHtml(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.providerEmail),
        text: contactedEmailText(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.providerEmail),
      })
        .then(() => undefined)
        .catch((err: Error) => console.error(JSON.stringify({
          level: 'error', event: 'contacted_notify.email_failed', caseNumber: p.caseNumber, error: err.message,
        })))
    )
  } else if (ch === 'both' || ch === 'email') {
    console.warn(JSON.stringify({
      level: 'info', event: 'contacted_notify.email_dev',
      body: contactedEmailText(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.providerEmail),
    }))
  }

  await Promise.allSettled(sends)
}

export interface AppointmentNotifyParams {
  caseNumber: string
  patientPhone: string
  patientEmail: string
  providerName: string
  dentistName: string
  providerPhone: string
  appointmentAt: string
  oldAppointmentAt?: string | null
  channels?: NotifyChannel
}

export async function notifyPatientAppointmentScheduled(p: AppointmentNotifyParams): Promise<void> {
  const ch = p.channels ?? 'both'
  if (ch === 'none') return
  const sends: Promise<void>[] = []

  if ((ch === 'both' || ch === 'sms') && !isPlaceholderTwilio()) {
    sends.push(
      sendSMS(p.patientPhone, apptScheduledSms(p.providerName, p.providerPhone, p.appointmentAt))
        .then(() => undefined)
        .catch((err: Error) => console.error(JSON.stringify({
          level: 'error', event: 'appt_notify.sms_failed', caseNumber: p.caseNumber, error: err.message,
        })))
    )
  } else if (ch === 'both' || ch === 'sms') {
    console.warn(JSON.stringify({ level: 'info', event: 'appt_notify.sms_dev', body: apptScheduledSms(p.providerName, p.providerPhone, p.appointmentAt) }))
  }

  if ((ch === 'both' || ch === 'email') && !isPlaceholderSendGrid()) {
    sends.push(
      sendEmail({
        to: p.patientEmail,
        subject: `Your appointment is confirmed — ${p.providerName}`,
        html: apptScheduledEmailHtml(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.appointmentAt),
        text: apptScheduledEmailText(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.appointmentAt),
      })
        .then(() => undefined)
        .catch((err: Error) => console.error(JSON.stringify({
          level: 'error', event: 'appt_notify.email_failed', caseNumber: p.caseNumber, error: err.message,
        })))
    )
  } else if (ch === 'both' || ch === 'email') {
    console.warn(JSON.stringify({ level: 'info', event: 'appt_notify.email_dev', body: apptScheduledEmailText(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.appointmentAt) }))
  }

  await Promise.allSettled(sends)
}

export async function notifyPatientAppointmentRescheduled(p: AppointmentNotifyParams): Promise<void> {
  const ch = p.channels ?? 'both'
  if (ch === 'none') return
  const sends: Promise<void>[] = []

  if ((ch === 'both' || ch === 'sms') && !isPlaceholderTwilio()) {
    sends.push(
      sendSMS(p.patientPhone, apptRescheduledSms(p.providerName, p.providerPhone, p.appointmentAt))
        .then(() => undefined)
        .catch((err: Error) => console.error(JSON.stringify({
          level: 'error', event: 'appt_reschedule_notify.sms_failed', caseNumber: p.caseNumber, error: err.message,
        })))
    )
  } else if (ch === 'both' || ch === 'sms') {
    console.warn(JSON.stringify({ level: 'info', event: 'appt_reschedule_notify.sms_dev', body: apptRescheduledSms(p.providerName, p.providerPhone, p.appointmentAt) }))
  }

  if ((ch === 'both' || ch === 'email') && !isPlaceholderSendGrid()) {
    sends.push(
      sendEmail({
        to: p.patientEmail,
        subject: `Your appointment has been rescheduled — ${p.providerName}`,
        html: apptRescheduledEmailHtml(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.oldAppointmentAt ?? null, p.appointmentAt),
        text: apptRescheduledEmailText(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.oldAppointmentAt ?? null, p.appointmentAt),
      })
        .then(() => undefined)
        .catch((err: Error) => console.error(JSON.stringify({
          level: 'error', event: 'appt_reschedule_notify.email_failed', caseNumber: p.caseNumber, error: err.message,
        })))
    )
  } else if (ch === 'both' || ch === 'email') {
    console.warn(JSON.stringify({ level: 'info', event: 'appt_reschedule_notify.email_dev', body: apptRescheduledEmailText(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.oldAppointmentAt ?? null, p.appointmentAt) }))
  }

  await Promise.allSettled(sends)
}

export interface ClosedNotifyParams {
  caseNumber: string
  patientPhone: string
  patientEmail: string
  providerName: string
  dentistName: string
  providerPhone: string
  providerEmail: string
  channels?: NotifyChannel
}

export async function notifyPatientCaseClosed(p: ClosedNotifyParams): Promise<void> {
  const ch = p.channels ?? 'both'
  if (ch === 'none') return
  const sends: Promise<void>[] = []

  if ((ch === 'both' || ch === 'sms') && !isPlaceholderTwilio()) {
    sends.push(
      sendSMS(p.patientPhone, closedSms(p.providerName))
        .then(() => undefined)
        .catch((err: Error) => console.error(JSON.stringify({
          level: 'error', event: 'closed_notify.sms_failed', caseNumber: p.caseNumber, error: err.message,
        })))
    )
  } else if (ch === 'both' || ch === 'sms') {
    console.warn(JSON.stringify({ level: 'info', event: 'closed_notify.sms_dev', body: closedSms(p.providerName) }))
  }

  if ((ch === 'both' || ch === 'email') && !isPlaceholderSendGrid()) {
    sends.push(
      sendEmail({
        to: p.patientEmail,
        subject: `Your case is closed — thank you for using UPIC Dental`,
        html: closedEmailHtml(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.providerEmail),
        text: closedEmailText(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.providerEmail),
      })
        .then(() => undefined)
        .catch((err: Error) => console.error(JSON.stringify({
          level: 'error', event: 'closed_notify.email_failed', caseNumber: p.caseNumber, error: err.message,
        })))
    )
  } else if (ch === 'both' || ch === 'email') {
    console.warn(JSON.stringify({
      level: 'info', event: 'closed_notify.email_dev',
      body: closedEmailText(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.providerEmail),
    }))
  }

  await Promise.allSettled(sends)
}
