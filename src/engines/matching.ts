import type { EmergencyService, IssueCategory, MatchRationale } from '@/types'

export interface ProviderCandidate {
  id: string
  distanceMiles: number
  serviceRadiusMiles: number
  emergencyServices: EmergencyService[]
  availableUpdatedAt: Date | null
  // v2 additions
  acceptanceRate: number // 0–100
  avgResponseMinutes: number
  patientRating: number // 0–5
  completionRate: number // 0–100
  dailyCapacity: number
  currentOpenCases: number
  specialties: string[]
  acceptingEmergencyCases: boolean
}

export interface ScoredProvider {
  providerId: string
  score: number
  distanceMiles: number
  matchedServices: EmergencyService[]
  rationale: MatchRationale
}

const DISTANCE_WEIGHT = 0.35
const SERVICE_WEIGHT = 0.20
const RECENCY_WEIGHT = 0.15
const PERF_WEIGHT = 0.20
const CAPACITY_WEIGHT = 0.10

function performanceScore(candidate: ProviderCandidate): number {
  const acceptScore = candidate.acceptanceRate // 0–100
  const speedScore = Math.max(0, 100 - (candidate.avgResponseMinutes / 60) * 100) // 60 min = 0
  const ratingScore = (candidate.patientRating / 5) * 100 // 0–100
  return acceptScore * 0.5 + speedScore * 0.3 + ratingScore * 0.2
}

function capacityScore(candidate: ProviderCandidate): number {
  if (candidate.dailyCapacity <= 0) return 0
  const utilization = candidate.currentOpenCases / candidate.dailyCapacity
  return Math.max(0, 100 - utilization * 100)
}

export function scoreProvider(
  candidate: ProviderCandidate,
  issueCategories: IssueCategory[]
): ScoredProvider {
  // distance_score: 100 at 0 miles, 0 at service_radius
  const distanceScore = Math.max(
    0,
    100 - (candidate.distanceMiles / candidate.serviceRadiusMiles) * 100
  )

  // service_overlap_score: proportion of case issues matched
  const matchedServices = candidate.emergencyServices.filter((s) =>
    (issueCategories as string[]).includes(s)
  )
  const serviceOverlapScore =
    issueCategories.length > 0 ? (matchedServices.length / issueCategories.length) * 100 : 0

  // recency_score: 100 if just toggled, 0 if 8+ hours ago
  let recencyScore = 0
  if (candidate.availableUpdatedAt) {
    const hoursSinceToggle =
      (Date.now() - candidate.availableUpdatedAt.getTime()) / (1_000 * 60 * 60)
    recencyScore = Math.max(0, 100 - (hoursSinceToggle / 8) * 100)
  }

  const perfScore = performanceScore(candidate)
  const capScore = capacityScore(candidate)

  const score =
    distanceScore * DISTANCE_WEIGHT +
    serviceOverlapScore * SERVICE_WEIGHT +
    recencyScore * RECENCY_WEIGHT +
    perfScore * PERF_WEIGHT +
    capScore * CAPACITY_WEIGHT

  const rationale: MatchRationale = {
    distance_miles: Math.round(candidate.distanceMiles * 100) / 100,
    distance_score: Math.round(distanceScore * 100) / 100,
    service_overlap_score: Math.round(serviceOverlapScore * 100) / 100,
    recency_score: Math.round(recencyScore * 100) / 100,
    performance_score: Math.round(perfScore * 100) / 100,
    capacity_score: Math.round(capScore * 100) / 100,
    total_score: Math.round(score * 100) / 100,
    filters_passed: {
      active: true,
      available: true,
      within_radius: true,
      service_overlap: matchedServices.length > 0,
      not_already_accepted: true,
      has_capacity: candidate.currentOpenCases < candidate.dailyCapacity,
      is_open: true, // worker handles exclusion of non-open providers
    },
  }

  return {
    providerId: candidate.id,
    score: Math.round(score * 100) / 100,
    distanceMiles: candidate.distanceMiles,
    matchedServices,
    rationale,
  }
}

export function rankProviders(
  candidates: ProviderCandidate[],
  issueCategories: IssueCategory[],
  maxResults = 10
): ScoredProvider[] {
  const scored = candidates
    .filter((c) => {
      if (!c.acceptingEmergencyCases) return false
      if (c.currentOpenCases >= c.dailyCapacity) return false
      const hasOverlap = c.emergencyServices.some((s) =>
        (issueCategories as string[]).includes(s)
      )
      return hasOverlap && c.distanceMiles <= c.serviceRadiusMiles
    })
    .map((c) => scoreProvider(c, issueCategories))

  return scored
    .sort((a, b) => {
      const diff = b.score - a.score
      // Tiebreak (within 0.5 pts): most recently confirmed available first
      // (availableUpdatedAt is not in ScoredProvider so we sort on score only here;
      //  the worker applies the tiebreak at the DB query level)
      if (Math.abs(diff) < 0.5) return 0
      return diff
    })
    .slice(0, maxResults)
}
