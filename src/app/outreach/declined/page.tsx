import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Case Declined — UPIC Dental' }

export default function DeclinedPage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-2xl border border-white/50 bg-white/80 backdrop-blur-sm p-8 shadow-xl text-center">

          {/* Icon */}
          <div className="mx-auto mb-5 w-12 h-12 bg-gradient-to-br from-slate-400 to-slate-500 rounded-2xl flex items-center justify-center shadow-lg">
            <svg className="h-6 w-6 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>

          <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">Response recorded</h1>
          <p className="mt-2 text-xs sm:text-sm text-gray-600">
            Thank you for letting us know. We&apos;ll continue searching for an available provider for this patient.
          </p>

          <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50/80 backdrop-blur-sm px-4 py-3 text-left">
            <p className="text-sm font-medium text-amber-800">Want to receive fewer requests?</p>
            <p className="mt-1 text-sm text-amber-700">
              Update your availability and service radius in your provider dashboard to ensure you only receive cases you can take on.
            </p>
          </div>

          <a
            href="/provider/login"
            className="mt-6 inline-flex w-full items-center justify-center rounded-xl border border-white/50 bg-white/70 backdrop-blur-sm px-6 py-3 text-sm font-semibold text-gray-700 hover:bg-white/90 transition-all duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
          >
            Go to provider dashboard
          </a>
        </div>
      </div>
    </main>
  )
}
