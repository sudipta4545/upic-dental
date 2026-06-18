import { auth } from '@/lib/auth'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { checkIntakeRateLimit } from '@/lib/rateLimit'
import { validateTwilioSignature } from '@/lib/twilio'

export default auth(async (req: NextRequest & { auth?: unknown }) => {
  const { pathname } = req.nextUrl

  // ── Dashboard auth guard ────────────────────────────────────────────────────
  if (pathname.startsWith('/admin') && !pathname.startsWith('/admin/login')) {
    const session = (req as NextRequest & { auth: unknown | null }).auth
    if (!session) {
      const loginUrl = new URL('/admin/login', req.url)
      loginUrl.searchParams.set('callbackUrl', req.nextUrl.href)
      return NextResponse.redirect(loginUrl)
    }
  }

  // ── Intake form rate limiting ───────────────────────────────────────────────
  if (pathname === '/api/cases' && req.method === 'POST') {
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      req.headers.get('x-real-ip') ??
      '127.0.0.1'

    try {
      const result = await checkIntakeRateLimit(ip)
      if (!result.allowed) {
        return NextResponse.json(
          { error: 'rate_limit_exceeded', retry_after_seconds: result.resetInSeconds },
          {
            status: 429,
            headers: {
              'Retry-After': String(result.resetInSeconds),
              'X-RateLimit-Limit': '5',
              'X-RateLimit-Remaining': '0',
            },
          }
        )
      }
    } catch {
      // Redis unavailable — fail open to avoid blocking patients
    }
  }

  // ── Twilio webhook signature validation ─────────────────────────────────────
  if (pathname === '/api/webhooks/twilio' && req.method === 'POST') {
    const signature = req.headers.get('x-twilio-signature') ?? ''
    const url = `${process.env.NEXT_PUBLIC_APP_URL}/api/webhooks/twilio`

    const body = await req.text()
    const params = Object.fromEntries(new URLSearchParams(body))

    const valid = validateTwilioSignature(signature, url, params)
    if (!valid) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  }

  return NextResponse.next()
})

export const config = {
  matcher: [
    '/admin/:path*',
    '/api/cases',
    '/api/webhooks/twilio',
  ],
}
