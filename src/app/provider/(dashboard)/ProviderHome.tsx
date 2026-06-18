'use client'

import { useState, useEffect, useId } from 'react'
import type { ProviderOutreachLog as OutreachLog, ProviderProfile } from '@/types'

const ALL_SERVICES: { value: string; label: string }[] = [
  { value: 'tooth_pain',        label: 'Tooth pain' },
  { value: 'swelling_infection',label: 'Swelling / infection' },
  { value: 'broken_tooth',      label: 'Broken tooth' },
  { value: 'bleeding',          label: 'Bleeding' },
  { value: 'extraction',        label: 'Extraction' },
  { value: 'root_canal',        label: 'Root canal' },
  { value: 'other_emergency',   label: 'Other emergency' },
]

const ISSUE_LABEL: Record<string, string> = {
  tooth_pain: 'Tooth pain',
  swelling_infection: 'Swelling',
  broken_tooth: 'Broken tooth',
  bleeding: 'Bleeding',
  other: 'Other',
}

const URGENCY_COLOR: Record<string, { pill: string; dot: string }> = {
  urgent:   { pill: 'bg-red-500 text-white border border-red-400',         dot: 'bg-red-500' },
  same_day: { pill: 'bg-amber-400 text-amber-900 border border-amber-300', dot: 'bg-amber-400' },
  next_day: { pill: 'bg-slate-200 text-slate-700 border border-slate-300', dot: 'bg-slate-400' },
}

const OUTREACH_COLOR: Record<string, string> = {
  sent:      'bg-blue-500 text-white border border-blue-400',
  delivered: 'bg-violet-500 text-white border border-violet-400',
  accepted:  'bg-teal-500 text-white border border-teal-400',
  declined:  'bg-red-500 text-white border border-red-400',
  expired:   'bg-orange-500 text-white border border-orange-400',
  filled:    'bg-green-500 text-white border border-green-400',
  failed:    'bg-slate-300 text-slate-700 border border-slate-400',
}

