import { describe, it, expect } from 'vitest'
import { scoreProvider, rankProviders } from '@/engines/matching'
import type { ProviderCandidate } from '@/engines/matching'

const baseCandidate: ProviderCandidate = {
  id: 'provider-1',
  distanceMiles: 1.5,
  serviceRadiusMiles: 10,
  emergencyServices: ['tooth_pain', 'swelling_infection'],
  availableUpdatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hrs ago
}

describe('scoreProvider', () => {
  it('calculates score from PRD §11.1 example (should be 87.5)', () => {
    // Provider: 1.5mi away, radius=10, matched 2/2 services, toggled 2hrs ago
    // distance_score = max(0, 100 - (1.5/10)*100) = 85
    // service_score  = (2/2)*100 = 100
    // recency_score  = max(0, 100 - (2/8)*100) = 75
    // total = 85*0.5 + 100*0.3 + 75*0.2 = 42.5 + 30 + 15 = 87.5
    const result = scoreProvider(baseCandidate, ['tooth_pain', 'swelling_infection'])
    expect(result.score).toBe(87.5)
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

  it('stores all filter pass flags in rationale', () => {
    const result = scoreProvider(baseCandidate, ['tooth_pain'])
    expect(result.rationale.filters_passed.active).toBe(true)
    expect(result.rationale.filters_passed.available).toBe(true)
    expect(result.rationale.filters_passed.within_radius).toBe(true)
    expect(result.rationale.filters_passed.service_overlap).toBe(true)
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
