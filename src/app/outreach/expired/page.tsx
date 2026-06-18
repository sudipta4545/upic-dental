import type { Metadata } from 'next'
import { getSettings } from '@/lib/settings'

export const metadata: Metadata = { title: 'Link Expired — UPIC Dental' }

export default async function ExpiredPage() {
  const { outreach_expiry_minutes } = await getSettings()
  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="bg-white/80 backdrop-blur-sm border border-white/50 rounded-2xl shadow-xl p-8 text-center">

          {/* Icon */}
          <div className="mx-auto mb-5 w-16 h-16 bg-gradient-to-br from-amber-400 to-orange-500 rounded-2xl flex items-center justify-center shadow-lg">
            <svg className="h-8 w-8 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>

          <h1 className="text-2xl font-bold text-gray-900">This link has expired</h1>
          <p className="mt-2 text-xs sm:text-sm text-gray-600">
            The accept/decline link is only valid for {outreach_expiry_minutes} minutes. This case may have already been filled by another provider, or the link was previously used.
          </p>

          <div className="mt-6 bg-white/60 backdrop-blur-sm border border-white/50 rounded-xl px-4 py-4 text-left">
            <p className="text-sm font-semibold text-gray-700">What you can do:</p>
            <ul className="mt-2 list-disc pl-5 text-xs sm:text-sm text-gray-600 space-y-1">
              <li>Log in to your dashboard to check your current cases</li>
              <li>Contact UPIC support if you believe this is an error</li>
            </ul>
          </div>

          <a
            href="/provider/login"
            className="mt-6 inline-flex w-full items-center justify-center bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 text-white shadow-sm transition-all duration-200 rounded-xl px-6 py-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          >
            Go to provider dashboard
          </a>

          <p className="mt-4 text-xs sm:text-sm text-gray-600">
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
