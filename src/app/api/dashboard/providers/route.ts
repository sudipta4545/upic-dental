import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { generateToken } from '@/lib/tokens'
import { geocodeAddress, GeocodingError } from '@/lib/geocoding'
import { ProviderCreateSchema } from '@/schemas/provider'

const STALE_HOURS = 8
const STALE_MS = STALE_HOURS * 60 * 60 * 1000

// GET /api/dashboard/providers — ops auth required
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { searchParams } = req.nextUrl
  const activeOnly = searchParams.get('active') !== 'false'

  const providers = await db.provider.findMany({
    where: activeOnly ? { active: true } : {},
    orderBy: [{ practiceName: 'asc' }],
    select: {
      id: true,
      practiceName: true,
      addressCity: true,
      addressState: true,
      serviceRadiusMiles: true,
      emergencyServices: true,
      available: true,
      availableUpdatedAt: true,
      active: true,
      doctors: {
        where: { active: true },
        select: { firstName: true, lastName: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  })

  const now = Date.now()
  const response = providers.map((p) => {
    const firstDoc = p.doctors[0]
    return {
      id: p.id,
      practice_name: p.practiceName,
      dentist_first: firstDoc?.firstName ?? '',
      dentist_last: firstDoc?.lastName ?? '',
      doctors: p.doctors.map(d => ({ first_name: d.firstName, last_name: d.lastName })),
      address_city: p.addressCity,
      address_state: p.addressState,
      service_radius_miles: p.serviceRadiusMiles,
      emergency_services: p.emergencyServices,
      available: p.available,
      stale:
        p.available &&
        p.availableUpdatedAt !== null &&
        now - p.availableUpdatedAt.getTime() > STALE_MS,
      available_updated_at: p.availableUpdatedAt?.toISOString() ?? null,
      active: p.active,
    }
  })

  return NextResponse.json({ providers: response, total: response.length })
}

// POST /api/dashboard/providers — ops auth required
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 })
  }

  const parsed = ProviderCreateSchema.safeParse(body)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as string
      if (!fields[key]) fields[key] = issue.message
    }
    return NextResponse.json({ error: 'validation_failed', fields }, { status: 422 })
  }

  const data = parsed.data

  // Geocode provider address
  let lat = 0
  let lng = 0
  const hasMissingOrPlaceholderKey =
    !process.env.GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY.startsWith('AIzaxxxxx')

  try {
    const coords = await geocodeAddress({
      street: data.address_street,
      city: data.address_city,
      state: data.address_state,
      zip: data.address_zip,
    })
    lat = coords.lat
    lng = coords.lng
  } catch (err) {
    if (process.env.NODE_ENV === 'development' && hasMissingOrPlaceholderKey) {
      // Skip geocoding in dev without a real key
    } else if (err instanceof GeocodingError) {
      return NextResponse.json(
        {
          error: 'validation_failed',
          fields: { address_street: 'Address could not be geocoded' },
        },
        { status: 422 }
      )
    } else {
      throw err
    }
  }

  // Generate permanent 32-byte availability token
  const availabilityToken = generateToken()

  // Insert provider with PostGIS geometry via raw SQL
  await db.$executeRaw`
    INSERT INTO providers (
      id, practice_name,
      phone, email,
      address_street, address_city, address_state, address_zip,
      location,
      service_radius_miles, emergency_services,
      availability_notes, accepts_new_patients,
      available, active, availability_token,
      created_at, updated_at
    ) VALUES (
      gen_random_uuid(),
      ${data.practice_name},
      ${data.phone}, ${data.email},
      ${data.address_street}, ${data.address_city}, ${data.address_state}, ${data.address_zip},
      ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326),
      ${data.service_radius_miles}, ${data.emergency_services as string[]}::TEXT[],
      ${data.availability_notes ?? null}, ${data.accepts_new_patients},
      false, true, ${availabilityToken},
      NOW(), NOW()
    )
  `

  const provider = await db.provider.findUnique({
    where: { availabilityToken },
    select: { id: true, practiceName: true, createdAt: true },
  })

  if (!provider) {
    return NextResponse.json({ error: 'insert_failed' }, { status: 500 })
  }

  // Create initial doctor record if one was supplied
  if (data.initial_doctor) {
    await db.doctor.create({
      data: {
        providerId: provider.id,
        firstName: data.initial_doctor.first_name,
        lastName: data.initial_doctor.last_name,
      },
    })
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? `http://localhost:${process.env.PORT ?? 3010}`
  const toggleUrl = `${appUrl}/provider/toggle/${availabilityToken}`

  return NextResponse.json(
    {
      id: provider.id,
      practice_name: provider.practiceName,
      availability_toggle_url: toggleUrl,
      created_at: provider.createdAt.toISOString(),
    },
    { status: 201 }
  )
}
