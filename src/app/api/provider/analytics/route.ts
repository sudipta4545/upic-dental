import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'provider' || !session.user.providerId) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const providerId = session.user.providerId
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400_000)

  const [perf, capacity, caseStats, surveyStats, doctorStats] = await Promise.all([
    // Performance metrics (pre-computed by nightly worker)
    db.providerPerformance.findUnique({
      where: { providerId },
      select: {
        acceptanceRate: true,
        avgResponseMinutes: true,
        avgHandoffMinutes: true,
        completionRate: true,
        patientRating: true,
        noShowRate: true,
        updatedAt: true,
      },
    }),

    // Capacity
    db.providerCapacity.findUnique({
      where: { providerId },
      select: { dailyCapacity: true, currentOpenCases: true, weeklyCapacity: true },
    }),

    // Case counts (last 30 days)
    db.case.groupBy({
      by: ['status'],
      where: { acceptedProviderId: providerId, createdAt: { gte: thirtyDaysAgo } },
      _count: { _all: true },
    }),

    // Patient satisfaction (last 30 days)
    db.patientSurvey.aggregate({
      where: {
        submittedAt: { gte: thirtyDaysAgo },
        case: { acceptedProviderId: providerId },
      },
      _avg: { rating: true },
      _count: { rating: true },
    }),

    // Doctor workload (active cases per doctor via DoctorAssignment)
    db.doctor.findMany({
      where: { providerId, active: true },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        _count: {
          select: {
            assignments: {
              where: {
                case: {
                  status: {
                    notIn: ['closed', 'patient_cancelled', 'patient_unreachable', 'duplicate'],
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    }),
  ])

  // Build case count map
  const statusCounts: Record<string, number> = {}
  for (const row of caseStats) {
    statusCounts[row.status] = row._count._all
  }

  const activeCases = (statusCounts['provider_accepted'] ?? 0)
    + (statusCounts['doctor_assigned'] ?? 0)
    + (statusCounts['handed_off'] ?? 0)
    + (statusCounts['contacted'] ?? 0)
    + (statusCounts['appointment_scheduled'] ?? 0)
    + (statusCounts['appointment_confirmed'] ?? 0)
  const closedCases = statusCounts['closed'] ?? 0

  const utilization = capacity && capacity.dailyCapacity > 0
    ? Math.round((capacity.currentOpenCases / capacity.dailyCapacity) * 100)
    : 0

  return NextResponse.json({
    performance: perf
      ? {
          acceptance_rate:       Math.round(Number(perf.acceptanceRate)),
          avg_response_minutes:  Math.round(Number(perf.avgResponseMinutes)),
          avg_handoff_minutes:   Math.round(Number(perf.avgHandoffMinutes)),
          completion_rate:       Math.round(Number(perf.completionRate)),
          patient_rating:        Number(Number(perf.patientRating).toFixed(1)),
          no_show_rate:          Math.round(Number(perf.noShowRate)),
          updated_at:            perf.updatedAt.toISOString(),
        }
      : null,
    capacity: capacity
      ? {
          daily_capacity:    capacity.dailyCapacity,
          current_open:      capacity.currentOpenCases,
          weekly_capacity:   capacity.weeklyCapacity,
          utilization_pct:   utilization,
        }
      : null,
    cases: {
      active:  activeCases,
      closed:  closedCases,
      by_status: statusCounts,
    },
    patient_satisfaction: {
      avg_rating:  Number((surveyStats._avg.rating ?? 0).toFixed(1)),
      total_count: surveyStats._count.rating,
    },
    doctor_workload: doctorStats.map(d => ({
      id:            d.id,
      name:          `Dr. ${d.firstName} ${d.lastName}`,
      active_cases:  d._count.assignments,
    })),
  })
}
