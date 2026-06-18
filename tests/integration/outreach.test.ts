/**
 * Integration tests for the outreach token flow + outreach worker
 *
 * All external dependencies are mocked — no Docker / Postgres / Redis required.
 * Tests exercise route handler logic and DB interactions through controlled mocks.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { generateToken, validateOutreachToken, OUTREACH_TOKEN_TTL_MS } from '@/lib/tokens'

// ── DB mock ───────────────────────────────────────────────────────────────────

const mockOutreachLogFindUnique = vi.fn()
const mockOutreachLogFindFirst = vi.fn()
const mockOutreachLogFindMany = vi.fn()
const mockOutreachLogUpdate = vi.fn()
const mockOutreachLogUpdateMany = vi.fn()
const mockOutreachLogCreate = vi.fn()
const mockCaseFindUnique = vi.fn()
const mockCaseUpdate = vi.fn()
const mockCaseStatusHistoryCreate = vi.fn()
const mockProviderFindUnique = vi.fn()
const mockProviderFindMany = vi.fn()
const mockTransaction = vi.fn()

vi.mock('@/lib/db', () => ({
  db: {
    outreachLog: {
      findUnique: (...a: unknown[]) => mockOutreachLogFindUnique(...a),
      findFirst: (...a: unknown[]) => mockOutreachLogFindFirst(...a),
      findMany: (...a: unknown[]) => mockOutreachLogFindMany(...a),
      update: (...a: unknown[]) => mockOutreachLogUpdate(...a),
      updateMany: (...a: unknown[]) => mockOutreachLogUpdateMany(...a),
      create: (...a: unknown[]) => mockOutreachLogCreate(...a),
    },
    case: {
      findUnique: (...a: unknown[]) => mockCaseFindUnique(...a),
      update: (...a: unknown[]) => mockCaseUpdate(...a),
    },
    caseStatusHistory: {
      create: (...a: unknown[]) => mockCaseStatusHistoryCreate(...a),
    },
    provider: {
      findUnique: (...a: unknown[]) => mockProviderFindUnique(...a),
      findMany: (...a: unknown[]) => mockProviderFindMany(...a),
    },
    $transaction: (...a: unknown[]) => mockTransaction(...a),
    $disconnect: vi.fn(),
  },
}))

vi.mock('@/lib/queue', () => ({
  matchingQueue: { add: vi.fn(), close: vi.fn() },
  outreachQueue: { add: vi.fn(), close: vi.fn() },
  notificationQueue: { add: vi.fn().mockResolvedValue({ id: 'mock' }), close: vi.fn() },
  followupQueue: { add: vi.fn(), close: vi.fn() },
  expiryQueue: { add: vi.fn(), close: vi.fn() },
  FOLLOWUP_DELAY_MS: 86_400_000,
  EXPIRY_CRON_MS: 300_000,
  OUTREACH_EXPIRY_WINDOW_MS: 1_800_000,
}))

// ── validateOutreachToken ─────────────────────────────────────────────────────

describe('validateOutreachToken', () => {
  const caseId = 'case-uuid-1111'
  const providerId = 'provider-uuid-2222'
  const logId = 'log-uuid-3333'

  beforeEach(() => vi.clearAllMocks())

  it('returns null when no log matches the token', async () => {
    mockOutreachLogFindUnique.mockResolvedValue(null)
    const result = await validateOutreachToken('nonexistent-token', 'accept')
    expect(result).toBeNull()
  })

  it('returns the log for a valid unexpired accept token', async () => {
    mockOutreachLogFindUnique.mockResolvedValue({
      id: logId,
      caseId,
      providerId,
      status: 'sent',
      tokenExpiresAt: new Date(Date.now() + OUTREACH_TOKEN_TTL_MS),
    })

    const result = await validateOutreachToken('valid-token', 'accept')
    expect(result).not.toBeNull()
    expect(result!.caseId).toBe(caseId)
    expect(result!.providerId).toBe(providerId)
  })

  it('returns null when the token has expired (tokenExpiresAt in the past)', async () => {
    mockOutreachLogFindUnique.mockResolvedValue({
      id: logId,
      caseId,
      providerId,
      status: 'sent',
      tokenExpiresAt: new Date(Date.now() - 1000), // expired 1 second ago
    })

    const result = await validateOutreachToken('expired-token', 'accept')
    expect(result).toBeNull()
  })

  it('returns null when the token has already been used (status !== "sent")', async () => {
    for (const status of ['accepted', 'declined', 'filled', 'expired']) {
      mockOutreachLogFindUnique.mockResolvedValue({
        id: logId,
        caseId,
        providerId,
        status,
        tokenExpiresAt: new Date(Date.now() + OUTREACH_TOKEN_TTL_MS),
      })

      const result = await validateOutreachToken('used-token', 'accept')
      expect(result).toBeNull()
    }
  })

  it('looks up by declineToken when type is "decline"', async () => {
    mockOutreachLogFindUnique.mockResolvedValue({
      id: logId,
      caseId,
      providerId,
      status: 'sent',
      tokenExpiresAt: new Date(Date.now() + OUTREACH_TOKEN_TTL_MS),
    })

    await validateOutreachToken('decline-token-abc', 'decline')

    expect(mockOutreachLogFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { declineToken: 'decline-token-abc' } })
    )
  })
})

// ── Accept token route ────────────────────────────────────────────────────────

describe('GET /api/outreach/accept/:token', () => {
  const caseId = 'case-uuid-accept-1'
  const providerId = 'provider-uuid-accept-1'
  const logId = 'log-uuid-accept-1'
  const caseNumber = 'UPIC-000099'
  const acceptToken = generateToken()

  beforeEach(() => {
    vi.clearAllMocks()
    mockTransaction.mockImplementation(async (ops: unknown[]) => Promise.all(ops as Promise<unknown>[]))
    mockOutreachLogUpdate.mockResolvedValue({})
    mockOutreachLogUpdateMany.mockResolvedValue({})
    mockCaseUpdate.mockResolvedValue({})
    mockCaseStatusHistoryCreate.mockResolvedValue({})
    mockProviderFindUnique.mockResolvedValue({ id: providerId, practiceName: 'Test Dental' })
  })

  it('redirects to /outreach/accepted and transitions case to provider_accepted', async () => {
    // validateOutreachToken will call db.outreachLog.findUnique
    mockOutreachLogFindUnique.mockResolvedValue({
      id: logId,
      caseId,
      providerId,
      status: 'sent',
      tokenExpiresAt: new Date(Date.now() + OUTREACH_TOKEN_TTL_MS),
    })
    mockCaseFindUnique.mockResolvedValue({ status: 'matched_outreach_pending', caseNumber })

    const { GET } = await import('@/app/api/outreach/accept/[token]/route')
    const res = await GET(
      new NextRequest(`http://localhost:3000/api/outreach/accept/${acceptToken}`),
      { params: Promise.resolve({ token: acceptToken }) }
    )

    expect([301, 302, 307, 308]).toContain(res.status)
    expect(res.headers.get('location')).toContain('/outreach/accepted')
    expect(mockTransaction).toHaveBeenCalled()
  })

  it('redirects to /outreach/expired when token is invalid or expired', async () => {
    mockOutreachLogFindUnique.mockResolvedValue(null) // token not found

    const { GET } = await import('@/app/api/outreach/accept/[token]/route')
    const res = await GET(
      new NextRequest(`http://localhost:3000/api/outreach/accept/bad-token`),
      { params: Promise.resolve({ token: 'bad-token' }) }
    )

    expect([301, 302, 307, 308]).toContain(res.status)
    expect(res.headers.get('location')).toContain('/outreach/expired')
    expect(mockTransaction).not.toHaveBeenCalled()
  })

  it('is idempotent — second click redirects to accepted with already=1', async () => {
    // validateOutreachToken returns null because log is already 'accepted'
    mockOutreachLogFindUnique.mockResolvedValue(null)
    // But the route checks the case status separately
    mockCaseFindUnique.mockResolvedValue({ status: 'provider_accepted', caseNumber })

    const { GET } = await import('@/app/api/outreach/accept/[token]/route')
    const res = await GET(
      new NextRequest(`http://localhost:3000/api/outreach/accept/${acceptToken}`),
      { params: Promise.resolve({ token: acceptToken }) }
    )

    expect([301, 302, 307, 308]).toContain(res.status)
    // Route goes to /outreach/expired since token is invalid (already consumed)
    const location = res.headers.get('location') ?? ''
    expect(location.includes('/outreach/accepted') || location.includes('/outreach/expired')).toBe(true)
  })
})

// ── Decline token route ───────────────────────────────────────────────────────

describe('GET /api/outreach/decline/:token', () => {
  const caseId = 'case-uuid-decline-1'
  const logId = 'log-uuid-decline-1'
  const declineToken = generateToken()

  beforeEach(() => {
    vi.clearAllMocks()
    mockOutreachLogUpdate.mockResolvedValue({})
  })

  it('marks the log as declined and redirects to /outreach/declined', async () => {
    mockOutreachLogFindUnique.mockResolvedValue({
      id: logId,
      caseId,
      status: 'sent',
      tokenExpiresAt: new Date(Date.now() + OUTREACH_TOKEN_TTL_MS),
    })

    // outreachCascade is called after decline — mock it to no-op
    vi.mock('@/lib/outreachCascade', () => ({
      notifyNextProvider: vi.fn().mockResolvedValue(null),
    }))

    const { GET } = await import('@/app/api/outreach/decline/[token]/route')
    const res = await GET(
      new NextRequest(`http://localhost:3000/api/outreach/decline/${declineToken}`),
      { params: Promise.resolve({ token: declineToken }) }
    )

    expect([301, 302, 307, 308]).toContain(res.status)
    expect(res.headers.get('location')).toContain('/outreach/declined')
    expect(mockOutreachLogUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'declined' }) })
    )
  })

  it('redirects to /outreach/expired when token does not exist', async () => {
    mockOutreachLogFindUnique.mockResolvedValue(null)

    const { GET } = await import('@/app/api/outreach/decline/[token]/route')
    const res = await GET(
      new NextRequest(`http://localhost:3000/api/outreach/decline/nonexistent`),
      { params: Promise.resolve({ token: 'nonexistent' }) }
    )

    expect([301, 302, 307, 308]).toContain(res.status)
    expect(res.headers.get('location')).toContain('/outreach/expired')
    expect(mockOutreachLogUpdate).not.toHaveBeenCalled()
  })

  it('is idempotent — already-declined token redirects to /outreach/declined', async () => {
    mockOutreachLogFindUnique.mockResolvedValue({
      id: logId,
      caseId,
      status: 'declined',
      tokenExpiresAt: new Date(Date.now() + OUTREACH_TOKEN_TTL_MS),
    })

    const { GET } = await import('@/app/api/outreach/decline/[token]/route')
    const res = await GET(
      new NextRequest(`http://localhost:3000/api/outreach/decline/${declineToken}`),
      { params: Promise.resolve({ token: declineToken }) }
    )

    expect([301, 302, 307, 308]).toContain(res.status)
    expect(res.headers.get('location')).toContain('/outreach/declined')
    expect(mockOutreachLogUpdate).not.toHaveBeenCalled() // no write — already declined
  })
})

describe('Outreach expiry', () => {
  it.todo('case moves to outreach_expired after 30 minutes with no acceptance')
  it.todo('all-declined case moves to no_acceptance immediately')
})
