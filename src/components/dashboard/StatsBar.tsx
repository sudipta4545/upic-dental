'use client'

import { useEffect, useState } from 'react'
import type { DashboardStats } from '@/types'
import { useRealtimeTick } from './RealTimeProvider'

function pct(rate: number | null): string {
  if (rate === null) return '—'
  return `${Math.round(rate * 100)}%`
}

function mins(val: number | null): string {
  if (val === null) return '—'
  return `${val.toFixed(1)} min`
}

// ── Stat tile ─────────────────────────────────────────────────────────────────

interface TileProps {
  label: string
  value: string
  sub?: string
  accent?: 'green' | 'red' | 'amber' | 'blue' | 'default'
}

function Tile({ label, value, sub, accent = 'default' }: TileProps) {
  const accentCls = {
    green:   'text-emerald-400',
    red:     'text-red-400',
    amber:   'text-amber-400',
    blue:    'text-sky-400',
    default: 'text-white',
  }[accent]

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5 px-4 py-3 first:pl-5 last:pr-5">
      <span className="truncate text-[11px] font-semibold uppercase tracking-widest text-slate-400">
        {label}
      </span>
      <span className={`text-xl font-bold tabular-nums leading-tight ${accentCls}`}>
        {value}
      </span>
      {sub && (
        <span className="text-[11px] text-slate-500">{sub}</span>
      )}
    </div>
  )
}

function Divider() {
  return <div className="my-2 w-px shrink-0 bg-slate-700/60" aria-hidden="true" />
}

// ── Main component ────────────────────────────────────────────────────────────

export default function StatsBar() {
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const { caseEventTick, providerEventTick } = useRealtimeTick()

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        const res = await fetch('/api/dashboard/stats', { cache: 'no-store' })
        if (!res.ok) return
        const data: DashboardStats = await res.json()
        if (!cancelled) { setStats(data); setLoading(false) }
      } catch {
        // non-fatal — bar just stays in loading state
      }
    }

    void load()
    return () => { cancelled = true }
  }, [caseEventTick, providerEventTick])

  // ── Accent logic ──────────────────────────────────────────────────────────

  function slaAccent(rate: number | null): TileProps['accent'] {
    if (rate === null) return 'default'
    return rate >= 0.8 ? 'green' : rate >= 0.6 ? 'amber' : 'red'
  }

  function acceptAccent(rate: number | null): TileProps['accent'] {
    if (rate === null) return 'default'
    return rate >= 0.6 ? 'green' : rate >= 0.4 ? 'amber' : 'red'
  }

  function availAccent(avail: number, active: number): TileProps['accent'] {
    if (active === 0) return 'red'
    const ratio = avail / active
    return ratio >= 0.5 ? 'green' : ratio >= 0.3 ? 'amber' : 'red'
  }

  if (loading) {
    return (
      <div
        aria-label="Loading dashboard stats"
        className="flex h-14 items-center gap-3 border-b border-slate-700/50 bg-slate-900/80 px-5"
      >
        {[...Array(7)].map((_, i) => (
          <div
            key={i}
            className="h-4 w-16 animate-pulse rounded bg-slate-700/60"
            aria-hidden="true"
          />
        ))}
      </div>
    )
  }

  if (!stats) return null

  const { today, active_providers, available_providers } = stats

  return (
    <div
      role="region"
      aria-label="Today's dashboard stats"
      className="flex w-full items-stretch divide-x divide-slate-700/50 border-b border-slate-700/50 bg-slate-900/80 backdrop-blur-sm overflow-x-auto"
    >
      <Tile
        label="Submitted"
        value={String(today.cases_submitted)}
        sub="today"
        accent="blue"
      />
      <Divider />
      <Tile
        label="Handed off"
        value={String(today.cases_handed_off)}
        sub="today"
        accent={today.cases_handed_off > 0 ? 'green' : 'default'}
      />
      <Divider />
      <Tile
        label="Pending"
        value={String(today.cases_pending)}
        sub="open cases"
        accent={today.cases_pending > 0 ? 'amber' : 'default'}
      />
      <Divider />
      <Tile
        label="No match"
        value={String(today.cases_no_match)}
        sub="today"
        accent={today.cases_no_match > 0 ? 'red' : 'default'}
      />
      <Divider />
      <Tile
        label="Avg handoff"
        value={mins(today.avg_time_to_handoff_minutes)}
        sub="time to handoff"
        accent={
          today.avg_time_to_handoff_minutes !== null
            ? today.avg_time_to_handoff_minutes <= 30 ? 'green' : 'red'
            : 'default'
        }
      />
      <Divider />
      <Tile
        label="SLA ≤30 min"
        value={pct(today.sla_compliance_rate)}
        sub="target ≥80%"
        accent={slaAccent(today.sla_compliance_rate)}
      />
      <Divider />
      <Tile
        label="Acceptance"
        value={pct(today.provider_acceptance_rate)}
        sub="target ≥60%"
        accent={acceptAccent(today.provider_acceptance_rate)}
      />
      <Divider />
      <Tile
        label="Providers"
        value={`${available_providers}/${active_providers}`}
        sub="available/active"
        accent={availAccent(available_providers, active_providers)}
      />
    </div>
  )
}
