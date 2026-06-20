'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface Props {
  caseId: string
  status: string
  hasSurvey: boolean
}

type Action = 'confirm' | 'cancel' | 'reschedule' | 'survey'

export default function PatientCaseActions({ caseId, status, hasSurvey }: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState<Action | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [showReschedule, setShowReschedule] = useState(false)
  const [showSurvey, setShowSurvey] = useState(false)
  const [preferredTime, setPreferredTime] = useState('')
  const [rescheduleReason, setRescheduleReason] = useState('')
  const [rating, setRating] = useState(0)
  const [receivedTreatment, setReceivedTreatment] = useState<boolean | null>(null)
  const [wouldRecommend, setWouldRecommend] = useState<boolean | null>(null)
  const [comments, setComments] = useState('')

  const confirmableStatuses = ['appointment_scheduled', 'handed_off', 'contacted']
  const cancelableStatuses = [
    'appointment_scheduled', 'appointment_confirmed', 'handed_off',
    'contacted', 'provider_accepted', 'doctor_assigned',
  ]
  const rescheduleableStatuses = ['appointment_scheduled', 'appointment_confirmed', 'handed_off', 'contacted']
  const surveyStatuses = ['closed', 'appointment_confirmed', 'handed_off']

  const canConfirm = confirmableStatuses.includes(status)
  const canCancel = cancelableStatuses.includes(status)
  const canReschedule = rescheduleableStatuses.includes(status)
  const canSurvey = surveyStatuses.includes(status) && !hasSurvey

  if (!canConfirm && !canCancel && !canReschedule && !canSurvey) return null

  async function doAction(action: Action, body?: object) {
    setLoading(action)
    setError(null)
    setSuccess(null)
    try {
      const res = await fetch(`/api/patient/cases/${caseId}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body ?? {}),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setError(data.error ?? 'Something went wrong. Please try again.')
        return
      }
      const labels: Record<Action, string> = {
        confirm: 'Appointment confirmed.',
        cancel: 'Your request has been cancelled.',
        reschedule: 'Reschedule request sent.',
        survey: 'Thank you for your feedback!',
      }
      setSuccess(labels[action])
      setShowReschedule(false)
      setShowSurvey(false)
      router.refresh()
    } finally {
      setLoading(null)
    }
  }

  return (
    <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 shadow-md p-5 space-y-4">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Actions</p>

      {success && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">
          {success}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {canConfirm && (
          <button
            onClick={() => doAction('confirm')}
            disabled={loading !== null}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50 transition-all"
          >
            {loading === 'confirm' ? 'Confirming…' : 'Confirm Appointment'}
          </button>
        )}
        {canReschedule && (
          <button
            onClick={() => setShowReschedule(true)}
            disabled={loading !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50 transition-all"
          >
            Request Reschedule
          </button>
        )}
        {canCancel && (
          <button
            onClick={() => doAction('cancel')}
            disabled={loading !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 shadow-sm hover:bg-red-100 disabled:opacity-50 transition-all"
          >
            {loading === 'cancel' ? 'Cancelling…' : 'Cancel Request'}
          </button>
        )}
        {canSurvey && !showSurvey && (
          <button
            onClick={() => setShowSurvey(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 shadow-sm hover:bg-indigo-100 transition-all"
          >
            Leave Feedback
          </button>
        )}
      </div>

      {/* Reschedule form */}
      {showReschedule && (
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 space-y-3">
          <p className="text-sm font-semibold text-gray-800">Request Reschedule</p>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Preferred time</label>
            <input
              type="text"
              value={preferredTime}
              onChange={e => setPreferredTime(e.target.value)}
              placeholder="e.g. Tuesday afternoon, after 3pm"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Reason (optional)</label>
            <input
              type="text"
              value={rescheduleReason}
              onChange={e => setRescheduleReason(e.target.value)}
              placeholder="e.g. Work conflict"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => doAction('reschedule', { preferred_time: preferredTime, reason: rescheduleReason || undefined })}
              disabled={!preferredTime.trim() || loading !== null}
              className="rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-teal-600 hover:to-emerald-700 disabled:opacity-50 transition-all"
            >
              {loading === 'reschedule' ? 'Sending…' : 'Send Request'}
            </button>
            <button
              onClick={() => setShowReschedule(false)}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-all"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Survey form */}
      {showSurvey && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-4">
          <p className="text-sm font-semibold text-gray-800">How was your experience?</p>

          {/* Star rating */}
          <div>
            <p className="text-xs font-medium text-gray-600 mb-2">Rate your experience</p>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map(n => (
                <button
                  key={n}
                  onClick={() => setRating(n)}
                  className={`text-2xl transition-colors ${n <= rating ? 'text-amber-400' : 'text-gray-300 hover:text-amber-300'}`}
                  aria-label={`${n} star${n !== 1 ? 's' : ''}`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>

          {/* Received treatment */}
          <div>
            <p className="text-xs font-medium text-gray-600 mb-2">Did you receive treatment?</p>
            <div className="flex gap-2">
              {([true, false] as const).map(val => (
                <button
                  key={String(val)}
                  onClick={() => setReceivedTreatment(val)}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold border transition-all ${
                    receivedTreatment === val
                      ? 'bg-teal-500 text-white border-teal-500'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-teal-400'
                  }`}
                >
                  {val ? 'Yes' : 'No'}
                </button>
              ))}
            </div>
          </div>

          {/* Would recommend */}
          <div>
            <p className="text-xs font-medium text-gray-600 mb-2">Would you recommend this provider?</p>
            <div className="flex gap-2">
              {([true, false] as const).map(val => (
                <button
                  key={String(val)}
                  onClick={() => setWouldRecommend(val)}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold border transition-all ${
                    wouldRecommend === val
                      ? 'bg-teal-500 text-white border-teal-500'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-teal-400'
                  }`}
                >
                  {val ? 'Yes' : 'No'}
                </button>
              ))}
            </div>
          </div>

          {/* Comments */}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Additional comments (optional)</label>
            <textarea
              value={comments}
              onChange={e => setComments(e.target.value)}
              rows={3}
              placeholder="Any other feedback…"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none"
            />
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => doAction('survey', {
                rating,
                received_treatment: receivedTreatment,
                would_recommend: wouldRecommend,
                comments: comments || undefined,
              })}
              disabled={rating === 0 || receivedTreatment === null || wouldRecommend === null || loading !== null}
              className="rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 transition-all"
            >
              {loading === 'survey' ? 'Submitting…' : 'Submit Feedback'}
            </button>
            <button
              onClick={() => setShowSurvey(false)}
              className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-all"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
