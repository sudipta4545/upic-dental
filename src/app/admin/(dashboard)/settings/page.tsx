'use client'

import { useState, useEffect, useCallback } from 'react'
import type { SystemSettings, NotifyChannel, OutreachChannel } from '@/lib/settings'

// ── Types ──────────────────────────────────────────────────────────────────────

type Tab = 'notifications' | 'outreach' | 'services' | 'issues'

// ── Constants ──────────────────────────────────────────────────────────────────

const NOTIFY_EVENTS: { key: keyof SystemSettings; label: string; description: string }[] = [
  { key: 'notify_contacted_channels',               label: 'Provider Contacted',        description: 'When provider marks a case as "Contacted"' },
  { key: 'notify_appointment_scheduled_channels',   label: 'Appointment Scheduled',     description: 'When provider schedules an appointment' },
  { key: 'notify_appointment_rescheduled_channels', label: 'Appointment Rescheduled',   description: 'When provider reschedules an existing appointment' },
  { key: 'notify_case_closed_channels',             label: 'Case Closed',               description: 'When provider marks case as treated and closed' },
]

const CHANNEL_OPTIONS: { value: NotifyChannel; label: string; icon: string }[] = [
  { value: 'both',  label: 'SMS + Email', icon: '📲' },
  { value: 'sms',   label: 'SMS only',    icon: '💬' },
  { value: 'email', label: 'Email only',  icon: '✉️' },
  { value: 'none',  label: 'Disabled',    icon: '🚫' },
]

const OUTREACH_CHANNEL_OPTIONS: { value: OutreachChannel; label: string; icon: string }[] = [
  { value: 'both',  label: 'SMS + Email', icon: '📲' },
  { value: 'sms',   label: 'SMS only',    icon: '💬' },
  { value: 'email', label: 'Email only',  icon: '✉️' },
]

const EMERGENCY_SERVICES = [
  'tooth_pain', 'swelling_infection', 'broken_tooth',
  'bleeding', 'extraction', 'root_canal', 'other_emergency',
]

const ISSUE_CATEGORIES = [
  'tooth_pain', 'swelling_infection', 'broken_tooth', 'bleeding', 'other',
]

// ── Helpers ────────────────────────────────────────────────────────────────────

function SectionCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-50">
        <h2 className="text-sm font-bold text-gray-900">{title}</h2>
        <p className="text-xs text-gray-500 mt-0.5">{description}</p>
      </div>
      <div className="px-5 py-4">{children}</div>
    </div>
  )
}

