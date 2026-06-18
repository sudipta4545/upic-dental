import { db } from './db'

export type NotifyChannel = 'both' | 'sms' | 'email' | 'none'
export type OutreachChannel = 'both' | 'sms' | 'email'

export interface SystemSettings {
  // Patient notification channels per event
  notify_contacted_channels:              NotifyChannel
  notify_appointment_scheduled_channels:  NotifyChannel
  notify_appointment_rescheduled_channels: NotifyChannel
  notify_case_closed_channels:            NotifyChannel
  // Outreach to providers
  outreach_channels:       OutreachChannel
  outreach_expiry_minutes: number
  followup_delay_hours:    number
  // Display labels (JSON strings)
  service_labels:  string   // JSON: Record<string,string>
  issue_labels:    string   // JSON: Record<string,string>
}

export const SETTING_DEFAULTS: SystemSettings = {
  notify_contacted_channels:               'both',
  notify_appointment_scheduled_channels:   'both',
  notify_appointment_rescheduled_channels: 'both',
  notify_case_closed_channels:             'both',
  outreach_channels:       'both',
  outreach_expiry_minutes: 15,
  followup_delay_hours:    24,
  service_labels: JSON.stringify({
    tooth_pain:         'Tooth Pain',
    swelling_infection: 'Swelling / Infection',
    broken_tooth:       'Broken Tooth',
    bleeding:           'Bleeding',
    extraction:         'Extraction',
    root_canal:         'Root Canal',
    other_emergency:    'Other Emergency',
  }),
  issue_labels: JSON.stringify({
    tooth_pain:         'Tooth Pain',
    swelling_infection: 'Swelling / Infection',
    broken_tooth:       'Broken Tooth',
    bleeding:           'Bleeding',
    other:              'Other',
  }),
}

type SettingKey = keyof SystemSettings

export async function getSettings(): Promise<SystemSettings> {
  const rows = await db.systemSetting.findMany()
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  const d = SETTING_DEFAULTS
  return {
    notify_contacted_channels:               (map.notify_contacted_channels               ?? d.notify_contacted_channels)               as NotifyChannel,
    notify_appointment_scheduled_channels:   (map.notify_appointment_scheduled_channels   ?? d.notify_appointment_scheduled_channels)   as NotifyChannel,
    notify_appointment_rescheduled_channels: (map.notify_appointment_rescheduled_channels ?? d.notify_appointment_rescheduled_channels) as NotifyChannel,
    notify_case_closed_channels:             (map.notify_case_closed_channels             ?? d.notify_case_closed_channels)             as NotifyChannel,
    outreach_channels:       (map.outreach_channels ?? d.outreach_channels) as OutreachChannel,
    outreach_expiry_minutes: Number(map.outreach_expiry_minutes ?? d.outreach_expiry_minutes),
    followup_delay_hours:    Number(map.followup_delay_hours    ?? d.followup_delay_hours),
    service_labels: map.service_labels ?? d.service_labels,
    issue_labels:   map.issue_labels   ?? d.issue_labels,
  }
}

export async function updateSettings(updates: Partial<Record<SettingKey, string>>): Promise<void> {
  await Promise.all(
    Object.entries(updates).map(([key, value]) =>
      db.systemSetting.upsert({
        where: { key },
        create: { key, value: value! },
        update: { value: value! },
      })
    )
  )
}
