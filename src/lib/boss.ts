import { PgBoss } from 'pg-boss'

const g = globalThis as unknown as { __pgboss?: PgBoss }

export function getBoss(): PgBoss {
  if (!g.__pgboss) {
    g.__pgboss = new PgBoss({
      connectionString: process.env.DATABASE_URL,
    })
  }
  return g.__pgboss
}

export async function startBoss(): Promise<PgBoss> {
  const boss = getBoss()
  await boss.start()
  return boss
}
