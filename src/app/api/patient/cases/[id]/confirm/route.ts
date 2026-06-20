import { NextRequest, NextResponse } from 'next/server'

// Appointment confirmation is performed by the doctor, not the patient.
export async function POST(_req: NextRequest) {
  return NextResponse.json({ error: 'appointment_confirmation_requires_doctor' }, { status: 403 })
}
