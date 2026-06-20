import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

// ── Actor resolution ──────────────────────────────────────────────────────────
// changedBy format: "provider:{uuid}" | "patient:{uuid}" | "ops:{uuid}" |
//                   "doctor:{uuid}" | "system" | legacy plain strings

interface RawHistory {
  id: string
  fromStatus: string | null
  toStatus: string
  changedBy: string
  note: string | null
  createdAt: Date
}

async function resolveActors(rows: RawHistory[]) {
  const providerIds: string[] = []
  const userIds: string[]     = []
  const doctorIds: string[]   = []

  for (const h of rows) {
    const [type, id] = h.changedBy.split(':')
    if (!id) continue
    if (type === 'provider') providerIds.push(id)
    else if (type === 'patient' || type === 'ops') userIds.push(id)
    else if (type === 'doctor') doctorIds.push(id)
  }

  const [providers, users, doctors] = await Promise.all([
    providerIds.length
      ? db.provider.findMany({ where: { id: { in: providerIds } }, select: { id: true, practiceName: true } })
      : [],
    userIds.length
      ? db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
      : [],
    doctorIds.length
      ? db.doctor.findMany({ where: { id: { in: doctorIds } }, select: { id: true, firstName: true, lastName: true } })
      : [],
  ])

  const providerMap = Object.fromEntries(providers.map(p => [p.id, p.practiceName]))
  const userMap     = Object.fromEntries(users.map(u => [u.id, u.name ?? 'Unknown']))
  const doctorMap   = Object.fromEntries(doctors.map(d => [d.id, `Dr. ${d.firstName} ${d.lastName}`]))

  return rows.map(h => {
    const [type, uuid] = h.changedBy.split(':')
    let actorLabel = h.changedBy
    let actorType  = type

    if (uuid) {
      if (type === 'provider')  actorLabel = providerMap[uuid] ?? 'Provider'
      else if (type === 'patient') actorLabel = userMap[uuid] ?? 'Patient'
      else if (type === 'ops')     actorLabel = userMap[uuid] ?? 'Ops'
      else if (type === 'doctor')  actorLabel = doctorMap[uuid] ?? 'Doctor'
    } else {
      actorLabel = type === 'system' ? 'System' : type === 'ops' ? 'Ops' : h.changedBy
      actorType  = type
    }

    return {
      id: h.id,
      from_status: h.fromStatus,
      to_status: h.toStatus,
      changed_by: actorLabel,
      actor_type: actorType,
      note: h.note,
      created_at: h.createdAt.toISOString(),
    }
  })
}

