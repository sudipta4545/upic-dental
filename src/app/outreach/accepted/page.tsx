import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Case Accepted — UPIC Dental' }

interface Props {
  searchParams: Promise<{ practice?: string; case?: string; already?: string }>
}

export default async function AcceptedPage({ searchParams }: Props) {
  const { practice, case: caseNumber, already } = await searchParams
  const practiceName = practice ? decodeURIComponent(practice) : null

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">

          {/* Icon */}
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-teal-100">
            <svg className="h-8 w-8 text-teal-600" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          </div>

          <h1 className="text-2xl font-bold text-slate-900">
            {already ? 'Already accepted' : 'Case accepted!'}
          </h1>

          {practiceName ? (
            <p className="mt-2 text-slate-500 text-sm">
              <strong>{practiceName}</strong> is now assigned to this case.
            </p>
          ) : (
            <p className="mt-2 text-slate-500 text-sm">
              You have been assigned to this case.
            </p>
          )}

          {caseNumber && (
            <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50 px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-teal-600">Case number</p>
              <p className="mt-1 text-2xl font-bold tracking-tight text-teal-800">{caseNumber}</p>
            </div>
          )}

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-left space-y-2">
            <p className="text-sm font-semibold text-slate-700">Next steps:</p>
            <ul className="list-disc pl-5 text-sm text-slate-600 space-y-1">
              <li>Log in to your UPIC provider dashboard to view patient details</li>
              <li>Contact the patient using the information shown in your dashboard</li>
              <li>Update the case status once care is scheduled or completed</li>
            </ul>
          </div>

          <a
            href="/provider/login"
            className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-teal-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          >
            Open provider dashboard
          </a>
        </div>
      </div>
    </main>
  )
}
