'use client'

import { useState, useEffect, useCallback } from 'react'
import type { CaseStatus, Urgency, IssueCategory } from '@/types'
import CaseSlideOver from './CaseSlideOver'

// ── Types ──────────────────────────────────────────────────────────────────────

interface CaseRow {
  id: string
  case_number: string
  status: CaseStatus
  urgency: Urgency
  risk_level: string
  issue_categories: IssueCategory[]
  patient_first: string
  patient_zip: string
  elapsed_minutes: number
  created_at: string
}

interface CasesResponse {
  cases: CaseRow[]
  total: number
  page: number
  per_page: number
}

// ── Tab definitions (FR-6.1) ───────────────────────────────────────────────────

const TABS: { label: string; status: CaseStatus | null }[] = [
  { label: 'New / Unassigned', status: 'new_unassigned' },
  { label: 'Outreach Pending', status: 'matched_outreach_pending' },
  { label: 'Expired / No Accept', status: 'outreach_expired' },
  { label: 'Accepted', status: 'accepted' },
  { label: 'Handed Off', status: 'handed_off' },
  { label: 'Closed', status: 'closed' },
]

// ── Helpers ────────────────────────────────────────────────────────────────────

const URGENCY_BADGE: Record<Urgency, string> = {
  urgent: 'bg-red-100 text-red-700',
  same_day: 'bg-amber-100 text-amber-700',
  next_day: 'bg-slate-100 text-slate-600',
}

const URGENCY_LABEL: Record<Urgency, string> = {
  urgent: 'Urgent',
  same_day: 'Same-day',
  next_day: 'Next-day',
}