// GET /api/cases/:id — ops auth required
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const c = await db.case.findUnique({
    where: { id },
    select: {
      id: true,
      caseNumber: true,
      status: true,
      urgency: true,
      riskLevel: true,
      issueCategories: true,
      issueOtherText: true,
      patientFirst: true,
      patientLast: true,
      patientPhone: true,
      patientEmail: true,
      patientZip: true,
      patientAddressStreet: true,
      patientAddressCity: true,
      patientAddressState: true,
      patientDob: true,
      patientSex: true,
      insuranceText: true,
      photoUrl: true,
      opsNotes: true,
      createdAt: true,
      updatedAt: true,
      handedOffAt: true,
      appointmentAt: true,
      closedAt: true,
      acceptedProvider: {
        select: {
          id: true,
          practiceName: true,
          phone: true,
          email: true,
          addressCity: true,
          addressState: true,
          doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
        },
      },
      statusHistory: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          fromStatus: true,
          toStatus: true,
          changedBy: true,
          note: true,
          createdAt: true,
        },
      },
      matches: {
        orderBy: { rank: 'asc' },
        take: 10,
        select: {
          id: true,
          rank: true,
          score: true,
          distanceMiles: true,
          matchedServices: true,
          provider: {
            select: {
              id: true,
              practiceName: true,
              addressCity: true,
              addressState: true,
              available: true,
              doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
            },
          },
        },
      },
      outreachLogs: {
        orderBy: { sentAt: 'desc' },
        select: {
          id: true,
          channel: true,
          status: true,
          sentAt: true,
          respondedAt: true,
          doctor: { select: { firstName: true, lastName: true } },
          provider: {
            select: {
              id: true,
              practiceName: true,
              doctors: { where: { active: true }, select: { firstName: true, lastName: true }, orderBy: { createdAt: 'asc' }, take: 1 },
            },
          },
        },
      },
      notes: {
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          authorId: true,
          body: true,
          followUp: true,
          createdAt: true,
          author: { select: { name: true } },
        },
      },
      followUpResponses: {
        orderBy: { receivedAt: 'desc' },
        select: { id: true, channel: true, receivedCare: true, receivedAt: true },
      },
      patient: {
        select: {
          id: true,
          name: true,
          dob: true,
          sex: true,
          phone: true,
          addressStreet: true,
          addressCity: true,
          addressState: true,
          addressZip: true,
        },
      },
    },
  })

  if (!c) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  return NextResponse.json({
    id: c.id,
    case_number: c.caseNumber,
    status: c.status,
    urgency: c.urgency,
    risk_level: c.riskLevel,
    issue_categories: c.issueCategories,
    issue_other_text: c.issueOtherText,
    patient_first: c.patientFirst,
    patient_last: c.patientLast,
    patient_phone: c.patientPhone,
    patient_email: c.patientEmail,
    patient_zip: c.patientZip,
    patient_address_street: c.patientAddressStreet,
    patient_address_city: c.patientAddressCity,
    patient_address_state: c.patientAddressState,
    patient_dob: c.patientDob ? c.patientDob.toISOString().slice(0, 10) : null,
    patient_sex: c.patientSex,
    patient_user: c.patient ? {
      id: c.patient.id,
      name: c.patient.name,
      dob: c.patient.dob ? c.patient.dob.toISOString().slice(0, 10) : null,
      sex: c.patient.sex,
      phone: c.patient.phone,
      address_street: c.patient.addressStreet,
      address_city: c.patient.addressCity,
      address_state: c.patient.addressState,
      address_zip: c.patient.addressZip,
    } : null,
    insurance_text: c.insuranceText,
    photo_url: c.photoUrl,
    ops_notes: c.opsNotes,
    created_at: c.createdAt.toISOString(),
    updated_at: c.updatedAt.toISOString(),
    handed_off_at: c.handedOffAt?.toISOString() ?? null,
    appointment_at: c.appointmentAt?.toISOString() ?? null,
    closed_at: c.closedAt?.toISOString() ?? null,
    accepted_provider: c.acceptedProvider
      ? (() => {
          const assignedDoc = c.outreachLogs.find(l => l.status === 'accepted')?.doctor
            ?? c.acceptedProvider!.doctors[0]
          return {
            id: c.acceptedProvider!.id,
            practice_name: c.acceptedProvider!.practiceName,
            dentist_first: assignedDoc?.firstName ?? '',
            dentist_last: assignedDoc?.lastName ?? '',
            phone: c.acceptedProvider!.phone,
            email: c.acceptedProvider!.email,
            address_city: c.acceptedProvider!.addressCity,
            address_state: c.acceptedProvider!.addressState,
          }
        })()
      : null,
    status_history: await resolveActors(c.statusHistory),
    matches: c.matches.map((m) => {
      const doc = m.provider.doctors[0]
      return {
        id: m.id,
        rank: m.rank,
        score: Number(m.score),
        distance_miles: Number(m.distanceMiles),
        matched_services: m.matchedServices,
        provider: {
          id: m.provider.id,
          practice_name: m.provider.practiceName,
          dentist_first: doc?.firstName ?? '',
          dentist_last: doc?.lastName ?? '',
          address_city: m.provider.addressCity,
          address_state: m.provider.addressState,
          available: m.provider.available,
        },
      }
    }),
    outreach_logs: c.outreachLogs.map((l) => {
      const doc = l.doctor ?? l.provider.doctors[0]
      return {
        id: l.id,
        channel: l.channel,
        status: l.status,
        sent_at: l.sentAt.toISOString(),
        responded_at: l.respondedAt?.toISOString() ?? null,
        provider: {
          id: l.provider.id,
          practice_name: l.provider.practiceName,
          dentist_first: doc?.firstName ?? '',
          dentist_last: doc?.lastName ?? '',
        },
      }
    }),
    notes: c.notes.map((n) => ({
      id: n.id,
      author_id: n.authorId,
      author: n.author.name,
      body: n.body,
      follow_up: n.followUp,
      created_at: n.createdAt.toISOString(),
    })),
    follow_up_responses: c.followUpResponses.map((r) => ({
      id: r.id,
      channel: r.channel,
      received_care: r.receivedCare,
      received_at: r.receivedAt.toISOString(),
    })),
  })
}
