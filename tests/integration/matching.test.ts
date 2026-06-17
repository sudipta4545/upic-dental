import { describe, it } from 'vitest'

// Full integration tests implemented in Rank 23 (End-to-End Test Suite).

describe('Matching worker', () => {
  it.todo('stores case_matches within 60 seconds of case creation')
  it.todo('excludes providers outside their service_radius_miles')
  it.todo('excludes providers with available=false')
  it.todo('excludes providers whose emergency_services do not overlap with case issues')
  it.todo('moves case to no_match when 0 providers are eligible')
  it.todo('moves case to matched_outreach_pending when providers found')
  it.todo('stores rationale JSONB with distance, matched_services, and score breakdown')
  it.todo('manual re-trigger via POST /api/dashboard/cases/:id/match replaces previous matches')
})
