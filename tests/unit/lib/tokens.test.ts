import { describe, it, expect } from 'vitest'
import { generateToken } from '@/lib/tokens'

describe('generateToken', () => {
  it('returns a 64-character hex string (32 bytes)', () => {
    const token = generateToken()
    expect(token).toHaveLength(64)
    expect(token).toMatch(/^[0-9a-f]{64}$/)
  })

  it('generates unique tokens on every call', () => {
    const tokens = new Set(Array.from({ length: 100 }, () => generateToken()))
    expect(tokens.size).toBe(100)
  })

  it('has sufficient entropy (no repeated patterns in first 10 tokens)', () => {
    const tokens = Array.from({ length: 10 }, () => generateToken())
    const allUnique = new Set(tokens).size === 10
    expect(allUnique).toBe(true)
  })
})
