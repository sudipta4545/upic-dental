import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { randomBytes } from 'crypto'

const db = new PrismaClient()

async function main() {
  console.warn('🌱 Seeding database…')

  // ── Ops user ────────────────────────────────────────────────────────────────
  const opsHash = await bcrypt.hash('upic-admin-2026', 12)

  const admin = await db.user.upsert({
    where: { email: 'admin@upic.com' },
    update: {},
    create: {
      email: 'admin@upic.com',
      passwordHash: opsHash,
      role: 'ops',
      name: 'UPIC Admin',
      active: true,
    },
  })
  console.warn('✅ Ops user:', admin.email)

  // ── Test providers (Los Angeles area) ───────────────────────────────────────
  const providerHash = await bcrypt.hash('provider-2026', 12)

  const providers = [
    {
      practice_name: 'Beverly Hills Emergency Dental',
      dentist_first: 'Sarah',
      dentist_last: 'Chen',
      phone: '+13105550101',
      email: 'appointments@bhed.example.com',
      address_street: '9200 Sunset Blvd Suite 200',
      address_city: 'Beverly Hills',
      address_state: 'CA',
      address_zip: '90210',
      lat: 34.0922,
      lng: -118.3986,
      service_radius_miles: 5,
      emergency_services: '{tooth_pain,swelling_infection,extraction,root_canal}',
      availability_token: randomBytes(16).toString('hex'),
      available: true,
    },
    {
      practice_name: 'West Hollywood Urgent Dental',
      dentist_first: 'Marcus',
      dentist_last: 'Williams',
      phone: '+13235550202',
      email: 'info@whudc.example.com',
      address_street: '8430 Sunset Blvd',
      address_city: 'West Hollywood',
      address_state: 'CA',
      address_zip: '90069',
      lat: 34.0900,
      lng: -118.3617,
      service_radius_miles: 8,
      emergency_services: '{tooth_pain,bleeding,broken_tooth,extraction}',
      availability_token: randomBytes(16).toString('hex'),
      available: true,
    },
    {
      practice_name: 'Century City Dental Care',
      dentist_first: 'Priya',
      dentist_last: 'Patel',
      phone: '+13105550303',
      email: 'front@ccdcare.example.com',
      address_street: '2121 Avenue of the Stars',
      address_city: 'Century City',
      address_state: 'CA',
      address_zip: '90067',
      lat: 34.0560,
      lng: -118.4160,
      service_radius_miles: 10,
      emergency_services:
        '{tooth_pain,swelling_infection,broken_tooth,bleeding,extraction,root_canal,other_emergency}',
      availability_token: randomBytes(16).toString('hex'),
      available: false,
    },
  ]

  for (const p of providers) {
    const existing = await db.provider.findFirst({ where: { email: p.email } })

    let providerId: string

    if (!existing) {
      // INSERT with PostGIS geometry — ORM can't render ST_MakePoint
      await db.$executeRaw`
        INSERT INTO providers (
          id, practice_name, dentist_first, dentist_last,
          phone, email,
          address_street, address_city, address_state, address_zip,
          location,
          service_radius_miles, emergency_services,
          available, active,
          availability_token,
          created_at, updated_at
        ) VALUES (
          gen_random_uuid(),
          ${p.practice_name}, ${p.dentist_first}, ${p.dentist_last},
          ${p.phone}, ${p.email},
          ${p.address_street}, ${p.address_city}, ${p.address_state}, ${p.address_zip},
          ST_SetSRID(ST_MakePoint(${p.lng}, ${p.lat}), 4326),
          ${p.service_radius_miles}, ${p.emergency_services}::TEXT[],
          ${p.available}, true,
          ${p.availability_token},
          NOW(), NOW()
        )
      `
      const created = await db.provider.findFirst({ where: { email: p.email }, select: { id: true } })
      providerId = created!.id
      console.warn(`✅ Provider created: ${p.practice_name}`)
    } else {
      providerId = existing.id
      console.warn(`⏭️  Provider exists: ${p.practice_name}`)
    }

    // Ensure a user account exists for this provider
    await db.user.upsert({
      where: { email: p.email },
      update: {},
      create: {
        email: p.email,
        passwordHash: providerHash,
        role: 'provider',
        name: `${p.dentist_first} ${p.dentist_last}`,
        active: true,
        providerId,
      },
    })
  }

  // ── Summary ──────────────────────────────────────────────────────────────────
  const counts = await Promise.all([
    db.user.count({ where: { role: 'ops' } }),
    db.user.count({ where: { role: 'provider' } }),
    db.provider.count(),
  ])
  console.warn(`\n📊 Database totals: ${counts[0]} ops users, ${counts[1]} provider users, ${counts[2]} provider records`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
