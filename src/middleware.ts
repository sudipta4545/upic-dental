import { auth } from '@/lib/auth'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// ── Rate limiting note ────────────────────────────────────────────────────────
//
// POST /api/cases is rate-limited to 5 submissions/hour/IP via a Redis sliding
// window implemented in src/lib/rateLimit.ts and called directly from the route
// handler. It cannot live here because middleware runs in the Edge Runtime and
// ioredis requires Node.js — moving it here would break the Redis connection.
// The 429 response format matches PRD §9.1:
//   { "error": "rate_limit_exceeded", "retry_after_seconds": 3600 }
//
// ── Auth guard ────────────────────────────────────────────────────────────────
//
// All /admin/dashboard/* routes are protected. Middleware performs a fast JWT
// verification at the edge before the request reaches a server component,
// cutting off unauthenticated requests before any DB work runs.

export default auth((req: NextRequest & { auth: { user?: { role?: string } } | null }) => {
  const { nextUrl, auth: session } = req

  // Unauthenticated request to any dashboard route → redirect to login
  if (!session?.user) {
    const loginUrl = new URL('/admin/login', nextUrl.origin)
    loginUrl.searchParams.set('callbackUrl', nextUrl.pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Provider accounts must not access ops dashboard
  if (session.user.role === 'provider') {
    return NextResponse.redirect(new URL('/provider/dashboard', nextUrl.origin))
  }

  return NextResponse.next()
})

export const config = {
  // Matches all /admin/dashboard sub-routes; excludes login page and static assets
  matcher: ['/admin/dashboard/:path*'],
}
