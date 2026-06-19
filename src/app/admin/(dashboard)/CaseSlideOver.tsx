'use client'

import { useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import type { CaseAdminDetail, CaseNoteEntry } from '@/types'
import { useLabels } from '@/lib/labelsContext'

// ── Badge maps ─────────────────────────────────────────────────────────────────

const URGENCY_BADGE: Record<string, string> = {
  urgent:   'bg-red-500 text-white border border-red-400',
  same_day: 'bg-amber-400 text-amber-900 border border-amber-300',
  next_day: 'bg-slate-200 text-slate-700 border border-slate-300',
}
const URGENCY_LABEL: Record<string, string> = {
  urgent: 'Urgent', same_day: 'Same-day', next_day: 'Next-day',
}
const RISK_BADGE: Record<string, string> = {
  critical: 'bg-red-600 text-white border border-red-500',
  high:     'bg-orange-500 text-white border border-orange-400',
  medium:   'bg-amber-400 text-amber-900 border border-amber-300',
  low:      'bg-slate-200 text-slate-600 border border-slate-300',
}
const STATUS_BADGE: Record<string, string> = {
  new_unassigned:          'bg-blue-500 text-white border border-blue-400',
  matched_outreach_pending:'bg-violet-500 text-white border border-violet-400',
  outreach_expired:        'bg-orange-500 text-white border border-orange-400',
  no_match:                'bg-red-500 text-white border border-red-400',
  no_acceptance:           'bg-red-500 text-white border border-red-400',
  accepted:                'bg-teal-500 text-white border border-teal-400',
  provider_accepted:       'bg-teal-500 text-white border border-teal-400',
  handed_off:              'bg-green-500 text-white border border-green-400',
  closed:                  'bg-slate-300 text-slate-700 border border-slate-400',
  duplicate:               'bg-slate-300 text-slate-700 border border-slate-400',
}
const STATUS_LABEL: Record<string, string> = {
  new_unassigned: 'New', matched_outreach_pending: 'Outreach', outreach_expired: 'Expired',
  no_match: 'No Match', no_acceptance: 'No Acceptance', accepted: 'Accepted',
  provider_accepted: 'Provider Accepted', handed_off: 'Handed Off',
  contacted: 'Contacted', appointment_scheduled: 'Appointment Scheduled',
  closed: 'Closed', duplicate: 'Duplicate',
}
// Opaque variants for use on the teal gradient header
const URGENCY_HEADER: Record<string, string> = {
  urgent:   'bg-red-500 text-white border border-red-400',
  same_day: 'bg-amber-400 text-amber-900 border border-amber-300',
  next_day: 'bg-white/90 text-gray-700 border border-white/60',
}
const RISK_HEADER: Record<string, string> = {
  critical: 'bg-red-600 text-white border border-red-500',
  high:     'bg-orange-500 text-white border border-orange-400',
  medium:   'bg-amber-400 text-amber-900 border border-amber-300',
  low:      'bg-white/90 text-gray-700 border border-white/60',
}

const OUTREACH_BADGE: Record<string, string> = {
  sent:      'bg-blue-500 text-white border border-blue-400',
  delivered: 'bg-violet-500 text-white border border-violet-400',
  accepted:  'bg-teal-500 text-white border border-teal-400',
  declined:  'bg-red-500 text-white border border-red-400',
  expired:   'bg-orange-500 text-white border border-orange-400',
  filled:    'bg-green-500 text-white border border-green-400',
  failed:    'bg-slate-300 text-slate-700 border border-slate-400',
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })
}

