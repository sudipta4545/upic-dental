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
  urgent: 'bg-red-100 text-red-700',
  same_day: 'bg-amber-100 text-amber-700',
  next_day: 'bg-slate-100 text-slate-600',
}
const URGENCY_LABEL: Record<string, string> = {
  urgent: 'Urgent',
  same_day: 'Same-day',
  next_day: 'Next-day',
}
const RISK_BADGE: Record<string, string> = {
  critical: 'bg-red-600 text-white',
  high: 'bg-orange-100 text-orange-700',
  medium: 'bg-amber-100 text-amber-700',
  low: 'bg-slate-100 text-slate-600',
}
const STATUS_BADGE: Record<string, string> = {
  new_unassigned: 'bg-blue-100 text-blue-700',
  matched_outreach_pending: 'bg-violet-100 text-violet-700',
  outreach_expired: 'bg-orange-100 text-orange-700',
  no_match: 'bg-red-100 text-red-700',
  no_acceptance: 'bg-red-100 text-red-700',
  accepted: 'bg-teal-100 text-teal-700',
  handed_off: 'bg-green-100 text-green-700',
  closed: 'bg-slate-100 text-slate-500',
  duplicate: 'bg-slate-100 text-slate-500',
}
const STATUS_LABEL: Record<string, string> = {
  new_unassigned: 'New / Unassigned',
  matched_outreach_pending: 'Outreach Pending',
  outreach_expired: 'Expired',
  no_match: 'No Match',
  no_acceptance: 'No Acceptance',
  accepted: 'Accepted',
  handed_off: 'Handed Off',
  closed: 'Closed',
  duplicate: 'Duplicate',
}
const ISSUE_LABEL: Record<string, string> = {
  tooth_pain: 'Tooth pain',
  swelling_infection: 'Swelling / Infection',
  broken_tooth: 'Broken tooth',
  bleeding: 'Bleeding',
  other: 'Other',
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

// ── Helpers ────────────────────────────────────────────────────────────────────

function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function Badge({ map, k, label }: { map: Record<string, string>; k: string; label: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${map[k] ?? 'bg-slate-100 text-slate-500'}`}>
      {label}
    </span>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-800 break-words">{value}</dd>
    </div>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-400">{children}</h3>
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
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Case details">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />

      {/* Panel */}
      <div className="relative flex w-full max-w-lg flex-col bg-white/95 backdrop-blur-md shadow-2xl animate-slide-in-right">
        {/* Header */}
        <div className="flex shrink-0 items-center gap-3 border-b border-gray-100 bg-white/80 backdrop-blur-sm px-5 py-4">
          {data ? (
            <>
              <span className="font-mono text-sm font-bold text-gray-800">{data.case_number}</span>
              <Badge map={STATUS_BADGE} k={data.status} label={STATUS_LABEL[data.status] ?? data.status} />
              <Badge map={URGENCY_BADGE} k={data.urgency} label={URGENCY_LABEL[data.urgency] ?? data.urgency} />
              <Badge map={RISK_BADGE} k={data.risk_level} label={`${data.risk_level.charAt(0).toUpperCase()}${data.risk_level.slice(1)} risk`} />
            </>
          ) : (
            <span className="text-sm font-semibold text-gray-600">Case details</span>
          )}
          <button
            onClick={onClose}
            aria-label="Close"
            className="ml-auto rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {loading && (
            <div className="flex h-40 items-center justify-center">
              <svg className="h-6 w-6 animate-spin text-teal-600" fill="none" viewBox="0 0 24 24" aria-label="Loading">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            </div>
          )}

          {error && (
            <div className="m-5 rounded-xl border border-red-200 bg-red-50/80 backdrop-blur-sm px-4 py-3 text-sm text-red-700">{error}</div>
          )}

          {data && (
            <div className="divide-y divide-gray-100">
              {/* Patient */}
              <section className="px-5 py-4">
                <SectionTitle>Patient</SectionTitle>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <Field label="Name" value={`${data.patient_first} ${data.patient_last}`} />
                  <Field label="Phone" value={data.patient_phone} />
                  <Field label="Email" value={data.patient_email} />
                  <Field label="ZIP" value={data.patient_zip} />
                  <Field label="Insurance" value={data.insurance_text ?? '—'} />
                  <Field label="Submitted" value={fmtDate(data.created_at)} />
                </dl>
              </section>

              {/* Issue */}
              <section className="px-5 py-4">
                <SectionTitle>Issue</SectionTitle>
                <dl className="space-y-3">
                  <Field
                    label="Categories"
                    value={data.issue_categories.map((i) => ISSUE_LABEL[i] ?? i).join(', ') || '—'}
                  />
                  {data.issue_other_text && <Field label="Description" value={data.issue_other_text} />}
                </dl>
                {data.photo_url && (
                  <div className="mt-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={data.photo_url} alt="Patient photo" className="max-h-48 rounded-xl border border-white/50 shadow-sm object-contain" />
                  </div>
                )}
              </section>

              {/* Accepted provider */}
              {data.accepted_provider && (
                <section className="px-5 py-4">
                  <SectionTitle>Accepted Provider</SectionTitle>
                  <div className="rounded-xl bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 p-4">
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                      <Field label="Practice" value={data.accepted_provider.practice_name} />
                      <Field label="Dentist" value={`Dr. ${data.accepted_provider.dentist_first} ${data.accepted_provider.dentist_last}`} />
                      <Field label="Location" value={`${data.accepted_provider.address_city}, ${data.accepted_provider.address_state}`} />
                      <Field label="Phone" value={data.accepted_provider.phone} />
                      <Field label="Email" value={data.accepted_provider.email} />
                    </dl>
                  </div>
                </section>
              )}

              {/* Ops notes */}
              {data.ops_notes && (
                <section className="px-5 py-4">
                  <SectionTitle>Ops Notes</SectionTitle>
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{data.ops_notes}</p>
                </section>
              )}

              {/* Provider matches */}
              {data.matches.length > 0 && (
                <section className="px-5 py-4">
                  <SectionTitle>Provider Matches ({data.matches.length})</SectionTitle>
                  <div className="space-y-2">
                    {data.matches.map((m) => (
                      <div key={m.id} className="flex items-center justify-between rounded-lg bg-white/70 backdrop-blur-sm border border-white/50 px-3 py-2.5">
                        <div>
                          <p className="text-sm font-medium text-gray-800">
                            #{m.rank} · {m.provider.practice_name}
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Dr. {m.provider.dentist_first} {m.provider.dentist_last} · {m.provider.address_city}, {m.provider.address_state} · {m.distance_miles.toFixed(1)} mi
                          </p>
                        </div>
                        <span className={`ml-2 shrink-0 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${m.provider.available ? 'bg-teal-100 text-teal-700' : 'bg-slate-100 text-slate-500'}`}>
                          {m.provider.available ? 'Available' : 'Unavailable'}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Outreach log */}
              {data.outreach_logs.length > 0 && (
                <section className="px-5 py-4">
                  <SectionTitle>Outreach Log ({data.outreach_logs.length})</SectionTitle>
                  <div className="space-y-2">
                    {data.outreach_logs.map((l) => (
                      <div key={l.id} className="flex items-center justify-between rounded-lg bg-white/70 backdrop-blur-sm border border-white/50 px-3 py-2.5">
                        <div>
                          <p className="text-sm font-medium text-gray-800">
                            {l.provider.practice_name}
                            <span className="ml-1.5 text-xs font-normal text-gray-400">via {l.channel.toUpperCase()}</span>
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5">
                            Sent {fmtDate(l.sent_at)}
                            {l.responded_at && ` · Responded ${fmtDate(l.responded_at)}`}
                          </p>
                        </div>
                        <span className={`ml-2 shrink-0 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${OUTREACH_BADGE[l.status] ?? 'bg-slate-100 text-slate-500'}`}>
                          {l.status.charAt(0).toUpperCase() + l.status.slice(1)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Status history */}
              {data.status_history.length > 0 && (
                <section className="px-5 py-4">
                  <SectionTitle>Status History</SectionTitle>
                  <ol className="relative ml-2 border-l border-gray-200 space-y-4">
                    {data.status_history.map((h) => (
                      <li key={h.id} className="ml-5">
                        <span className="absolute -left-2 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-emerald-500 ring-4 ring-white shadow-sm">
                          <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                        </span>
                        <p className="text-sm font-medium text-gray-800">
                          {h.from_status
                            ? `${STATUS_LABEL[h.from_status] ?? h.from_status} → ${STATUS_LABEL[h.to_status] ?? h.to_status}`
                            : STATUS_LABEL[h.to_status] ?? h.to_status}
                        </p>
                        <p className="text-xs text-gray-500">
                          {fmtDate(h.created_at)} · by {h.changed_by}
                        </p>
                        {h.note && <p className="mt-0.5 text-xs italic text-gray-600">{h.note}</p>}
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </div>
          )}
        </div>

        {/* Provider action bar */}
        {canRespond && (
          <div className="shrink-0 border-t border-gray-100 bg-white/95 backdrop-blur-md px-5 py-4">
            {respondError && (
              <p role="alert" className="mb-3 rounded-xl border border-red-200 bg-red-50/80 backdrop-blur-sm px-3 py-2 text-sm text-red-700">
                {respondError}
              </p>
            )}
            <div className="flex gap-3">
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
                className="flex-1 rounded-xl bg-white/70 backdrop-blur-sm border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-white/90 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-400"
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