const SERVICE_LABEL: Record<string, string> = {
  tooth_pain:        'Tooth pain',
  swelling_infection:'Swelling / infection',
  broken_tooth:      'Broken tooth',
  bleeding:          'Bleeding',
  extraction:        'Extraction',
  root_canal:        'Root canal',
  other_emergency:   'Other emergency',
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function ProviderHome() {
  const uid = useId()
  const [profile, setProfile] = useState<ProviderProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [available, setAvailable] = useState(false)
  const [note, setNote] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)

  const [isEditing, setIsEditing] = useState(false)
  const [editForm, setEditForm] = useState<Partial<ProviderProfile>>({})
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  const [credSection, setCredSection] = useState<'none' | 'password' | 'email'>('none')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [credSaving, setCredSaving] = useState(false)
  const [credError, setCredError] = useState<string | null>(null)
  const [credSuccess, setCredSuccess] = useState<string | null>(null)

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

  function openEdit() {
    if (!profile) return
    setEditForm({
      practice_name: profile.practice_name,
      dentist_first: profile.dentist_first,
      dentist_last: profile.dentist_last,
      phone: profile.phone,
      email: profile.email,
      address_street: profile.address_street,
      address_city: profile.address_city,
      address_state: profile.address_state,
      address_zip: profile.address_zip,
      service_radius_miles: profile.service_radius_miles,
      emergency_services: profile.emergency_services,
      accepts_new_patients: profile.accepts_new_patients,
    })
    setEditError(null)
    setIsEditing(true)
  }

  async function handleEditSave() {
    setEditSaving(true)
    setEditError(null)
    try {
      const res = await fetch('/api/provider/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...editForm,
          service_radius_miles: editForm.service_radius_miles ? Number(editForm.service_radius_miles) : undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        const issue = data?.issues?.[0]?.message ?? data?.error ?? 'Save failed'
        throw new Error(issue)
      }
      // Re-fetch profile to reflect changes
      const refreshed = await fetch('/api/provider/me')
      if (refreshed.ok) {
        const updated: ProviderProfile = await refreshed.json()
        setProfile(updated)
      }
      setIsEditing(false)
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setEditSaving(false)
    }
  }

  function openCredSection(section: 'password' | 'email') {
    setCredSection(section)
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setNewEmail(profile?.email ?? '')
    setCredError(null)
    setCredSuccess(null)
  }

  async function handleCredSave() {
    setCredError(null)
    if (credSection === 'password') {
      if (newPassword !== confirmPassword) { setCredError('New passwords do not match'); return }
      if (newPassword.length < 8) { setCredError('New password must be at least 8 characters'); return }
    }
    setCredSaving(true)
    try {
      const body = credSection === 'password'
        ? { type: 'password', current_password: currentPassword, new_password: newPassword }
        : { type: 'email', current_password: currentPassword, new_email: newEmail }
      const res = await fetch('/api/provider/me/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.message ?? data?.issues?.[0]?.message ?? 'Update failed')
      setCredSuccess(credSection === 'password' ? 'Password updated successfully.' : `Login email changed to ${newEmail}.`)
      setCredSection('none')
    } catch (err) {
      setCredError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setCredSaving(false)
    }
  }

  // ── Loading ──────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center">
        <div className="w-14 h-14 bg-gradient-to-br from-teal-500 to-emerald-600 rounded-2xl flex items-center justify-center shadow-lg">
          <svg className="h-7 w-7 animate-spin text-white" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      </div>
    )
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center px-4">
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 p-8 shadow-xl text-center max-w-sm w-full">
          <div className="w-14 h-14 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="h-7 w-7 text-red-500" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
            </svg>
          </div>
          <p className="text-sm font-medium text-gray-700">{error ?? 'Profile not found'}</p>
        </div>
      </div>
    )
  }

  // ── Stats derived from outreach logs ─────────────────────────────────────────
  const pendingCount  = profile.outreach_logs.filter(l => l.status === 'sent' || l.status === 'delivered').length
  const acceptedCount = profile.outreach_logs.filter(l => l.status === 'accepted').length
  const declinedCount = profile.outreach_logs.filter(l => l.status === 'declined').length

  const formattedSavedAt = savedAt
    ? new Date(savedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : null

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* ── Hero header ───────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        {/* Decorative blobs */}
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="absolute bottom-0 left-1/3 h-32 w-32 rounded-full bg-white/10 blur-xl" aria-hidden="true" />

        <div className="relative">
          <p className="text-slate-300 text-xs font-semibold uppercase tracking-widest mb-1">Provider Dashboard</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">
            Dr. {profile.dentist_first} {profile.dentist_last}
          </h1>
          <p className="mt-1 text-slate-300 text-sm sm:text-base font-medium">{profile.practice_name}</p>

          {/* Inline status badge */}
          <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/20 backdrop-blur-sm border border-white/30 px-4 py-2">
            <span
              className={`h-2.5 w-2.5 rounded-full shadow-sm ${available ? 'bg-emerald-300 animate-pulse' : 'bg-white/40'}`}
              aria-hidden="true"
            />
            <span className="text-sm font-semibold text-white">
              {available ? 'Currently Available' : 'Unavailable'}
            </span>
            {formattedSavedAt && (
              <span className="text-xs text-slate-300 hidden sm:inline">· Updated {formattedSavedAt}</span>
            )}
          </div>
        </div>
      </div>

      {/* ── Lifted cards ─────────────────────────────────────────────────────── */}
      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-5">

        {/* ── Stat chips ───────────────────────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Pending',  value: pendingCount,  color: 'from-blue-500 to-indigo-500' },
            { label: 'Accepted', value: acceptedCount, color: 'from-teal-500 to-emerald-500' },
            { label: 'Declined', value: declinedCount, color: 'from-rose-500 to-red-500' },
          ].map(({ label, value, color }) => (
            <div key={label} className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl p-4 text-center">
              <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${color} shadow-md mx-auto mb-2`}>
                <span className="text-lg font-bold text-white">{value}</span>
              </div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
            </div>
          ))}
        </div>

        {/* ── Availability card ─────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-sm ${available ? 'bg-gradient-to-br from-teal-500 to-emerald-600' : 'bg-slate-200'}`}>
              <svg className={`h-4 w-4 ${available ? 'text-white' : 'text-slate-500'}`} fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Your Availability</h2>
              <p className="text-xs text-gray-500">Let patients know when you can accept cases</p>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {saveSuccess && (
              <div role="status" className="rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-4 py-3 text-sm font-medium text-teal-800">
                {saveSuccess}
              </div>
            )}
            {saveError && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {saveError}
              </div>
            )}

            {/* Big toggle */}
            <div
              role="group"
              aria-label="Availability toggle"
              className={`relative rounded-xl p-1 transition-all duration-300 ${available ? 'bg-gradient-to-r from-teal-500/10 to-emerald-500/10 border border-teal-200' : 'bg-slate-100/80 border border-slate-200'}`}
            >
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  disabled={isSaving || available}
                  onClick={() => handleToggle(true)}
                  aria-pressed={available}
                  className={`relative rounded-lg px-4 py-3.5 text-sm font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
                    available
                      ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-md'
                      : 'text-gray-500 hover:text-teal-700'
                  } disabled:cursor-not-allowed`}
                >
                  <span className="flex items-center justify-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${available ? 'bg-white animate-pulse' : 'bg-slate-400'}`} aria-hidden="true" />
                    {isSaving && !available ? 'Saving…' : 'Available'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isSaving || !available}
                  onClick={() => handleToggle(false)}
                  aria-pressed={!available}
                  className={`relative rounded-lg px-4 py-3.5 text-sm font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600 ${
                    !available
                      ? 'bg-gradient-to-r from-slate-600 to-slate-700 text-white shadow-md'
                      : 'text-gray-500 hover:text-slate-700'
                  } disabled:cursor-not-allowed`}
                >
                  <span className="flex items-center justify-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${!available ? 'bg-white/60' : 'bg-slate-400'}`} aria-hidden="true" />
                    {isSaving && available ? 'Saving…' : 'Unavailable'}
                  </span>
                </button>
              </div>
            </div>

            {/* Note textarea */}
            <div>
              <label htmlFor={`${uid}-note`} className="block text-sm font-medium text-gray-700 mb-1.5">
                Note <span className="font-normal text-gray-400">(optional)</span>
              </label>
              <textarea
                id={`${uid}-note`}
                rows={2}
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Extractions only today, back at 2 PM…"
                className="block w-full rounded-xl border border-slate-200 bg-white/70 backdrop-blur-sm px-3 py-2.5 text-sm text-gray-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none"
              />
              <p className="mt-1 text-right text-xs text-slate-400">{note.length}/200</p>
            </div>

            {formattedSavedAt && (
              <p className="text-xs text-gray-500 text-center">Last updated {formattedSavedAt}</p>
            )}
          </div>
        </div>

        {/* ── Case activity ─────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Recent Case Activity</h2>
              <p className="text-xs text-gray-500">{profile.outreach_logs.length} outreach record{profile.outreach_logs.length !== 1 ? 's' : ''}</p>
            </div>
          </div>

          {profile.outreach_logs.length === 0 ? (
            <div className="py-12 text-center">
              <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mx-auto mb-3">
                <svg className="h-6 w-6 text-slate-400" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                </svg>
              </div>
              <p className="text-sm text-gray-500">No case activity yet</p>
              <p className="text-xs text-gray-400 mt-1">Cases will appear here when you receive outreach</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100/80">
              {profile.outreach_logs.map((log) => {
                const urgency = URGENCY_COLOR[log.case.urgency] ?? URGENCY_COLOR.next_day
                return (
                  <div key={log.id} className="px-5 py-4 hover:bg-white/60 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {/* Case number + urgency */}
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="font-mono text-xs font-bold text-gray-800 bg-gray-100 rounded-md px-2 py-0.5">
                            {log.case.case_number}
                          </span>
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${urgency.pill}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${urgency.dot}`} aria-hidden="true" />
                            {log.case.urgency.replace('_', '-')}
                          </span>
                        </div>
                        {/* Issue + ZIP */}
                        <p className="text-sm text-gray-700 font-medium">
                          {log.case.issue_categories.map((i) => ISSUE_LABEL[i] ?? i).join(', ')}
                          <span className="font-normal text-gray-500"> · ZIP {log.case.patient_zip}</span>
                        </p>
                        {/* Timestamps */}
                        <p className="mt-0.5 text-xs text-gray-400">
                          Sent {new Date(log.sent_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                          {log.responded_at && (
                            <> · Responded {new Date(log.responded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</>
                          )}
                        </p>
                      </div>
                      {/* Status badge */}
                      <span className={`shrink-0 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${OUTREACH_COLOR[log.status] ?? 'bg-slate-100 text-slate-500 border border-slate-200'}`}>
                        {log.status.charAt(0).toUpperCase() + log.status.slice(1)}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* ── Practice info ─────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z" />
              </svg>
            </div>
            <div className="flex-1">
              <h2 className="text-sm font-semibold text-gray-900">Practice Info</h2>
              <p className="text-xs text-gray-500">{isEditing ? 'Edit your details' : 'Your registered details'}</p>
            </div>
            {!isEditing && (
              <button
                onClick={openEdit}
                className="rounded-lg border border-slate-200 bg-white/70 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:border-slate-300 transition-all duration-200"
              >
                Edit
              </button>
            )}
          </div>

          {isEditing ? (
            <div className="p-5 space-y-4">
              {editError && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <EditField label="Practice name" value={editForm.practice_name ?? ''} onChange={v => setEditForm(f => ({ ...f, practice_name: v }))} />
                <div className="grid grid-cols-2 gap-3">
                  <EditField label="First name" value={editForm.dentist_first ?? ''} onChange={v => setEditForm(f => ({ ...f, dentist_first: v }))} />
                  <EditField label="Last name" value={editForm.dentist_last ?? ''} onChange={v => setEditForm(f => ({ ...f, dentist_last: v }))} />
                </div>
                <EditField label="Phone (+1XXXXXXXXXX)" value={editForm.phone ?? ''} onChange={v => setEditForm(f => ({ ...f, phone: v }))} type="tel" />
                <EditField label="Email" value={editForm.email ?? ''} onChange={v => setEditForm(f => ({ ...f, email: v }))} type="email" />
                <EditField label="Street address" value={editForm.address_street ?? ''} onChange={v => setEditForm(f => ({ ...f, address_street: v }))} className="sm:col-span-2" />
                <EditField label="City" value={editForm.address_city ?? ''} onChange={v => setEditForm(f => ({ ...f, address_city: v }))} />
                <div className="grid grid-cols-2 gap-3">
                  <EditField label="State (2-letter)" value={editForm.address_state ?? ''} onChange={v => setEditForm(f => ({ ...f, address_state: v.toUpperCase().slice(0, 2) }))} maxLength={2} />
                  <EditField label="ZIP" value={editForm.address_zip ?? ''} onChange={v => setEditForm(f => ({ ...f, address_zip: v }))} maxLength={5} />
                </div>
                <EditField label="Service radius (miles)" value={String(editForm.service_radius_miles ?? '')} onChange={v => setEditForm(f => ({ ...f, service_radius_miles: parseInt(v) || undefined }))} type="number" />
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editForm.accepts_new_patients ?? false}
                      onChange={e => setEditForm(f => ({ ...f, accepts_new_patients: e.target.checked }))}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Accepting new patients</span>
                  </label>
                </div>
              </div>

              {/* Emergency services */}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Emergency services</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {ALL_SERVICES.map(({ value, label }) => {
                    const checked = (editForm.emergency_services ?? []).includes(value)
                    return (
                      <label key={value} className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={e => {
                            const current = editForm.emergency_services ?? []
                            setEditForm(f => ({
                              ...f,
                              emergency_services: e.target.checked
                                ? [...current, value]
                                : current.filter(s => s !== value),
                            }))
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                        />
                        <span className="text-sm text-gray-700">{label}</span>
                      </label>
                    )
                  })}
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={handleEditSave}
                  disabled={editSaving}
                  className="flex-1 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {editSaving ? 'Saving…' : 'Save changes'}
                </button>
                <button
                  onClick={() => setIsEditing(false)}
                  disabled={editSaving}
                  className="rounded-xl border border-slate-200 bg-white/80 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white transition-all duration-200 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="p-5">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
                <InfoField label="Practice" value={profile.practice_name} />
                <InfoField label="Dentist" value={`Dr. ${profile.dentist_first} ${profile.dentist_last}`} />
                <InfoField label="Phone" value={profile.phone} />
                <InfoField label="Email" value={profile.email} className="col-span-2 sm:col-span-1" />
                <InfoField label="Address" value={`${profile.address_street}, ${profile.address_city}, ${profile.address_state} ${profile.address_zip}`} className="col-span-2 sm:col-span-2" />
                <InfoField label="Service Radius" value={`${profile.service_radius_miles} miles`} />
                <InfoField label="New Patients" value={profile.accepts_new_patients ? 'Yes' : 'No'} />
              </dl>

              {profile.emergency_services.length > 0 && (
                <div className="mt-5 pt-4 border-t border-gray-100">
                  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">Emergency Services</p>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.emergency_services.map((s) => (
                      <span key={s} className="rounded-full bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 px-2.5 py-0.5 text-xs font-medium text-teal-700 shadow-sm">
                        {SERVICE_LABEL[s] ?? s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        {/* ── Login & Security ──────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-slate-600 to-slate-700 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Login &amp; Security</h2>
              <p className="text-xs text-gray-500">Change your login email or password</p>
            </div>
          </div>

          <div className="p-5 space-y-3">
            {credSuccess && (
              <div role="status" className="rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-4 py-3 text-sm font-medium text-teal-800">
                {credSuccess}
              </div>
            )}

            {credSection === 'none' && (
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => openCredSection('password')}
                  className="flex-1 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-left hover:bg-slate-50 hover:border-slate-300 transition-all duration-200"
                >
                  <p className="text-sm font-semibold text-gray-800">Change password</p>
                  <p className="text-xs text-gray-500 mt-0.5">Update your login password</p>
                </button>
                <button
                  onClick={() => openCredSection('email')}
                  className="flex-1 rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-left hover:bg-slate-50 hover:border-slate-300 transition-all duration-200"
                >
                  <p className="text-sm font-semibold text-gray-800">Change login email</p>
                  <p className="text-xs text-gray-500 mt-0.5">Currently: {profile.email}</p>
                </button>
              </div>
            )}

            {credSection !== 'none' && (
              <div className="space-y-4">
                <p className="text-sm font-semibold text-gray-800">
                  {credSection === 'password' ? 'Change password' : 'Change login email'}
                </p>

                {credError && (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {credError}
                  </div>
                )}

                <PasswordField label="Current password" value={currentPassword} onChange={setCurrentPassword} />

                {credSection === 'password' ? (
                  <>
                    <PasswordField label="New password (min 8 characters)" value={newPassword} onChange={setNewPassword} />
                    <PasswordField label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} />
                  </>
                ) : (
                  <EditField label="New login email" value={newEmail} onChange={setNewEmail} type="email" />
                )}

                <div className="flex gap-3 pt-1">
                  <button
                    onClick={handleCredSave}
                    disabled={credSaving}
                    className="flex-1 rounded-xl bg-gradient-to-r from-slate-600 to-slate-700 hover:from-slate-700 hover:to-slate-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {credSaving ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    onClick={() => setCredSection('none')}
                    disabled={credSaving}
                    className="rounded-xl border border-slate-200 bg-white/80 px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white transition-all duration-200 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  )
}

function InfoField({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-800 break-words">{value}</dd>
    </div>
  )
}

function PasswordField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [show, setShow] = useState(false)
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{label}</label>
      <div className="relative">
        <input
          type={show ? 'text' : 'password'}
          value={value}
          onChange={e => onChange(e.target.value)}
          autoComplete="current-password"
          className="block w-full rounded-xl border border-slate-200 bg-white/70 px-3 py-2 pr-10 text-sm text-gray-900 shadow-sm focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
        <button
          type="button"
          onClick={() => setShow(s => !s)}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
          tabIndex={-1}
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? (
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
            </svg>
          ) : (
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          )}
        </button>
      </div>
    </div>
  )
}

function EditField({
  label, value, onChange, type = 'text', maxLength, className,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  maxLength?: number
  className?: string
}) {
  return (
    <div className={className}>
      <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        maxLength={maxLength}
        className="block w-full rounded-xl border border-slate-200 bg-white/70 px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
      />
    </div>
  )
}
