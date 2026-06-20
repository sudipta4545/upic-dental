'use client'

import { useState, useEffect, useCallback } from 'react'
import type { ProviderOutreachLog } from '@/types'
import { useLabels } from '@/lib/labelsContext'
import { Textarea } from '@/components/ui/Input'
import DatePicker from '@/components/ui/DatePicker'
import TimePicker from '@/components/ui/TimePicker'

const URGENCY: Record<string, { pill: string; label: string }> = {
  urgent:   { pill: 'bg-red-500 text-white border border-red-400',         label: 'Urgent' },
  same_day: { pill: 'bg-amber-400 text-amber-900 border border-amber-300', label: 'Same-day' },
  next_day: { pill: 'bg-slate-200 text-slate-700 border border-slate-300', label: 'Next-day' },
}

const CASE_STATUS: Record<string, { label: string; pill: string }> = {
  provider_accepted:     { label: 'Accepted',          pill: 'bg-teal-500 text-white border border-teal-400' },
  handed_off:            { label: 'Handed Off',        pill: 'bg-green-500 text-white border border-green-400' },
  contacted:             { label: 'Contacted',         pill: 'bg-blue-500 text-white border border-blue-400' },
  appointment_scheduled: { label: 'Appointment Scheduled',  pill: 'bg-violet-500 text-white border border-violet-400' },
  appointment_confirmed: { label: 'Appointment Confirmed',  pill: 'bg-indigo-500 text-white border border-indigo-400' },
  closed:                { label: 'Treated / Closed', pill: 'bg-slate-300 text-slate-700 border border-slate-400' },
}

const UPCOMING_STATUSES = new Set(['appointment_scheduled', 'appointment_confirmed'])
const COMPLETED_STATUSES = new Set(['closed'])

const NEXT_ACTIONS: Record<string, { status: string; label: string; color: string }[]> = {
  provider_accepted:     [{ status: 'contacted',             label: 'Mark as Contacted',        color: 'bg-blue-500 hover:bg-blue-600 text-white' }],
  handed_off:            [{ status: 'contacted',             label: 'Mark as Contacted',        color: 'bg-blue-500 hover:bg-blue-600 text-white' }],
  contacted:             [{ status: 'appointment_scheduled', label: 'Schedule Appointment',     color: 'bg-violet-500 hover:bg-violet-600 text-white' },
                          { status: 'closed',               label: 'Mark as Treated',          color: 'bg-slate-500 hover:bg-slate-600 text-white' }],
  appointment_scheduled: [{ status: 'closed',               label: 'Mark as Treated / Closed', color: 'bg-teal-500 hover:bg-teal-600 text-white' }],
}

type Tab = 'upcoming' | 'completed'
type UrgencyFilter = 'all' | 'urgent' | 'same_day' | 'next_day'
type DateFilter = 'all' | 'today' | 'week'
type DoctorFilter = 'all' | 'unassigned' | string

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function fmtAppt(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit',
  })
}


