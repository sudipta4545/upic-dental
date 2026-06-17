import { notFound } from 'next/navigation'
import { db } from '@/lib/db'
import type { Metadata } from 'next'
import AvailabilityToggle from './AvailabilityToggle'

export const metadata: Metadata = {
  title: 'Update Your Availability | UPIC',
  robots: { index: false, follow: false },
}

interface Props {
  params: Promise<{ token: string }>
}

export default async function ProviderTogglePage({ params }: Props) {
  const { token } = await params

  const provider = await db.provider.findUnique({
    where: { availabilityToken: token },
    select: {
      id: true,
      practiceName: true,
      dentistFirst: true,
      dentistLast: true,
      available: true,
      availabilityNotes: true,
      availableUpdatedAt: true,
      active: true,
    },
  })

  if (!provider || !provider.active) notFound()

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        {/* Header */}
        <div className="mb-6 text-center">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-teal-600 mb-3">
            <svg
              aria-hidden="true"
              className="h-6 w-6 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-slate-900">{provider.practiceName}</h1>
          <p className="text-sm text-slate-500">
            Dr. {provider.dentistFirst} {provider.dentistLast}
          </p>
        </div>

        <AvailabilityToggle
          token={token}
          providerId={provider.id}
          initialAvailable={provider.available}
          initialNote={provider.availabilityNotes ?? ''}
          lastUpdated={provider.availableUpdatedAt?.toISOString() ?? null}
        />

        <p className="mt-6 text-center text-xs text-slate-400">
          This link is unique to your practice. Do not share it publicly.
        </p>
      </div>
    </main>
  )
}
