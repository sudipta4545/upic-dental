import { NextResponse } from 'next/server'
import { getSettings } from '@/lib/settings'

// Public endpoint — no auth required. Used by the patient intake form.
export async function GET() {
  const settings = await getSettings()
  return NextResponse.json({
    service_labels: JSON.parse(settings.service_labels) as Record<string, string>,
    issue_labels: JSON.parse(settings.issue_labels) as Record<string, string>,
    outreach_expiry_minutes: settings.outreach_expiry_minutes,
  })
}