const ISSUE_LABEL: Record<IssueCategory, string> = {
  tooth_pain: 'Tooth pain',
  swelling_infection: 'Swelling',
  broken_tooth: 'Broken tooth',
  bleeding: 'Bleeding',
  other: 'Other',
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
  const [data, setData] = useState<CasesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null)

  const currentStatus = TABS[activeTab]?.status ?? null

  // Manual refresh trigger — incrementing forces the effect to re-run
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({ page: String(page), per_page: '25' })
        if (currentStatus) params.set('status', currentStatus)
        const res = await fetch(`/api/dashboard/cases?${params}`)
        if (!res.ok) throw new Error('Failed to load cases')
        const json: CasesResponse = await res.json()
        if (!cancelled) setData(json)
      } catch {
        if (!cancelled) setError('Could not load cases. Retrying…')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    // Poll every 10 s for live updates (WebSocket replaces this in Rank 11)
    const timer = setInterval(load, 10_000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [currentStatus, page, tick])

  // Reset to page 1 when switching tabs
  function switchTab(idx: number) {
    setActiveTab(idx)
    setPage(1)
    setData(null)
  }

  const cases = data?.cases ?? []
  const total = data?.total ?? 0
  const totalPages = Math.ceil(total / 25)

  return (
    <div className="bg-white/80 backdrop-blur-sm border border-white/50 rounded-xl shadow-xl overflow-hidden animate-fade-in">
      {/* Status tabs — horizontally scrollable */}
      <div
        className="flex overflow-x-auto border-b border-white/50 bg-white/60 backdrop-blur-sm scrollbar-none"
        role="tablist"
        aria-label="Case status filters"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {TABS.map(({ label }, idx) => (
          <button
            key={idx}
            role="tab"
            aria-selected={activeTab === idx}
            aria-controls={`tabpanel-${idx}`}
            onClick={() => switchTab(idx)}
            className={`shrink-0 px-4 py-3.5 text-sm font-medium transition-colors border-b-2 active:scale-100 ${
              activeTab === idx
                ? 'border-teal-600 text-teal-700 bg-white/80'
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
            }`}
            style={{ minHeight: '48px' }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab panel */}
      <div id={`tabpanel-${activeTab}`} role="tabpanel" aria-label={TABS[activeTab]?.label}>
        {error && (
          <div className="flex items-center justify-between px-4 py-3 bg-red-50/80 backdrop-blur-sm border-b border-red-200">
            <p className="text-sm text-red-700">{error}</p>
            <button onClick={refresh} className="text-sm font-medium text-red-700 underline">Retry</button>
          </div>
        )}

        {/* ── Mobile cards (hidden on md+) ───────────────────────────────── */}
        <div className="divide-y divide-slate-100 md:hidden">
          {loading && cases.length === 0 ? (
            <div className="py-12 text-center text-slate-400"><LoadingSpinner /></div>
          ) : cases.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">No cases in this queue</div>
          ) : (
            cases.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveCaseId(c.id)}
                className="w-full flex flex-col gap-2 px-4 py-4 text-left bg-white/60 active:bg-white/80 rounded-lg transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-slate-700">{c.case_number}</span>
                    <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${URGENCY_BADGE[c.urgency]}`}>
                      {URGENCY_LABEL[c.urgency]}
                    </span>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-800">{c.patient_first}</p>
                  <p className="text-xs tabular-nums text-slate-400">{formatElapsed(c.elapsed_minutes)}</p>
                </div>
                <p className="text-xs text-slate-500">
                  {c.issue_categories.map((i) => ISSUE_LABEL[i] ?? i).join(', ')} · ZIP {c.patient_zip}
                </p>
              </button>
            ))
          )}
        </div>

        {/* ── Desktop table (hidden on mobile) ──────────────────────────── */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm" aria-label="Cases">
            <thead>
              <tr className="border-b border-slate-200 bg-white/40 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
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
            <tbody className="divide-y divide-slate-100">
              {loading && cases.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400"><LoadingSpinner /></td></tr>
              ) : cases.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400">No cases in this queue</td></tr>
              ) : (
                cases.map((c) => (
                  <tr key={c.id} className="hover:bg-white/60 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">{c.case_number}</td>
                    <td className="px-4 py-3 text-slate-800">{c.patient_first}</td>
                    <td className="px-4 py-3 text-slate-600">{c.issue_categories.map((i) => ISSUE_LABEL[i] ?? i).join(', ')}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${URGENCY_BADGE[c.urgency]}`}>
                        {URGENCY_LABEL[c.urgency]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{c.patient_zip}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-500">{formatElapsed(c.elapsed_minutes)}</td>
                    <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setActiveCaseId(c.id)}
                        className="text-xs font-medium text-teal-600 hover:text-teal-800 underline-offset-2 hover:underline transition"
                      >
                        View →
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Case slide-over */}
        {activeCaseId && (
          <CaseSlideOver caseId={activeCaseId} onClose={() => setActiveCaseId(null)} />
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-white/50 px-4 py-3 text-sm text-slate-600">
            <p>Showing {(page - 1) * 25 + 1}–{Math.min(page * 25, total)} of {total}</p>
            <div className="flex gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-lg px-4 py-2 text-xs font-medium hover:bg-white/90 transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ minHeight: '40px' }}
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="bg-white/70 backdrop-blur-sm border border-white/50 rounded-lg px-4 py-2 text-xs font-medium hover:bg-white/90 transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ minHeight: '40px' }}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: CaseStatus }) {
  const styles: Record<CaseStatus, string> = {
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
  const labels: Record<CaseStatus, string> = {
    new_unassigned: 'New',
    matched_outreach_pending: 'Outreach sent',
    outreach_expired: 'Expired',
    no_match: 'No match',
    no_acceptance: 'No accept',
    accepted: 'Accepted',
    handed_off: 'Handed off',
    closed: 'Closed',
    duplicate: 'Duplicate',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${styles[status] ?? 'bg-slate-100 text-slate-500'}`}
    >
      {labels[status] ?? status}
    </span>
  )
}

function LoadingSpinner() {
  return (
    <svg
      className="mx-auto h-6 w-6 animate-spin text-teal-600"
      aria-label="Loading"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}
