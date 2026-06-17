'use client'

import { useState, useEffect, useCallback } from 'react'
import CaseSlideOver from '@/app/dashboard/CaseSlideOver'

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

// ── Constants ──────────────────────────────────────────────────────────────────

const TABS = [
  { label: 'All', filter: null },
  { label: 'Accepted', filter: 'accepted' },
  { label: 'Pending', filter: 'sent' },
  { label: 'Declined', filter: 'declined' },
  { label: 'Expired', filter: 'expired' },
]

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
const OUTREACH_BADGE: Record<string, string> = {
  sent: 'bg-blue-100 text-blue-700',
  delivered: 'bg-violet-100 text-violet-700',
  accepted: 'bg-teal-100 text-teal-700',
  declined: 'bg-red-100 text-red-700',
  expired: 'bg-orange-100 text-orange-700',
  filled: 'bg-green-100 text-green-700',
  failed: 'bg-slate-100 text-slate-500',
}
const ISSUE_LABEL: Record<string, string> = {
  tooth_pain: 'Tooth pain',
  swelling_infection: 'Swelling',
  broken_tooth: 'Broken tooth',
  bleeding: 'Bleeding',
  other: 'Other',
}

function fmtElapsed(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m ago` : `${h}h ago`
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  })
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function ProviderCasesPage() {
  const [logs, setLogs] = useState<OutreachLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState(0)
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [respondingId, setRespondingId] = useState<string | null>(null)
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  const activeLog = activeCaseId ? logs.find((l) => l.case.id === activeCaseId) ?? null : null

  async function handleRespond(log: OutreachLog, action: 'accept' | 'decline') {
    setRespondingId(log.id)
    try {
      await fetch(`/api/provider/cases/${log.case.id}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      refresh()
    } finally {
      setRespondingId(null)
    }
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch('/api/provider/me')
        if (!res.ok) throw new Error('Failed to load')
        const data = await res.json()
        if (!cancelled) setLogs(data.outreach_logs)
      } catch {
        if (!cancelled) setError('Could not load cases')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    const timer = setInterval(load, 15_000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [tick])

  const filter = TABS[activeTab]?.filter ?? null
  const filtered = filter ? logs.filter((l) => l.status === filter) : logs

  function switchTab(idx: number) {
    setActiveTab(idx)
  }

  return (
    <div className="flex flex-col h-full min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-white/50 bg-white/70 backdrop-blur-sm px-4 py-4 shrink-0 md:px-6">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-gray-900">My Cases</h1>
          <p className="text-xs sm:text-sm text-gray-600">Cases you have been matched to or notified about</p>
        </div>
        <p className="text-sm text-gray-500">
          {loading ? '' : `${logs.length} total`}
        </p>
      </header>

      {/* Case list panel */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 lg:p-6">
        <div className="bg-white/80 backdrop-blur-sm border border-white/50 rounded-2xl shadow-xl overflow-hidden animate-fade-in">

          {/* Tabs */}
          <div
            className="flex overflow-x-auto border-b border-white/50 bg-white/60 backdrop-blur-sm scrollbar-none"
            role="tablist"
            aria-label="Outreach status filters"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {TABS.map(({ label }, idx) => (
              <button
                key={idx}
                role="tab"
                aria-selected={activeTab === idx}
                onClick={() => switchTab(idx)}
                className={`shrink-0 px-4 py-3.5 text-sm font-medium transition-colors border-b-2 active:scale-100 ${
                  activeTab === idx
                    ? 'border-teal-600 text-teal-700 bg-white/80'
                    : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
                }`}
                style={{ minHeight: '48px' }}
              >
                {label}
                {idx === 0 && logs.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-500">
                    {logs.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Error */}
          {error && (
            <div className="flex items-center justify-between px-4 py-3 bg-red-50 border-b border-red-200">
              <p className="text-sm text-red-700">{error}</p>
              <button onClick={refresh} className="text-sm font-medium text-red-700 underline">Retry</button>
            </div>
          )}

          {/* ── Mobile cards ───────────────────────────────────────────────── */}
          <div className="divide-y divide-white/50 md:hidden">
            {loading && filtered.length === 0 ? (
              <div className="py-12 text-center"><LoadingSpinner /></div>
            ) : filtered.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">No cases in this category</div>
            ) : (
              filtered.map((log) => (
                <div key={log.id} className="border-b border-white/50 last:border-0">
                  <button
                    onClick={() => setActiveCaseId(log.case.id)}
                    className="w-full flex flex-col gap-2 px-4 py-4 text-left bg-white/60 backdrop-blur-sm hover:bg-white/80 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-slate-700">{log.case.case_number}</span>
                        <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${URGENCY_BADGE[log.case.urgency] ?? 'bg-slate-100 text-slate-500'}`}>
                          {URGENCY_LABEL[log.case.urgency] ?? log.case.urgency}
                        </span>
                      </div>
                      <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm shrink-0 ${OUTREACH_BADGE[log.status] ?? 'bg-slate-100 text-slate-500'}`}>
                        {log.status.charAt(0).toUpperCase() + log.status.slice(1)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">
                      {log.case.issue_categories.map((i) => ISSUE_LABEL[i] ?? i).join(', ')}
                    </p>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>ZIP {log.case.patient_zip} · via {log.channel.toUpperCase()}</span>
                      <span>{fmtElapsed(log.sent_at)}</span>
                    </div>
                  </button>
                  {/* Inline Accept/Decline — only for pending outreach */}
                  {log.status === 'sent' && (
                    <div className="flex gap-2 px-4 pb-3">
                      <button
                        onClick={() => handleRespond(log, 'accept')}
                        disabled={respondingId === log.id}
                        className="flex-1 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50"
                      >
                        {respondingId === log.id ? '…' : 'Accept'}
                      </button>
                      <button
                        onClick={() => handleRespond(log, 'decline')}
                        disabled={respondingId === log.id}
                        className="flex-1 rounded-xl bg-white/70 backdrop-blur-sm border border-slate-200 py-2 text-xs font-semibold text-slate-600 hover:bg-white/90 transition-all duration-200 disabled:opacity-50"
                      >
                        {respondingId === log.id ? '…' : 'Decline'}
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* ── Desktop table ──────────────────────────────────────────────── */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm" aria-label="My cases">
              <thead>
                <tr className="border-b border-white/50 bg-white/60 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Case #</th>
                  <th className="px-4 py-3">Issue</th>
                  <th className="px-4 py-3">Urgency</th>
                  <th className="px-4 py-3">ZIP</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Notified</th>
                  <th className="px-4 py-3">Outreach</th>
                  <th className="px-4 py-3 sr-only">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/50">
                {loading && filtered.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400"><LoadingSpinner /></td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-400">No cases in this category</td></tr>
                ) : (
                  filtered.map((log) => (
                    <tr key={log.id} className="hover:bg-white/60 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-700">{log.case.case_number}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {log.case.issue_categories.map((i) => ISSUE_LABEL[i] ?? i).join(', ')}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${URGENCY_BADGE[log.case.urgency] ?? 'bg-slate-100 text-slate-500'}`}>
                          {URGENCY_LABEL[log.case.urgency] ?? log.case.urgency}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{log.case.patient_zip}</td>
                      <td className="px-4 py-3 text-slate-500 uppercase text-xs">{log.channel}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-500">{fmtDate(log.sent_at)}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${OUTREACH_BADGE[log.status] ?? 'bg-slate-100 text-slate-500'}`}>
                          {log.status.charAt(0).toUpperCase() + log.status.slice(1)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {log.status === 'sent' && (
                            <>
                              <button
                                onClick={() => handleRespond(log, 'accept')}
                                disabled={respondingId === log.id}
                                className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-2.5 py-1 text-xs font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50"
                              >
                                {respondingId === log.id ? '…' : 'Accept'}
                              </button>
                              <button
                                onClick={() => handleRespond(log, 'decline')}
                                disabled={respondingId === log.id}
                                className="rounded-xl bg-white/70 backdrop-blur-sm border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-white/90 transition-all duration-200 disabled:opacity-50"
                              >
                                Decline
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => setActiveCaseId(log.case.id)}
                            className="text-xs font-medium text-teal-600 hover:text-teal-800 hover:underline transition"
                          >
                            View →
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Case slide-over */}
      {activeCaseId && (
        <CaseSlideOver
          caseId={activeCaseId}
          onClose={() => setActiveCaseId(null)}
          providerLogId={activeLog?.status === 'sent' ? activeLog.id : undefined}
          onRespond={() => { setActiveCaseId(null); refresh() }}
        />
      )}
    </div>
  )
}

function LoadingSpinner() {
  return (
    <svg className="mx-auto h-6 w-6 animate-spin text-teal-600" fill="none" viewBox="0 0 24 24" aria-label="Loading">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}
