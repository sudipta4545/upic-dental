'use client'

import { useState, useEffect, useId } from 'react'

// ── Types ──────────────────────────────────────────────────────────────────────

interface OutreachLog {
  id: string
  channel: string
  status: string
  sent_at: string
  responded_at: string | null
  case: {
    id: string
    case_number: string
    urgency: string
    issue_categories: string[]
    patient_zip: string
    status: string
    created_at: string
  }
}

interface ProviderProfile {
  id: string
  practice_name: string
  dentist_first: string
  dentist_last: string
  phone: string
  email: string
  address_street: string
  address_city: string
  address_state: string
  address_zip: string
  service_radius_miles: number
  emergency_services: string[]
  availability_notes: string | null
  accepts_new_patients: boolean
  available: boolean
  available_updated_at: string | null
  outreach_logs: OutreachLog[]
}

const ISSUE_LABEL: Record<string, string> = {
  tooth_pain: 'Tooth pain',
  swelling_infection: 'Swelling',
  broken_tooth: 'Broken tooth',
  bleeding: 'Bleeding',
  other: 'Other',
}

const URGENCY_BADGE: Record<string, string> = {
  urgent: 'bg-red-100 text-red-700',
  same_day: 'bg-amber-100 text-amber-700',
  next_day: 'bg-slate-100 text-slate-600',
}

const OUTREACH_BADGE: Record<string, string> = {
  sent: 'bg-blue-100 text-blue-700',
  delivered: 'bg-violet-100 text-violet-700',
  accepted: 'bg-teal-100 text-teal-700',
  declined: 'bg-red-100 text-red-700',
  expired: 'bg-orange-100 text-orange-700',
  filled: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
}

