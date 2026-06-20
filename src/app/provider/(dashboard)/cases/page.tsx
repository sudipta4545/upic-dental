'use client'

import { useState, useEffect, useCallback } from 'react'
import CaseSlideOver from '@/app/admin/(dashboard)/CaseSlideOver'
import type { ProviderOutreachLog as OutreachLog } from '@/types'
import { useLabels } from '@/lib/labelsContext'
import { Textarea } from '@/components/ui/Input'
import Select from '@/components/ui/Select'
import DatePicker from '@/components/ui/DatePicker'
import TimePicker from '@/components/ui/TimePicker'

// ── Constants ──────────────────────────────────────────────────────────────────

const TABS: { label: string; filter: string | null; by: 'log' | 'case' | null }[] = [
  { label: 'All',             filter: null,                   by: null   },
  { label: 'Pending',         filter: 'sent',                 by: 'log'  },
  { label: 'Accepted',        filter: 'accepted',             by: 'log'  },
  { label: 'Declined',        filter: 'declined',             by: 'log'  },
  { label: 'Expired',         filter: 'expired',              by: 'log'  },
  { label: 'Contacted',       filter: 'contacted',            by: 'case' },
  { label: 'Appointment Scheduled', filter: 'appointment_scheduled', by: 'case' },
  { label: 'Closed',          filter: 'closed',               by: 'case' },
]

const URGENCY: Record<string, { pill: string; bar: string; label: string }> = {
  urgent:   { pill: 'bg-red-500 text-white border border-red-400',          bar: 'bg-red-500',   label: 'Urgent' },
  same_day: { pill: 'bg-amber-400 text-amber-900 border border-amber-300',  bar: 'bg-amber-400', label: 'Same-day' },
  next_day: { pill: 'bg-slate-200 text-slate-700 border border-slate-300',  bar: 'bg-slate-400', label: 'Next-day' },
}

const OUTREACH: Record<string, { pill: string; label: string }> = {
  sent:      { pill: 'bg-blue-500 text-white border border-blue-400',         label: 'Pending' },
  delivered: { pill: 'bg-violet-500 text-white border border-violet-400',     label: 'Delivered' },
  accepted:  { pill: 'bg-teal-500 text-white border border-teal-400',         label: 'Accepted' },
  declined:  { pill: 'bg-red-500 text-white border border-red-400',           label: 'Declined' },
  expired:   { pill: 'bg-orange-500 text-white border border-orange-400',     label: 'Expired' },
  filled:    { pill: 'bg-green-500 text-white border border-green-400',       label: 'Filled' },
  failed:    { pill: 'bg-slate-300 text-slate-700 border border-slate-400',   label: 'Failed' },
}

const CASE_STATUS: Record<string, { pill: string; label: string }> = {
  contacted:             { pill: 'bg-blue-100 text-blue-700 border border-blue-200',     label: 'Contacted' },
  appointment_scheduled: { pill: 'bg-violet-100 text-violet-700 border border-violet-200', label: 'Appointment Scheduled' },
  appointment_confirmed: { pill: 'bg-indigo-100 text-indigo-700 border border-indigo-200',  label: 'Appointment Confirmed' },
  closed:                { pill: 'bg-emerald-100 text-emerald-700 border border-emerald-200', label: 'Treated' },
}

