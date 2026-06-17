import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Link Expired — UPIC Dental' }

export default function ExpiredPage() {
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center">

          {/* Icon */}
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
            <svg className="h-8 w-8 text-amber-600" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>

          <h1 className="text-2xl font-bold text-slate-900">This link has expired</h1>
          <p className="mt-2 text-slate-500 text-sm">
            The accept/decline link is only valid for 60 minutes. This case may have already been filled by another provider, or the link was previously used.
          </p>

          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-left">
            <p className="text-sm font-semibold text-slate-700">What you can do:</p>
            <ul className="mt-2 list-disc pl-5 text-sm text-slate-600 space-y-1">
              <li>Log in to your dashboard to check your current cases</li>
              <li>Contact UPIC support if you believe this is an error</li>
            </ul>
          </div>

          <a
            href="/provider/login"
            className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-teal-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          >
            Go to provider dashboard
          </a>

          <p className="mt-4 text-sm text-slate-400">
            Need help?{' '}
            <a href="mailto:ops@upic.com" className="text-teal-600 underline underline-offset-2 hover:text-teal-800">
              ops@upic.com
            </a>
          </p>
        </div>
      </div>
    </main>
  )
}
