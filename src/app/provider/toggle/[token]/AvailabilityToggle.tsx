'use client'

import { useState, useId } from 'react'

interface Props {
  token: string
  providerId: string
  initialAvailable: boolean
  initialNote: string
  lastUpdated: string | null
}

export default function AvailabilityToggle({
  token,
  initialAvailable,
  initialNote,
  lastUpdated,
}: Props) {
  const uid = useId()
  const [available, setAvailable] = useState(initialAvailable)
  const [note, setNote] = useState(initialNote)
  const [isSaving, setIsSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(lastUpdated)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  async function toggle(next: boolean) {
    if (isSaving) return
    setIsSaving(true)
    setError(null)
    setSuccessMsg(null)

    try {
      const res = await fetch(`/api/providers/availability/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ available: next, note: note.trim() || undefined }),
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error ?? 'Update failed')
      }

      const data = await res.json()
      setAvailable(data.available)
      setSavedAt(data.updated_at)
      setSuccessMsg(
        next
          ? 'You are now marked as available for emergency cases.'
          : 'You are now marked as unavailable. You won\'t receive new case requests.'
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setIsSaving(false)
    }
  }

  const formattedTime = savedAt
    ? new Date(savedAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : null

  return (
    <div className="bg-white/80 backdrop-blur-sm border border-white/50 rounded-2xl shadow-xl p-6">
      {/* Current status */}
      <div className="mb-6 text-center">
        <p className="text-sm font-medium text-slate-500 mb-2">Current status</p>
        <div
          className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-base font-bold shadow-sm ${
            available
              ? 'bg-gradient-to-r from-teal-100 to-emerald-100 text-teal-800'
              : 'bg-slate-100 text-slate-600'
          }`}
          aria-live="polite"
          aria-label={`Current status: ${available ? 'Available' : 'Unavailable'}`}
        >
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              available ? 'bg-teal-500' : 'bg-slate-400'
            }`}
            aria-hidden="true"
          />
          {available ? 'Available' : 'Unavailable'}
        </div>
        {formattedTime && (
          <p className="mt-2 text-xs text-slate-400">Last updated {formattedTime}</p>
        )}
      </div>

      {/* Success / error messages */}
      {successMsg && (
        <div
          role="status"
          className="mb-4 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-700"
        >
          {successMsg}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Optional note */}
      <div className="mb-5">
        <label
          htmlFor={`${uid}-note`}
          className="block text-sm font-medium text-slate-700 mb-1"
        >
          Note <span className="font-normal text-slate-400">(optional)</span>
        </label>
        <textarea
          id={`${uid}-note`}
          rows={2}
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Extractions only today, back at 2 PM…"
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
          aria-describedby={`${uid}-note-hint`}
        />
        <p id={`${uid}-note-hint`} className="mt-1 text-right text-xs text-slate-400">
          {note.length}/200
        </p>
      </div>

      {/* Toggle buttons */}
      <div className="grid grid-cols-2 gap-3" role="group" aria-label="Availability toggle">
        <button
          type="button"
          disabled={isSaving || available}
          onClick={() => toggle(true)}
          aria-pressed={available}
          className={`rounded-xl px-4 py-3.5 text-sm font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
            available
              ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white ring-2 ring-teal-500 ring-offset-2'
              : 'bg-teal-50/80 text-teal-700 hover:bg-teal-100 border border-teal-200 backdrop-blur-sm'
          } disabled:cursor-not-allowed`}
        >
          {isSaving && !available ? (
            <span className="flex items-center justify-center gap-1.5">
              <Spinner /> Saving…
            </span>
          ) : (
            '✓ Available'
          )}
        </button>

        <button
          type="button"
          disabled={isSaving || !available}
          onClick={() => toggle(false)}
          aria-pressed={!available}
          className={`rounded-xl px-4 py-3.5 text-sm font-semibold transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600 ${
            !available
              ? 'bg-gradient-to-r from-slate-600 to-slate-700 text-white ring-2 ring-slate-600 ring-offset-2'
              : 'bg-white/70 backdrop-blur-sm border border-slate-200 text-slate-600 hover:bg-white/90'
          } disabled:cursor-not-allowed`}
        >
          {isSaving && available ? (
            <span className="flex items-center justify-center gap-1.5">
              <Spinner /> Saving…
            </span>
          ) : (
            '✗ Unavailable'
          )}
        </button>
      </div>

      <p className="mt-4 text-center text-xs text-slate-400">
        Tap to update — changes take effect immediately
      </p>
    </div>
  )
}

function Spinner() {
  return (
    <svg
      className="h-3.5 w-3.5 animate-spin"
      aria-hidden="true"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  )
}
