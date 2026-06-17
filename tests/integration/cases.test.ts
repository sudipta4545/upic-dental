import { describe, it, expect } from 'vitest'

// Full integration tests implemented in Rank 23 (End-to-End Test Suite).
// These tests require a live PostgreSQL + Redis instance (see docker-compose.yml).

describe('POST /api/cases', () => {
  it.todo('creates a case and returns 201 with case_id and case_number')
  it.todo('returns 422 when zip is invalid')
  it.todo('returns 422 when issue_categories is empty')
  it.todo('returns 422 when patient_phone is not E.164 format')
  it.todo('returns 422 when issue_other_text is missing for "other" category')
  it.todo('enqueues a matching job within 500ms of case creation')
  it.todo('emits case.created socket event within 2 seconds')
})

describe('POST /api/cases/:id/photo', () => {
  it.todo('accepts JPEG under 5MB and returns photo_url')
  it.todo('rejects files over 5MB with 400')
  it.todo('rejects non-image MIME types with 400')
})
