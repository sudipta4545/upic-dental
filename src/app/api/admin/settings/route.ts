import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { getSettings, updateSettings, SETTING_DEFAULTS } from '@/lib/settings'

// GET /api/admin/settings
export async function GET() {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const settings = await getSettings()
  return NextResponse.json({ settings, defaults: SETTING_DEFAULTS })
}

// PATCH /api/admin/settings
export async function PATCH(req: NextRequest) {
  const session = await auth()
  if (!session?.user || session.user.role !== 'ops') {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: unknown
  try { body = await req.json() } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const updates = body as Record<string, string>

  // Only allow known keys
  const allowed = new Set(Object.keys(SETTING_DEFAULTS))
  const filtered = Object.fromEntries(
    Object.entries(updates).filter(([k]) => allowed.has(k))
  )

  if (Object.keys(filtered).length === 0) {
    return NextResponse.json({ error: 'no_valid_keys' }, { status: 422 })
  }

  await updateSettings(filtered)
  return NextResponse.json({ success: true })
}
