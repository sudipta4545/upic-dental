import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { geocodeZip, GeocodingError } from '@/lib/geocoding'
import { rankProviders } from '@/engines/matching'
import type { ProviderCandidate } from '@/engines/matching'
import type { IssueCategory } from '@/types'
import { IssueCategoryEnum } from '@/schemas/case'

const PreviewSchema = z.object({
  zip: z.string().regex(/^\d{5}$/, 'ZIP code must be exactly 5 digits'),
  issue_categories: z.array(IssueCategoryEnum).min(1),
})

const ZIP_FALLBACK: Record<string, { lat: number; lng: number }> = {
  '90210': { lat: 34.0901, lng: -118.4065 },
  '90046': { lat: 34.0969, lng: -118.3617 },
  '90067': { lat: 34.056, lng: -118.416 },
  '12345': { lat: 42.8142, lng: -73.9396 },
}

interface ProviderGeoRow {
  id: string
  practice_name: string
  dentist_first: string | null
  dentist_last: string | null
  address_city: string
  address_state: string
  phone: string
  emergency_services: string[]
  service_radius_miles: number
  available_updated_at: Date | null
  distance_miles: number
  // v2 performance + capacity fields (optional — may be absent from older queries)
  acceptance_rate?: number
  avg_response_minutes?: number
  patient_rating?: number
  completion_rate?: number
  daily_capacity?: number
  current_open_cases?: number
  specialties?: string[]
  accepting_emergency_cases?: boolean
}

// POST /api/cases/preview — find matching providers without creating a case
export async function POST(req: NextRequest) {
  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = PreviewSchema.safeParse(body)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string
      if (!fields[key]) fields[key] = issue.message
    }
    return NextResponse.json({ error: 'validation_failed', fields }, { status: 422 })
  }

  const { zip, issue_categories } = parsed.data

  // ── Geocode ──────────────────────────────────────────────────────────────────
  let lat: number | null = null
  let lng: number | null = null

  try {
    const coords = await geocodeZip(zip)
    lat = coords.lat
    lng = coords.lng
  } catch (err) {
    const isPlaceholder =
      !process.env.GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY.startsWith('AIzaxxxxx')

    if (process.env.NODE_ENV === 'development' && isPlaceholder) {
      const fallback = ZIP_FALLBACK[zip]
      if (fallback) { lat = fallback.lat; lng = fallback.lng }
    } else if (err instanceof GeocodingError) {
      return NextResponse.json(
        { error: 'validation_failed', fields: { zip: 'ZIP code could not be located' } },
        { status: 422 }
      )
    } else {
      throw err
    }
  }

  if (lat === null || lng === null) {
    return NextResponse.json({ providers: [] })
  }

  // ── PostGIS query ────────────────────────────────────────────────────────────
  const rows = await db.$queryRaw<ProviderGeoRow[]>`
    SELECT
      p.id,
      p.practice_name,
      d.first_name AS dentist_first,
      d.last_name  AS dentist_last,
      p.address_city,
      p.address_state,
      p.phone,
      p.emergency_services,
      p.service_radius_miles,
      p.available_updated_at,
      ROUND(
        (ST_Distance(
          p.location::geography,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        ) / 1609.344)::numeric,
        2
      ) AS distance_miles
    FROM providers p
    LEFT JOIN LATERAL (
      SELECT first_name, last_name
      FROM doctors
      WHERE provider_id = p.id AND active = true
      ORDER BY created_at ASC
      LIMIT 1
    ) d ON true
    WHERE p.active = true
      AND p.available = true
      AND ST_DWithin(
        p.location::geography,
        ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
        p.service_radius_miles * 1609.344
      )
    ORDER BY p.available_updated_at DESC NULLS LAST
  `

  const candidates: ProviderCandidate[] = rows.map((row) => ({
    id: row.id,
    distanceMiles: Number(row.distance_miles),
    serviceRadiusMiles: Number(row.service_radius_miles),
    emergencyServices: row.emergency_services as ProviderCandidate['emergencyServices'],
    availableUpdatedAt: row.available_updated_at,
    acceptanceRate: Number(row.acceptance_rate ?? 50),
    avgResponseMinutes: Number(row.avg_response_minutes ?? 30),
    patientRating: Number(row.patient_rating ?? 4),
    completionRate: Number(row.completion_rate ?? 80),
    dailyCapacity: Number(row.daily_capacity ?? 10),
    currentOpenCases: Number(row.current_open_cases ?? 0),
    specialties: (row.specialties as string[]) ?? [],
    acceptingEmergencyCases: row.accepting_emergency_cases !== false,
  }))

  const ranked = rankProviders(candidates, issue_categories as IssueCategory[], 10)

  const providers = ranked.map((m) => {
    const row = rows.find((r) => r.id === m.providerId)!
    return {
      id: m.providerId,
      practice_name: row.practice_name,
      dentist_first: row.dentist_first ?? '',
      dentist_last: row.dentist_last ?? '',
      address_city: row.address_city,
      address_state: row.address_state,
      phone: row.phone,
      emergency_services: row.emergency_services,
      distance_miles: m.distanceMiles,
    }
  })

  return NextResponse.json({ providers })
}
