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
      available: true,
      availabilityNotes: true,
      availableUpdatedAt: true,
      active: true,
      doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
    },
  })

  if (!provider || !provider.active) notFound()

  return (
    <main className="min-h-screen bg-gradient-to-br from-gray-50 via-gray-100 to-gray-200 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        {/* Header */}
        <div className="mb-6 text-center">
          <div className="inline-flex w-14 h-14 items-center justify-center bg-gradient-to-br from-teal-500 to-emerald-600 rounded-2xl shadow-lg mb-3">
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
          <h1 className="text-2xl font-bold text-gray-900">{provider.practiceName}</h1>
          {provider.doctors[0] && (
            <p className="text-sm text-gray-500">
              Dr. {provider.doctors[0].firstName} {provider.doctors[0].lastName}
            </p>
          )}
        </div>

        <AvailabilityToggle
          token={token}
          providerId={provider.id}
          initialAvailable={provider.available}
          initialNote={provider.availabilityNotes ?? ''}
          lastUpdated={provider.availableUpdatedAt?.toISOString() ?? null}
        />

        <p className="mt-6 text-center text-xs text-gray-400">
          This link is unique to your practice. Do not share it publicly.
        </p>
      </div>
    </main>
  )
}
