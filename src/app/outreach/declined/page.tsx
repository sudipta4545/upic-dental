import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Case Declined — UPIC Dental' }

export default function DeclinedPage() {
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">

          {/* Icon */}
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100">
            <svg className="h-8 w-8 text-slate-500" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>

          <h1 className="text-2xl font-bold text-slate-900">Response recorded</h1>
          <p className="mt-2 text-slate-500 text-sm">
            Thank you for letting us know. We&apos;ll continue searching for an available provider for this patient.
          </p>

          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left">
            <p className="text-sm font-medium text-amber-800">Want to receive fewer requests?</p>
            <p className="mt-1 text-sm text-amber-700">
              Update your availability and service radius in your provider dashboard to ensure you only receive cases you can take on.
            </p>
          </div>

          <a
            href="/provider/login"
            className="mt-6 inline-flex w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
          >
            Go to provider dashboard
          </a>
        </div>
      </div>
    </main>
  )
}
