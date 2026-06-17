import type { IssueCategory, RiskLevel, Urgency } from '@/types'

const URGENCY_WEIGHT: Record<Urgency, number> = {
  urgent: 50,
  same_day: 25,
  next_day: 10,
}

// Only the highest issue weight is applied; order determines priority
const ISSUE_WEIGHTS: Array<[IssueCategory, number]> = [
  ['swelling_infection', 30], // potential sepsis — highest risk
  ['bleeding', 25],
  ['tooth_pain', 15],
  ['broken_tooth', 10],
  ['other', 5],
]

export interface RiskResult {
  score: number
  level: RiskLevel
  urgencyWeight: number
  issueWeight: number
  highestRiskIssue: IssueCategory | null
}

export function computeRisk(urgency: Urgency, issueCategories: IssueCategory[]): RiskResult {
  const urgencyWeight = URGENCY_WEIGHT[urgency]

  let issueWeight = 0
  let highestRiskIssue: IssueCategory | null = null

  for (const [category, weight] of ISSUE_WEIGHTS) {
    if (issueCategories.includes(category)) {
      issueWeight = weight
      highestRiskIssue = category
      break
    }
  }

  const score = urgencyWeight + issueWeight

  let level: RiskLevel
  if (score >= 70) level = 'critical'
  else if (score >= 45) level = 'high'
  else if (score >= 25) level = 'medium'
  else level = 'low'

  return { score, level, urgencyWeight, issueWeight, highestRiskIssue }
}
