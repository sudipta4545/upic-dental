'use client'

import { useState, useEffect } from 'react'

interface CapacityData {
  daily_capacity: number
  weekly_capacity: number
  max_open_cases: number
  same_day_slots: number
  current_open_cases: number
}

export default function ProviderCapacityPage() {
  const [data, setData] = useState<CapacityData | null>(null)
  const [loading, setLoading] = useState(true)

  const [form, setForm] = useState({
    daily_capacity: 1,
    weekly_capacity: 1,
    max_open_cases: 1,
    same_day_slots: 0,
  })

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/provider/capacity')
      .then(r => r.json())
      .then((res: { capacity: CapacityData }) => {
        const d = res.capacity
        setData(d)
        setForm({
          daily_capacity: d.daily_capacity,
          weekly_capacity: d.weekly_capacity,
          max_open_cases: d.max_open_cases,
          same_day_slots: d.same_day_slots,
        })
      })
      .finally(() => setLoading(false))
  }, [])

  const currentOpen = data?.current_open_cases ?? 0
  const dailyCap = data?.daily_capacity ?? form.daily_capacity
  const utilizationPct = dailyCap > 0 ? Math.min(100, Math.round((currentOpen / dailyCap) * 100)) : 0

  const utilizationColor =
    utilizationPct >= 85
      ? { bar: 'bg-gradient-to-r from-red-500 to-rose-500', text: 'text-red-600', badge: 'from-red-500 to-rose-600', bg: 'from-red-50 to-rose-50 border-red-200' }
      : utilizationPct >= 60
      ? { bar: 'bg-gradient-to-r from-amber-400 to-orange-500', text: 'text-amber-600', badge: 'from-amber-400 to-orange-500', bg: 'from-amber-50 to-orange-50 border-amber-200' }
      : { bar: 'bg-gradient-to-r from-teal-500 to-emerald-500', text: 'text-teal-600', badge: 'from-teal-500 to-emerald-600', bg: 'from-teal-50 to-emerald-50 border-teal-200' }

  async function handleSave() {
    setSaving(true)
    setSaveError(null)
    setSaveSuccess(null)
    try {
      const res = await fetch('/api/provider/capacity', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const json: { error?: string; capacity?: CapacityData } = await res.json()
      if (!res.ok) throw new Error(json?.error ?? 'Save failed')
      if (json.capacity) setData(json.capacity)
      setSaveSuccess('Capacity settings saved.')
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
  }

  function setField(key: keyof typeof form, raw: string, min: number) {
    const val = parseInt(raw)
    setForm(f => ({ ...f, [key]: isNaN(val) ? min : Math.max(min, val) }))
  }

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

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="relative flex items-start gap-4">
          <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-sm flex items-center justify-center flex-shrink-0 mt-0.5">
            <svg className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" />
            </svg>
          </div>
          <div>
            <p className="text-slate-300 text-xs font-semibold uppercase tracking-widest mb-1">Provider Portal</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Capacity</h1>
            <p className="mt-1 text-slate-300 text-sm">Manage your daily limits and current utilization</p>
          </div>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-5">

        {/* ── Current Utilization ───────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${utilizationColor.badge} flex items-center justify-center shadow-sm`}>
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Current Utilization</h2>
              <p className="text-xs text-gray-500">Open cases vs. your daily capacity</p>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div className={`rounded-xl border bg-gradient-to-r ${utilizationColor.bg} px-4 py-4`}>
              <div className="flex items-end justify-between mb-3">
                <p className="text-sm font-medium text-gray-700">
                  <span className="text-2xl font-bold text-gray-900">{currentOpen}</span>
                  {' / '}
                  <span className="text-base font-semibold text-gray-600">{dailyCap}</span>
                  <span className="ml-1.5 text-xs text-gray-500">cases open today</span>
                </p>
                <p className={`text-lg font-bold ${utilizationColor.text}`}>{utilizationPct}% utilized</p>
              </div>

              {/* Bar */}
              <div className="h-3 w-full rounded-full bg-white/60 overflow-hidden shadow-inner">
                <div
                  className={`h-full rounded-full ${utilizationColor.bar} transition-all duration-700`}
                  style={{ width: `${utilizationPct}%` }}
                  role="progressbar"
                  aria-valuenow={utilizationPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${utilizationPct}% capacity utilized`}
                />
              </div>

              <div className="mt-2 flex gap-4 text-xs text-gray-500">
                <span className="flex items-center gap-1">
                  <span className="inline-block w-2 h-2 rounded-full bg-teal-500" />
                  Good (&lt;60%)
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block w-2 h-2 rounded-full bg-amber-400" />
                  Warning (60–85%)
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block w-2 h-2 rounded-full bg-red-500" />
                  High (&gt;85%)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* ── Capacity Settings ─────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-sm">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Capacity Settings</h2>
              <p className="text-xs text-gray-500">Configure your emergency case limits</p>
            </div>
          </div>

          <div className="p-5 space-y-5">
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <NumField
                label="Daily Emergency Capacity"
                hint="Max new cases per day"
                value={form.daily_capacity}
                min={1}
                onChange={v => setField('daily_capacity', v, 1)}
              />
              <NumField
                label="Weekly Emergency Capacity"
                hint="Max new cases per week"
                value={form.weekly_capacity}
                min={1}
                onChange={v => setField('weekly_capacity', v, 1)}
              />
              <NumField
                label="Max Simultaneous Open Cases"
                hint="Cases open at any one time"
                value={form.max_open_cases}
                min={1}
                onChange={v => setField('max_open_cases', v, 1)}
              />
              <NumField
                label="Same-Day Emergency Slots"
                hint="Slots reserved for same-day"
                value={form.same_day_slots}
                min={0}
                onChange={v => setField('same_day_slots', v, 0)}
              />
            </div>

            <div className="pt-1">
              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}

function NumField({
  label, hint, value, min, onChange,
}: {
  label: string
  hint: string
  value: number
  min: number
  onChange: (v: string) => void
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-0.5">
        {label}
      </label>
      <p className="text-xs text-gray-400 mb-1.5">{hint}</p>
      <input
        type="number"
        min={min}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2.5 text-sm font-medium text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/20 transition-all duration-200"
      />
    </div>
  )
}
