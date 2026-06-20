'use client'

import { useState, useEffect, useCallback } from 'react'
import type { CaseStatus, Urgency, CaseListItem, CasesApiResponse } from '@/types'
import CaseSlideOver from './CaseSlideOver'
import { useRealtimeTick } from '@/components/dashboard/RealTimeProvider'
import { useLabels } from '@/lib/labelsContext'

// ── Constants ──────────────────────────────────────────────────────────────────

const TABS: { label: string; short: string; status: CaseStatus | null }[] = [
  { label: 'New / Unassigned',   short: 'New',      status: 'new_unassigned' },
  { label: 'Outreach Pending',   short: 'Outreach', status: 'matched_outreach_pending' },
  { label: 'Expired / No Accept',short: 'Expired',  status: 'outreach_expired' },
  { label: 'Accepted',           short: 'Accepted', status: 'provider_accepted' },
  { label: 'Handed Off',         short: 'Handed',   status: 'handed_off' },
  { label: 'Contacted',          short: 'Contacted',status: 'contacted' },
  { label: 'Appointment Scheduled',    short: 'Appt.',    status: 'appointment_scheduled' },
  { label: 'Closed',             short: 'Closed',   status: 'closed' },
]

const URGENCY_STYLE: Record<Urgency, { pill: string; bar: string; label: string }> = {
  urgent:   { pill: 'bg-red-500 text-white border border-red-400',         bar: 'bg-red-500',   label: 'Urgent' },
  same_day: { pill: 'bg-amber-400 text-amber-900 border border-amber-300', bar: 'bg-amber-400', label: 'Same-day' },
  next_day: { pill: 'bg-slate-200 text-slate-700 border border-slate-300', bar: 'bg-slate-400', label: 'Next-day' },
}

const STATUS_STYLE: Record<CaseStatus, { pill: string; label: string }> = {
  new_unassigned:           { pill: 'bg-blue-500 text-white border border-blue-400',         label: 'New' },
  matched_outreach_pending: { pill: 'bg-violet-500 text-white border border-violet-400',     label: 'Outreach' },
  outreach_expired:         { pill: 'bg-orange-500 text-white border border-orange-400',     label: 'Expired' },
  no_match:                 { pill: 'bg-red-500 text-white border border-red-400',           label: 'No match' },
  no_acceptance:            { pill: 'bg-red-500 text-white border border-red-400',           label: 'No accept' },
  provider_accepted:        { pill: 'bg-teal-500 text-white border border-teal-400',         label: 'Accepted' },
  handed_off:               { pill: 'bg-green-500 text-white border border-green-400',       label: 'Handed off' },
  contacted:                { pill: 'bg-blue-400 text-white border border-blue-300',          label: 'Contacted' },
  appointment_scheduled:    { pill: 'bg-violet-500 text-white border border-violet-400',     label: 'Appointment Scheduled' },
  closed:                   { pill: 'bg-slate-300 text-slate-700 border border-slate-400',   label: 'Closed' },
  duplicate:                { pill: 'bg-slate-300 text-slate-700 border border-slate-400',   label: 'Duplicate' },
  doctor_assigned:          { pill: 'bg-indigo-500 text-white border border-indigo-400',      label: 'Doctor Assigned' },
  appointment_confirmed:    { pill: 'bg-green-600 text-white border border-green-500',        label: 'Appt Confirmed' },
  patient_cancelled:        { pill: 'bg-rose-500 text-white border border-rose-400',          label: 'Cancelled' },
  patient_unreachable:      { pill: 'bg-orange-600 text-white border border-orange-500',      label: 'Unreachable' },
}

