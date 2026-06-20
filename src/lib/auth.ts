import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { z } from 'zod'
import { randomUUID } from 'crypto'

const credSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    // ── Ops staff login ──────────────────────────────────────────────────────
    Credentials({
      id: 'ops',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const parsed = credSchema.safeParse(credentials)
        if (!parsed.success) return null

        const user = await db.user.findUnique({
          where: { email: parsed.data.email },
          select: { id: true, email: true, name: true, passwordHash: true, role: true, active: true },
        })

        if (!user || !user.active || user.role !== 'ops') return null

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash)
        if (!valid) return null

        return { id: user.id, email: user.email, name: user.name, role: 'ops' } as never
      },
    }),

    // ── Patient login ────────────────────────────────────────────────────────
    Credentials({
      id: 'patient',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const parsed = credSchema.safeParse(credentials)
        if (!parsed.success) return null

        const user = await db.user.findUnique({
          where: { email: parsed.data.email.toLowerCase() },
          select: { id: true, email: true, name: true, passwordHash: true, role: true, active: true },
        })

        if (!user || !user.active || user.role !== 'patient') return null

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash)
        if (!valid) return null

        return { id: user.id, email: user.email, name: user.name, role: 'patient' } as never
      },
    }),

    // ── Doctor login ─────────────────────────────────────────────────────────
    Credentials({
      id: 'doctor',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const parsed = credSchema.safeParse(credentials)
        if (!parsed.success) return null

        const user = await db.user.findUnique({
          where: { email: parsed.data.email },
          select: { id: true, email: true, name: true, passwordHash: true, role: true, active: true, doctorId: true },
        })

        if (!user || !user.active || user.role !== 'doctor' || !user.doctorId) return null

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash)
        if (!valid) return null

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: 'doctor',
          doctorId: user.doctorId,
        } as never
      },
    }),

    // ── Provider login ───────────────────────────────────────────────────────
    Credentials({
      id: 'provider',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const parsed = credSchema.safeParse(credentials)
        if (!parsed.success) {
          console.error('[provider auth] zod parse failed', parsed.error.issues)
          return null
        }

        const user = await db.user.findUnique({
          where: { email: parsed.data.email },
          select: { id: true, email: true, name: true, passwordHash: true, role: true, active: true, providerId: true },
        })

        if (!user) { console.error('[provider auth] user not found:', parsed.data.email); return null }
        if (!user.active) { console.error('[provider auth] user inactive'); return null }
        if (user.role !== 'provider') { console.error('[provider auth] wrong role:', user.role); return null }
        if (!user.providerId) { console.error('[provider auth] no providerId'); return null }

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash)
        if (!valid) { console.error('[provider auth] password mismatch'); return null }

        let providerRole = 'owner'
        try {
          const pu = await (db as any).providerUser?.findUnique({
            where: { userId_providerId: { userId: user.id, providerId: user.providerId! } },
            select: { role: true },
          })
          if (pu?.role) providerRole = pu.role
        } catch { /* table may not exist in dev */ }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: 'provider',
          providerId: user.providerId,
          providerRole,
        } as never
      },
    }),
  ],
  session: {
    strategy: 'jwt',
    maxAge: 8 * 60 * 60,
  },
  cookies: {
    sessionToken: {
      options: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
      },
    },
  },
  pages: {
    signIn: '/admin/login',
  },
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id
        token.sessionId = randomUUID()
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        token.role = (user as any).role ?? 'ops'
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((user as any).providerId) token.providerId = (user as any).providerId
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((user as any).providerRole) token.providerRole = (user as any).providerRole
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((user as any).doctorId) token.doctorId = (user as any).doctorId
      }
      return token
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id as string
      if (token.sessionId) session.user.sessionId = token.sessionId as string
      session.user.role = (token.role ?? 'ops') as 'ops' | 'provider' | 'patient' | 'doctor'
      if (token.providerId) session.user.providerId = token.providerId as string
      if (token.providerRole) session.user.providerRole = token.providerRole as string
      if (token.doctorId) session.user.doctorId = token.doctorId as string
      return session
    },
  },
})
