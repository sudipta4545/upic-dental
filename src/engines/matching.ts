import type { EmergencyService, IssueCategory, MatchRationale } from '@/types'

export interface ProviderCandidate {
  id: string
  distanceMiles: number
  serviceRadiusMiles: number
  emergencyServices: EmergencyService[]
  availableUpdatedAt: Date | null
}

export interface ScoredProvider {
  providerId: string
  score: number
  distanceMiles: number
  matchedServices: EmergencyService[]
  rationale: MatchRationale
}

const DISTANCE_WEIGHT = 0.5
const SERVICE_WEIGHT = 0.3
const RECENCY_WEIGHT = 0.2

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

  const score =
    distanceScore * DISTANCE_WEIGHT +
    serviceOverlapScore * SERVICE_WEIGHT +
    recencyScore * RECENCY_WEIGHT

  const rationale: MatchRationale = {
    distance_miles: Math.round(candidate.distanceMiles * 100) / 100,
    distance_score: Math.round(distanceScore * 100) / 100,
    service_overlap_score: Math.round(serviceOverlapScore * 100) / 100,
    recency_score: Math.round(recencyScore * 100) / 100,
    total_score: Math.round(score * 100) / 100,
    filters_passed: {
      active: true,
      available: true,
      within_radius: true,
      service_overlap: matchedServices.length > 0,
      not_already_accepted: true,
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
