'use client'

import { useState, useEffect, useCallback } from 'react'
import type { SystemSettings, NotifyChannel, OutreachChannel } from '@/lib/settings'
import { Input } from '@/components/ui/Input'
import DatePicker from '@/components/ui/DatePicker'
import Select from '@/components/ui/Select'
import ActiveSessions from '@/components/ActiveSessions'

// ── Types ──────────────────────────────────────────────────────────────────────

type Tab = 'profile' | 'notifications' | 'outreach' | 'services' | 'issues'

interface AdminProfile {
  id: string
  name: string
  email: string
  dob: string | null
  sex: string | null
  phone: string | null
  addressStreet: string | null
  addressCity: string | null
  addressState: string | null
  addressZip: string | null
}

const US_STATES = [
  'AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA',
  'HI','ID','IL','IN','IA','KS','KY','LA','ME','MD',
  'MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ',
  'NM','NY','NC','ND','OH','OK','OR','PA','RI','SC',
  'SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','DC',
]

function computeAge(dob: string): number | null {
  if (!dob) return null
  const birth = new Date(dob)
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const m = today.getMonth() - birth.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--
  return age >= 0 ? age : null
}

interface AddItemState {
  key: string
  label: string
  keyTouched: boolean
}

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

function toSlugKey(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
}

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

