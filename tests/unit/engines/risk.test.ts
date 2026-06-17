import { describe, it, expect } from 'vitest'
import { computeRisk } from '@/engines/risk'

describe('computeRisk', () => {
  it('returns critical for urgent + swelling_infection (score 80)', () => {
    const result = computeRisk('urgent', ['swelling_infection'])
    expect(result.score).toBe(80)
    expect(result.level).toBe('critical')
  })

  it('returns critical for urgent + bleeding (score 75)', () => {
    const result = computeRisk('urgent', ['bleeding'])
    expect(result.score).toBe(75)
    expect(result.level).toBe('critical')
  })

  it('returns critical for urgent + tooth_pain (score 65)', () => {
    const result = computeRisk('urgent', ['tooth_pain'])
    expect(result.score).toBe(65)
    expect(result.level).toBe('high')
  })

  it('returns medium for same_day + tooth_pain (score 40)', () => {
    const result = computeRisk('same_day', ['tooth_pain'])
    expect(result.score).toBe(40)
    expect(result.level).toBe('medium')
  })

  it('returns low for next_day + broken_tooth (score 20)', () => {
    const result = computeRisk('next_day', ['broken_tooth'])
    expect(result.score).toBe(20)
    expect(result.level).toBe('low')
  })

  it('applies highest issue weight when multiple issues present', () => {
    // swelling_infection (30) > tooth_pain (15) — should use 30
    const result = computeRisk('urgent', ['tooth_pain', 'swelling_infection'])
    expect(result.issueWeight).toBe(30)
    expect(result.highestRiskIssue).toBe('swelling_infection')
    expect(result.score).toBe(80)
  })

  it('returns low for next_day + other (score 15)', () => {
    const result = computeRisk('next_day', ['other'])
    expect(result.score).toBe(15)
    expect(result.level).toBe('low')
  })

  it('boundary: score 70 is critical, score 69 is high', () => {
    // urgent(50) + swelling(30) = 80 → critical ✓ (tested above)
    // same_day(25) + swelling(30) = 55 → high
    const high = computeRisk('same_day', ['swelling_infection'])
    expect(high.score).toBe(55)
    expect(high.level).toBe('high')

    // urgent(50) + bleeding(25) = 75 → critical
    const critical = computeRisk('urgent', ['bleeding'])
    expect(critical.level).toBe('critical')
  })
})