function SaveButton({ saving, dirty, onClick }: { saving: boolean; dirty: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      disabled={saving || !dirty}
      className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-40"
    >
      {saving ? 'Saving…' : 'Save changes'}
    </button>
  )
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const [settings, setSettings] = useState<SystemSettings | null>(null)
  const [draft, setDraft] = useState<Partial<Record<keyof SystemSettings, string>>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('notifications')

  const fetchSettings = useCallback(async () => {
    const res = await fetch('/api/admin/settings')
    if (!res.ok) return
    const data = await res.json() as { settings: SystemSettings }
    setSettings(data.settings)
    setLoading(false)
  }, [])

  useEffect(() => { fetchSettings() }, [fetchSettings])

  function setDraftValue(key: keyof SystemSettings, value: string) {
    setDraft((prev) => ({ ...prev, [key]: value }))
    setSaved(false)
  }

  function get(key: keyof SystemSettings): string {
    return draft[key] ?? String(settings?.[key] ?? '')
  }

  const dirty = Object.keys(draft).length > 0

  async function save() {
    if (!dirty) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      if (!res.ok) throw new Error('Save failed')
      setSettings((prev) => prev ? { ...prev, ...draft } as SystemSettings : prev)
      setDraft({})
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  // Parse JSON label maps
  function getLabels(key: 'service_labels' | 'issue_labels'): Record<string, string> {
    try { return JSON.parse(get(key)) } catch { return {} }
  }

  function setLabel(key: 'service_labels' | 'issue_labels', itemKey: string, value: string) {
    const labels = getLabels(key)
    labels[itemKey] = value
    setDraftValue(key, JSON.stringify(labels))
  }

  const TABS: { id: Tab; label: string }[] = [
    { id: 'notifications', label: 'Notifications' },
    { id: 'outreach',      label: 'Outreach' },
    { id: 'services',      label: 'Services' },
    { id: 'issues',        label: 'Issue Categories' },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">
      {/* Header */}
      <div className="bg-gradient-to-r from-slate-800 via-slate-700 to-slate-800 px-6 py-8 sm:px-8">
        <div className="flex items-end justify-between gap-4 flex-wrap">
          <div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Admin</p>
            <h1 className="text-2xl font-bold text-white">Settings</h1>
            <p className="mt-1 text-sm text-slate-400">Configure system behaviour, notifications, and display labels</p>
          </div>
          <div className="flex items-center gap-3">
            {saved && (
              <span className="rounded-xl bg-emerald-500/20 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                ✓ Saved
              </span>
            )}
            {error && (
              <span className="rounded-xl bg-red-500/20 border border-red-500/30 px-3 py-1.5 text-xs font-semibold text-red-300">
                {error}
              </span>
            )}
            <SaveButton saving={saving} dirty={dirty} onClick={save} />
          </div>
        </div>
      </div>

      <div className="px-4 sm:px-6 py-6 max-w-3xl mx-auto">
        {/* Tabs */}
        <div className="flex gap-1 bg-white/70 backdrop-blur-sm border border-white/50 rounded-2xl p-1 shadow-sm mb-6 overflow-x-auto">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex-1 min-w-fit whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                tab === id
                  ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-md'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center py-16">
            <svg className="h-8 w-8 animate-spin text-teal-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          </div>
        ) : (
          <div className="space-y-4">
            {/* ── Notifications tab ──────────────────────────────────────────── */}
            {tab === 'notifications' && (
              <>
                <SectionCard
                  title="Patient Notification Channels"
                  description="Choose how patients are notified for each event. Changes take effect immediately for new actions."
                >
                  <div className="space-y-5">
                    {NOTIFY_EVENTS.map(({ key, label, description }) => (
                      <div key={key}>
                        <div className="mb-2">
                          <p className="text-sm font-semibold text-gray-800">{label}</p>
                          <p className="text-xs text-gray-500">{description}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {CHANNEL_OPTIONS.map(({ value, label: optLabel, icon }) => {
                            const active = get(key) === value
                            return (
                              <button
                                key={value}
                                onClick={() => setDraftValue(key, value)}
                                className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                                  active
                                    ? value === 'none'
                                      ? 'bg-red-50 border-red-300 text-red-700'
                                      : 'bg-teal-50 border-teal-300 text-teal-700'
                                    : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300 hover:text-gray-700'
                                }`}
                              >
                                <span>{icon}</span>
                                {optLabel}
                                {active && <span className="ml-1 text-[10px]">✓</span>}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                <SectionCard
                  title="Provider Outreach Channels"
                  description="Choose how outreach messages are sent to providers when a new case is matched."
                >
                  <div className="flex flex-wrap gap-2">
                    {OUTREACH_CHANNEL_OPTIONS.map(({ value, label: optLabel, icon }) => {
                      const active = get('outreach_channels') === value
                      return (
                        <button
                          key={value}
                          onClick={() => setDraftValue('outreach_channels', value)}
                          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                            active
                              ? 'bg-teal-50 border-teal-300 text-teal-700'
                              : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300 hover:text-gray-700'
                          }`}
                        >
                          <span>{icon}</span>
                          {optLabel}
                          {active && <span className="ml-1 text-[10px]">✓</span>}
                        </button>
                      )
                    })}
                  </div>
                </SectionCard>
              </>
            )}

            {/* ── Outreach tab ───────────────────────────────────────────────── */}
            {tab === 'outreach' && (
              <SectionCard
                title="Outreach & Timing"
                description="Control how long providers have to respond and when follow-up reminders are sent."
              >
                <div className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Provider response window
                      <span className="ml-2 text-xs font-normal text-gray-400">(minutes)</span>
                    </label>
                    <p className="text-xs text-gray-500 mb-2">
                      After this window expires with no response, the case moves to the next matched provider.
                    </p>
                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        min={5}
                        max={120}
                        value={get('outreach_expiry_minutes')}
                        onChange={(e) => setDraftValue('outreach_expiry_minutes', e.target.value)}
                        className="w-28 rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                      />
                      <span className="text-xs text-gray-500">minutes (5–120)</span>
                    </div>
                    {/* Quick-pick pills */}
                    <div className="flex gap-2 mt-2 flex-wrap">
                      {[10, 15, 20, 30, 45, 60].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setDraftValue('outreach_expiry_minutes', String(m))}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            get('outreach_expiry_minutes') === String(m)
                              ? 'bg-teal-50 border-teal-300 text-teal-700'
                              : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300'
                          }`}
                        >
                          {m} min
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-gray-50 pt-5">
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Follow-up reminder delay
                      <span className="ml-2 text-xs font-normal text-gray-400">(hours)</span>
                    </label>
                    <p className="text-xs text-gray-500 mb-2">
                      How long after a provider accepts before the patient receives a follow-up check-in.
                    </p>
                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        min={1}
                        max={168}
                        value={get('followup_delay_hours')}
                        onChange={(e) => setDraftValue('followup_delay_hours', e.target.value)}
                        className="w-28 rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                      />
                      <span className="text-xs text-gray-500">hours (1–168)</span>
                    </div>
                    <div className="flex gap-2 mt-2 flex-wrap">
                      {[4, 12, 24, 48, 72].map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setDraftValue('followup_delay_hours', String(h))}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                            get('followup_delay_hours') === String(h)
                              ? 'bg-teal-50 border-teal-300 text-teal-700'
                              : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300'
                          }`}
                        >
                          {h}h
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </SectionCard>
            )}

            {/* ── Services tab ───────────────────────────────────────────────── */}
            {tab === 'services' && (
              <SectionCard
                title="Emergency Services"
                description="Customise the display labels shown to patients and providers for each service type."
              >
                <div className="space-y-3">
                  {EMERGENCY_SERVICES.map((key) => {
                    const labels = getLabels('service_labels')
                    return (
                      <div key={key} className="flex items-center gap-3">
                        <span className="w-40 shrink-0 rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1.5 font-mono text-[11px] text-slate-500">
                          {key}
                        </span>
                        <input
                          type="text"
                          value={labels[key] ?? key}
                          onChange={(e) => setLabel('service_labels', key, e.target.value)}
                          placeholder={key}
                          className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                        />
                      </div>
                    )
                  })}
                </div>
                <p className="mt-4 text-xs text-gray-400">
                  These labels appear in case cards, filter chips, and notification messages. The internal key (left) is used in code and is not changeable.
                </p>
              </SectionCard>
            )}

            {/* ── Issues tab ─────────────────────────────────────────────────── */}
            {tab === 'issues' && (
              <SectionCard
                title="Issue Categories"
                description="Customise the display labels shown to patients when they describe their dental issue."
              >
                <div className="space-y-3">
                  {ISSUE_CATEGORIES.map((key) => {
                    const labels = getLabels('issue_labels')
                    return (
                      <div key={key} className="flex items-center gap-3">
                        <span className="w-40 shrink-0 rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1.5 font-mono text-[11px] text-slate-500">
                          {key}
                        </span>
                        <input
                          type="text"
                          value={labels[key] ?? key}
                          onChange={(e) => setLabel('issue_labels', key, e.target.value)}
                          placeholder={key}
                          className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                        />
                      </div>
                    )
                  })}
                </div>
                <p className="mt-4 text-xs text-gray-400">
                  These labels appear in the patient intake form, case cards, and notification messages.
                </p>
              </SectionCard>
            )}

            {/* Sticky save bar */}
            {dirty && (
              <div className="sticky bottom-4 flex justify-end">
                <div className="flex items-center gap-3 rounded-2xl bg-slate-800/90 backdrop-blur-sm border border-slate-700/50 px-4 py-3 shadow-xl">
                  <span className="text-xs text-slate-400">You have unsaved changes</span>
                  <button
                    onClick={() => setDraft({})}
                    className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition"
                  >
                    Discard
                  </button>
                  <SaveButton saving={saving} dirty={dirty} onClick={save} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