const SERVICE_LABEL: Record<string, string> = {
  tooth_pain: 'Tooth pain',
  swelling_infection: 'Swelling / infection',
  broken_tooth: 'Broken tooth',
  bleeding: 'Bleeding',
  extraction: 'Extraction',
  root_canal: 'Root canal',
  other_emergency: 'Other emergency',
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function ProviderHome() {
  const uid = useId()
  const [profile, setProfile] = useState<ProviderProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Availability toggle state
  const [available, setAvailable] = useState(false)
  const [note, setNote] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/provider/me')
        if (!res.ok) throw new Error('Failed to load profile')
        const data: ProviderProfile = await res.json()
        if (cancelled) return
        setProfile(data)
        setAvailable(data.available)
        setNote(data.availability_notes ?? '')
        setSavedAt(data.available_updated_at)
      } catch {
        if (!cancelled) setError('Could not load your profile')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  async function handleToggle(next: boolean) {
    if (isSaving) return
    setIsSaving(true)
    setSaveError(null)
    setSaveSuccess(null)

    try {
      const res = await fetch('/api/provider/availability', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ available: next, note: note.trim() || undefined }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Update failed')
      setAvailable(data.available)
      setSavedAt(data.updated_at)
      setSaveSuccess(next ? 'You are now available for emergency cases.' : 'You are now unavailable.')
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setIsSaving(false)
    }
  }

  if (loading) {
    return <div className="py-20 text-center text-sm text-slate-400">Loading…</div>
  }

  if (error || !profile) {
    return (
      <div className="py-20 text-center">
        <p className="text-sm text-red-600">{error ?? 'Profile not found'}</p>
      </div>
    )
  }

  const formattedSavedAt = savedAt
    ? new Date(savedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : null

  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6">

      {/* Availability card */}
      <div className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-xl p-4 sm:p-6 shadow-sm">
        <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Your Availability</h2>

        {/* Current status pill */}
        <div className="my-4 flex items-center gap-3">
          <div
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold shadow-sm ${available ? 'bg-gradient-to-r from-teal-100 to-emerald-100 text-teal-800' : 'bg-slate-100 text-slate-600'}`}
            aria-live="polite"
          >
            <span className={`h-2 w-2 rounded-full ${available ? 'bg-teal-500' : 'bg-slate-400'}`} aria-hidden="true" />
            {available ? 'Available' : 'Unavailable'}
          </div>
          {formattedSavedAt && (
            <span className="text-xs text-gray-600">Updated {formattedSavedAt}</span>
          )}
        </div>

        {saveSuccess && (
          <div role="status" className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-700">
            {saveSuccess}
          </div>
        )}
        {saveError && (
          <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {saveError}
          </div>
        )}

        {/* Note */}
        <div className="mb-4">
          <label htmlFor={`${uid}-note`} className="block text-sm font-medium text-slate-700 mb-1">
            Note <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id={`${uid}-note`}
            rows={2}
            maxLength={200}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Extractions only today, back at 2 PM…"
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          <p className="mt-1 text-right text-xs text-slate-400">{note.length}/200</p>
        </div>

        {/* Toggle buttons */}
        <div className="grid grid-cols-2 gap-3" role="group" aria-label="Availability toggle">
          <button
            type="button"
            disabled={isSaving || available}
            onClick={() => handleToggle(true)}
            aria-pressed={available}
            className={`rounded-xl px-4 py-3 text-sm font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
              available
                ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white ring-2 ring-teal-500 ring-offset-2'
                : 'bg-teal-50/80 text-teal-700 hover:bg-teal-100 border border-teal-200'
            } disabled:cursor-not-allowed`}
          >
            {isSaving && !available ? 'Saving…' : '✓ Available'}
          </button>
          <button
            type="button"
            disabled={isSaving || !available}
            onClick={() => handleToggle(false)}
            aria-pressed={!available}
            className={`rounded-xl px-4 py-3 text-sm font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600 ${
              !available
                ? 'bg-gradient-to-r from-slate-600 to-slate-700 text-white ring-2 ring-slate-600 ring-offset-2'
                : 'bg-white/70 backdrop-blur-sm border border-slate-200 text-slate-600'
            } disabled:cursor-not-allowed`}
          >
            {isSaving && available ? 'Saving…' : '✗ Unavailable'}
          </button>
        </div>
      </div>

      {/* Outreach / case activity */}
      <div className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-xl p-4 sm:p-6 shadow-sm">
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-wide text-gray-500">
          Recent Case Activity
        </h2>

        {profile.outreach_logs.length === 0 ? (
          <p className="text-sm text-slate-400 py-4 text-center">No case activity yet</p>
        ) : (
          <div className="space-y-3">
            {profile.outreach_logs.map((log) => (
              <div key={log.id} className="flex items-start justify-between bg-white/60 backdrop-blur-sm border border-white/40 rounded-lg px-4 py-3 gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-semibold text-slate-700">{log.case.case_number}</span>
                    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${URGENCY_BADGE[log.case.urgency] ?? 'bg-slate-100 text-slate-500'}`}>
                      {log.case.urgency.replace('_', '-')}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs sm:text-sm text-gray-600">
                    {log.case.issue_categories.map((i) => ISSUE_LABEL[i] ?? i).join(', ')} · ZIP {log.case.patient_zip}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Sent {new Date(log.sent_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                    {log.responded_at && ` · Responded ${new Date(log.responded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
                  </p>
                </div>
                <span className={`shrink-0 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${OUTREACH_BADGE[log.status] ?? 'bg-slate-100 text-slate-500'}`}>
                  {log.status.charAt(0).toUpperCase() + log.status.slice(1)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Practice info */}
      <div className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-xl p-4 sm:p-6 shadow-sm">
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-wide text-gray-500">Practice Info</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          <InfoField label="Practice" value={profile.practice_name} />
          <InfoField label="Dentist" value={`Dr. ${profile.dentist_first} ${profile.dentist_last}`} />
          <InfoField label="Phone" value={profile.phone} />
          <InfoField label="Email" value={profile.email} />
          <InfoField label="Address" value={`${profile.address_street}, ${profile.address_city}, ${profile.address_state} ${profile.address_zip}`} className="sm:col-span-2" />
          <InfoField label="Service Radius" value={`${profile.service_radius_miles} miles`} />
          <InfoField label="Accepts New Patients" value={profile.accepts_new_patients ? 'Yes' : 'No'} />
        </dl>
        <div className="mt-4">
          <dt className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-1.5">Emergency Services</dt>
          <div className="flex flex-wrap gap-1.5">
            {profile.emergency_services.map((s) => (
              <span key={s} className="rounded-full bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 px-2.5 py-0.5 text-xs text-teal-700">
                {SERVICE_LABEL[s] ?? s}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function InfoField({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-slate-800 break-words">{value}</dd>
    </div>
  )
}
