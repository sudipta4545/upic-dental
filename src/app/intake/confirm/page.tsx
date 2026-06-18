'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import type { CaseStatusApiResponse } from '@/types'
import { DEFAULT_SERVICE_LABELS } from '@/lib/labelDefaults'

// ── Inner component ───────────────────────────────────────────────────────────

function ConfirmInner() {
  const searchParams = useSearchParams()
  const caseId = searchParams.get('caseId') ?? ''
  const caseNumber = decodeURIComponent(searchParams.get('caseNumber') ?? '')

  const [serviceLabels, setServiceLabels] = useState<Record<string, string>>(DEFAULT_SERVICE_LABELS)
  const [outreachExpiryMinutes, setOutreachExpiryMinutes] = useState(15)
  const [caseStatus, setCaseStatus] = useState<CaseStatusApiResponse | null>(null)
  const [statusLoading, setStatusLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  // provider list filters
  const [filterDist, setFilterDist]       = useState<number | null>(null)
  const [filterService, setFilterService] = useState<string | null>(null)

  async function fetchStatus(): Promise<CaseStatusApiResponse | null> {
    try {
      const res = await fetch(`/api/cases/${caseId}/status`)
      if (!res.ok) return null
      return (await res.json()) as CaseStatusApiResponse
    } catch {
      return null
    }
  }

  useEffect(() => {
    fetch('/api/labels')
      .then((r) => r.json())
      .then((d: { service_labels: Record<string, string>; outreach_expiry_minutes?: number }) => {
        setServiceLabels(d.service_labels)
        if (d.outreach_expiry_minutes) setOutreachExpiryMinutes(d.outreach_expiry_minutes)
      })
      .catch(() => undefined)
  }, [])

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
      <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 bg-gradient-to-br from-teal-500 to-emerald-600 rounded-2xl flex items-center justify-center shadow-lg">
            <svg className="h-8 w-8 animate-spin text-white" fill="none" viewBox="0 0 24 24" aria-label="Loading">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          </div>
        </div>
      </main>
    )
  }

  // ── Not found ───────────────────────────────────────────────────────────────
  if (!caseStatus) {
    return (
      <StatusCard icon="warn" title="Case not found" caseNumber={caseNumber}>
        <p className="mt-2 text-sm text-gray-600">
          We couldn&apos;t locate this case. The link may be incorrect.
        </p>
        <Link href="/intake" className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-200">
          Start a new request
        </Link>
      </StatusCard>
    )
  }

  const { status, accepted_provider } = caseStatus
  const displayCaseNumber = caseStatus.case_number || caseNumber

  // ── Provider accepted / handed off (notifier moves case to handed_off quickly) ─
  if ((status === 'provider_accepted' || status === 'handed_off') && accepted_provider) {
    return (
      <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center px-4 py-12">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 p-8 shadow-xl text-center">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-lg" aria-hidden="true">
              <svg className="h-8 w-8 text-white" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900">Provider accepted!</h1>
            <div className="mt-3 rounded-xl bg-gradient-to-r from-teal-50 to-emerald-50 border border-teal-200 px-5 py-4 text-left">
              <p className="text-base font-bold text-teal-800">
                {accepted_provider.practice_name}
              </p>
              <p className="text-sm text-teal-700 mt-0.5">
                Dr. {accepted_provider.dentist_first} {accepted_provider.dentist_last}
              </p>
              <div className="flex items-center gap-4 mt-2 flex-wrap">
                <a
                  href={`tel:${accepted_provider.phone}`}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-900 transition-colors"
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                  </svg>
                  {accepted_provider.phone}
                </a>
                {accepted_provider.distance_miles !== null && (
                  <span className="inline-flex items-center gap-1.5 text-sm text-teal-600">
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                    </svg>
                    {accepted_provider.distance_miles} mi away
                  </span>
                )}
              </div>
            </div>
            <p className="mt-3 text-gray-600 text-sm">has accepted your case and will be in touch shortly.</p>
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

  // ── Accepted but accepted_provider not resolved ─────────────────────────────
  if (status === 'provider_accepted' || status === 'handed_off') {
    return (
      <StatusCard icon="check" title="Case accepted" caseNumber={displayCaseNumber}>
        <p className="mt-2 text-sm text-gray-600">A provider has accepted your case and will contact you shortly.</p>
        <WaitAdvisory />
      </StatusCard>
    )
  }

  // ── Outreach pending ─────────────────────────────────────────────────────────
  if (status === 'matched_outreach_pending') {
    const { needs_selection, selection_providers, current_outreach, has_prior_decline, has_expired_outreach, has_active_outreach } = caseStatus

    // ── Initial selection — no outreach started yet ─────────────────────────
    if (needs_selection && selection_providers.length > 0) {
      const DIST_OPTS: { label: string; value: number | null }[] = [
        { label: 'All', value: null },
        { label: '≤5 mi', value: 5 },
        { label: '≤10 mi', value: 10 },
        { label: '≤20 mi', value: 20 },
      ]
      const allServices = Array.from(
        new Set(selection_providers.flatMap((p) => p.emergency_services))
      ).sort()
      const filtered = selection_providers.filter((p) => {
        if (filterDist !== null && p.distance_miles > filterDist) return false
        if (filterService !== null && !p.emergency_services.includes(filterService)) return false
        return true
      })

      return (
        <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 py-8 px-4">
          <div className="mx-auto max-w-xl">
            <div className="mb-6 text-center">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-lg mb-3" aria-hidden="true">
                <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
                </svg>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">Available dentists near you</h1>
              <p className="mt-1 text-gray-600 text-sm">Select a provider and we&apos;ll contact them right away</p>
              {displayCaseNumber && (
                <span className="mt-2 inline-flex items-center rounded-full bg-white/70 backdrop-blur-sm border border-white/50 px-3 py-0.5 text-xs font-medium text-gray-600 shadow-sm">
                  Case {displayCaseNumber}
                </span>
              )}
            </div>

            {/* ── Filters ──────────────────────────────────────────────────── */}
            <div className="mb-4 rounded-xl bg-white/70 backdrop-blur-sm border border-white/50 px-4 py-3 shadow-sm space-y-2.5">
              {/* Distance filter */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide w-16 shrink-0">Distance</span>
                <div className="flex gap-1.5 flex-wrap">
                  {DIST_OPTS.map((opt) => (
                    <button
                      key={opt.label}
                      onClick={() => setFilterDist(opt.value)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold border transition-all ${
                        filterDist === opt.value
                          ? 'bg-teal-500 text-white border-teal-400 shadow-sm'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-teal-300 hover:text-teal-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              {/* Service filter */}
              {allServices.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide w-16 shrink-0">Service</span>
                  <div className="flex gap-1.5 flex-wrap">
                    <button
                      onClick={() => setFilterService(null)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold border transition-all ${
                        filterService === null
                          ? 'bg-teal-500 text-white border-teal-400 shadow-sm'
                          : 'bg-white text-gray-600 border-gray-200 hover:border-teal-300 hover:text-teal-700'
                      }`}
                    >
                      All
                    </button>
                    {allServices.map((s) => (
                      <button
                        key={s}
                        onClick={() => setFilterService(filterService === s ? null : s)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold border transition-all ${
                          filterService === s
                            ? 'bg-teal-500 text-white border-teal-400 shadow-sm'
                            : 'bg-white text-gray-600 border-gray-200 hover:border-teal-300 hover:text-teal-700'
                        }`}
                      >
                        {serviceLabels[s] ?? s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 mb-6">
              {filtered.length === 0 ? (
                <div className="rounded-xl bg-white/70 backdrop-blur-sm border border-white/50 px-5 py-6 text-center text-sm text-gray-500 shadow-sm">
                  No providers match your filters.{' '}
                  <button
                    onClick={() => { setFilterDist(null); setFilterService(null) }}
                    className="font-medium text-teal-600 underline underline-offset-2"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                filtered.map((p) => {
                  const isSelected = selectedId === p.id
                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelectedId(p.id)}
                      className={`w-full text-left rounded-xl border bg-white/80 backdrop-blur-sm p-4 transition-all duration-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600 hover:shadow-xl hover:-translate-y-0.5 ${
                        isSelected ? 'border-teal-500 ring-2 ring-teal-200 shadow-md' : 'border-white/50 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-semibold text-gray-900 text-sm">{p.practice_name}</p>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2 py-0.5 text-xs font-medium text-teal-700 shadow-sm">
                                <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                                </svg>
                                Selected
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-600 mt-0.5">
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
                            <span key={s} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 shadow-sm">
                              {serviceLabels[s] ?? s}
                            </span>
                          ))}
                          {p.emergency_services.length > 4 && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500 shadow-sm">
                              +{p.emergency_services.length - 4} more
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  )
                })
              )}
            </div>

            <p className="mb-4 text-center text-xs text-gray-600">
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
              className="w-full rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-6 py-4 text-base font-semibold text-white shadow-sm transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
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
      <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center px-4 py-12">
        <div className="mx-auto w-full max-w-md">
          <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 p-8 shadow-xl text-center">

            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-lg" aria-hidden="true">
              <svg className="h-8 w-8 text-white animate-spin" style={{ animationDuration: '3s' }} fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            </div>

            <h1 className="text-2xl font-bold text-gray-900">{title}</h1>

            {current_outreach ? (
              <div className="mt-4 rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-5 py-4">
                <p className="text-xs font-semibold uppercase tracking-widest text-teal-600">Currently notifying</p>
                <p className="mt-1 text-lg font-bold text-teal-800">{current_outreach.practice_name}</p>
                <p className="mt-0.5 text-xs text-gray-600">
                  Notified {fmtElapsed(current_outreach.notified_at)} · up to {outreachExpiryMinutes} min to respond
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-gray-600">
                {has_prior_decline || has_expired_outreach
                  ? 'A previous provider was unavailable. We\'re automatically contacting the next best match.'
                  : 'We\'re identifying the best available dentist near you.'}
              </p>
            )}

            {displayCaseNumber && (
              <div className="mt-5 rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-5 py-3">
                <p className="text-xs font-semibold uppercase tracking-widest text-teal-600">Your case</p>
                <p className="mt-0.5 text-xl font-bold tracking-tight text-teal-800">{displayCaseNumber}</p>
              </div>
            )}

            <div className="mt-6 space-y-3 text-left">
              <TimelineStep step={1} title="Request submitted" done />
              <TimelineStep step={2} title="Provider notified" done={!!current_outreach} highlight={!current_outreach} />
              <TimelineStep step={3} title="Awaiting confirmation" highlight={!!current_outreach} />
            </div>

            <WaitAdvisory />
            <p className="mt-4 text-center text-xs text-gray-600 animate-pulse">Checking for updates every 15 seconds…</p>
          </div>
        </div>
      </main>
    )
  }

  // ── No match ────────────────────────────────────────────────────────────────
  if (status === 'no_match') {
    return (
      <StatusCard icon="warn" title="No providers available right now" caseNumber={displayCaseNumber}>
        <p className="mt-2 text-sm text-gray-600">
          Our team has been notified and will personally find a dentist for you within 30 minutes.
        </p>
        <p className="mt-4 text-sm text-gray-600">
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
        <p className="mt-2 text-sm text-gray-600">This case has been resolved. Thank you for using UPIC Dental.</p>
        <Link href="/intake" className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-200">
          Submit a new request
        </Link>
      </StatusCard>
    )
  }

  // ── Generic fallback ────────────────────────────────────────────────────────
  return (
    <StatusCard icon="clock" title="Your request is being processed" caseNumber={displayCaseNumber}>
      <p className="mt-2 text-sm text-gray-600">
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
    <div className="mt-5 rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50 to-emerald-50 px-5 py-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-teal-600">Your case number</p>
      <p className="mt-1 text-3xl font-bold tracking-tight text-teal-800">{caseNumber}</p>
      <p className="mt-1 text-xs text-gray-600">Save this for your records</p>
    </div>
  )
}

function WaitAdvisory() {
  return (
    <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/80 backdrop-blur-sm px-4 py-3 text-left">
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
          done ? 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white' : highlight ? 'bg-slate-800 text-white' : 'bg-slate-200 text-slate-500'
        }`}
        aria-hidden="true"
      >
        {done ? '✓' : step}
      </div>
      <div>
        <p className={`text-sm font-semibold ${highlight ? 'text-gray-900' : 'text-gray-700'}`}>{title}</p>
        {description && <p className="text-xs text-gray-600">{description}</p>}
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
  const iconPaths = {
    check: 'M4.5 12.75l6 6 9-13.5',
    warn: 'M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z',
    clock: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z',
  }

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-2xl bg-white/80 backdrop-blur-sm border border-white/50 p-8 shadow-xl text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 shadow-lg" aria-hidden="true">
            <svg className="h-8 w-8 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d={iconPaths[icon]} />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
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
      <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center">
        <div className="w-16 h-16 bg-gradient-to-br from-teal-500 to-emerald-600 rounded-2xl flex items-center justify-center shadow-lg">
          <svg className="h-8 w-8 animate-spin text-white" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      </main>
    }>
      <ConfirmInner />
    </Suspense>
  )
}