function fmtShort(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function Pill({ cls, children }: { cls: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${cls}`}>
      {children}
    </span>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase tracking-widest text-gray-400">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-800 break-words">{value}</dd>
    </div>
  )
}

function SectionHeader({ icon, title, count }: { icon: React.ReactNode; title: string; count?: number }) {
  return (
    <div className="flex items-center gap-2.5 mb-3">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-500">
        {icon}
      </div>
      <h3 className="text-xs font-bold uppercase tracking-widest text-gray-500">
        {title}{count !== undefined ? ` (${count})` : ''}
      </h3>
    </div>
  )
}

// ── Component ──────────────────────────────────────────────────────────────────

interface Props {
  caseId: string
  onClose: () => void
  showOpsActions?: boolean
  isProviderView?: boolean
  providerLogId?: string
  onRespond?: () => void
}

const CAN_RETRIGGER = new Set(['no_match', 'outreach_expired', 'new_unassigned', 'no_acceptance'])
const CAN_OUTREACH  = new Set(['no_match', 'outreach_expired', 'matched_outreach_pending', 'new_unassigned', 'no_acceptance'])
const CAN_ASSIGN    = new Set(['new_unassigned', 'matched_outreach_pending', 'outreach_expired', 'no_match', 'no_acceptance'])

export default function CaseSlideOver({ caseId, onClose, showOpsActions = false, isProviderView = false, providerLogId, onRespond }: Props) {
  const { issueLabels } = useLabels()
  const { data: session } = useSession()
  const [data, setData]         = useState<CaseAdminDetail | null>(null)
  const [loading, setLoading]   = useState(true)
  const [error, setError]       = useState<string | null>(null)

  // provider respond
  const [responding, setResponding]   = useState<'accept' | 'decline' | null>(null)
  const [respondError, setRespondError] = useState<string | null>(null)

  // ops actions
  const [actionBusy, setActionBusy]   = useState<string | null>(null) // action key being submitted
  const [actionError, setActionError] = useState<string | null>(null)

  // provider match filters
  const [matchAvailOnly, setMatchAvailOnly] = useState(false)
  const [matchMaxDist, setMatchMaxDist]     = useState<number | null>(null)

  // notes
  const [notes, setNotes]         = useState<CaseNoteEntry[]>([])
  const [noteBody, setNoteBody]   = useState('')
  const [noteFollowUp, setNoteFollowUp] = useState(false)
  const [noteOpen, setNoteOpen]   = useState(false)
  const [noteSubmitting, setNoteSubmitting] = useState(false)
  const [noteError, setNoteError] = useState<string | null>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  // edit / delete
  const [editingNoteId, setEditingNoteId]   = useState<string | null>(null)
  const [editNoteBody, setEditNoteBody]     = useState('')
  const [editSubmitting, setEditSubmitting] = useState(false)
  const [editError, setEditError]           = useState<string | null>(null)

  let loadRef: { cancelled: boolean } = { cancelled: false }

  async function load() {
    loadRef = { cancelled: false }
    setLoading(true)
    setError(null)
    try {
      const r = await fetch(`/api/cases/${caseId}`)
      if (!r.ok) throw new Error('Failed to load')
      const d = (await r.json()) as CaseAdminDetail
      if (!loadRef.cancelled) {
        setData(d)
        setNotes(d.notes ?? [])
      }
    } catch {
      if (!loadRef.cancelled) setError('Could not load case details')
    } finally {
      if (!loadRef.cancelled) setLoading(false)
    }
  }

  useEffect(() => {
    load()
    return () => { loadRef.cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId])

  useEffect(() => {
    if (noteOpen) noteRef.current?.focus()
  }, [noteOpen])

  useEffect(() => {
    function handleKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

  async function handleFollowup() {
    setActionBusy('followup')
    setActionError(null)
    try {
      const res = isProviderView
        ? await fetch(`/api/provider/cases/${caseId}/followup`, { method: 'POST' })
        : await fetch(`/api/dashboard/cases/${caseId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'followup' }),
          })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setActionError((body as { error?: string }).error ?? 'Failed to send follow-up')
        return
      }
      await load()
    } catch {
      setActionError('Network error — please try again')
    } finally {
      setActionBusy(null)
    }
  }

  async function handleOpsAction(action: 'close' | 'duplicate' | 'reopen') {
    setActionBusy(action)
    setActionError(null)
    try {
      const res = await fetch(`/api/dashboard/cases/${caseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setActionError((body as { error?: string }).error ?? 'Action failed')
        return
      }
      await load()
    } catch {
      setActionError('Network error — please try again')
    } finally {
      setActionBusy(null)
    }
  }

  async function handleAssignProvider(providerId: string) {
    setActionBusy(`assign-${providerId}`)
    setActionError(null)
    try {
      const res = await fetch(`/api/dashboard/cases/${caseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'assign', provider_id: providerId }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setActionError((body as { error?: string }).error ?? 'Assign failed')
        return
      }
      await load()
    } catch {
      setActionError('Network error — please try again')
    } finally {
      setActionBusy(null)
    }
  }

  async function handleSendOutreach(providerId: string) {
    setActionBusy(`outreach-${providerId}`)
    setActionError(null)
    try {
      const res = await fetch(`/api/dashboard/cases/${caseId}/outreach`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider_ids: [providerId] }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setActionError((body as { error?: string }).error ?? 'Outreach failed')
        return
      }
      await load()
    } catch {
      setActionError('Network error — please try again')
    } finally {
      setActionBusy(null)
    }
  }

  async function handleRetriggerMatch() {
    setActionBusy('match')
    setActionError(null)
    try {
      const res = await fetch(`/api/dashboard/cases/${caseId}/match`, { method: 'POST' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setActionError((body as { error?: string }).error ?? 'Re-trigger failed')
        return
      }
      await load()
    } catch {
      setActionError('Network error — please try again')
    } finally {
      setActionBusy(null)
    }
  }

  async function handleAddNote() {
    if (!noteBody.trim()) return
    setNoteSubmitting(true)
    setNoteError(null)
    try {
      const notesEndpoint = isProviderView
        ? `/api/provider/cases/${caseId}/notes`
        : `/api/dashboard/cases/${caseId}/notes`
      const res = await fetch(notesEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: noteBody.trim(), followUp: noteFollowUp }),
      })
      if (!res.ok) {
        const b = await res.json().catch(() => ({}))
        setNoteError((b as { error?: string }).error ?? 'Failed to save note')
        return
      }
      const newNote = (await res.json()) as CaseNoteEntry
      setNotes((prev) => [...prev, newNote])
      setNoteBody('')
      setNoteFollowUp(false)
      setNoteOpen(false)
    } catch {
      setNoteError('Network error — please try again')
    } finally {
      setNoteSubmitting(false)
    }
  }

  async function handleEditNote(noteId: string) {
    if (!editNoteBody.trim()) return
    setEditSubmitting(true)
    setEditError(null)
    try {
      const endpoint = isProviderView
        ? `/api/provider/cases/${caseId}/notes/${noteId}`
        : `/api/dashboard/cases/${caseId}/notes/${noteId}`
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: editNoteBody.trim() }),
      })
      if (!res.ok) {
        setEditError('Failed to save.')
        return
      }
      const updated = (await res.json()) as CaseNoteEntry
      setNotes((prev) => prev.map((n) => n.id === noteId ? { ...n, body: updated.body } : n))
      setEditingNoteId(null)
    } catch {
      setEditError('Network error.')
    } finally {
      setEditSubmitting(false)
    }
  }

  async function handleDeleteNote(noteId: string) {
    if (!confirm('Delete this note?')) return
    try {
      await fetch(`/api/dashboard/cases/${caseId}/notes/${noteId}`, { method: 'DELETE' })
      setNotes((prev) => prev.filter((n) => n.id !== noteId))
    } catch { /* non-fatal */ }
  }

  async function handleRespond(action: 'accept' | 'decline') {
    setResponding(action)
    setRespondError(null)
    try {
      const res = await fetch(`/api/provider/cases/${caseId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setRespondError((body as { error?: string }).error ?? 'Failed to respond')
        return
      }
      onRespond?.()
      onClose()
    } catch {
      setRespondError('Network error — please try again')
    } finally {
      setResponding(null)
    }
  }

  const canRespond    = !!providerLogId && data?.status === 'matched_outreach_pending'
  const canRetrigger  = showOpsActions && !!data && CAN_RETRIGGER.has(data.status)
  const canOutreach   = showOpsActions && !!data && CAN_OUTREACH.has(data.status)
  const canAssign     = showOpsActions && !!data && CAN_ASSIGN.has(data.status)
  const isTerminal    = data?.status === 'closed' || data?.status === 'duplicate' || data?.status === 'handed_off'

  const patientInitials = data
    ? `${data.patient_first[0] ?? ''}${data.patient_last[0] ?? ''}`.toUpperCase()
    : ''

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Case details">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />

      {/* Panel */}
      <div className="relative flex w-full max-w-lg flex-col shadow-2xl overflow-hidden" style={{ background: '#f8fafc' }}>

        {/* ── Gradient header ──────────────────────────────────────────────── */}
        <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-5 pt-5 pb-10 shrink-0">
          <div className="absolute -top-6 -right-6 h-32 w-32 rounded-full bg-white/10 blur-xl" aria-hidden="true" />

          <div className="flex items-start justify-between gap-3 relative">
            <div>
              {data ? (
                <>
                  <p className="text-slate-300 text-[10px] font-bold uppercase tracking-widest mb-1">Case Details</p>
                  <p className="font-mono text-xl font-bold text-white">{data.case_number}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Pill cls="bg-white/90 border border-white/60 text-gray-700">
                      {STATUS_LABEL[data.status] ?? data.status}
                    </Pill>
                    <Pill cls={URGENCY_HEADER[data.urgency] ?? 'bg-white/90 border border-white/60 text-gray-700'}>
                      {URGENCY_LABEL[data.urgency] ?? data.urgency}
                    </Pill>
                    <Pill cls={RISK_HEADER[data.risk_level] ?? 'bg-white/90 border border-white/60 text-gray-700'}>
                      {data.risk_level.charAt(0).toUpperCase() + data.risk_level.slice(1)} risk
                    </Pill>
                  </div>
                </>
              ) : (
                <p className="text-white font-semibold text-sm">Case details</p>
              )}
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/20 text-white hover:bg-white/30 transition"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* ── Body ─────────────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto -mt-6">

          {loading && (
            <div className="flex h-40 items-center justify-center">
              <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-emerald-600 rounded-xl flex items-center justify-center shadow-md">
                <svg className="h-5 w-5 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
            </div>
          )}

          {error && (
            <div className="m-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
          )}

          {data && (
            <div className="space-y-3 px-4 pt-4 pb-6">

              {/* ── Patient card ──────────────────────────────────────────── */}
              <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden mt-3">
                <div className="px-4 pt-8 pb-3 border-b border-gray-50">
                  <SectionHeader
                    title="Patient"
                    icon={
                      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
                      </svg>
                    }
                  />
                  {/* Avatar + name */}
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 text-sm font-bold text-white shadow-sm">
                      {patientInitials}
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900">{data.patient_first} {data.patient_last}</p>
                      <p className="text-xs text-gray-500">Submitted {fmtShort(data.created_at)}</p>
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Field label="Phone" value={data.patient_phone} />
                    <Field label="ZIP" value={data.patient_zip} />
                    <Field label="Email" value={data.patient_email} />
                    <Field label="Insurance" value={data.insurance_text ?? '—'} />
                  </dl>
                </div>

                {/* Issue sub-section */}
                <div className="px-4 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-2">Issue</p>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {data.issue_categories.map((i) => (
                      <span key={i} className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-xs font-medium text-teal-700">
                        {issueLabels[i] ?? i}
                      </span>
                    ))}
                  </div>
                  {data.issue_other_text && (
                    <p className="text-sm text-gray-600 italic">{data.issue_other_text}</p>
                  )}
                  {data.photo_url && (
                    <div className="mt-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={data.photo_url} alt="Patient photo" className="max-h-48 w-full rounded-xl border border-gray-100 shadow-sm object-contain bg-gray-50" />
                    </div>
                  )}
                </div>
              </div>

              {/* ── Accepted provider ────────────────────────────────────── */}
              {data.accepted_provider && (
                <div className="rounded-2xl bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 shadow-sm overflow-hidden">
                  <div className="px-4 pt-4 pb-4">
                    <SectionHeader
                      title="Accepted Provider"
                      icon={
                        <svg className="h-3.5 w-3.5 text-teal-600" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                        </svg>
                      }
                    />
                    <div className="flex items-center gap-3 mb-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-sm">
                        <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 3.75h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z" />
                        </svg>
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">{data.accepted_provider.practice_name}</p>
                        <p className="text-xs text-gray-600">Dr. {data.accepted_provider.dentist_first} {data.accepted_provider.dentist_last}</p>
                      </div>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                      <Field label="Location" value={`${data.accepted_provider.address_city}, ${data.accepted_provider.address_state}`} />
                      <Field label="Phone" value={data.accepted_provider.phone} />
                      <Field label="Email" value={data.accepted_provider.email} />
                    </dl>
                    {data.appointment_at && (
                      <div className="mt-3 rounded-xl bg-violet-50 border border-violet-200 px-3 py-2 flex items-center gap-2">
                        <svg className="h-4 w-4 shrink-0 text-violet-500" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5" />
                        </svg>
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wide text-violet-500">Appointment</p>
                          <p className="text-xs font-semibold text-violet-800">
                            {new Date(data.appointment_at).toLocaleString('en-US', {
                              weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
                              hour: 'numeric', minute: '2-digit',
                            })}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── Ops notes ────────────────────────────────────────────── */}
              {data.ops_notes && (
                <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 py-4">
                  <SectionHeader
                    title="Ops Notes"
                    icon={
                      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125" />
                      </svg>
                    }
                  />
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{data.ops_notes}</p>
                </div>
              )}

              {/* ── Provider matches — hidden from provider view ──────────── */}
              {!isProviderView && data.matches.length > 0 && (() => {
                const filtered = data.matches.filter((m) => {
                  if (matchAvailOnly && !m.provider.available) return false
                  if (matchMaxDist !== null && m.distance_miles > matchMaxDist) return false
                  return true
                })
                const DIST_OPTIONS: { label: string; value: number | null }[] = [
                  { label: 'All', value: null },
                  { label: '≤5 mi', value: 5 },
                  { label: '≤10 mi', value: 10 },
                  { label: '≤20 mi', value: 20 },
                ]
                return (
                  <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
                    <div className="px-4 pt-4 pb-2">
                      <SectionHeader
                        title="Provider Matches"
                        count={data.matches.length}
                        icon={
                          <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                          </svg>
                        }
                      />
                      {/* Filter bar */}
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Available-only toggle */}
                        <button
                          onClick={() => setMatchAvailOnly((v) => !v)}
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border transition ${
                            matchAvailOnly
                              ? 'bg-teal-500 text-white border-teal-400'
                              : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${matchAvailOnly ? 'bg-white' : 'bg-teal-400'}`} />
                          Available only
                        </button>
                        {/* Distance filter pills */}
                        <div className="flex items-center gap-1">
                          {DIST_OPTIONS.map((opt) => (
                            <button
                              key={opt.label}
                              onClick={() => setMatchMaxDist(opt.value)}
                              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition ${
                                matchMaxDist === opt.value
                                  ? 'bg-violet-500 text-white border-violet-400'
                                  : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="divide-y divide-gray-50">
                      {filtered.length === 0 ? (
                        <p className="px-4 py-4 text-xs text-gray-400 italic">No matches with current filters.</p>
                      ) : (
                        filtered.map((m) => (
                          <div key={m.id} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-600">
                              {m.rank}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-800 truncate">{m.provider.practice_name}</p>
                              <p className="text-xs text-gray-500">
                                Dr. {m.provider.dentist_first} {m.provider.dentist_last}
                                {' · '}{m.provider.address_city}, {m.provider.address_state}
                                {' · '}<span className="font-medium text-teal-600">{m.distance_miles.toFixed(1)} mi</span>
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Pill cls={m.provider.available ? 'bg-teal-500 text-white border border-teal-400' : 'bg-slate-300 text-slate-700 border border-slate-400'}>
                                {m.provider.available ? 'Available' : 'Away'}
                              </Pill>
                              {canOutreach && (
                                <button
                                  onClick={() => handleSendOutreach(m.provider.id)}
                                  disabled={!!actionBusy}
                                  className="rounded-lg border border-violet-200 bg-violet-50 px-2 py-1 text-[10px] font-semibold text-violet-700 hover:bg-violet-100 transition disabled:opacity-40"
                                >
                                  {actionBusy === `outreach-${m.provider.id}` ? '…' : 'Outreach'}
                                </button>
                              )}
                              {canAssign && (
                                <button
                                  onClick={() => handleAssignProvider(m.provider.id)}
                                  disabled={!!actionBusy}
                                  className="rounded-lg border border-teal-200 bg-teal-50 px-2 py-1 text-[10px] font-semibold text-teal-700 hover:bg-teal-100 transition disabled:opacity-40"
                                >
                                  {actionBusy === `assign-${m.provider.id}` ? '…' : 'Assign'}
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )
              })()}

              {/* ── Outreach log ──────────────────────────────────────────── */}
              {data.outreach_logs.length > 0 && (
                <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
                  <div className="px-4 pt-4 pb-2">
                    <SectionHeader
                      title="Outreach Log"
                      count={data.outreach_logs.length}
                      icon={
                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 9.75a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375m-13.5 3.01c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 01.778-.332 48.294 48.294 0 005.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
                        </svg>
                      }
                    />
                  </div>
                  <div className="divide-y divide-gray-50">
                    {data.outreach_logs.map((l) => (
                      <div key={l.id} className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-medium text-gray-800">{l.provider.practice_name}</p>
                            <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                              {l.channel}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Sent {fmtDate(l.sent_at)}
                            {l.responded_at && <> · Responded {fmtShort(l.responded_at)}</>}
                          </p>
                        </div>
                        <Pill cls={OUTREACH_BADGE[l.status] ?? 'bg-slate-100 text-slate-500 border border-slate-200'}>
                          {l.status.charAt(0).toUpperCase() + l.status.slice(1)}
                        </Pill>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ── Status history ────────────────────────────────────────── */}
              {data.status_history.length > 0 && (
                <div className="rounded-2xl bg-white border border-gray-100 shadow-sm px-4 pt-4 pb-5">
                  <SectionHeader
                    title="Status History"
                    icon={
                      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    }
                  />
                  <ol className="relative ml-2.5 border-l-2 border-gray-100 space-y-4 pl-5">
                    {data.status_history.map((h, idx) => (
                      <li key={h.id} className="relative">
                        <span className={`absolute -left-[22px] flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white ${idx === 0 ? 'bg-gradient-to-br from-teal-500 to-emerald-600 shadow-sm' : 'bg-gray-200'}`} aria-hidden="true">
                          {idx === 0 && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </span>
                        <p className="text-sm font-semibold text-gray-800">
                          {h.from_status
                            ? `${STATUS_LABEL[h.from_status] ?? h.from_status} → ${STATUS_LABEL[h.to_status] ?? h.to_status}`
                            : STATUS_LABEL[h.to_status] ?? h.to_status}
                        </p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {fmtDate(h.created_at)} · <span className="font-medium">{h.changed_by}</span>
                        </p>
                        {h.note && <p className="mt-0.5 text-xs italic text-gray-600">{h.note}</p>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* ── Notes ───────────────────────────────────────────────────── */}
              {(showOpsActions || isProviderView) && (
                <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden">
                  <div className="px-4 pt-4 pb-2">
                    <SectionHeader
                      title="Notes"
                      count={notes.length}
                      icon={
                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                        </svg>
                      }
                    />
                  </div>
                  {notes.length > 0 && (
                    <div className="divide-y divide-gray-50">
                      {notes.map((n) => {
                        const canEdit = showOpsActions || (isProviderView && n.author_id === session?.user?.id)
                        const isEditing = editingNoteId === n.id
                        return (
                          <div key={n.id} className="px-4 py-3">
                            {isEditing ? (
                              <div className="space-y-2">
                                <textarea
                                  value={editNoteBody}
                                  onChange={(e) => setEditNoteBody(e.target.value)}
                                  rows={3}
                                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400 resize-none"
                                />
                                {editError && <p className="text-xs text-red-600">{editError}</p>}
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => handleEditNote(n.id)}
                                    disabled={editSubmitting || !editNoteBody.trim()}
                                    className="rounded-lg bg-gradient-to-r from-teal-500 to-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:from-teal-600 hover:to-emerald-700 transition disabled:opacity-40"
                                  >
                                    {editSubmitting ? 'Saving…' : 'Save'}
                                  </button>
                                  <button
                                    onClick={() => { setEditingNoteId(null); setEditError(null) }}
                                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-sm text-gray-800 whitespace-pre-wrap flex-1">{n.body}</p>
                                  <div className="flex items-center gap-1 shrink-0">
                                    {n.follow_up && (
                                      <span className="inline-flex items-center rounded-full bg-teal-50 border border-teal-100 px-2 py-0.5 text-[10px] font-semibold text-teal-700">
                                        Follow-up
                                      </span>
                                    )}
                                    {canEdit && (
                                      <button
                                        onClick={() => { setEditingNoteId(n.id); setEditNoteBody(n.body); setEditError(null) }}
                                        className="rounded p-1 text-gray-400 hover:text-teal-600 hover:bg-gray-100 transition"
                                        title="Edit note"
                                      >
                                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z" />
                                        </svg>
                                      </button>
                                    )}
                                    {showOpsActions && (
                                      <button
                                        onClick={() => handleDeleteNote(n.id)}
                                        className="rounded p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 transition"
                                        title="Delete note"
                                      >
                                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                                          <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                                        </svg>
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <p className="mt-1 text-[10px] text-gray-400">
                                  {n.author} · {fmtDate(n.created_at)}
                                </p>
                              </>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                  {(showOpsActions || isProviderView) && <div className="px-4 py-3 border-t border-gray-50">
                    {noteOpen ? (
                      <div className="space-y-2">
                        <textarea
                          ref={noteRef}
                          value={noteBody}
                          onChange={(e) => setNoteBody(e.target.value)}
                          rows={3}
                          placeholder="Add a note…"
                          className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 placeholder-gray-400 focus:border-teal-400 focus:outline-none focus:ring-1 focus:ring-teal-400 resize-none"
                        />
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={noteFollowUp}
                            onChange={(e) => setNoteFollowUp(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                          />
                          <span className="text-xs text-gray-600">Follow-up message for patient</span>
                        </label>
                        {noteError && <p className="text-xs text-red-600">{noteError}</p>}
                        <div className="flex gap-2">
                          <button
                            onClick={handleAddNote}
                            disabled={noteSubmitting || !noteBody.trim()}
                            className="rounded-lg bg-gradient-to-r from-teal-500 to-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:from-teal-600 hover:to-emerald-700 transition disabled:opacity-40"
                          >
                            {noteSubmitting ? 'Saving…' : 'Save note'}
                          </button>
                          <button
                            onClick={() => { setNoteOpen(false); setNoteBody(''); setNoteFollowUp(false); setNoteError(null) }}
                            className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => setNoteOpen(true)}
                        className="flex items-center gap-1.5 text-xs font-semibold text-teal-600 hover:text-teal-700 transition"
                      >
                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                        </svg>
                        Add note
                      </button>
                    )}
                  </div>}
                </div>
              )}

            </div>
          )}
        </div>

        {/* ── Reopen + Follow-up bar — closed cases only ───────────────────── */}
        {(showOpsActions || isProviderView) && data?.status === 'closed' && (() => {
          const FOLLOWUP_WINDOW_DAYS = 7
          const closedAt = data.closed_at ? new Date(data.closed_at) : null
          const daysSinceClosed = closedAt ? (Date.now() - closedAt.getTime()) / 86_400_000 : Infinity
          const daysLeft = Math.max(0, Math.ceil(FOLLOWUP_WINDOW_DAYS - daysSinceClosed))
          const withinWindow = daysLeft > 0
          const alreadySent = (data.follow_up_responses?.length ?? 0) > 0
          const firstSent = data.follow_up_responses?.[0]

          return (
            <div className="shrink-0 border-t border-gray-100 bg-white px-4 py-3 space-y-3">
              {actionError && (
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {actionError}
                </p>
              )}

              {/* Follow-up row */}
              <div className="rounded-xl border border-teal-100 bg-teal-50/60 px-3 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-teal-800">Patient Follow-up</p>
                    {alreadySent ? (
                      <p className="text-xs text-teal-600 mt-0.5">
                        Sent via {firstSent!.channel} on{' '}
                        {new Date(firstSent!.received_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        {firstSent!.received_care === true && ' · Patient received care ✓'}
                        {firstSent!.received_care === false && ' · Patient did not receive care'}
                        {firstSent!.received_care === null && ' · Awaiting reply'}
                      </p>
                    ) : withinWindow ? (
                      <p className="text-xs text-teal-600 mt-0.5">
                        Window closes in <span className="font-semibold">{daysLeft} day{daysLeft !== 1 ? 's' : ''}</span>
                      </p>
                    ) : (
                      <p className="text-xs text-red-500 mt-0.5">Follow-up window has expired</p>
                    )}
                  </div>
                  {!alreadySent && (
                    <button
                      onClick={handleFollowup}
                      disabled={!!actionBusy || !withinWindow}
                      className="shrink-0 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {actionBusy === 'followup' ? 'Sending…' : 'Send Follow-up'}
                    </button>
                  )}
                </div>
              </div>

              {/* Reopen row — ops only */}
              {showOpsActions && (
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleOpsAction('reopen')}
                    disabled={!!actionBusy}
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition disabled:opacity-40"
                  >
                    {actionBusy === 'reopen' ? 'Reopening…' : '↩ Reopen Case'}
                  </button>
                  <p className="text-xs text-gray-400">Moves case back to active status</p>
                </div>
              )}
            </div>
          )
        })()}

        {/* ── Ops action bar ────────────────────────────────────────────────── */}
        {showOpsActions && data && !isTerminal && (
          <div className="shrink-0 border-t border-gray-100 bg-white px-4 py-3">
            {actionError && (
              <p role="alert" className="mb-2.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {actionError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {canRetrigger && (
                <button
                  onClick={handleRetriggerMatch}
                  disabled={!!actionBusy}
                  className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-100 transition disabled:opacity-40"
                >
                  {actionBusy === 'match' ? 'Queuing…' : '↺ Re-trigger Match'}
                </button>
              )}
              <button
                onClick={() => handleOpsAction('close')}
                disabled={!!actionBusy}
                className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition disabled:opacity-40"
              >
                {actionBusy === 'close' ? 'Closing…' : 'Close Case'}
              </button>
              <button
                onClick={() => handleOpsAction('duplicate')}
                disabled={!!actionBusy}
                className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 hover:bg-orange-100 transition disabled:opacity-40"
              >
                {actionBusy === 'duplicate' ? 'Marking…' : 'Mark Duplicate'}
              </button>
            </div>
          </div>
        )}

        {/* ── Provider action bar ───────────────────────────────────────────── */}
        {canRespond && (
          <div className="shrink-0 border-t border-gray-100 bg-white px-4 py-4">
            {respondError && (
              <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {respondError}
              </p>
            )}
            <div className="flex gap-2.5">
              <button
                onClick={() => handleRespond('accept')}
                disabled={responding !== null}
                className="flex-1 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                {responding === 'accept' ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Accepting…
                  </span>
                ) : '✓ Accept case'}
              </button>
              <button
                onClick={() => handleRespond('decline')}
                disabled={responding !== null}
                className="flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:border-slate-300 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-400"
              >
                {responding === 'decline' ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Declining…
                  </span>
                ) : '✕ Decline'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
