'use client'

import { useState, useEffect } from 'react'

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
  outreach_logs: OutreachLog[]
}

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

const CASE_STATUS_BADGE: Record<string, string> = {
  new_unassigned: 'bg-blue-100 text-blue-700',
  matched_outreach_pending: 'bg-violet-100 text-violet-700',
  outreach_expired: 'bg-orange-100 text-orange-700',
  accepted: 'bg-teal-100 text-teal-700',
  handed_off: 'bg-green-100 text-green-700',
  closed: 'bg-slate-100 text-slate-500',
  no_match: 'bg-red-100 text-red-700',
  no_acceptance: 'bg-red-100 text-red-700',
  duplicate: 'bg-slate-100 text-slate-500',
}

const CASE_STATUS_LABEL: Record<string, string> = {
  new_unassigned: 'New',
  matched_outreach_pending: 'Outreach Pending',
  outreach_expired: 'Expired',
  accepted: 'Accepted',
  handed_off: 'Handed Off',
  closed: 'Closed',
  no_match: 'No Match',
  no_acceptance: 'No Acceptance',
  duplicate: 'Duplicate',
}

const ISSUE_LABEL: Record<string, string> = {
  tooth_pain: 'Tooth pain',
  swelling_infection: 'Swelling / infection',
  broken_tooth: 'Broken tooth',
  bleeding: 'Bleeding',
  other: 'Other',
}

const OUTREACH_TABS = [
  { label: 'All', filter: null },
  { label: 'Accepted', filter: 'accepted' },
  { label: 'Pending', filter: 'sent' },
  { label: 'Declined', filter: 'declined' },
  { label: 'Expired', filter: 'expired' },
]

export default function ProviderCasesPage() {
  const [logs, setLogs] = useState<OutreachLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/provider/me')
        if (!res.ok) throw new Error('Failed to load')
        const data: ProviderProfile = await res.json()
        if (!cancelled) setLogs(data.outreach_logs)
      } catch {
        if (!cancelled) setError('Could not load cases')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const filter = OUTREACH_TABS[activeTab]?.filter ?? null
  const filtered = filter ? logs.filter((l) => l.status === filter) : logs

  function fmtDate(iso: string) {
    return new Date(iso).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: 'numeric', minute: '2-digit',
    })
  }

  return (
    <div className="flex flex-col h-full">
      <header className="flex items-center border-b border-slate-200 bg-white px-6 py-4 shrink-0">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">My Cases</h1>
          <p className="text-xs text-slate-500">Cases you have been matched to or notified about</p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-4xl mx-auto">
          {/* Tabs */}
          <div className="flex gap-1 border-b border-slate-200 mb-5" role="tablist">
            {OUTREACH_TABS.map(({ label }, idx) => (
              <button
                key={idx}
                role="tab"
                aria-selected={activeTab === idx}
                onClick={() => setActiveTab(idx)}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === idx
                    ? 'border-teal-600 text-teal-700'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                {label}
                {idx === 0 && logs.length > 0 && (
                  <span className="ml-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
                    {logs.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Content */}
          {loading ? (
            <p className="py-16 text-center text-sm text-slate-400">Loading…</p>
          ) : error ? (
            <p className="py-16 text-center text-sm text-red-500">{error}</p>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm text-slate-400">No cases in this category</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((log) => (
                <div key={log.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start justify-between gap-4">
                    {/* Left: case info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className="font-mono text-sm font-bold text-slate-800">
                          {log.case.case_number}
                        </span>
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${URGENCY_BADGE[log.case.urgency] ?? 'bg-slate-100 text-slate-500'}`}>
                          {URGENCY_LABEL[log.case.urgency] ?? log.case.urgency}
                        </span>
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${CASE_STATUS_BADGE[log.case.status] ?? 'bg-slate-100 text-slate-500'}`}>
                          {CASE_STATUS_LABEL[log.case.status] ?? log.case.status}
                        </span>
                      </div>

                      <p className="text-sm text-slate-700 mb-1">
                        {log.case.issue_categories.map((i) => ISSUE_LABEL[i] ?? i).join(', ')}
                      </p>

                      <p className="text-xs text-slate-400">
                        ZIP {log.case.patient_zip} · Submitted {fmtDate(log.case.created_at)}
                      </p>
                    </div>

                    {/* Right: outreach status */}
                    <div className="shrink-0 text-right">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${OUTREACH_BADGE[log.status] ?? 'bg-slate-100 text-slate-500'}`}>
                        {log.status.charAt(0).toUpperCase() + log.status.slice(1)}
                      </span>
                      <p className="mt-1 text-xs text-slate-400 capitalize">
                        via {log.channel}
                      </p>
                    </div>
                  </div>

                  {/* Timestamps */}
                  <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-400">
                    <span>Notified: {fmtDate(log.sent_at)}</span>
                    {log.responded_at && (
                      <span>Responded: {fmtDate(log.responded_at)}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
