import { NextResponse } from 'next/server'
import { createHmac, randomInt } from 'crypto'

const SECRET = process.env.CAPTCHA_SECRET ?? 'dev-captcha-secret'
const TTL_MS = 10 * 60 * 1000 // 10 minutes

export function signChallenge(a: number, b: number, ts: number): string {
  const payload = `${a}.${b}.${ts}`
  const sig = createHmac('sha256', SECRET).update(payload).digest('hex').slice(0, 16)
  return `${payload}.${sig}`
}

export function verifyChallenge(token: string, answer: string): boolean {
  const parts = token.split('.')
  if (parts.length !== 4) return false
  const [aStr, bStr, tsStr, sig] = parts
  const a = parseInt(aStr), b = parseInt(bStr), ts = parseInt(tsStr)
  if (isNaN(a) || isNaN(b) || isNaN(ts)) return false
  if (Date.now() - ts > TTL_MS) return false
  const expected = createHmac('sha256', SECRET)
    .update(`${a}.${b}.${ts}`)
    .digest('hex')
    .slice(0, 16)
  if (sig !== expected) return false
  return parseInt(answer.trim()) === a + b
}

export async function GET() {
  const a = randomInt(1, 10)
  const b = randomInt(1, 10)
  const ts = Date.now()
  return NextResponse.json({ token: signChallenge(a, b, ts), question: `${a} + ${b}` })
}
