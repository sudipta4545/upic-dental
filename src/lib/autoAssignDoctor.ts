import { db } from '@/lib/db'

/**
 * If the provider has exactly one active doctor, assign them to the outreach log.
 * Called after a provider accepts a case (dashboard, token, or admin assign).
 */
export async function autoAssignDoctorIfSingle(logId: string, providerId: string): Promise<void> {
  const doctors = await db.doctor.findMany({
    where: { providerId, active: true },
    select: { id: true },
  })
  if (doctors.length === 1) {
    await db.outreachLog.update({ where: { id: logId }, data: { doctorId: doctors[0].id } })
  }
}