function fmtElapsed(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}m ago` : `${h}h ago`
}

function effectiveStatus(log: { status: string; token_expires_at: string | null }): string {
  if (log.status === 'sent' && log.token_expires_at && new Date(log.token_expires_at) <= new Date()) {
    return 'expired'
  }
  return log.status
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  })
}

// ── Update Status Slide-Over ───────────────────────────────────────────────────

const STATUS_ACTIONS = [
  {
    status: 'contacted',
    label: 'Contacted Patient',
    desc: 'Mark that you have reached out to the patient',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
      </svg>
    ),
    iconBg: 'bg-blue-100 text-blue-600',
    border: 'border-blue-100 hover:border-blue-300 hover:bg-blue-50/50',
    hidden: (s: string) => ['contacted', 'appointment_scheduled'].includes(s),
  },
  {
    status: 'appointment_scheduled',
    label: 'Schedule Appointment',
    desc: 'Set a date and time for the patient visit',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
      </svg>
    ),
    iconBg: 'bg-violet-100 text-violet-600',
    border: 'border-violet-100 hover:border-violet-300 hover:bg-violet-50/50',
    hidden: (s: string) => s === 'appointment_scheduled',
  },
  {
    status: 'closed',
    label: 'Treatment Done',
    desc: 'Close the case — patient has been treated',
    icon: (
      <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    iconBg: 'bg-emerald-100 text-emerald-600',
    border: 'border-emerald-100 hover:border-emerald-300 hover:bg-emerald-50/50',
    hidden: () => false,
  },
]

function UpdateStatusSlideOver({
  log,
  onClose,
  onSuccess,
}: {
  log: OutreachLog
  onClose: () => void
  onSuccess: () => void
}) {
  const [note, setNote] = useState('')
  const [pendingStatus, setPendingStatus] = useState<string | null>(null)
  const [apptDate, setApptDate] = useState('')
  const [apptTime, setApptTime] = useState('')
  const [apptError, setApptError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const urgency = URGENCY[log.case.urgency]
  const visibleActions = STATUS_ACTIONS.filter(a => !a.hidden(log.case.status))

  async function handleUpdateStatus(status: string) {
    if (status === 'appointment_scheduled' && (!apptDate || !apptTime)) {
      setApptError('Please select a date and time.')
      return
    }
    setApptError(null)
    setSaving(true)
    const appointmentAt = status === 'appointment_scheduled' && apptDate && apptTime
      ? new Date(`${apptDate}T${apptTime}`).toISOString()
      : undefined
    try {
      await fetch(`/api/provider/cases/${log.case.id}/update-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          note: note.trim() || undefined,
          ...(appointmentAt ? { appointment_at: appointmentAt } : {}),
        }),
      })
      onSuccess()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      {/* Panel */}
      <div className="relative flex h-full w-full max-w-sm flex-col bg-white shadow-2xl">

        {/* Header — dark gradient matching page hero */}
        <div className="bg-gradient-to-r from-slate-800 via-slate-700 to-slate-800 px-5 py-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 mb-1">Update Case</p>
              <h3 className="text-lg font-bold text-white leading-tight">{log.case.case_number}</h3>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {urgency && (
                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border ${urgency.pill}`}>
                    {urgency.label}
                  </span>
                )}
                {CASE_STATUS[log.case.status] && (
                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border ${CASE_STATUS[log.case.status].pill}`}>
                    {CASE_STATUS[log.case.status].label}
                  </span>
                )}
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">

          {pendingStatus === 'appointment_scheduled' ? (
            /* ── Step 2: date & time ── */
            <div className="px-5 py-5 space-y-4">
              <div className="flex items-center gap-3 rounded-2xl bg-violet-50 border border-violet-200 px-4 py-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600">
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs font-bold text-violet-800">Schedule Appointment</p>
                  <p className="text-[11px] text-violet-600">Choose a date and time for the visit</p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Date <span className="text-red-500">*</span></label>
                  <DatePicker value={apptDate} onChange={setApptDate} placeholder="Select date" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Time <span className="text-red-500">*</span></label>
                  <TimePicker value={apptTime} onChange={setApptTime} />
                </div>
              </div>

              {apptError && (
                <p className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-600">{apptError}</p>
              )}

              {/* Note for appointment */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Note <span className="font-normal text-gray-400">(optional)</span>
                </label>
                <Textarea
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Confirmed via phone, patient should bring ID…"
                />
                <p className="text-right text-[10px] text-gray-400 mt-1">{note.length}/500</p>
              </div>
            </div>
          ) : (
            /* ── Step 1: action cards + note ── */
            <div className="px-5 py-5 space-y-4">
              {/* Note */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Note <span className="font-normal text-gray-400">(optional)</span>
                </label>
                <Textarea
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. Left voicemail, patient will call back…"
                />
                <p className="text-right text-[10px] text-gray-400 mt-1">{note.length}/500</p>
              </div>

              {/* Divider */}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-gray-100" />
                <span className="text-[10px] font-semibold uppercase tracking-widest text-gray-400">Choose action</span>
                <div className="flex-1 h-px bg-gray-100" />
              </div>

              {/* Action cards */}
              <div className="space-y-2">
                {visibleActions.map((action) => (
                  <button
                    key={action.status}
                    onClick={() => action.status === 'appointment_scheduled'
                      ? setPendingStatus('appointment_scheduled')
                      : handleUpdateStatus(action.status)
                    }
                    disabled={saving}
                    className={`w-full flex items-center gap-4 rounded-2xl border bg-white px-4 py-3.5 text-left transition-all disabled:opacity-50 disabled:cursor-not-allowed ${action.border}`}
                  >
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${action.iconBg}`}>
                      {action.icon}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900">{action.label}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{action.desc}</p>
                    </div>
                    <svg className="h-4 w-4 shrink-0 text-gray-300" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-gray-100 bg-gray-50/80 px-5 py-4 flex gap-2">
          {pendingStatus === 'appointment_scheduled' ? (
            <>
              <button
                onClick={() => { setPendingStatus(null); setApptDate(''); setApptTime(''); setApptError(null) }}
                className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 transition"
              >
                ← Back
              </button>
              <button
                onClick={() => handleUpdateStatus('appointment_scheduled')}
                disabled={saving}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-purple-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                {saving ? (
                  <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                ) : null}
                Confirm Appointment
              </button>
            </>
          ) : (
            <button
              onClick={onClose}
              className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-100 transition"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Component ──────────────────────────────────────────────────────────────────

export default function ProviderCasesPage() {
  const { issueLabels, outreachExpiryMinutes } = useLabels()
  const [logs, setLogs] = useState<OutreachLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState(0)
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  const [respondingId, setRespondingId] = useState<string | null>(null)
  const [updateLog, setUpdateLog] = useState<OutreachLog | null>(null)
  const [doctors, setDoctors] = useState<{ id: string; first_name: string; last_name: string }[] | null>(null)
  const [pickerLogId, setPickerLogId] = useState<string | null>(null)
  const [pickerDoctorId, setPickerDoctorId] = useState<string>('')
  const [assigningLogId, setAssigningLogId] = useState<string | null>(null)
  const [assignDoctorId, setAssignDoctorId] = useState<string>('')
  const [assignNote, setAssignNote] = useState<string>('')

  // Reassign / Return state
  const [reassignLogId, setReassignLogId] = useState<string | null>(null)
  const [reassignMode, setReassignMode] = useState<'transfer' | 'return' | null>(null)
  const [reassignDoctorId, setReassignDoctorId] = useState<string>('')
  const [reassignReason, setReassignReason] = useState<string>('doctor_unavailable')
  const [reassignBusy, setReassignBusy] = useState(false)

  const refresh = useCallback(() => setTick((t) => t + 1), [])

  const activeLog = activeCaseId ? logs.find((l) => l.case.id === activeCaseId) ?? null : null

  async function fetchDoctorsIfNeeded(): Promise<{ id: string; first_name: string; last_name: string }[]> {
    if (doctors !== null) return doctors
    const res = await fetch('/api/provider/doctors')
    const data = await res.json()
    setDoctors(data)
    return data
  }

  async function handleAcceptClick(log: OutreachLog) {
    setRespondingId(log.id)
    try {
      const docs = await fetchDoctorsIfNeeded()
      if (docs.length === 0) {
        setRespondingId(null)
        return
      }
      if (docs.length === 1) {
        await fetch(`/api/provider/cases/${log.case.id}/respond`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'accept' }),
        })
        refresh()
      } else {
        setRespondingId(null)
        setPickerLogId(log.id)
        setPickerDoctorId(docs[0].id)
      }
    } catch {
      setRespondingId(null)
    }
  }

  async function handleConfirmAccept(log: OutreachLog) {
    setRespondingId(log.id)
    setPickerLogId(null)
    try {
      await fetch(`/api/provider/cases/${log.case.id}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'accept', doctor_id: pickerDoctorId }),
      })
      refresh()
    } finally {
      setRespondingId(null)
    }
  }

  async function handleRespond(log: OutreachLog, action: 'decline') {
    setPickerLogId(null)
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

  async function handleAssignDoctor(log: OutreachLog) {
    setAssigningLogId(log.id)
    try {
      await fetch(`/api/provider/cases/${log.case.id}/assign-doctor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          doctor_id: assignDoctorId,
          ...(assignNote.trim() ? { reason: assignNote.trim() } : {}),
        }),
      })
      refresh()
    } finally {
      setAssigningLogId(null)
      setAssignDoctorId('')
      setAssignNote('')
    }
  }

  async function handleTransferDoctor(log: OutreachLog) {
    if (!reassignDoctorId) return
    setReassignBusy(true)
    try {
      await fetch(`/api/provider/cases/${log.case.id}/reassign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'transfer_doctor', doctor_id: reassignDoctorId, reason: reassignReason }),
      })
      setReassignLogId(null)
      setReassignMode(null)
      refresh()
    } finally {
      setReassignBusy(false)
    }
  }

  async function handleReturnToOps(log: OutreachLog) {
    setReassignBusy(true)
    try {
      await fetch(`/api/provider/cases/${log.case.id}/reassign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'return_to_ops', reason: reassignReason }),
      })
      setReassignLogId(null)
      setReassignMode(null)
      refresh()
    } finally {
      setReassignBusy(false)
    }
  }

  useEffect(() => {
    fetch('/api/provider/doctors')
      .then(r => r.json())
      .then(d => setDoctors(d))
      .catch(() => null)
  }, [])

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

  const activeTabDef = TABS[activeTab]
  const filtered = activeTabDef?.filter == null
    ? logs
    : activeTabDef.by === 'case'
      ? logs.filter((l) => l.case.status === activeTabDef.filter)
      : logs.filter((l) => effectiveStatus(l) === activeTabDef.filter)

  // Per-tab counts for badges
  const counts: Record<string, number> = {
    all:                   logs.length,
    sent:                  logs.filter(l => effectiveStatus(l) === 'sent').length,
    accepted:              logs.filter(l => effectiveStatus(l) === 'accepted').length,
    declined:              logs.filter(l => effectiveStatus(l) === 'declined').length,
    expired:               logs.filter(l => effectiveStatus(l) === 'expired').length,
    contacted:             logs.filter(l => l.case.status === 'contacted').length,
    appointment_scheduled: logs.filter(l => l.case.status === 'appointment_scheduled').length,
    closed:                logs.filter(l => l.case.status === 'closed').length,
  }
  const pendingCount = counts.sent

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200">

      {/* ── Hero header ─────────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-700 via-slate-600 to-slate-700 px-6 pt-8 pb-20 sm:px-8">
        <div className="absolute -top-8 -right-8 h-48 w-48 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
        <div className="absolute bottom-0 left-1/4 h-28 w-28 rounded-full bg-teal-500/10 blur-xl" aria-hidden="true" />

        <div className="relative">
          <p className="text-slate-300 text-xs font-semibold uppercase tracking-widest mb-1">Provider Portal</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">My Cases</h1>
          <p className="mt-1 text-slate-300 text-sm">Cases you&apos;ve been matched to or notified about</p>

          {/* Quick stat pills */}
          <div className="mt-5 flex flex-wrap gap-2">
            {[
              { label: 'Total',    value: counts.all,      color: 'bg-white/20 text-white border-white/30' },
              { label: 'Pending',  value: counts.sent,     color: pendingCount > 0 ? 'bg-amber-400/90 text-amber-900 border-amber-300/50' : 'bg-white/20 text-white border-white/30' },
              { label: 'Accepted', value: counts.accepted, color: 'bg-teal-400/90 text-teal-900 border-teal-300/50' },
              { label: 'Declined', value: counts.declined, color: 'bg-white/20 text-white border-white/30' },
            ].map(({ label, value, color }) => (
              <span key={label} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold backdrop-blur-sm ${color}`}>
                <span className="text-sm font-bold">{value}</span>
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── Content ─────────────────────────────────────────────────────────── */}
      <div className="relative px-4 sm:px-6 -mt-12 pb-12 space-y-4">

        {/* ── Pending alert banner ──────────────────────────────────────── */}
        {pendingCount > 0 && !loading && (
          <div className="rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 shadow-xl px-5 py-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-md shrink-0">
              <svg className="h-5 w-5 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-900">
                {pendingCount} pending case{pendingCount !== 1 ? 's' : ''} need{pendingCount === 1 ? 's' : ''} your response
              </p>
              <p className="text-xs text-amber-700 mt-0.5">Respond quickly — cases are reassigned after {outreachExpiryMinutes} minutes</p>
            </div>
            <button
              onClick={() => setActiveTab(1)}
              className="shrink-0 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200"
            >
              View
            </button>
          </div>
        )}

        {/* ── Main card ─────────────────────────────────────────────────── */}
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-xl overflow-hidden">

          {/* Pill tabs */}
          <div
            className="flex items-center gap-1.5 p-3 overflow-x-auto scrollbar-none border-b border-gray-100"
            role="tablist"
            aria-label="Filter cases by status"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {TABS.map(({ label, filter: f }, idx) => {
              const count = f === null ? counts.all : (counts[f] ?? 0)
              const isActive = activeTab === idx
              return (
                <button
                  key={idx}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(idx)}
                  className={`shrink-0 flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500 ${
                    isActive
                      ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-md'
                      : 'bg-white/70 text-gray-600 hover:bg-white hover:text-gray-900 border border-white/80'
                  }`}
                  style={{ minHeight: '36px' }}
                >
                  {label}
                  {count > 0 && (
                    <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                      {count}
                    </span>
                  )}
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

          {/* ── Loading ─────────────────────────────────────────────────── */}
          {loading && filtered.length === 0 && (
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

          {/* ── Empty state ──────────────────────────────────────────────── */}
          {!loading && filtered.length === 0 && (
            <div className="py-16 flex flex-col items-center gap-3 text-center px-6">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto">
                <svg className="h-7 w-7 text-slate-400" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                </svg>
              </div>
              <p className="text-sm font-medium text-gray-700">No {TABS[activeTab].label.toLowerCase()} cases</p>
              <p className="text-xs text-gray-500 max-w-xs">
                {activeTab === 0
                  ? 'You haven\'t received any case outreach yet.'
                  : `No cases in the "${TABS[activeTab].label}" category right now.`}
              </p>
            </div>
          )}

          {/* ── Case rows ────────────────────────────────────────────────── */}
          {filtered.length > 0 && (
            <div className="divide-y divide-gray-100/80">
              {filtered.map((log) => {
                const urgency = URGENCY[log.case.urgency] ?? URGENCY.next_day
                const displayStatus = effectiveStatus(log)
                const outreach = OUTREACH[displayStatus] ?? { pill: 'bg-slate-100 text-slate-500 border border-slate-200', label: displayStatus }
                const isPending = displayStatus === 'sent'
                const isResponding = respondingId === log.id

                return (
                  <div
                    key={log.id}
                    className={`relative flex gap-0 transition-colors ${isPending ? 'bg-amber-50/30' : 'hover:bg-white/60'}`}
                  >
                    {/* Left accent bar */}
                    <div className={`w-1 shrink-0 rounded-l-none ${urgency.bar} opacity-80`} aria-hidden="true" />

                    <div className="flex-1 px-4 py-4 sm:px-5">
                      {/* Top row: case number + badges */}
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            onClick={() => setActiveCaseId(log.case.id)}
                            className="font-mono text-xs font-bold text-gray-800 bg-gray-100 hover:bg-indigo-100 hover:text-indigo-700 rounded-md px-2 py-0.5 transition-colors"
                          >
                            {log.case.case_number}
                          </button>
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${urgency.pill}`}>
                            {urgency.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${outreach.pill}`}>
                            {outreach.label}
                          </span>
                          {CASE_STATUS[log.case.status] && (
                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold shadow-sm ${CASE_STATUS[log.case.status].pill}`}>
                              {CASE_STATUS[log.case.status].label}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Issue */}
                      <p className="mt-1.5 text-sm font-medium text-gray-800">
                        {log.case.issue_categories.map((i) => issueLabels[i] ?? i).join(', ')}
                      </p>

                      {/* Meta row */}
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-gray-500">
                        <span>ZIP {log.case.patient_zip}</span>
                        <span className="text-gray-300">·</span>
                        <span className="uppercase tracking-wide">{log.channel}</span>
                        <span className="text-gray-300">·</span>
                        <span>{fmtElapsed(log.sent_at)}</span>
                        {log.responded_at && (
                          <>
                            <span className="text-gray-300">·</span>
                            <span>Responded {fmtDate(log.responded_at)}</span>
                          </>
                        )}
                      </div>

                      {/* Last note */}
                      {log.case.last_note && (
                        <p className="mt-2 flex items-start gap-1.5 text-xs text-slate-500 italic">
                          <svg className="h-3.5 w-3.5 shrink-0 mt-px text-slate-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
                          </svg>
                          {log.case.last_note}
                        </p>
                      )}

                      {/* Pending actions */}
                      {isPending && pickerLogId !== log.id && (
                        <div className="mt-3 flex gap-2">
                          <button
                            onClick={() => handleAcceptClick(log)}
                            disabled={isResponding}
                            className="flex-1 sm:flex-none rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-5 py-2 text-xs font-semibold text-white shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isResponding ? (
                              <span className="flex items-center justify-center gap-1.5">
                                <svg className="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                </svg>
                                Saving…
                              </span>
                            ) : '✓ Accept case'}
                          </button>
                          <button
                            onClick={() => handleRespond(log, 'decline')}
                            disabled={isResponding}
                            className="flex-1 sm:flex-none rounded-xl bg-white/80 backdrop-blur-sm border border-slate-200 px-5 py-2 text-xs font-semibold text-slate-600 hover:bg-white hover:border-slate-300 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Decline
                          </button>
                          <button
                            onClick={() => setActiveCaseId(log.case.id)}
                            className="rounded-xl bg-white/80 backdrop-blur-sm border border-teal-200 px-4 py-2 text-xs font-semibold text-teal-600 hover:bg-teal-50 transition-all duration-200"
                          >
                            Details
                          </button>
                        </div>
                      )}

                      {/* Doctor picker (multi-doctor accept) */}
                      {isPending && pickerLogId === log.id && doctors && (
                        <div className="mt-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-2">
                          <p className="text-xs font-semibold text-teal-800">Select a doctor for this case</p>
                          <Select
                            value={pickerDoctorId}
                            onChange={setPickerDoctorId}
                            options={doctors.map(d => ({ value: d.id, label: `Dr. ${d.first_name} ${d.last_name}` }))}
                            aria-label="Select doctor"
                          />
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleConfirmAccept(log)}
                              disabled={isResponding}
                              className="flex-1 rounded-lg bg-gradient-to-r from-teal-500 to-emerald-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              Confirm Accept
                            </button>
                            <button
                              onClick={() => setPickerLogId(null)}
                              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Non-pending actions */}
                      {!isPending && (
                        <div className="mt-2 flex items-center gap-3 flex-wrap">
                          <button
                            onClick={() => setActiveCaseId(log.case.id)}
                            className="text-xs font-medium text-teal-600 hover:text-teal-800 transition-colors"
                          >
                            View details →
                          </button>
                          {log.status === 'accepted' && log.case.status !== 'closed' && (
                            <button
                              onClick={() => setUpdateLog(log)}
                              className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition-all duration-200"
                            >
                              Update status
                            </button>
                          )}
                          {log.status === 'accepted' && doctors && doctors.length > 1 && (
                            assigningLogId === log.id ? (
                              <div className="mt-1 w-full rounded-xl border border-slate-200 bg-white/80 p-3 space-y-2">
                                <p className="text-xs font-semibold text-gray-700">
                                  {log.doctor ? 'Change assigned doctor' : 'Assign a doctor'}
                                </p>
                                <Select
                                  value={assignDoctorId}
                                  onChange={setAssignDoctorId}
                                  options={doctors.map(d => ({ value: d.id, label: `Dr. ${d.first_name} ${d.last_name}` }))}
                                  aria-label="Select doctor"
                                />
                                <Textarea
                                  rows={2}
                                  maxLength={500}
                                  value={assignNote}
                                  onChange={e => setAssignNote(e.target.value)}
                                  placeholder={log.doctor ? `Reason for change (optional)…` : `Note (optional)…`}
                                />
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => handleAssignDoctor(log)}
                                    disabled={!!assigningLogId && assigningLogId !== log.id}
                                    className="rounded-lg bg-gradient-to-r from-teal-500 to-emerald-600 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                                  >
                                    {log.doctor ? 'Change' : 'Assign'}
                                  </button>
                                  <button
                                    onClick={() => { setAssigningLogId(null); setAssignNote('') }}
                                    className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                onClick={() => {
                                  fetchDoctorsIfNeeded().then(d => {
                                    const current = log.doctor ? d.find(x => x.id === log.doctor!.id)?.id ?? d[0]?.id ?? '' : d[0]?.id ?? ''
                                    setAssignDoctorId(current)
                                  })
                                  setAssigningLogId(log.id)
                                  setAssignNote('')
                                }}
                                className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-all duration-200 ${
                                  log.doctor
                                    ? 'border-slate-200 bg-white/70 text-slate-600 hover:bg-slate-50'
                                    : 'border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100'
                                }`}
                              >
                                {log.doctor ? `Dr. ${log.doctor.last_name} · Change` : 'Assign doctor'}
                              </button>
                            )
                          )}
                        </div>
                      )}

                      {/* ── Reassign / Return ─────────────────────────────── */}
                      {!isPending && log.status === 'accepted' && log.case.status !== 'closed' && (
                        reassignLogId === log.id ? (
                          <div className="mt-2 w-full rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
                            {reassignMode === null && (
                              <div className="flex gap-2">
                                {doctors && doctors.length > 1 && (
                                  <button
                                    onClick={() => {
                                      setReassignDoctorId(doctors[0]?.id ?? '')
                                      setReassignMode('transfer')
                                    }}
                                    className="flex-1 rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition"
                                  >
                                    Transfer doctor
                                  </button>
                                )}
                                <button
                                  onClick={() => setReassignMode('return')}
                                  className="flex-1 rounded-lg border border-orange-200 bg-white px-3 py-1.5 text-xs font-semibold text-orange-800 hover:bg-orange-100 transition"
                                >
                                  Return to Ops
                                </button>
                                <button
                                  onClick={() => { setReassignLogId(null); setReassignMode(null) }}
                                  className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-500 hover:bg-gray-50 transition"
                                >
                                  ✕
                                </button>
                              </div>
                            )}

                            {reassignMode === 'transfer' && (
                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-amber-900">Transfer to different doctor</p>
                                <Select
                                  value={reassignDoctorId}
                                  onChange={setReassignDoctorId}
                                  options={(doctors ?? []).map(d => ({ value: d.id, label: `Dr. ${d.first_name} ${d.last_name}` }))}
                                  aria-label="Select doctor"
                                />
                                <Select
                                  value={reassignReason}
                                  onChange={setReassignReason}
                                  options={[
                                    { value: 'doctor_unavailable',  label: 'Doctor unavailable' },
                                    { value: 'specialty_mismatch',  label: 'Specialty mismatch' },
                                    { value: 'capacity_exceeded',   label: 'Capacity exceeded' },
                                    { value: 'scheduling_conflict', label: 'Scheduling conflict' },
                                    { value: 'other',               label: 'Other' },
                                  ]}
                                  aria-label="Reason"
                                />
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => handleTransferDoctor(log)}
                                    disabled={reassignBusy}
                                    className="flex-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                                  >
                                    {reassignBusy ? 'Transferring…' : 'Transfer'}
                                  </button>
                                  <button
                                    onClick={() => setReassignMode(null)}
                                    className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600"
                                  >
                                    Back
                                  </button>
                                </div>
                              </div>
                            )}

                            {reassignMode === 'return' && (
                              <div className="space-y-2">
                                <p className="text-xs font-semibold text-orange-900">Return case to Ops?</p>
                                <Select
                                  value={reassignReason}
                                  onChange={setReassignReason}
                                  options={[
                                    { value: 'doctor_unavailable',  label: 'Doctor unavailable' },
                                    { value: 'specialty_mismatch',  label: 'Specialty mismatch' },
                                    { value: 'capacity_exceeded',   label: 'Capacity exceeded' },
                                    { value: 'scheduling_conflict', label: 'Scheduling conflict' },
                                    { value: 'other',               label: 'Other' },
                                  ]}
                                  aria-label="Reason"
                                />
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => handleReturnToOps(log)}
                                    disabled={reassignBusy}
                                    className="flex-1 rounded-lg bg-gradient-to-r from-orange-500 to-red-500 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                                  >
                                    {reassignBusy ? 'Returning…' : 'Confirm Return'}
                                  </button>
                                  <button
                                    onClick={() => setReassignMode(null)}
                                    className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600"
                                  >
                                    Back
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <button
                            onClick={() => { setReassignLogId(log.id); setReassignMode(null); setReassignReason('doctor_unavailable') }}
                            className="mt-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition-all duration-200"
                          >
                            Reassign / Return
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer note */}
        {!loading && logs.length > 0 && (
          <p className="text-center text-xs text-gray-400">Refreshes every 15 seconds · {logs.length} total record{logs.length !== 1 ? 's' : ''}</p>
        )}
      </div>

      {/* Case slide-over */}
      {activeCaseId && (
        <CaseSlideOver
          caseId={activeCaseId}
          onClose={() => setActiveCaseId(null)}
          isProviderView
          providerLogId={activeLog?.status === 'sent' ? activeLog.id : undefined}
          providerOutreachStatus={activeLog?.status}
          onRespond={() => { setActiveCaseId(null); refresh() }}
          onCaseRemoved={() => { setActiveCaseId(null); refresh() }}
        />
      )}

      {/* Update status slide-over */}
      {updateLog && (
        <UpdateStatusSlideOver
          log={updateLog}
          onClose={() => setUpdateLog(null)}
          onSuccess={refresh}
        />
      )}
    </div>
  )
}
