'use client'

import { useEffect, useState } from 'react'

// ── Types ──────────────────────────────────────────────────────────────────────

interface CaseDetail {
  id: string
  case_number: string
  status: string
  urgency: string
  risk_level: string
  issue_categories: string[]
  issue_other_text: string | null
  patient_first: string
  patient_last: string
  patient_phone: string
  patient_email: string
  patient_zip: string
  insurance_text: string | null
  photo_url: string | null
  ops_notes: string | null
  created_at: string
  updated_at: string
  handed_off_at: string | null
  closed_at: string | null
  accepted_provider: {
    id: string
    practice_name: string
    dentist_first: string
    dentist_last: string
    phone: string
    email: string
    address_city: string
    address_state: string
  } | null
  status_history: {
    id: string
    from_status: string | null
    to_status: string
    changed_by: string
    note: string | null
    created_at: string
  }[]
  matches: {
    id: string
    rank: number
    score: number
    distance_miles: number
    matched_services: string[]
    provider: {
      id: string
      practice_name: string
      dentist_first: string
      dentist_last: string
      address_city: string
      address_state: string
      available: boolean
    }
  }[]
  outreach_logs: {
    id: string
    channel: string
    status: string
    sent_at: string
    responded_at: string | null
    provider: {
      id: string
      practice_name: string
      dentist_first: string
      dentist_last: string
    }
  }[]
}

// ── Badge maps ─────────────────────────────────────────────────────────────────

const URGENCY_BADGE: Record<string, string> = {
  urgent:   'bg-red-100 text-red-700 border border-red-200',
  same_day: 'bg-amber-100 text-amber-700 border border-amber-200',
  next_day: 'bg-slate-100 text-slate-600 border border-slate-200',
}
const URGENCY_LABEL: Record<string, string> = {
  urgent: 'Urgent', same_day: 'Same-day', next_day: 'Next-day',
}
const RISK_BADGE: Record<string, string> = {
  critical: 'bg-red-600 text-white border border-red-700',
  high:     'bg-orange-100 text-orange-700 border border-orange-200',
  medium:   'bg-amber-100 text-amber-700 border border-amber-200',
  low:      'bg-slate-100 text-slate-600 border border-slate-200',
}
const STATUS_BADGE: Record<string, string> = {
  new_unassigned:          'bg-blue-100 text-blue-700 border border-blue-200',
  matched_outreach_pending:'bg-violet-100 text-violet-700 border border-violet-200',
  outreach_expired:        'bg-orange-100 text-orange-700 border border-orange-200',
  no_match:                'bg-red-100 text-red-700 border border-red-200',
  no_acceptance:           'bg-red-100 text-red-700 border border-red-200',
  accepted:                'bg-teal-100 text-teal-700 border border-teal-200',
  provider_accepted:       'bg-teal-100 text-teal-700 border border-teal-200',
  handed_off:              'bg-green-100 text-green-700 border border-green-200',
  closed:                  'bg-slate-100 text-slate-500 border border-slate-200',
  duplicate:               'bg-slate-100 text-slate-500 border border-slate-200',
}
const STATUS_LABEL: Record<string, string> = {
  new_unassigned: 'New', matched_outreach_pending: 'Outreach', outreach_expired: 'Expired',
  no_match: 'No Match', no_acceptance: 'No Acceptance', accepted: 'Accepted',
  provider_accepted: 'Accepted', handed_off: 'Handed Off', closed: 'Closed', duplicate: 'Duplicate',
}
const ISSUE_LABEL: Record<string, string> = {
  tooth_pain: 'Tooth pain', swelling_infection: 'Swelling / Infection',
  broken_tooth: 'Broken tooth', bleeding: 'Bleeding', other: 'Other',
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
  sent:      'bg-blue-100 text-blue-700 border border-blue-200',
  delivered: 'bg-violet-100 text-violet-700 border border-violet-200',
  accepted:  'bg-teal-100 text-teal-700 border border-teal-200',
  declined:  'bg-red-100 text-red-700 border border-red-200',
  expired:   'bg-orange-100 text-orange-700 border border-orange-200',
  filled:    'bg-green-100 text-green-700 border border-green-200',
  failed:    'bg-slate-100 text-slate-500 border border-slate-200',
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
  providerLogId?: string
  onRespond?: () => void
}

export default function CaseSlideOver({ caseId, onClose, providerLogId, onRespond }: Props) {
  const [data, setData] = useState<CaseDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [responding, setResponding] = useState<'accept' | 'decline' | null>(null)
  const [respondError, setRespondError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const r = await fetch(`/api/cases/${caseId}`)
        if (!r.ok) throw new Error('Failed to load')
        const d = (await r.json()) as CaseDetail
        if (!cancelled) setData(d)
      } catch {
        if (!cancelled) setError('Could not load case details')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [caseId])

  useEffect(() => {
    function handleKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [onClose])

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

  const canRespond = !!providerLogId && data?.status === 'matched_outreach_pending'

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
        <div className="relative overflow-hidden bg-gradient-to-r from-teal-600 via-teal-500 to-emerald-500 px-5 pt-5 pb-10 shrink-0">
          <div className="absolute -top-6 -right-6 h-32 w-32 rounded-full bg-white/10 blur-xl" aria-hidden="true" />

          <div className="flex items-start justify-between gap-3 relative">
            <div>
              {data ? (
                <>
                  <p className="text-teal-100 text-[10px] font-bold uppercase tracking-widest mb-1">Case Details</p>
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
                        {ISSUE_LABEL[i] ?? i}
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

              {/* ── Provider matches ──────────────────────────────────────── */}
              {data.matches.length > 0 && (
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
                  </div>
                  <div className="divide-y divide-gray-50">
                    {data.matches.map((m) => (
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
                        <Pill cls={m.provider.available ? 'bg-teal-100 text-teal-700 border border-teal-200' : 'bg-slate-100 text-slate-500 border border-slate-200'}>
                          {m.provider.available ? 'Available' : 'Away'}
                        </Pill>
                      </div>
                    ))}
                  </div>
                </div>
              )}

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

            </div>
          )}
        </div>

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