function isoToLocal(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function isoToDateParts(iso: string | null): { date: string; time: string } {
  const local = isoToLocal(iso)
  if (!local) return { date: '', time: '' }
  const [date, time] = local.split('T')
  return { date: date ?? '', time: time ?? '' }
}

function dateTimeToIso(date: string, time: string): string {
  if (!date || !time) return ''
  return new Date(`${date}T${time}`).toISOString()
}

// ── Status Update Modal (schedule / contacted / closed) ───────────────────────

function StatusModal({
  caseId,
  caseNumber,
  action,
  onClose,
  onSuccess,
}: {
  caseId: string
  caseNumber: string
  action: { status: string; label: string; color: string }
  onClose: () => void
  onSuccess: (caseId: string, newStatus: string, appointmentAt?: string) => void
}) {
  const isScheduling = action.status === 'appointment_scheduled'
  const [note, setNote] = useState('')
  const [apptDate, setApptDate] = useState('')
  const [apptTime, setApptTime] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const apptIso = apptDate && apptTime ? dateTimeToIso(apptDate, apptTime) : ''

  async function handleSubmit() {
    if (isScheduling && !apptIso) {
      setError('Please select an appointment date and time.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/provider/cases/${caseId}/update-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: action.status,
          note: note.trim() || undefined,
          ...(isScheduling && apptIso ? { appointment_at: apptIso } : {}),
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setError((body as { error?: string }).error ?? 'Something went wrong')
        return
      }
      onSuccess(caseId, action.status, isScheduling && apptIso ? apptIso : undefined)
      onClose()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-gray-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h3 className="text-sm font-bold text-gray-900">{action.label}</h3>
          <p className="text-xs text-gray-500 mt-0.5">Case {caseNumber}</p>
        </div>
        <div className="px-5 py-4 space-y-3">
          {isScheduling && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-gray-600">
                Appointment date &amp; time <span className="text-red-500">*</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-gray-500 mb-1">Date</label>
                  <DatePicker value={apptDate} onChange={setApptDate} placeholder="Select date" />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-500 mb-1">Time</label>
                  <TimePicker value={apptTime} onChange={setApptTime} />
                </div>
              </div>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Note <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder={
                isScheduling
                  ? 'e.g. Confirmed via phone, patient should bring ID'
                  : action.status === 'contacted'
                  ? 'e.g. Left voicemail, patient will call back'
                  : 'Optional notes about the visit outcome'
              }
            />
            <p className="text-right text-[10px] text-gray-400 mt-0.5">{note.length}/500</p>
          </div>
          {error && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
          )}
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 transition"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={busy}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${action.color}`}
          >
            {busy ? 'Saving…' : 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Reschedule Modal ───────────────────────────────────────────────────────────

function RescheduleModal({
  caseId,
  caseNumber,
  currentApptAt,
  onClose,
  onSuccess,
}: {
  caseId: string
  caseNumber: string
  currentApptAt: string | null
  onClose: () => void
  onSuccess: (caseId: string, newApptAt: string) => void
}) {
  const { date: initDate, time: initTime } = isoToDateParts(currentApptAt)
  const [apptDate, setApptDate] = useState(initDate)
  const [apptTime, setApptTime] = useState(initTime)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const apptIso = apptDate && apptTime ? dateTimeToIso(apptDate, apptTime) : ''

  async function handleSubmit() {
    if (!apptIso) {
      setError('Please select a new date and time.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/provider/cases/${caseId}/reschedule`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appointment_at: apptIso,
          note: note.trim() || undefined,
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setError((body as { error?: string }).error ?? 'Something went wrong')
        return
      }
      onSuccess(caseId, apptIso)
      onClose()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-gray-100 overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100">
          <h3 className="text-sm font-bold text-gray-900">Reschedule Appointment</h3>
          <p className="text-xs text-gray-500 mt-0.5">Case {caseNumber}</p>
        </div>
        <div className="px-5 py-4 space-y-3">
          {currentApptAt && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-amber-600 mb-0.5">Current appointment</p>
              <p className="text-xs text-amber-800 font-medium">{fmtAppt(currentApptAt)}</p>
            </div>
          )}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-600">
              New date &amp; time <span className="text-red-500">*</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-gray-500 mb-1">Date</label>
                <DatePicker value={apptDate} onChange={setApptDate} placeholder="Select date" />
              </div>
              <div>
                <label className="block text-[10px] text-gray-500 mb-1">Time</label>
                <TimePicker value={apptTime} onChange={setApptTime} />
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Reason <span className="font-normal text-gray-400">(optional)</span>
            </label>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="e.g. Patient requested a later time" />
          </div>
          {error && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
          )}
        </div>
        <div className="px-5 pb-5 flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 transition"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={busy}
            className="flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 bg-violet-500 hover:bg-violet-600 text-white"
          >
            {busy ? 'Saving…' : 'Reschedule'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Appointment Card ───────────────────────────────────────────────────────────

function AppointmentCard({
  log,
  onAction,
  onReschedule,
}: {
  log: ProviderOutreachLog
  onAction: (caseId: string, caseNumber: string, action: { status: string; label: string; color: string }) => void
  onReschedule: (caseId: string, caseNumber: string, currentApptAt: string | null) => void
}) {
  const { issueLabels } = useLabels()
  const c = log.case
  const status = c.status
  const urgency = URGENCY[c.urgency]
  const caseStatus = CASE_STATUS[status]
  const actions = NEXT_ACTIONS[status] ?? []
  const issues = c.issue_categories.map((i) => issueLabels[i] ?? i)
  const isScheduled = status === 'appointment_scheduled'

  return (
    <div className="rounded-2xl bg-white border border-gray-100 shadow-sm overflow-hidden hover:shadow-md transition-shadow">
      <div className={`h-1 w-full ${
        c.urgency === 'urgent' ? 'bg-red-500' : c.urgency === 'same_day' ? 'bg-amber-400' : 'bg-slate-300'
      }`} />
      <div className="p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <p className="font-mono text-sm font-bold text-gray-900">{c.case_number}</p>
            <p className="text-xs text-gray-500 mt-0.5">
              Accepted {fmtDate(log.responded_at ?? log.sent_at)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            {urgency && (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border ${urgency.pill}`}>
                {urgency.label}
              </span>
            )}
            {caseStatus && (
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border ${caseStatus.pill}`}>
                {caseStatus.label}
              </span>
            )}
          </div>
        </div>

        {/* Appointment datetime banner */}
        {isScheduled && (
          <div className="mb-3 rounded-xl bg-violet-50 border border-violet-200 px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <svg className="h-4 w-4 shrink-0 text-violet-500" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5" />
              </svg>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-violet-500">Appointment</p>
                <p className="text-xs font-semibold text-violet-800 truncate">
                  {c.appointment_at ? fmtAppt(c.appointment_at) : 'Date not set'}
                </p>
              </div>
            </div>
            <button
              onClick={() => onReschedule(c.id, c.case_number, c.appointment_at)}
              className="shrink-0 rounded-lg border border-violet-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-violet-600 hover:bg-violet-50 transition"
            >
              Reschedule
            </button>
          </div>
        )}

        {/* Issues */}
        <div className="flex flex-wrap gap-1 mb-3">
          {issues.map((label) => (
            <span key={label} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 border border-slate-200">
              {label}
            </span>
          ))}
        </div>

        {/* Meta */}
        <div className="flex items-center gap-3 text-xs text-gray-500 mb-3">
          <span className="inline-flex items-center gap-1">
            <svg className="h-3.5 w-3.5 text-gray-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0zM19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
            </svg>
            ZIP {c.patient_zip}
          </span>
          <span className="inline-flex items-center gap-1">
            <svg className="h-3.5 w-3.5 text-gray-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5m-9-6h.008v.008H12V9zm0 3.75h.008v.008H12v-.008zm0 3.75h.008v.008H12v-.008z" />
            </svg>
            {fmtDate(c.created_at)}
          </span>
        </div>

        {/* Assigned doctor */}
        {log.doctor ? (
          <div className="mb-3 flex items-center gap-2 rounded-xl bg-teal-50 border border-teal-200 px-3 py-2">
            <svg className="h-4 w-4 shrink-0 text-teal-500" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
            </svg>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wide text-teal-500">Assigned Doctor</p>
              <p className="text-xs font-semibold text-teal-800 truncate">Dr. {log.doctor.first_name} {log.doctor.last_name}</p>
            </div>
          </div>
        ) : (
          <div className="mb-3 flex items-center gap-2 rounded-xl bg-gray-50 border border-gray-200 px-3 py-2">
            <svg className="h-4 w-4 shrink-0 text-gray-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
            </svg>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">Assigned Doctor</p>
              <p className="text-xs text-gray-400 italic">Not assigned</p>
            </div>
          </div>
        )}

        {/* Last note */}
        {c.last_note && (
          <div className="mb-3 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-0.5">Last note</p>
            <p className="text-xs text-slate-600 line-clamp-2">{c.last_note}</p>
          </div>
        )}

        {/* Action buttons */}
        {actions.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-50 mt-1">
            {actions.map((action) => (
              <button
                key={action.status}
                onClick={() => onAction(c.id, c.case_number, action)}
                className={`flex-1 min-w-[120px] rounded-xl px-3 py-2 text-xs font-semibold transition ${action.color}`}
              >
                {action.label}
              </button>
            ))}
          </div>
        )}

        {status === 'closed' && (
          <p className="pt-2 border-t border-gray-50 mt-1 text-xs text-gray-400 italic text-center">
            Case treated and closed
          </p>
        )}
      </div>
    </div>
  )
}

// ── Main Page ──────────────────────────────────────────────────────────────────

export default function AppointmentsPage() {
  const [logs, setLogs] = useState<ProviderOutreachLog[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('upcoming')
  const [search, setSearch] = useState('')
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>('all')
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [doctorFilter, setDoctorFilter] = useState<DoctorFilter>('all')

  const [statusModal, setStatusModal] = useState<{
    caseId: string
    caseNumber: string
    action: { status: string; label: string; color: string }
  } | null>(null)

  const [rescheduleModal, setRescheduleModal] = useState<{
    caseId: string
    caseNumber: string
    currentApptAt: string | null
  } | null>(null)

  const fetchLogs = useCallback(async () => {
    try {
      const res = await fetch('/api/provider/me')
      if (!res.ok) return
      const data = await res.json() as { outreach_logs: ProviderOutreachLog[] }
      setLogs(data.outreach_logs.filter((l) => l.status === 'accepted'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchLogs() }, [fetchLogs])

  function handleStatusUpdate(caseId: string, newStatus: string, appointmentAt?: string) {
    setLogs((prev) =>
      prev.map((l) =>
        l.case.id === caseId
          ? {
              ...l,
              case: {
                ...l.case,
                status: newStatus,
                ...(appointmentAt !== undefined ? { appointment_at: appointmentAt } : {}),
              },
            }
          : l
      )
    )
  }

  function handleReschedule(caseId: string, newApptAt: string) {
    setLogs((prev) =>
      prev.map((l) =>
        l.case.id === caseId ? { ...l, case: { ...l.case, appointment_at: newApptAt } } : l
      )
    )
  }

  const upcoming  = logs.filter((l) => UPCOMING_STATUSES.has(l.case.status))
  const completed = logs.filter((l) => COMPLETED_STATUSES.has(l.case.status))

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfNextWeek = new Date(startOfToday)
  startOfNextWeek.setDate(startOfNextWeek.getDate() + 7)

  // Unique doctors across all logs (stable — not tab-dependent)
  const allDoctors = Array.from(
    logs.reduce((map, l) => {
      if (l.doctor) map.set(l.doctor.id, l.doctor)
      return map
    }, new Map<string, NonNullable<ProviderOutreachLog['doctor']>>())
  .values())
    .sort((a, b) => `${a.first_name} ${a.last_name}`.localeCompare(`${b.first_name} ${b.last_name}`))

  function applyFilters(list: ProviderOutreachLog[]) {
    return list.filter((l) => {
      const c = l.case
      if (search) {
        const q = search.toLowerCase()
        if (!c.case_number.toLowerCase().includes(q) && !c.patient_zip.includes(q)) return false
      }
      if (urgencyFilter !== 'all' && c.urgency !== urgencyFilter) return false
      if (dateFilter !== 'all' && c.appointment_at) {
        const appt = new Date(c.appointment_at)
        const startOfTomorrow = new Date(startOfToday)
        startOfTomorrow.setDate(startOfTomorrow.getDate() + 1)
        if (dateFilter === 'today' && (appt < startOfToday || appt >= startOfTomorrow)) return false
        if (dateFilter === 'week' && (appt < startOfToday || appt >= startOfNextWeek)) return false
      }
      if (doctorFilter === 'unassigned' && l.doctor !== null) return false
      if (doctorFilter !== 'all' && doctorFilter !== 'unassigned' && l.doctor?.id !== doctorFilter) return false
      return true
    })
  }

  const displayed = applyFilters(tab === 'upcoming' ? upcoming : completed)
  const hasActiveFilters = search !== '' || urgencyFilter !== 'all' || dateFilter !== 'all' || doctorFilter !== 'all'

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">
      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="relative flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-slate-400 text-xs font-semibold uppercase tracking-widest mb-1">Provider Portal</p>
            <h1 className="text-2xl font-bold text-white">Appointments</h1>
            <p className="mt-1 text-sm text-slate-300">Track and manage your accepted patient cases</p>
          </div>
          <div className="flex gap-3 shrink-0">
            <div className="rounded-2xl bg-white/10 border border-white/10 px-4 py-2 text-center">
              <p className="text-xl font-bold text-white">{upcoming.length}</p>
              <p className="text-[10px] text-slate-400 uppercase tracking-wide">Upcoming</p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/10 px-4 py-2 text-center">
              <p className="text-xl font-bold text-white">{completed.length}</p>
              <p className="text-[10px] text-slate-400 uppercase tracking-wide">Completed</p>
            </div>
          </div>
        </div>
      </div>

      <div className="relative px-4 sm:px-6 -mt-12 pb-12">
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl p-4 sm:p-6 space-y-5">

        {/* Tabs */}
        <div className="flex gap-1 bg-gray-100/80 rounded-xl p-1 mb-0">
          {([
            { id: 'upcoming',  label: 'Upcoming',  count: upcoming.length },
            { id: 'completed', label: 'Completed', count: completed.length },
          ] as { id: Tab; label: string; count: number }[]).map(({ id, label, count }) => (
            <button
              key={id}
              onClick={() => { setTab(id); if (id === 'completed') setDateFilter('all'); setDoctorFilter('all') }}
              className={`flex-1 flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-all ${
                tab === id
                  ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-md'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
              }`}
            >
              {label}
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                tab === id ? 'bg-white/20 text-white' : 'bg-gray-200 text-gray-600'
              }`}>
                {count}
              </span>
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="mb-5 space-y-3">
          {/* Search */}
          <div className="relative">
            <svg className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search by case number or ZIP…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full rounded-xl border border-gray-200 bg-white/80 py-2.5 pl-9 pr-9 text-sm text-gray-800 placeholder:text-gray-400 focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/20 transition"
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {/* Urgency pills */}
            <div className="flex items-center gap-1.5 rounded-xl bg-white/70 border border-white/50 backdrop-blur-sm px-2 py-1 shadow-sm">
              <span className="text-[10px] font-bold uppercase tracking-wide text-gray-400 mr-0.5">Urgency</span>
              {([
                { id: 'all',      label: 'All' },
                { id: 'urgent',   label: 'Urgent' },
                { id: 'same_day', label: 'Same-day' },
                { id: 'next_day', label: 'Next-day' },
              ] as { id: UrgencyFilter; label: string }[]).map(({ id, label }) => (
                <button
                  key={id}
                  onClick={() => setUrgencyFilter(id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    urgencyFilter === id
                      ? 'bg-teal-500 text-white shadow-sm'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Date pills (upcoming tab only) */}
            {tab === 'upcoming' && (
              <div className="flex items-center gap-1.5 rounded-xl bg-white/70 border border-white/50 backdrop-blur-sm px-2 py-1 shadow-sm">
                <span className="text-[10px] font-bold uppercase tracking-wide text-gray-400 mr-0.5">Date</span>
                {([
                  { id: 'all',   label: 'All' },
                  { id: 'today', label: 'Today' },
                  { id: 'week',  label: 'This week' },
                ] as { id: DateFilter; label: string }[]).map(({ id, label }) => (
                  <button
                    key={id}
                    onClick={() => setDateFilter(id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      dateFilter === id
                        ? 'bg-teal-500 text-white shadow-sm'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {/* Doctor select */}
            {allDoctors.length > 0 && (
              <div className="flex items-center gap-1.5 rounded-xl bg-white/70 border border-white/50 backdrop-blur-sm px-2 py-1 shadow-sm">
                <span className="text-[10px] font-bold uppercase tracking-wide text-gray-400 mr-0.5">Doctor</span>
                <select
                  value={doctorFilter}
                  onChange={e => setDoctorFilter(e.target.value as DoctorFilter)}
                  className={`rounded-lg border-0 bg-transparent py-0.5 pl-1 pr-5 text-[11px] font-semibold focus:outline-none focus:ring-0 transition ${
                    doctorFilter !== 'all' ? 'text-teal-600' : 'text-gray-600'
                  }`}
                >
                  <option value="all">All doctors</option>
                  <option value="unassigned">Unassigned</option>
                  {allDoctors.map(d => (
                    <option key={d.id} value={d.id}>
                      Dr. {d.first_name} {d.last_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Clear all */}
            {hasActiveFilters && (
              <button
                onClick={() => { setSearch(''); setUrgencyFilter('all'); setDateFilter('all'); setDoctorFilter('all') }}
                className="rounded-xl border border-gray-200 bg-white/70 px-3 py-1 text-[11px] font-semibold text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition"
              >
                Clear all
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        {loading ? (
          <div className="flex justify-center py-16">
            <svg className="h-8 w-8 animate-spin text-teal-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          </div>
        ) : displayed.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200">
              <svg className="h-7 w-7 text-slate-400" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 9v7.5m-9-6h.008v.008H12V9zm0 3.75h.008v.008H12v-.008zm0 3.75h.008v.008H12v-.008z" />
              </svg>
            </div>
            <p className="text-sm font-semibold text-gray-700">
              {hasActiveFilters ? 'No results match your filters' : tab === 'upcoming' ? 'No upcoming appointments' : 'No completed appointments yet'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {hasActiveFilters
                ? 'Try adjusting or clearing the filters above'
                : tab === 'upcoming'
                ? 'Accepted cases will appear here once patients are matched to you'
                : 'Cases you have treated and closed will appear here'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {displayed.map((log) => (
              <AppointmentCard
                key={log.id}
                log={log}
                onAction={(caseId, caseNumber, action) => setStatusModal({ caseId, caseNumber, action })}
                onReschedule={(caseId, caseNumber, currentApptAt) => setRescheduleModal({ caseId, caseNumber, currentApptAt })}
              />
            ))}
          </div>
        )}

        </div>{/* end card */}
      </div>

      {statusModal && (
        <StatusModal
          caseId={statusModal.caseId}
          caseNumber={statusModal.caseNumber}
          action={statusModal.action}
          onClose={() => setStatusModal(null)}
          onSuccess={handleStatusUpdate}
        />
      )}

      {rescheduleModal && (
        <RescheduleModal
          caseId={rescheduleModal.caseId}
          caseNumber={rescheduleModal.caseNumber}
          currentApptAt={rescheduleModal.currentApptAt}
          onClose={() => setRescheduleModal(null)}
          onSuccess={handleReschedule}
        />
      )}
    </div>
  )
}
