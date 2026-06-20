import type { DefaultSession } from 'next-auth'

declare module 'next-auth' {
  interface Session {
    user: {
      id: string
      role: 'ops' | 'provider' | 'patient' | 'doctor'
      sessionId?: string
      providerId?: string
      providerRole?: string
      doctorId?: string
    } & DefaultSession['user']
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id?: string
    role?: 'ops' | 'provider' | 'patient' | 'doctor'
    sessionId?: string
    providerId?: string
    providerRole?: string
    doctorId?: string
  }
}
