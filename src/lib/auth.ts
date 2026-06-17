import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import bcrypt from 'bcryptjs'
import { db } from '@/lib/db'
import { z } from 'zod'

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

        const { email, password } = parsed.data

        const user = await db.opsUser.findUnique({
          where: { email },
          select: { id: true, email: true, name: true, passwordHash: true, active: true },
        })

        if (!user || !user.active) return null

        const valid = await bcrypt.compare(password, user.passwordHash)
        if (!valid) return null

        return { id: user.id, email: user.email, name: user.name, role: 'ops' } as never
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
        if (!parsed.success) return null

        const { email, password } = parsed.data

        const provider = await db.provider.findFirst({
          where: { email, active: true },
          select: { id: true, email: true, practiceName: true, dentistFirst: true, dentistLast: true, passwordHash: true },
        })

        if (!provider || !provider.passwordHash) return null

        const valid = await bcrypt.compare(password, provider.passwordHash)
        if (!valid) return null

        return {
          id: provider.id,
          email: provider.email,
          name: `${provider.dentistFirst} ${provider.dentistLast}`,
          role: 'provider',
          providerId: provider.id,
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
    signIn: '/login',
  },
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        token.role = (user as any).role ?? 'ops'
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((user as any).providerId) token.providerId = (user as any).providerId
      }
      return token
    },
    session({ session, token }) {
      if (token.id) session.user.id = token.id as string
      session.user.role = (token.role ?? 'ops') as 'ops' | 'provider'
      if (token.providerId) session.user.providerId = token.providerId as string
      return session
    },
  },
})
