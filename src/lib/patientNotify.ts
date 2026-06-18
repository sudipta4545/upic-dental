import { sendSMS } from './twilio'
import { sendEmail } from './sendgrid'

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

// ── Public send functions ─────────────────────────────────────────────────────

export interface AppointmentNotifyParams {
  caseNumber: string
  patientPhone: string
  patientEmail: string
  providerName: string
  dentistName: string
  providerPhone: string
  appointmentAt: string
  oldAppointmentAt?: string | null
}

export async function notifyPatientAppointmentScheduled(p: AppointmentNotifyParams): Promise<void> {
  const sends: Promise<void>[] = []

  if (!isPlaceholderTwilio()) {
    sends.push(
      sendSMS(p.patientPhone, apptScheduledSms(p.providerName, p.providerPhone, p.appointmentAt))
        .then(() => undefined)
        .catch((err: Error) => console.error(JSON.stringify({
          level: 'error', event: 'appt_notify.sms_failed', caseNumber: p.caseNumber, error: err.message,
        })))
    )
  } else {
    console.warn(JSON.stringify({
      level: 'info', event: 'appt_notify.sms_dev',
      body: apptScheduledSms(p.providerName, p.providerPhone, p.appointmentAt),
    }))
  }

  if (!isPlaceholderSendGrid()) {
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
  } else {
    console.warn(JSON.stringify({
      level: 'info', event: 'appt_notify.email_dev',
      body: apptScheduledEmailText(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.appointmentAt),
    }))
  }

  await Promise.allSettled(sends)
}

export async function notifyPatientAppointmentRescheduled(p: AppointmentNotifyParams): Promise<void> {
  const sends: Promise<void>[] = []

  if (!isPlaceholderTwilio()) {
    sends.push(
      sendSMS(p.patientPhone, apptRescheduledSms(p.providerName, p.providerPhone, p.appointmentAt))
        .then(() => undefined)
        .catch((err: Error) => console.error(JSON.stringify({
          level: 'error', event: 'appt_reschedule_notify.sms_failed', caseNumber: p.caseNumber, error: err.message,
        })))
    )
  } else {
    console.warn(JSON.stringify({
      level: 'info', event: 'appt_reschedule_notify.sms_dev',
      body: apptRescheduledSms(p.providerName, p.providerPhone, p.appointmentAt),
    }))
  }

  if (!isPlaceholderSendGrid()) {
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
  } else {
    console.warn(JSON.stringify({
      level: 'info', event: 'appt_reschedule_notify.email_dev',
      body: apptRescheduledEmailText(p.caseNumber, p.providerName, p.dentistName, p.providerPhone, p.oldAppointmentAt ?? null, p.appointmentAt),
    }))
  }

  await Promise.allSettled(sends)
}