function formatElapsed(minutes: number): string {
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m ago` : `${h}h ago`
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function CaseQueue() {
  const [activeTab, setActiveTab] = useState(0)
  const [data, setData] = useState<CasesApiResponse | null>(null)
  const { issueLabels } = useLabels()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((t) => t + 1), [])
  const { caseEventTick } = useRealtimeTick()

  const currentStatus = TABS[activeTab]?.status ?? null

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({ page: String(page), per_page: '25' })
        if (currentStatus) params.set('status', currentStatus)
        const res = await fetch(`/api/dashboard/cases?${params}`, { cache: 'no-store' })
        if (!res.ok) throw new Error(`${res.status}`)
        const json: CasesApiResponse = await res.json()
        if (!cancelled) setData(json)
      } catch {
        if (!cancelled) {
          setData(null)
          setError('Could not load cases. Retrying…')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    const timer = setInterval(load, 10_000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [currentStatus, page, tick, caseEventTick])

  function switchTab(idx: number) {
    setActiveTab(idx)
    setPage(1)
    setData(null)
  }

  const cases = data?.cases ?? []
  const total = data?.total ?? 0
  const totalPages = Math.ceil(total / 25)

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* ── Hero header ───────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
        <div className="absolute bottom-0 left-1/3 h-28 w-28 rounded-full bg-teal-500/10 blur-xl" aria-hidden="true" />

        <div className="relative">
          <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Ops Dashboard</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Case Queue</h1>
          <p className="mt-1 text-slate-300 text-sm">Real-time emergency dental cases</p>

          <div className="mt-4 flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-400 animate-pulse" aria-hidden="true" />
              Live · real-time
            </span>
            {!loading && total > 0 && (
              <span className="inline-flex items-center rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-semibold text-white">
                {total} case{total !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Content ───────────────────────────────────────────────────────────── */}
      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-4">

        {/* ── Main card ─────────────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">

          {/* Tabs */}
          <div
            className="flex items-center gap-1.5 p-3 overflow-x-auto scrollbar-none border-b border-gray-100"
            role="tablist"
            aria-label="Case status filters"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {TABS.map(({ label, short }, idx) => {
              const isActive = activeTab === idx
              return (
                <button
                  key={idx}
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`tabpanel-${idx}`}
                  onClick={() => switchTab(idx)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 ${
                    isActive
                      ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-md'
                      : 'bg-white/70 text-gray-600 hover:bg-white hover:text-gray-900 border border-white/80'
                  }`}
                  style={{ minHeight: '36px' }}
                  title={label}
                >
                  <span className="hidden sm:inline">{label}</span>
                  <span className="sm:hidden">{short}</span>
                </button>
              )
            })}
          </div>

          {/* Error bar */}
          {error && (
            <div className="flex items-center justify-between px-5 py-3 bg-red-50/80 border-b border-red-200">
              <p className="text-sm text-red-700">{error}</p>
              <button onClick={refresh} className="text-sm font-medium text-red-700 underline">Retry</button>
            </div>
          )}

          {/* ── Loading ─────────────────────────────────────────────────────── */}
          {loading && cases.length === 0 && (
            <div className="py-16 flex flex-col items-center gap-3">
              <div className="w-12 h-12 bg-gradient-to-br from-teal-500 to-emerald-600 rounded-2xl flex items-center justify-center shadow-lg">
                <svg className="h-6 w-6 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
              <p className="text-sm text-gray-500">Loading cases…</p>
            </div>
          )}

          {/* ── Empty state ─────────────────────────────────────────────────── */}
          {!loading && cases.length === 0 && (
            <div className="py-16 flex flex-col items-center gap-3 text-center px-6">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center">
                <svg className="h-7 w-7 text-slate-400" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                </svg>
              </div>
              <p className="text-sm font-medium text-gray-700">No cases in this queue</p>
            </div>
          )}

          {/* ── Case rows ───────────────────────────────────────────────────── */}
          {cases.length > 0 && (
            <div
              id={`tabpanel-${activeTab}`}
              role="tabpanel"
              aria-label={TABS[activeTab]?.label}
            >
              {/* Mobile cards */}
              <div className="divide-y divide-gray-100/80 md:hidden">
                {cases.map((c) => {
                  const urg = URGENCY_STYLE[c.urgency]
                  const st = STATUS_STYLE[c.status]
                  return (
                    <div key={c.id} className="flex hover:bg-white/60 transition-colors">
                      <div className={`w-1 shrink-0 ${urg.bar} opacity-80`} aria-hidden="true" />
                      <button
                        onClick={() => setActiveCaseId(c.id)}
                        className="flex-1 flex flex-col gap-1.5 px-4 py-4 text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-gray-800 bg-gray-100 rounded-md px-2 py-0.5">{c.case_number}</span>
                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${urg.pill}`}>{urg.label}</span>
                          </div>
                          <span className={`shrink-0 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${st.pill}`}>{st.label}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-gray-800">{c.patient_first}</p>
                          {c.duplicate_flagged && (
                            <span className="inline-flex items-center rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                              DUP {c.duplicate_score}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-xs text-gray-500">
                          <span>{c.issue_categories.map((i) => issueLabels[i] ?? i).join(', ')} · ZIP {c.patient_zip}</span>
                          <span className="tabular-nums">{formatElapsed(c.elapsed_minutes)}</span>
                        </div>
                      </button>
                    </div>
                  )
                })}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm" aria-label="Cases">
                  <thead>
                    <tr className="border-b border-gray-100 bg-white/40 text-left text-xs font-bold uppercase tracking-widest text-gray-400">
                      <th className="w-1 px-0" aria-hidden="true" />
                      <th className="px-4 py-3">Case #</th>
                      <th className="px-4 py-3">Patient</th>
                      <th className="px-4 py-3">Issue</th>
                      <th className="px-4 py-3">Urgency</th>
                      <th className="px-4 py-3">ZIP</th>
                      <th className="px-4 py-3">Elapsed</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 sr-only">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100/80">
                    {cases.map((c) => {
                      const urg = URGENCY_STYLE[c.urgency]
                      const st = STATUS_STYLE[c.status]
                      return (
                        <tr key={c.id} className="hover:bg-white/60 transition-colors group">
                          <td className={`w-1 p-0 ${urg.bar} opacity-70`} aria-hidden="true" />
                          <td className="px-4 py-3">
                            <span className="font-mono text-xs font-bold text-gray-800 bg-gray-100 rounded-md px-2 py-0.5">{c.case_number}</span>
                          </td>
                          <td className="px-4 py-3 font-medium text-gray-800">{c.patient_first}</td>
                          <td className="px-4 py-3 text-gray-600">{c.issue_categories.map((i) => issueLabels[i] ?? i).join(', ')}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${urg.pill}`}>{urg.label}</span>
                          </td>
                          <td className="px-4 py-3 text-gray-600">{c.patient_zip}</td>
                          <td className="px-4 py-3 tabular-nums text-gray-500">{formatElapsed(c.elapsed_minutes)}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${st.pill}`}>{st.label}</span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              onClick={() => setActiveCaseId(c.id)}
                              className="text-xs font-semibold text-teal-600 hover:text-teal-800 transition-colors opacity-0 group-hover:opacity-100"
                            >
                              View →
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-gray-100 px-5 py-3">
                  <p className="text-xs text-gray-500">
                    {(page - 1) * 25 + 1}–{Math.min(page * 25, total)} of {total} cases
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page === 1}
                      className="rounded-xl bg-white/80 border border-white/50 px-4 py-2 text-xs font-medium text-gray-600 hover:bg-white transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
                      style={{ minHeight: '36px' }}
                    >
                      ← Prev
                    </button>
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page === totalPages}
                      className="rounded-xl bg-white/80 border border-white/50 px-4 py-2 text-xs font-medium text-gray-600 hover:bg-white transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
                      style={{ minHeight: '36px' }}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Case slide-over */}
      {activeCaseId && (
        <CaseSlideOver caseId={activeCaseId} onClose={() => setActiveCaseId(null)} showOpsActions />
      )}
    </div>
  )
}
