import { describe, it, expect } from 'vitest'
import { scoreProvider, rankProviders } from '@/engines/matching'
import type { ProviderCandidate } from '@/engines/matching'

const baseCandidate: ProviderCandidate = {
  id: 'provider-1',
  distanceMiles: 1.5,
  serviceRadiusMiles: 10,
  emergencyServices: ['tooth_pain', 'swelling_infection'],
  availableUpdatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hrs ago
  acceptanceRate: 50,
  avgResponseMinutes: 30,
  patientRating: 4,
  completionRate: 80,
  dailyCapacity: 10,
  currentOpenCases: 0,
  specialties: [],
  acceptingEmergencyCases: true,
}

describe('scoreProvider', () => {
  it('calculates score with v2 weights (distance×0.35 + service×0.20 + recency×0.15 + perf×0.20 + capacity×0.10)', () => {
    // distance_score = 100 − (1.5/10)×100 = 85
    // service_score  = (2/2)×100 = 100
    // recency_score  = 100 − (2/8)×100 = 75
    // perf_score     = 50×0.5 + max(0, 100−(30/60)×100)×0.3 + (4/5×100)×0.2
    //                = 25 + 50×0.3 + 80×0.2 = 25 + 15 + 16 = 56
    // capacity_score = max(0, 100 − (0/10)×100) = 100
    // total = 85×0.35 + 100×0.20 + 75×0.15 + 56×0.20 + 100×0.10
    //       = 29.75 + 20 + 11.25 + 11.2 + 10 = 82.2
    const result = scoreProvider(baseCandidate, ['tooth_pain', 'swelling_infection'])
    expect(result.score).toBe(82.2)
    expect(result.distanceMiles).toBe(1.5)
    expect(result.matchedServices).toEqual(
      expect.arrayContaining(['tooth_pain', 'swelling_infection'])
    )
  })

  it('distance_score is 0 when provider is exactly at radius boundary', () => {
    const atBoundary: ProviderCandidate = { ...baseCandidate, distanceMiles: 10 }
    const result = scoreProvider(atBoundary, ['tooth_pain'])
    expect(result.rationale.distance_score).toBe(0)
  })

  it('recency_score is 0 when toggled 8+ hours ago', () => {
    const stale: ProviderCandidate = {
      ...baseCandidate,
      availableUpdatedAt: new Date(Date.now() - 9 * 60 * 60 * 1000),
    }
    const result = scoreProvider(stale, ['tooth_pain'])
    expect(result.rationale.recency_score).toBe(0)
  })

  it('recency_score is 100 when just toggled', () => {
    const fresh: ProviderCandidate = {
      ...baseCandidate,
      availableUpdatedAt: new Date(), // now
    }
    const result = scoreProvider(fresh, ['tooth_pain'])
    expect(result.rationale.recency_score).toBeGreaterThanOrEqual(99)
  })

  it('service_overlap_score is partial when only 1 of 2 issues matched', () => {
    // Only tooth_pain matches, not swelling_infection
    const result = scoreProvider(baseCandidate, ['tooth_pain', 'bleeding'])
    // matched 1 of 2 → 50
    expect(result.rationale.service_overlap_score).toBe(50)
    expect(result.matchedServices).toEqual(['tooth_pain'])
  })

  it('stores all filter pass flags in rationale including v2 flags', () => {
    const result = scoreProvider(baseCandidate, ['tooth_pain'])
    expect(result.rationale.filters_passed.active).toBe(true)
    expect(result.rationale.filters_passed.available).toBe(true)
    expect(result.rationale.filters_passed.within_radius).toBe(true)
    expect(result.rationale.filters_passed.service_overlap).toBe(true)
    expect(result.rationale.filters_passed.has_capacity).toBe(true)
    expect(result.rationale.filters_passed.is_open).toBe(true)
  })

  it('performance_score and capacity_score appear in rationale', () => {
    const result = scoreProvider(baseCandidate, ['tooth_pain'])
    expect(result.rationale.performance_score).toBe(56)
    expect(result.rationale.capacity_score).toBe(100)
  })

  it('capacity_score is 0 when daily_capacity is 0', () => {
    const noCapacity: ProviderCandidate = { ...baseCandidate, dailyCapacity: 0 }
    const result = scoreProvider(noCapacity, ['tooth_pain'])
    expect(result.rationale.capacity_score).toBe(0)
  })
})

describe('rankProviders', () => {
  it('returns empty array when no candidates have matching services', () => {
    const result = rankProviders([baseCandidate], ['bleeding'])
    expect(result).toHaveLength(0)
  })

  it('excludes providers outside their service radius', () => {
    const tooFar: ProviderCandidate = { ...baseCandidate, distanceMiles: 15 }
    const result = rankProviders([tooFar], ['tooth_pain'])
    expect(result).toHaveLength(0)
  })

  it('excludes providers not accepting emergency cases', () => {
    const closed: ProviderCandidate = { ...baseCandidate, acceptingEmergencyCases: false }
    const result = rankProviders([closed], ['tooth_pain'])
    expect(result).toHaveLength(0)
  })

  it('excludes providers at or over daily capacity', () => {
    const full: ProviderCandidate = {
      ...baseCandidate,
      dailyCapacity: 5,
      currentOpenCases: 5,
    }
    const result = rankProviders([full], ['tooth_pain'])
    expect(result).toHaveLength(0)
  })

  it('returns up to maxResults entries', () => {
    const candidates: ProviderCandidate[] = Array.from({ length: 15 }, (_, i) => ({
      ...baseCandidate,
      id: `provider-${i}`,
      distanceMiles: i * 0.5,
    }))
    const result = rankProviders(candidates, ['tooth_pain'], 10)
    expect(result).toHaveLength(10)
  })

  it('ranks closer providers higher when services and recency are equal', () => {
    const close: ProviderCandidate = { ...baseCandidate, id: 'close', distanceMiles: 1 }
    const far: ProviderCandidate = { ...baseCandidate, id: 'far', distanceMiles: 5 }
    const result = rankProviders([far, close], ['tooth_pain'])
    expect(result[0].providerId).toBe('close')
  })
})
