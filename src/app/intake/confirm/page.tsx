import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

export const metadata: Metadata = {
  title: 'Request Submitted',
  robots: { index: false, follow: false },
}

interface Props {
  searchParams: Promise<{ caseId?: string; caseNumber?: string }>
}

export default async function ConfirmPage({ searchParams }: Props) {
  const { caseId, caseNumber } = await searchParams

  // Missing params means someone landed here directly without going through intake
  if (!caseId || !caseNumber) redirect('/intake')

  const displayNumber = decodeURIComponent(caseNumber)

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        {/* Success card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">
          {/* Checkmark icon */}
          <div
            className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-teal-100"
            aria-hidden="true"
          >
            <svg
              className="h-8 w-8 text-teal-600"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>

          <h1 className="text-2xl font-bold text-slate-900">Request submitted!</h1>
          <p className="mt-2 text-slate-500">
            We&apos;re finding an available dentist for you right now.
          </p>

          {/* Case number badge */}
          <div className="mt-6 rounded-xl border border-teal-200 bg-teal-50 px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-600">
              Your case number
            </p>
            <p
              className="mt-1 text-3xl font-bold tracking-tight text-teal-800"
              aria-label={`Case number ${displayNumber}`}
            >
              {displayNumber}
            </p>
            <p className="mt-1 text-xs text-slate-400">Save this for your records</p>
          </div>

          {/* Timeline */}
          <div className="mt-6 space-y-4 text-left">
            <TimelineStep
              step={1}
              title="Matching in progress"
              description="We're checking which dentists are available near your ZIP code."
              done
            />
            <TimelineStep
              step={2}
              title="Provider contacted"
              description="Once matched, the dentist will be alerted immediately."
            />
            <TimelineStep
              step={3}
              title="You'll hear back within 30 minutes"
              description="We'll send provider details to your phone and email."
              highlight
            />
          </div>

          {/* What to do now */}
          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left">
            <p className="text-sm font-medium text-amber-800">While you wait:</p>
            <ul className="mt-1 list-disc pl-5 text-sm text-amber-700 space-y-1">
              <li>Keep your phone nearby</li>
              <li>Check your email inbox (including spam)</li>
              <li>If your condition worsens, call 911 or go to an emergency room</li>
            </ul>
          </div>

          {/* Support */}
          <p className="mt-6 text-sm text-slate-500">
            Questions?{' '}
            <a
              href="tel:+18005550100"
              className="font-medium text-teal-600 underline underline-offset-2 hover:text-teal-800"
            >
              Call 1-800-555-0100
            </a>
          </p>

          {/* Hidden case ID for testing / accessibility */}
          <p className="sr-only">Case ID: {caseId}</p>
        </div>

        {/* Start over link */}
        <p className="mt-6 text-center text-sm text-slate-400">
          Need to submit another request?{' '}
          <Link
            href="/intake"
            className="font-medium text-teal-600 underline underline-offset-2 hover:text-teal-800"
          >
            Start over
          </Link>
        </p>
      </div>
    </main>
  )
}

// ── Timeline step component ────────────────────────────────────────────────────

function TimelineStep({
  step,
  title,
  description,
  done = false,
  highlight = false,
}: {
  step: number
  title: string
  description: string
  done?: boolean
  highlight?: boolean
}) {
  return (
    <div className="flex gap-3">
      <div
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
          done
            ? 'bg-teal-600 text-white'
            : highlight
              ? 'bg-slate-800 text-white'
              : 'bg-slate-200 text-slate-500'
        }`}
        aria-hidden="true"
      >
        {done ? '✓' : step}
      </div>
      <div>
        <p
          className={`text-sm font-semibold ${highlight ? 'text-slate-900' : 'text-slate-700'}`}
        >
          {title}
        </p>
        <p className="text-xs text-slate-500">{description}</p>
      </div>
    </div>
  )
}