function ProfileField({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{label}</label>
      {children}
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

const BLANK_ADD: AddItemState = { key: '', label: '', keyTouched: false }

export default function SettingsPage() {
  const [settings, setSettings] = useState<SystemSettings | null>(null)
  const [draft, setDraft] = useState<Partial<Record<keyof SystemSettings, string>>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('profile')
  const [addService, setAddService] = useState<AddItemState | null>(null)
  const [addIssue, setAddIssue] = useState<AddItemState | null>(null)

  // Profile state
  const [profileName, setProfileName]             = useState('')
  const [profileEmail, setProfileEmail]           = useState('')
  const [profileDob, setProfileDob]               = useState('')
  const [profileSex, setProfileSex]               = useState('')
  const [profilePhone, setProfilePhone]           = useState('')
  const [profileStreet, setProfileStreet]         = useState('')
  const [profileCity, setProfileCity]             = useState('')
  const [profileState, setProfileState]           = useState('')
  const [profileZip, setProfileZip]               = useState('')
  const [profileSaving, setProfileSaving]         = useState(false)
  const [profileMsg, setProfileMsg]               = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [profileLoading, setProfileLoading]       = useState(true)

  // Password state
  const [pwOpen, setPwOpen]                       = useState(false)
  const [curPassword, setCurPassword]             = useState('')
  const [newPassword, setNewPassword]             = useState('')
  const [confirmPassword, setConfirmPassword]     = useState('')
  const [passwordSaving, setPasswordSaving]       = useState(false)
  const [passwordMsg, setPasswordMsg]             = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  function openPasswordForm() {
    setCurPassword(''); setNewPassword(''); setConfirmPassword('')
    setPasswordMsg(null); setPwOpen(true)
  }

  const fetchSettings = useCallback(async () => {
    const res = await fetch('/api/admin/settings')
    if (!res.ok) return
    const data = await res.json() as { settings: SystemSettings }
    setSettings(data.settings)
    setLoading(false)
  }, [])

  useEffect(() => { fetchSettings() }, [fetchSettings])

  useEffect(() => {
    fetch('/api/admin/me')
      .then(r => r.json() as Promise<AdminProfile>)
      .then(d => {
        setProfileName(d.name ?? '')
        setProfileEmail(d.email ?? '')
        setProfileDob(d.dob ?? '')
        setProfileSex(d.sex ?? '')
        setProfilePhone(d.phone ?? '')
        setProfileStreet(d.addressStreet ?? '')
        setProfileCity(d.addressCity ?? '')
        setProfileState(d.addressState ?? '')
        setProfileZip(d.addressZip ?? '')
      })
      .finally(() => setProfileLoading(false))
  }, [])

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault()
    setProfileSaving(true)
    setProfileMsg(null)
    try {
      const res = await fetch('/api/admin/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profileName.trim(),
          email: profileEmail.trim(),
          dob: profileDob || null,
          sex: profileSex || null,
          phone: profilePhone.trim() || null,
          addressStreet: profileStreet.trim() || null,
          addressCity: profileCity.trim() || null,
          addressState: profileState || null,
          addressZip: profileZip.trim() || null,
        }),
      })
      const data = await res.json() as { error?: string }
      if (!res.ok) {
        setProfileMsg({ type: 'error', text: data.error === 'email_taken' ? 'That email is already in use.' : 'Could not save changes.' })
      } else {
        setProfileMsg({ type: 'success', text: 'Profile updated successfully.' })
      }
    } catch {
      setProfileMsg({ type: 'error', text: 'Network error. Please try again.' })
    } finally {
      setProfileSaving(false)
    }
  }

  async function handlePasswordSave(e: React.FormEvent) {
    e.preventDefault()
    if (newPassword !== confirmPassword) { setPasswordMsg({ type: 'error', text: 'New passwords do not match.' }); return }
    if (newPassword.length < 8) { setPasswordMsg({ type: 'error', text: 'New password must be at least 8 characters.' }); return }
    setPasswordSaving(true)
    setPasswordMsg(null)
    try {
      const res = await fetch('/api/admin/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: curPassword, newPassword }),
      })
      const data = await res.json() as { error?: string }
      if (!res.ok) {
        setPasswordMsg({ type: 'error', text: data.error === 'wrong_password' ? 'Current password is incorrect.' : 'Could not update password.' })
      } else {
        setCurPassword(''); setNewPassword(''); setConfirmPassword('')
        setPwOpen(false)
        setPasswordMsg({ type: 'success', text: 'Password updated successfully.' })
      }
    } catch {
      setPasswordMsg({ type: 'error', text: 'Network error. Please try again.' })
    } finally {
      setPasswordSaving(false)
    }
  }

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

  function deleteLabel(key: 'service_labels' | 'issue_labels', itemKey: string) {
    const labels = getLabels(key)
    delete labels[itemKey]
    setDraftValue(key, JSON.stringify(labels))
  }

  function addLabelItem(key: 'service_labels' | 'issue_labels', itemKey: string, label: string) {
    const labels = getLabels(key)
    labels[itemKey] = label
    setDraftValue(key, JSON.stringify(labels))
  }

  const TABS: { id: Tab; label: string }[] = [
    { id: 'profile',       label: 'My Profile' },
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
            {/* ── Profile tab ────────────────────────────────────────────────── */}
            {tab === 'profile' && (
              profileLoading ? (
                <div className="flex justify-center py-16">
                  <svg className="h-8 w-8 animate-spin text-teal-500" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-sm">
                        <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                        </svg>
                      </div>
                      <div>
                        <h2 className="text-sm font-semibold text-gray-900">Profile Information</h2>
                        <p className="text-xs text-gray-500">Update your personal details and contact information</p>
                      </div>
                    </div>
                    <div className="p-5">
                      <form onSubmit={handleProfileSave} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <ProfileField label="Full name" htmlFor="p-name">
                            <Input id="p-name" type="text" required maxLength={100} value={profileName} onChange={e => setProfileName(e.target.value)} />
                          </ProfileField>
                          <ProfileField label="Email address" htmlFor="p-email">
                            <Input id="p-email" type="email" required maxLength={200} value={profileEmail} onChange={e => setProfileEmail(e.target.value)} />
                          </ProfileField>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <ProfileField label="Date of birth" htmlFor="p-dob">
                            <DatePicker
                              id="p-dob"
                              value={profileDob}
                              onChange={setProfileDob}
                              max={new Date().toISOString().slice(0, 10)}
                              placeholder="Select date"
                            />
                          </ProfileField>
                          <ProfileField label="Age" htmlFor="p-age">
                            <Input id="p-age" type="text" readOnly value={computeAge(profileDob) !== null ? `${computeAge(profileDob)} years` : '—'} className="bg-gray-100 text-gray-500 cursor-default" />
                          </ProfileField>
                          <ProfileField label="Sex" htmlFor="p-sex">
                            <Select
                              id="p-sex"
                              value={profileSex}
                              onChange={setProfileSex}
                              placeholder="Select"
                              options={[
                                { value: 'male',              label: 'Male' },
                                { value: 'female',            label: 'Female' },
                                { value: 'other',             label: 'Other' },
                                { value: 'prefer_not_to_say', label: 'Prefer not to say' },
                              ]}
                            />
                          </ProfileField>
                        </div>

                        <ProfileField label="Phone number" htmlFor="p-phone">
                          <Input id="p-phone" type="tel" maxLength={30} placeholder="(555) 000-0000" value={profilePhone} onChange={e => setProfilePhone(e.target.value)} />
                        </ProfileField>

                        <div>
                          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Address</p>
                          <div className="space-y-3">
                            <Input type="text" placeholder="Street address" maxLength={200} value={profileStreet} onChange={e => setProfileStreet(e.target.value)} aria-label="Street address" />
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                              <Input type="text" placeholder="City" maxLength={100} value={profileCity} onChange={e => setProfileCity(e.target.value)} aria-label="City" />
                              <Select
                                value={profileState}
                                onChange={setProfileState}
                                placeholder="State"
                                aria-label="State"
                                options={US_STATES.map(s => ({ value: s, label: s }))}
                              />
                              <Input type="text" placeholder="ZIP" maxLength={10} value={profileZip} onChange={e => setProfileZip(e.target.value)} aria-label="ZIP code" />
                            </div>
                          </div>
                        </div>

                        {profileMsg && (
                          <div role={profileMsg.type === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm font-medium ${profileMsg.type === 'success' ? 'border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 text-teal-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
                            {profileMsg.text}
                          </div>
                        )}

                        <div className="flex justify-end pt-1">
                          <button
                            type="submit"
                            disabled={profileSaving}
                            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-teal-600 hover:to-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition"
                          >
                            {profileSaving && (
                              <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                              </svg>
                            )}
                            Save changes
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-600 to-slate-700 flex items-center justify-center shadow-sm">
                        <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                        </svg>
                      </div>
                      <div>
                        <h2 className="text-sm font-semibold text-gray-900">Login &amp; Security</h2>
                        <p className="text-xs text-gray-500">Change your login password</p>
                      </div>
                    </div>
                    <div className="p-5 space-y-3">
                      {passwordMsg && (
                        <div role={passwordMsg.type === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm font-medium ${passwordMsg.type === 'success' ? 'border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 text-teal-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
                          {passwordMsg.text}
                        </div>
                      )}

                      {!pwOpen && (
                        <button
                          onClick={openPasswordForm}
                          className="w-full rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-left hover:bg-slate-50 hover:border-slate-300 transition-all duration-200"
                        >
                          <p className="text-sm font-semibold text-gray-800">Change password</p>
                          <p className="text-xs text-gray-500 mt-0.5">Update your login password</p>
                        </button>
                      )}

                      {pwOpen && (
                        <form onSubmit={handlePasswordSave} className="space-y-4">
                          <ProfileField label="Current password" htmlFor="p-cur-pw">
                            <Input id="p-cur-pw" type="password" required autoComplete="current-password" value={curPassword} onChange={e => setCurPassword(e.target.value)} />
                          </ProfileField>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <ProfileField label="New password" htmlFor="p-new-pw">
                              <Input id="p-new-pw" type="password" required autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
                            </ProfileField>
                            <ProfileField label="Confirm new password" htmlFor="p-confirm-pw">
                              <Input id="p-confirm-pw" type="password" required autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
                            </ProfileField>
                          </div>
                          <div className="flex gap-3 pt-1">
                            <button
                              type="submit"
                              disabled={passwordSaving}
                              className="flex-1 rounded-xl bg-gradient-to-r from-slate-600 to-slate-700 hover:from-slate-700 hover:to-slate-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {passwordSaving ? 'Saving…' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPwOpen(false)}
                              disabled={passwordSaving}
                              className="rounded-xl border border-slate-200 bg-white/80 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white transition-all duration-200 disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  </div>
                </>
              )
            )}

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
                      <Input type="number" min={5} max={120} value={get('outreach_expiry_minutes')} onChange={(e) => setDraftValue('outreach_expiry_minutes', e.target.value)} className="w-28" />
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
                      <Input type="number" min={1} max={168} value={get('followup_delay_hours')} onChange={(e) => setDraftValue('followup_delay_hours', e.target.value)} className="w-28" />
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
                description="Add, rename, or remove the service types shown to patients and providers."
              >
                <div className="space-y-2">
                  {Object.entries(getLabels('service_labels')).map(([itemKey, itemLabel]) => (
                    <div key={itemKey} className="flex items-center gap-2">
                      <span className="w-40 shrink-0 rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1.5 font-mono text-[11px] text-slate-500 truncate">
                        {itemKey}
                      </span>
                      <Input type="text" value={itemLabel} onChange={(e) => setLabel('service_labels', itemKey, e.target.value)} className="flex-1" />
                      <button
                        type="button"
                        onClick={() => deleteLabel('service_labels', itemKey)}
                        title="Delete"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-500 hover:bg-red-100 transition"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add row */}
                {addService ? (
                  <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3 space-y-2">
                    <p className="text-xs font-semibold text-teal-700">New service</p>
                    <div className="flex items-center gap-2">
                      <div className="flex flex-col gap-1 w-40 shrink-0">
                        <label className="text-[10px] font-medium text-gray-500 uppercase tracking-wide">Key (slug)</label>
                        <Input type="text" value={addService.key} onChange={(e) => setAddService((s) => s ? { ...s, key: e.target.value.replace(/[^a-z0-9_]/g, ''), keyTouched: true } : s)} placeholder="e.g. jaw_pain" className="font-mono text-[11px]" />
                      </div>
                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-[10px] font-medium text-gray-500 uppercase tracking-wide">Display label</label>
                        <Input type="text" value={addService.label} onChange={(e) => { const label = e.target.value; setAddService((s) => s ? { ...s, label, key: s.keyTouched ? s.key : toSlugKey(label) } : s) }} placeholder="e.g. Jaw Pain" />
                      </div>
                    </div>
                    {addService.key && getLabels('service_labels')[addService.key] !== undefined && (
                      <p className="text-[11px] text-red-500">Key &quot;{addService.key}&quot; already exists.</p>
                    )}
                    <div className="flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setAddService(null)}
                        className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 transition"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!addService.key || !addService.label || getLabels('service_labels')[addService.key] !== undefined}
                        onClick={() => {
                          addLabelItem('service_labels', addService.key, addService.label)
                          setAddService(null)
                        }}
                        className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-40 transition"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAddService({ ...BLANK_ADD })}
                    className="mt-3 flex items-center gap-1.5 rounded-xl border border-dashed border-teal-300 px-3 py-2 text-xs font-semibold text-teal-600 hover:border-teal-400 hover:bg-teal-50 transition"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    Add service
                  </button>
                )}

                <p className="mt-3 text-xs text-gray-400">
                  The key (slug) is used internally and cannot be changed after creation.
                </p>
              </SectionCard>
            )}

            {/* ── Issues tab ─────────────────────────────────────────────────── */}
            {tab === 'issues' && (
              <SectionCard
                title="Issue Categories"
                description="Add, rename, or remove issue categories shown to patients in the intake form."
              >
                <div className="space-y-2">
                  {Object.entries(getLabels('issue_labels')).map(([itemKey, itemLabel]) => (
                    <div key={itemKey} className="flex items-center gap-2">
                      <span className="w-40 shrink-0 rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1.5 font-mono text-[11px] text-slate-500 truncate">
                        {itemKey}
                      </span>
                      <Input type="text" value={itemLabel} onChange={(e) => setLabel('issue_labels', itemKey, e.target.value)} className="flex-1" />
                      <button
                        type="button"
                        onClick={() => deleteLabel('issue_labels', itemKey)}
                        title="Delete"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-500 hover:bg-red-100 transition"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add row */}
                {addIssue ? (
                  <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/60 p-3 space-y-2">
                    <p className="text-xs font-semibold text-teal-700">New issue category</p>
                    <div className="flex items-center gap-2">
                      <div className="flex flex-col gap-1 w-40 shrink-0">
                        <label className="text-[10px] font-medium text-gray-500 uppercase tracking-wide">Key (slug)</label>
                        <Input type="text" value={addIssue.key} onChange={(e) => setAddIssue((s) => s ? { ...s, key: e.target.value.replace(/[^a-z0-9_]/g, ''), keyTouched: true } : s)} placeholder="e.g. chipped_tooth" className="font-mono text-[11px]" />
                      </div>
                      <div className="flex flex-col gap-1 flex-1">
                        <label className="text-[10px] font-medium text-gray-500 uppercase tracking-wide">Display label</label>
                        <Input type="text" value={addIssue.label} onChange={(e) => { const label = e.target.value; setAddIssue((s) => s ? { ...s, label, key: s.keyTouched ? s.key : toSlugKey(label) } : s) }} placeholder="e.g. Chipped Tooth" />
                      </div>
                    </div>
                    {addIssue.key && getLabels('issue_labels')[addIssue.key] !== undefined && (
                      <p className="text-[11px] text-red-500">Key &quot;{addIssue.key}&quot; already exists.</p>
                    )}
                    <div className="flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setAddIssue(null)}
                        className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 transition"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!addIssue.key || !addIssue.label || getLabels('issue_labels')[addIssue.key] !== undefined}
                        onClick={() => {
                          addLabelItem('issue_labels', addIssue.key, addIssue.label)
                          setAddIssue(null)
                        }}
                        className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-40 transition"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAddIssue({ ...BLANK_ADD })}
                    className="mt-3 flex items-center gap-1.5 rounded-xl border border-dashed border-teal-300 px-3 py-2 text-xs font-semibold text-teal-600 hover:border-teal-400 hover:bg-teal-50 transition"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    Add category
                  </button>
                )}

                <p className="mt-3 text-xs text-gray-400">
                  The key (slug) is used internally and cannot be changed after creation.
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

            {/* Active sessions */}
            <div className="rounded-2xl overflow-hidden bg-white/80 backdrop-blur-sm border border-white/50 shadow-md">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25m18 0A2.25 2.25 0 0018.75 3H5.25A2.25 2.25 0 003 5.25m18 0H3" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">Active Sessions</h2>
                  <p className="text-xs text-gray-500">Devices currently signed in to your account</p>
                </div>
              </div>
              <div className="px-5 py-4">
                <ActiveSessions apiBase="/api/admin" />
              </div>
            </div>

          </div>
        )}
      </div>
    </div>
  )
}
