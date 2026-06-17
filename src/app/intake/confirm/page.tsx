'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'

// ── Types ──────────────────────────────────────────────────────────────────────

interface ProviderOption {
  id: string
  practice_name: string
  dentist_first: string
  dentist_last: string
  address_city: string
  address_state: string
  emergency_services: string[]
  distance_miles: number
}

interface CaseStatus {
  status: string
  case_number: string
  needs_selection: boolean
  has_active_outreach: boolean
  has_prior_decline: boolean
  has_expired_outreach: boolean
  selection_providers: ProviderOption[]
  current_outreach: { practice_name: string; notified_at: string } | null
  accepted_provider: {
    practice_name: string
    dentist_first: string
    dentist_last: string
  } | null
}

const SERVICE_LABEL: Record<string, string> = {
  tooth_pain: 'Tooth pain',
  swelling_infection: 'Swelling',
  broken_tooth: 'Broken tooth',
  bleeding: 'Bleeding',
  extraction: 'Extraction',
  root_canal: 'Root canal',
  other_emergency: 'Emergency',
}

// ── Inner component ───────────────────────────────────────────────────────────

function ConfirmInner() {
  const searchParams = useSearchParams()
  const caseId = searchParams.get('caseId') ?? ''
  const caseNumber = decodeURIComponent(searchParams.get('caseNumber') ?? '')

  const [caseStatus, setCaseStatus] = useState<CaseStatus | null>(null)
  const [statusLoading, setStatusLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  async function fetchStatus(): Promise<CaseStatus | null> {
    try {
      const res = await fetch(`/api/cases/${caseId}/status`)
      if (!res.ok) return null
      return (await res.json()) as CaseStatus
    } catch {
      return null
    }
  }

  // Fetch + poll while case is pending
  useEffect(() => {
    if (!caseId) return
    let cancelled = false

    async function poll() {
      const data = await fetchStatus()
      if (!cancelled && data) setCaseStatus(data)
      if (!cancelled) setStatusLoading(false)
    }

    poll()
    const timer = setInterval(poll, 15_000)
    return () => { cancelled = true; clearInterval(timer) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId])

  async function handleConfirm() {
    if (!selectedId || !caseId) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await fetch(`/api/cases/${caseId}/select-provider`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerId: selectedId }),
      })
      if (!res.ok) {
        setSubmitError('Something went wrong. Please try again.')
        return
      }
      window.sessionStorage.removeItem('upic_case_result')
      const updated = await fetchStatus()
      if (updated) setCaseStatus(updated)
    } catch {
      setSubmitError('Network error. Please check your connection.')
    } finally {
      setSubmitting(false)
    }
  }

  // ── Loading ─────────────────────────────────────────────────────────────────
  if (statusLoading) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center">
        <svg className="h-8 w-8 animate-spin text-teal-600" fill="none" viewBox="0 0 24 24" aria-label="Loading">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </main>
    )
  }

  // ── Not found ───────────────────────────────────────────────────────────────
  if (!caseStatus) {
    return (
      <StatusCard icon="warn" title="Case not found" caseNumber={caseNumber}>
        <p className="mt-2 text-sm text-slate-500">
          We couldn't locate this case. The link may be incorrect.
        </p>
        <Link href="/intake" className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-teal-600 px-6 py-3 text-sm font-semibold text-white hover:bg-teal-700 transition">
          Start a new request
        </Link>
      </StatusCard>
    )
  }

  const { status, accepted_provider } = caseStatus
  const displayCaseNumber = caseStatus.case_number || caseNumber

  // ── Provider accepted ───────────────────────────────────────────────────────
  if (status === 'provider_accepted' && accepted_provider) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-teal-100" aria-hidden="true">
              <svg className="h-8 w-8 text-teal-600" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Provider accepted!</h1>
            <p className="mt-2 text-slate-500 text-sm">
              <strong>{accepted_provider.practice_name}</strong> — Dr. {accepted_provider.dentist_first} {accepted_provider.dentist_last} — has accepted your case and will be in touch shortly.
            </p>
            <CaseNumberBadge caseNumber={displayCaseNumber} />
            <div className="mt-6 space-y-4 text-left">
              <TimelineStep step={1} title="Request submitted" done />
              <TimelineStep step={2} title="Provider matched" done />
              <TimelineStep step={3} title="Provider accepted" done />
              <TimelineStep step={4} title="Provider will contact you" description="Expect a call or message soon." highlight />
            </div>
            <WaitAdvisory />
          </div>
        </div>
      </main>
    )
  }

  // ── Waiting for provider response ───────────────────────────────────────────
  if (status === 'provider_accepted') {
    // accepted but no provider details (shouldn't happen, but graceful fallback)
    return (
      <StatusCard icon="check" title="Case accepted" caseNumber={displayCaseNumber}>
        <p className="mt-2 text-sm text-slate-500">A provider has accepted your case and will contact you shortly.</p>
        <WaitAdvisory />
      </StatusCard>
    )
  }

  // ── Outreach pending ─────────────────────────────────────────────────────────
  if (status === 'matched_outreach_pending') {
    const { needs_selection, selection_providers, current_outreach, has_prior_decline, has_expired_outreach, has_active_outreach } = caseStatus

    // ── Initial selection — no outreach started yet ─────────────────────────
    if (needs_selection && selection_providers.length > 0) {
      return (
        <main className="min-h-screen bg-slate-50 py-8 px-4">
          <div className="mx-auto max-w-xl">
            <div className="mb-6 text-center">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-teal-100 mb-3" aria-hidden="true">
                <svg className="h-6 w-6 text-teal-700" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-slate-900">Available dentists near you</h1>
              <p className="mt-1 text-slate-500 text-sm">Select a provider and we&apos;ll contact them right away</p>
              {displayCaseNumber && (
                <span className="mt-2 inline-flex items-center rounded-full bg-slate-100 px-3 py-0.5 text-xs font-medium text-slate-600">
                  Case {displayCaseNumber}
                </span>
              )}
            </div>

            <div className="space-y-3 mb-6">
              {selection_providers.map((p) => {
                const isSelected = selectedId === p.id
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`w-full text-left rounded-xl border bg-white p-4 shadow-sm transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600 ${
                      isSelected ? 'border-teal-500 ring-2 ring-teal-200' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-slate-900 text-sm">{p.practice_name}</p>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-700">
                              <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                              </svg>
                              Selected
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Dr. {p.dentist_first} {p.dentist_last} · {p.address_city}, {p.address_state}
                        </p>
                        <p className="text-xs font-medium text-teal-600 mt-1">{p.distance_miles} miles away</p>
                      </div>
                      <div
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                          isSelected ? 'border-teal-600 bg-teal-600' : 'border-slate-300 bg-white'
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected && (
                          <svg className="h-3 w-3 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                          </svg>
                        )}
                      </div>
                    </div>
                    {p.emergency_services.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-3">
                        {p.emergency_services.slice(0, 4).map((s) => (
                          <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                            {SERVICE_LABEL[s] ?? s}
                          </span>
                        ))}
                        {p.emergency_services.length > 4 && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                            +{p.emergency_services.length - 4} more
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>

            <p className="mb-4 text-center text-xs text-slate-400">
              Your contact info is only shared with the provider once you confirm
            </p>

            {submitError && (
              <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {submitError}
              </div>
            )}

            <button
              onClick={handleConfirm}
              disabled={!selectedId || submitting}
              className="w-full rounded-xl bg-teal-600 px-6 py-4 text-base font-semibold text-white shadow-sm transition hover:bg-teal-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ minHeight: '56px' }}
            >
              {submitting ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="h-4 w-4 animate-spin" aria-hidden="true" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Sending request…
                </span>
              ) : selectedId ? 'Confirm selection' : 'Select a provider above'}
            </button>
          </div>
        </main>
      )
    }

    // ── System is contacting providers in ranked order ──────────────────────

    const title = has_active_outreach
      ? 'Contacting a provider'
      : has_prior_decline || has_expired_outreach
        ? 'Searching for the next provider'
        : 'Finding a provider near you'

    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">

            {/* Animated icon */}
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-teal-50" aria-hidden="true">
              <svg className="h-8 w-8 text-teal-600 animate-spin" style={{ animationDuration: '3s' }} fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            </div>

            <h1 className="text-2xl font-bold text-slate-900">{title}</h1>

            {/* Show which provider is being contacted */}
            {current_outreach ? (
              <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 px-5 py-4">
                <p className="text-xs font-semibold uppercase tracking-widest text-teal-600">Currently notifying</p>
                <p className="mt-1 text-lg font-bold text-teal-800">{current_outreach.practice_name}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Notified {fmtElapsed(current_outreach.notified_at)} · up to 60 min to respond
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-500">
                {has_prior_decline || has_expired_outreach
                  ? 'A previous provider was unavailable. We\'re automatically contacting the next best match.'
                  : 'We\'re identifying the best available dentist near you.'}
              </p>
            )}

            {displayCaseNumber && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-5 py-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-500">Your case</p>
                <p className="mt-0.5 text-xl font-bold tracking-tight text-slate-800">{displayCaseNumber}</p>
              </div>
            )}

            <div className="mt-6 space-y-3 text-left">
              <TimelineStep step={1} title="Request submitted" done />
              <TimelineStep step={2} title="Provider notified" done={!!current_outreach} highlight={!current_outreach} />
              <TimelineStep step={3} title="Awaiting confirmation" highlight={!!current_outreach} />
            </div>

            <WaitAdvisory />
            <p className="mt-4 text-center text-xs text-slate-400 animate-pulse">Checking for updates every 15 seconds…</p>
          </div>
        </div>
      </main>
    )
  }

  // ── No match ────────────────────────────────────────────────────────────────
  if (status === 'no_match') {
    return (
      <StatusCard icon="warn" title="No providers available right now" caseNumber={displayCaseNumber}>
        <p className="mt-2 text-sm text-slate-500">
          Our team has been notified and will personally find a dentist for you within 30 minutes.
        </p>
        <p className="mt-4 text-sm text-slate-500">
          Questions?{' '}
          <a href="tel:+18005550100" className="font-medium text-teal-600 underline underline-offset-2">
            Call 1-800-555-0100
          </a>
        </p>
      </StatusCard>
    )
  }

  // ── Closed / completed ──────────────────────────────────────────────────────
  if (status === 'closed' || status === 'completed') {
    return (
      <StatusCard icon="check" title="Case closed" caseNumber={displayCaseNumber}>
        <p className="mt-2 text-sm text-slate-500">This case has been resolved. Thank you for using UPIC Dental.</p>
        <Link href="/intake" className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-teal-600 px-6 py-3 text-sm font-semibold text-white hover:bg-teal-700 transition">
          Submit a new request
        </Link>
      </StatusCard>
    )
  }

  // ── Generic fallback for any other status (new_unassigned, etc.) ────────────
  return (
    <StatusCard icon="clock" title="Your request is being processed" caseNumber={displayCaseNumber}>
      <p className="mt-2 text-sm text-slate-500">
        We received your request and our team is reviewing it now.
      </p>
      <div className="mt-5 space-y-3 text-left">
        <TimelineStep step={1} title="Request submitted" done />
        <TimelineStep step={2} title="Matching providers" highlight />
        <TimelineStep step={3} title="You'll hear back within 30 minutes" />
      </div>
      <WaitAdvisory />
    </StatusCard>
  )
}

// ── Shared sub-components ─────────────────────────────────────────────────────

function fmtElapsed(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  return `${Math.floor(minutes / 60)}h ago`
}

function CaseNumberBadge({ caseNumber }: { caseNumber: string }) {
  if (!caseNumber) return null
  return (
    <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50 px-5 py-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-teal-600">Your case number</p>
      <p className="mt-1 text-3xl font-bold tracking-tight text-teal-800">{caseNumber}</p>
      <p className="mt-1 text-xs text-slate-400">Save this for your records</p>
    </div>
  )
}

function WaitAdvisory() {
  return (
    <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left">
      <p className="text-sm font-medium text-amber-800">While you wait:</p>
      <ul className="mt-1 list-disc pl-5 text-sm text-amber-700 space-y-1">
        <li>Keep your phone nearby</li>
        <li>Check your email inbox (including spam)</li>
        <li>If your condition worsens, call 911 or go to an emergency room</li>
      </ul>
    </div>
  )
}

function TimelineStep({
  step,
  title,
  description,
  done = false,
  highlight = false,
}: {
  step: number
  title: string
  description?: string
  done?: boolean
  highlight?: boolean
}) {
  return (
    <div className="flex gap-3">
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          done ? 'bg-teal-600 text-white' : highlight ? 'bg-slate-800 text-white' : 'bg-slate-200 text-slate-500'
        }`}
        aria-hidden="true"
      >
        {done ? '✓' : step}
      </div>
      <div>
        <p className={`text-sm font-semibold ${highlight ? 'text-slate-900' : 'text-slate-700'}`}>{title}</p>
        {description && <p className="text-xs text-slate-500">{description}</p>}
      </div>
    </div>
  )
}

function StatusCard({
  icon,
  title,
  caseNumber,
  children,
}: {
  icon: 'check' | 'warn' | 'clock'
  title: string
  caseNumber?: string
  children: React.ReactNode
}) {
  const iconMap = {
    check: { bg: 'bg-teal-100', color: 'text-teal-600', path: 'M4.5 12.75l6 6 9-13.5' },
    warn: { bg: 'bg-amber-100', color: 'text-amber-600', path: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z' },
    clock: { bg: 'bg-slate-100', color: 'text-slate-500', path: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z' },
  }
  const { bg, color, path } = iconMap[icon]

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">
          <div className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full ${bg}`} aria-hidden="true">
            <svg className={`h-8 w-8 ${color}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d={path} />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          {caseNumber && <CaseNumberBadge caseNumber={caseNumber} />}
          {children}
        </div>
      </div>
    </main>
  )
}

// ── Suspense wrapper ──────────────────────────────────────────────────────────

export default function ConfirmPage() {
  return (
    <Suspense fallback={
      <main className="min-h-screen bg-slate-50 flex items-center justify-center">
        <svg className="h-8 w-8 animate-spin text-teal-600" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </main>
    }>
      <ConfirmInner />
    </Suspense>
  )
}
