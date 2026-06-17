import { describe, it } from 'vitest'

// Full integration tests implemented in Rank 23 (End-to-End Test Suite).

describe('Outreach worker', () => {
  it.todo('sends SMS + email to top 3 providers within 30 seconds of matching')
  it.todo('stores outreach_logs with status=sent for each provider contacted')
  it.todo('outreach message does not include patient last name, phone, or email')
})

describe('Accept/decline token flow', () => {
  it.todo('GET /api/outreach/accept/:token moves case to accepted')
  it.todo('second click on accept token returns 410')
  it.todo('accept token returns 410 after 60-minute TTL')
  it.todo('first acceptance wins — concurrent accepts only accept one')
  it.todo('other providers notified with case-filled message within 30 seconds')
  it.todo('GET /api/outreach/decline/:token cascades to next ranked provider')
})

describe('Outreach expiry', () => {
  it.todo('case moves to outreach_expired after 30 minutes with no acceptance')
  it.todo('all-declined case moves to no_acceptance immediately')
})
