/**
 * Integration tests for the matching engine + worker
 *
 * All external dependencies are mocked — no Docker / Postgres required.
 * Engine tests verify the scoring formula. Worker tests verify state transitions
 * by controlling DB query responses through mocks.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { scoreProvider, rankProviders } from '@/engines/matching'
import type { ProviderCandidate } from '@/engines/matching'

// ── DB mock ───────────────────────────────────────────────────────────────────

const mockCaseMatchUpsert = vi.fn()
const mockTransaction = vi.fn()
const mockQueryRaw = vi.fn()
const mockExecuteRaw = vi.fn().mockResolvedValue(undefined)

vi.mock('@/lib/db', () => ({
  db: {
    case: { update: vi.fn() },
    caseMatch: { upsert: (...a: unknown[]) => mockCaseMatchUpsert(...a) },
    caseStatusHistory: { create: vi.fn() },
    $queryRaw: (...a: unknown[]) => mockQueryRaw(...a),
    $executeRaw: (...a: unknown[]) => mockExecuteRaw(...a),
    $transaction: (...a: unknown[]) => mockTransaction(...a),
    $disconnect: vi.fn(),
  },
}))

vi.mock('@/lib/queue', () => ({
  enqueueMatch: vi.fn().mockResolvedValue('mock-id'),
  enqueueOutreach: vi.fn().mockResolvedValue('mock-id'),
  enqueueNotification: vi.fn().mockResolvedValue('mock-id'),
  enqueueFollowup: vi.fn().mockResolvedValue('mock-id'),
  
  FOLLOWUP_DELAY_MS: 86_400_000,
  EXPIRY_CRON_MS: 300_000,
  OUTREACH_EXPIRY_WINDOW_MS: 1_800_000,
}))

// ── Engine: scoreProvider ─────────────────────────────────────────────────────

const v2Defaults = {
  acceptanceRate: 50,
  avgResponseMinutes: 30,
  patientRating: 4,
  completionRate: 80,
  dailyCapacity: 10,
  currentOpenCases: 0,
  specialties: [] as string[],
  acceptingEmergencyCases: true,
}

describe('Matching engine — scoreProvider formula', () => {
  const base: ProviderCandidate = {
    id: 'p-1',
    distanceMiles: 1.5,
    serviceRadiusMiles: 10,
    emergencyServices: ['tooth_pain', 'swelling_infection'],
    availableUpdatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hrs ago
    ...v2Defaults,
  }

  it('computes weighted score: distance×0.35 + service×0.20 + recency×0.15 + perf×0.20 + capacity×0.10', () => {
    // distance_score = 100 − (1.5/10)×100 = 85
    // service_score  = 2/2 × 100 = 100
    // recency_score  = 100 − (2/8)×100 = 75
    // perf_score     = 50×0.5 + 50×0.3 + 80×0.2 = 56
    // capacity_score = 100
    // total = 85×0.35 + 100×0.20 + 75×0.15 + 56×0.20 + 100×0.10 = 82.2
    const result = scoreProvider(base, ['tooth_pain', 'swelling_infection'])
    expect(result.score).toBe(82.2)
  })

  it('distance_score floors at 0 at the radius boundary', () => {
    const atEdge: ProviderCandidate = { ...base, distanceMiles: 10 }
    expect(scoreProvider(atEdge, ['tooth_pain']).rationale.distance_score).toBe(0)
  })

  it('recency_score is 0 when available_updated_at is 8+ hours ago', () => {
    const stale: ProviderCandidate = {
      ...base,
      availableUpdatedAt: new Date(Date.now() - 9 * 60 * 60 * 1000),
    }
    expect(scoreProvider(stale, ['tooth_pain']).rationale.recency_score).toBe(0)
  })

  it('recency_score is ~100 when just toggled', () => {
    const fresh: ProviderCandidate = { ...base, availableUpdatedAt: new Date() }
    expect(scoreProvider(fresh, ['tooth_pain']).rationale.recency_score).toBeGreaterThanOrEqual(99)
  })

  it('partial service_overlap when only some issues are matched', () => {
    // Provider has tooth_pain + swelling_infection; case has tooth_pain + bleeding
    const result = scoreProvider(base, ['tooth_pain', 'bleeding'])
    expect(result.rationale.service_overlap_score).toBe(50) // 1 of 2 matched
    expect(result.matchedServices).toEqual(['tooth_pain'])
  })

  it('rationale includes all required v2 fields', () => {
    const result = scoreProvider(base, ['tooth_pain'])
    expect(result.rationale).toMatchObject({
      distance_miles: expect.any(Number),
      distance_score: expect.any(Number),
      service_overlap_score: expect.any(Number),
      recency_score: expect.any(Number),
      performance_score: expect.any(Number),
      capacity_score: expect.any(Number),
      total_score: expect.any(Number),
      filters_passed: expect.objectContaining({
        active: true,
        available: true,
        within_radius: true,
        has_capacity: true,
        is_open: true,
      }),
    })
  })
})

// ── Engine: rankProviders ─────────────────────────────────────────────────────

describe('Matching engine — rankProviders', () => {
  const base: ProviderCandidate = {
    id: 'p-1',
    distanceMiles: 2,
    serviceRadiusMiles: 10,
    emergencyServices: ['tooth_pain'],
    availableUpdatedAt: new Date(Date.now() - 1 * 60 * 60 * 1000),
    ...v2Defaults,
  }

  it('excludes providers whose services do not overlap with case issues', () => {
    expect(rankProviders([base], ['swelling_infection'])).toHaveLength(0)
  })

  it('excludes providers whose distance exceeds their service_radius_miles', () => {
    const tooFar: ProviderCandidate = { ...base, distanceMiles: 15 }
    expect(rankProviders([tooFar], ['tooth_pain'])).toHaveLength(0)
  })

  it('ranks closer providers higher when services and recency are equal', () => {
    const close: ProviderCandidate = { ...base, id: 'close', distanceMiles: 1 }
    const far: ProviderCandidate = { ...base, id: 'far', distanceMiles: 8 }
    const result = rankProviders([far, close], ['tooth_pain'])
    expect(result[0].providerId).toBe('close')
  })

  it('respects the maxResults cap', () => {
    const candidates: ProviderCandidate[] = Array.from({ length: 15 }, (_, i) => ({
      ...base,
      id: `p-${i}`,
      distanceMiles: i * 0.5,
    }))
    expect(rankProviders(candidates, ['tooth_pain'], 5)).toHaveLength(5)
  })
})

// ── Worker: runMatcherJob ─────────────────────────────────────────────────────

describe('Matching worker — state transitions', () => {
  const caseId = 'case-uuid-0001'

  const baseCaseRow = {
    id: caseId,
    status: 'new_unassigned',
    urgency: 'urgent',
    issue_categories: ['tooth_pain'],
    patient_zip: '90210',
    has_geometry: false,
  }

  const baseProviderRow = {
    id: 'provider-uuid-0001',
    emergency_services: ['tooth_pain'],
    service_radius_miles: 10,
    available_updated_at: new Date(Date.now() - 60 * 60 * 1000),
    distance_miles: 2,
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mockExecuteRaw.mockResolvedValue(undefined)
    mockCaseMatchUpsert.mockResolvedValue({})
    // $transaction resolves each operation in the array
    mockTransaction.mockImplementation(async (ops: unknown[]) => Promise.all(ops as Promise<unknown>[]))
  })

  it('transitions case to matched_outreach_pending when providers are found', async () => {
    const { runMatcherJob } = await import('@/workers/matcher')

    mockQueryRaw
      .mockResolvedValueOnce([baseCaseRow])      // fetch case
      .mockResolvedValueOnce([baseProviderRow])  // geo candidate query

    await runMatcherJob({ id: 'job-1', data: { caseId } } as never)

    expect(mockCaseMatchUpsert).toHaveBeenCalledTimes(1)
    expect(mockTransaction).toHaveBeenCalledTimes(1)
  })

  it('transitions case to no_match when no providers are in range', async () => {
    const { runMatcherJob } = await import('@/workers/matcher')

    mockQueryRaw
      .mockResolvedValueOnce([baseCaseRow])
      .mockResolvedValueOnce([]) // empty geo query

    await runMatcherJob({ id: 'job-2', data: { caseId } } as never)

    expect(mockCaseMatchUpsert).not.toHaveBeenCalled()
    // Transaction was called to update to no_match
    expect(mockTransaction).toHaveBeenCalled()
  })

  it('skips processing when case is not in new_unassigned status', async () => {
    const { runMatcherJob } = await import('@/workers/matcher')

    mockQueryRaw.mockResolvedValueOnce([{ ...baseCaseRow, status: 'matched_outreach_pending' }])

    await runMatcherJob({ id: 'job-3', data: { caseId } } as never)

    expect(mockCaseMatchUpsert).not.toHaveBeenCalled()
    expect(mockTransaction).not.toHaveBeenCalled()
  })

  it('throws when the case does not exist', async () => {
    const { runMatcherJob } = await import('@/workers/matcher')

    mockQueryRaw.mockResolvedValueOnce([]) // case not found

    await expect(
      runMatcherJob({ id: 'job-4', data: { caseId } } as never)
    ).rejects.toThrow(/not found/i)
  })
})
