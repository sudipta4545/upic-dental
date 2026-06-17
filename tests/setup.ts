import { vi, beforeEach } from 'vitest'

// ── External service mocks ──────────────────────────────────────────────────
// These prevent real API calls in unit and integration tests.
// E2E tests (Playwright) run against the real app and do NOT use these mocks.

vi.mock('@/lib/twilio', () => ({
  sendSMS: vi.fn().mockResolvedValue('SM_mock_sid_0000000000000000000000000000'),
  validateTwilioSignature: vi.fn().mockReturnValue(true),
}))

vi.mock('@/lib/sendgrid', () => ({
  sendEmail: vi.fn().mockResolvedValue('mock_sendgrid_msg_id'),
}))

vi.mock('@/lib/geocoding', () => ({
  geocodeZip: vi.fn().mockResolvedValue({ lat: 34.0522, lng: -118.2437 }),
  geocodeAddress: vi.fn().mockResolvedValue({ lat: 34.0522, lng: -118.2437 }),
  GeocodingError: class GeocodingError extends Error {
    constructor(
      message: string,
      public readonly googleStatus: string
    ) {
      super(message)
    }
  },
}))

vi.mock('@/lib/s3', () => ({
  uploadPhoto: vi.fn().mockResolvedValue('https://photos.upic.com/photos/test/mock.jpg'),
  isAllowedMimeType: vi.fn().mockReturnValue(true),
  ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png'],
  MAX_PHOTO_BYTES: 5 * 1024 * 1024,
}))

vi.mock('@/lib/socket', () => ({
  getSocketServer: vi.fn(),
  emitToOps: vi.fn(),
}))

beforeEach(() => {
  vi.clearAllMocks()
})
