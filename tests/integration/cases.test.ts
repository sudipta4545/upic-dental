/**
 * Integration tests for POST /api/cases
 *
 * All external dependencies are mocked — no Docker / Postgres / Redis required.
 * Tests exercise the full route handler logic: validation → DB write → queue.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { v4 as uuidv4 } from 'crypto'

// ── DB mock ───────────────────────────────────────────────────────────────────

const mockCaseCreate = vi.fn()
const mockCaseCount = vi.fn().mockResolvedValue(0)
const mockCaseStatusHistoryCreate = vi.fn()
const mockExecuteRaw = vi.fn().mockResolvedValue(undefined)
const mockQueryRaw = vi.fn().mockResolvedValue([])

vi.mock('@/lib/db', () => ({
  db: {
    case: {
      create: (...args: unknown[]) => mockCaseCreate(...args),
      count: (...args: unknown[]) => mockCaseCount(...args),
    },
    caseStatusHistory: {
      create: (...args: unknown[]) => mockCaseStatusHistoryCreate(...args),
    },
    caseMatch: { upsert: vi.fn() },
    outreachLog: { create: vi.fn() },
    $executeRaw: (...args: unknown[]) => mockExecuteRaw(...args),
    $queryRaw: (...args: unknown[]) => mockQueryRaw(...args),
    $disconnect: vi.fn(),
  },
}))

// ── Queue + rate-limit mocks ──────────────────────────────────────────────────

const mockMatchingAdd = vi.fn().mockResolvedValue({ id: 'job-match-test' })
const mockOutreachAdd = vi.fn().mockResolvedValue({ id: 'job-outreach-test' })

vi.mock('@/lib/queue', () => ({
  matchingQueue: { add: (...a: unknown[]) => mockMatchingAdd(...a), close: vi.fn() },
  outreachQueue: { add: (...a: unknown[]) => mockOutreachAdd(...a), close: vi.fn() },
  notificationQueue: { add: vi.fn().mockResolvedValue({ id: 'mock' }), close: vi.fn() },
  followupQueue: { add: vi.fn().mockResolvedValue({ id: 'mock' }), close: vi.fn() },
  expiryQueue: { add: vi.fn().mockResolvedValue({ id: 'mock' }), close: vi.fn() },
  FOLLOWUP_DELAY_MS: 86_400_000,
  EXPIRY_CRON_MS: 300_000,
  OUTREACH_EXPIRY_WINDOW_MS: 1_800_000,
}))

vi.mock('@/lib/rateLimit', () => ({
  checkIntakeRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 99, resetInSeconds: 0 }),
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true, remaining: 99, resetInSeconds: 0 }),
}))

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost:3000/api/cases', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '127.0.0.1' },
  })
}

const basePayload = {
  zip: '90210',
  issue_categories: ['tooth_pain'],
  urgency: 'urgent',
  patient_first: 'Jane',
  patient_last: 'IntegTest',
  patient_phone: '+12135550199',
  patient_email: 'jane.integ@example.com',
}

const fakeCaseId = '550e8400-e29b-41d4-a716-446655440000'

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('POST /api/cases', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCaseCount.mockResolvedValue(41)
    mockCaseCreate.mockResolvedValue({
      id: fakeCaseId,
      caseNumber: 'UPIC-000042',
      status: 'new_unassigned',
      urgency: 'urgent',
      riskLevel: 'critical',
      issueCategories: ['tooth_pain'],
      patientFirst: 'Jane',
      patientLast: 'IntegTest',
      patientPhone: '+12135550199',
      patientEmail: 'jane.integ@example.com',
      patientZip: '90210',
    })
    mockCaseStatusHistoryCreate.mockResolvedValue({})
    mockExecuteRaw.mockResolvedValue(undefined)
    mockQueryRaw.mockResolvedValue([])
  })

  it('returns 201 with case_id, case_number, and estimated_response_minutes', async () => {
    const { POST } = await import('@/app/api/cases/route')
    const res = await POST(makeRequest(basePayload))
    const data = await res.json()

    expect(res.status).toBe(201)
    expect(data.case_id).toBe(fakeCaseId)
    expect(data.case_number).toBe('UPIC-000042')
    expect(data.estimated_response_minutes).toBe(30)
  })

  it('calls db.case.create with correct patient fields', async () => {
    const { POST } = await import('@/app/api/cases/route')
    await POST(makeRequest(basePayload))

    expect(mockCaseCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          patientFirst: 'Jane',
          patientLast: 'IntegTest',
          patientPhone: '+12135550199',
          patientEmail: 'jane.integ@example.com',
          urgency: 'urgent',
          status: 'new_unassigned',
        }),
      })
    )
  })

  it('returns 422 when zip is not exactly 5 digits', async () => {
    const { POST } = await import('@/app/api/cases/route')
    const res = await POST(makeRequest({ ...basePayload, zip: '9021' }))
    const data = await res.json()

    expect(res.status).toBe(422)
    expect(data.error).toBe('validation_failed')
    expect(data.fields.zip).toBeDefined()
    expect(mockCaseCreate).not.toHaveBeenCalled()
  })

  it('returns 422 when issue_categories is empty', async () => {
    const { POST } = await import('@/app/api/cases/route')
    const res = await POST(makeRequest({ ...basePayload, issue_categories: [] }))
    const data = await res.json()

    expect(res.status).toBe(422)
    expect(data.fields.issue_categories).toBeDefined()
    expect(mockCaseCreate).not.toHaveBeenCalled()
  })

  it('returns 422 when patient_phone is not +1XXXXXXXXXX format', async () => {
    const { POST } = await import('@/app/api/cases/route')
    const badPhones = ['555-1234', '12135551234', '+44 20 7946 0958']

    for (const phone of badPhones) {
      mockCaseCreate.mockClear()
      const res = await POST(makeRequest({ ...basePayload, patient_phone: phone }))
      expect(res.status).toBe(422)
      const data = await res.json()
      expect(data.fields.patient_phone).toBeDefined()
      expect(mockCaseCreate).not.toHaveBeenCalled()
    }
  })

  it('returns 422 when "other" is selected without issue_other_text', async () => {
    const { POST } = await import('@/app/api/cases/route')
    const res = await POST(makeRequest({ ...basePayload, issue_categories: ['other'] }))
    const data = await res.json()

    expect(res.status).toBe(422)
    expect(data.fields.issue_other_text).toBeDefined()
    expect(mockCaseCreate).not.toHaveBeenCalled()
  })

  it('accepts "other" category when issue_other_text is provided', async () => {
    const { POST } = await import('@/app/api/cases/route')
    mockCaseCreate.mockResolvedValue({
      ...{ id: fakeCaseId, caseNumber: 'UPIC-000042', status: 'new_unassigned', urgency: 'urgent', riskLevel: 'low', issueCategories: ['other'], patientFirst: 'Jane', patientLast: 'IntegTest', patientPhone: '+12135550199', patientEmail: 'jane.integ@example.com', patientZip: '90210' },
      issueOtherText: 'My jaw is clicking',
    })

    const res = await POST(
      makeRequest({
        ...basePayload,
        issue_categories: ['other'],
        issue_other_text: 'My jaw is clicking and very sore',
      })
    )
    expect(res.status).toBe(201)
  })

  it('enqueues a matching job with the new caseId', async () => {
    const { POST } = await import('@/app/api/cases/route')
    mockMatchingAdd.mockClear()

    const res = await POST(makeRequest(basePayload))
    expect(res.status).toBe(201)

    expect(mockMatchingAdd).toHaveBeenCalledWith(
      'match-case',
      { caseId: fakeCaseId },
      expect.objectContaining({ jobId: `match-${fakeCaseId}` })
    )
  })

  it('returns 429 when rate limit is exceeded', async () => {
    const { checkIntakeRateLimit } = await import('@/lib/rateLimit')
    vi.mocked(checkIntakeRateLimit).mockResolvedValueOnce({ allowed: false, remaining: 0, resetInSeconds: 3600 })

    const { POST } = await import('@/app/api/cases/route')
    const res = await POST(makeRequest(basePayload))
    expect(res.status).toBe(429)

    const data = await res.json()
    expect(data.error).toBe('rate_limit_exceeded')
    expect(mockCaseCreate).not.toHaveBeenCalled()
  })
})

describe('POST /api/cases/:id/photo', () => {
  it.todo('accepts JPEG under 5MB and returns photo_url')
  it.todo('rejects files over 5MB with 400')
  it.todo('rejects non-image MIME types with 400')
})
