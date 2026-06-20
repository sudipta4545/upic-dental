'use client'

import { useState, useEffect } from 'react'

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

interface DaySchedule {
  dayOfWeek: number
  active: boolean
  startTime: string
  endTime: string
  lunchStart: string
  lunchEnd: string
}

function defaultSchedule(): DaySchedule[] {
  return DAY_NAMES.map((_, i) => {
    const isWeekday = i >= 1 && i <= 5
    return {
      dayOfWeek: i,
      active: isWeekday,
      startTime: '09:00',
      endTime: '17:00',
      lunchStart: '12:00',
      lunchEnd: '13:00',
    }
  })
}

export default function ProviderSchedulePage() {
  const [rows, setRows] = useState<DaySchedule[]>(defaultSchedule())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/provider/schedule')
      .then(r => r.ok ? r.json() : null)
      .then((data: DaySchedule[] | null) => {
        if (Array.isArray(data) && data.length === 7) {
          setRows(data)
        }
      })
      .catch(() => { /* keep defaults */ })
      .finally(() => setLoading(false))
  }, [])

  function updateRow(dayOfWeek: number, patch: Partial<DaySchedule>) {
    setRows(prev => prev.map(r => r.dayOfWeek === dayOfWeek ? { ...r, ...patch } : r))
    setSuccess(null)
  }

  async function handleSave() {
    setSaving(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await fetch('/api/provider/schedule', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rows),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Save failed')
      setSuccess('Schedule saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSaving(false)
    }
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
          <div className="hidden sm:flex w-12 h-12 rounded-2xl bg-white/15 items-center justify-center flex-shrink-0 mt-0.5">
            <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5m-9-6h.008v.008H12v-.008zM12 15h.008v.008H12V15zm0 2.25h.008v.008H12v-.008zM9.75 15h.008v.008H9.75V15zm0 2.25h.008v.008H9.75v-.008zM7.5 15h.008v.008H7.5V15zm0 2.25h.008v.008H7.5v-.008zm6.75-4.5h.008v.008h-.008v-.008zm0 2.25h.008v.008h-.008V15zm0 2.25h.008v.008h-.008v-.008zm2.25-4.5h.008v.008H16.5v-.008zm0 2.25h.008v.008H16.5V15z" />
            </svg>
          </div>
          <div>
            <p className="text-slate-300 text-xs font-semibold uppercase tracking-widest mb-1">Provider Portal</p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white">Weekly Schedule</h1>
            <p className="mt-1 text-slate-300 text-sm">Set your operating hours for each day of the week</p>
          </div>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12">

        {/* Schedule card */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center shadow-sm flex-shrink-0">
              <svg className="h-4 w-4 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
              </svg>
            </div>
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Weekly Schedule</h2>
              <p className="text-xs text-gray-500">Toggle days on/off and set hours</p>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {success && (
              <div role="status" className="rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-4 py-3 text-sm font-medium text-teal-800">
                {success}
              </div>
            )}
            {error && (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="space-y-3">
              {rows.map((row) => (
                <DayRow
                  key={row.dayOfWeek}
                  row={row}
                  onChange={(patch) => updateRow(row.dayOfWeek, patch)}
                />
              ))}
            </div>

            <div className="pt-2">
              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving…' : 'Save schedule'}
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}

function DayRow({
  row,
  onChange,
}: {
  row: DaySchedule
  onChange: (patch: Partial<DaySchedule>) => void
}) {
  return (
    <div className={`rounded-xl border transition-colors duration-150 ${row.active ? 'border-gray-100 bg-white/60' : 'border-dashed border-gray-200 bg-white/30'}`}>
      {/* Day header row */}
      <div className="flex items-center gap-3 px-4 py-3">
        {/* Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={row.active}
          aria-label={`Toggle ${DAY_NAMES[row.dayOfWeek]}`}
          onClick={() => onChange({ active: !row.active })}
          className={`relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1 ${row.active ? 'bg-teal-500' : 'bg-gray-200'}`}
        >
          <span
            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ${row.active ? 'translate-x-4' : 'translate-x-0'}`}
          />
        </button>

        {/* Day name */}
        <span className={`w-24 text-sm font-semibold ${row.active ? 'text-gray-800' : 'text-gray-400'}`}>
          {DAY_NAMES[row.dayOfWeek]}
        </span>

        {/* Closed label when inactive */}
        {!row.active && (
          <span className="text-xs text-gray-400 font-medium">Closed</span>
        )}
      </div>

      {/* Time inputs — only shown when active */}
      {row.active && (
        <div className="px-4 pb-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 border-t border-gray-50 pt-3">
          <TimeField
            label="Open"
            value={row.startTime}
            onChange={(v) => onChange({ startTime: v })}
          />
          <TimeField
            label="Close"
            value={row.endTime}
            onChange={(v) => onChange({ endTime: v })}
          />
          <TimeField
            label="Lunch start"
            value={row.lunchStart}
            onChange={(v) => onChange({ lunchStart: v })}
          />
          <TimeField
            label="Lunch end"
            value={row.lunchEnd}
            onChange={(v) => onChange({ lunchEnd: v })}
          />
        </div>
      )}
    </div>
  )
}

function TimeField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
        {label}
      </label>
      <input
        type="time"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-gray-800 shadow-sm focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/20 transition-colors"
      />
    </div>
  )
}
