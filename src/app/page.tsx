import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { DEFAULT_SERVICE_LABELS } from '@/lib/labelDefaults'
import LandingClient from './LandingClient'

export const dynamic = 'force-dynamic' // always show live provider availability

export default async function LandingPage() {
  const [providers, settings] = await Promise.all([
    db.provider.findMany({
      where: { active: true },
      orderBy: [{ available: 'desc' }, { availableUpdatedAt: 'desc' }],
      take: 4,
      select: {
        id: true,
        practiceName: true,
        addressCity: true,
        addressState: true,
        emergencyServices: true,
        available: true,
        doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
      },
    }),
    getSettings().catch(() => null),
  ])

  const serviceLabels: Record<string, string> = settings
    ? (JSON.parse(settings.service_labels) as Record<string, string>)
    : DEFAULT_SERVICE_LABELS

  return <LandingClient providers={providers} serviceLabels={serviceLabels} />
}
