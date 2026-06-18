import type { Server as HTTPServer } from 'http'
import { Server } from 'socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import { getToken } from 'next-auth/jwt'
import type { SocketEvents } from '@/types'

// Store on globalThis so the singleton is shared between server.ts (native require)
// and Next.js API routes (webpack bundle) — same pattern as db.ts / Prisma.
const g = globalThis as unknown as { __socketIO?: Server }

export function getSocketServer(httpServer?: HTTPServer): Server | null {
  if (!g.__socketIO) {
    const { createClient } = require('ioredis') as { createClient: (url: string) => { duplicate(): unknown } }
    const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379'
    const pubClient = createClient(REDIS_URL)
    const subClient = pubClient.duplicate()

    if (!httpServer) {
      // Worker process: headless relay — binds no HTTP port, emits via Redis pub/sub
      const headless = new Server()
      headless.adapter(createAdapter(pubClient, subClient))
      g.__socketIO = headless
      return headless
    }

    const io = new Server(httpServer, {
      cors: {
        origin: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
        credentials: true,
      },
      path: '/api/socket',
    })

    io.adapter(createAdapter(pubClient, subClient))

    // Only ops-role sessions may connect and join the ops room
    io.use(async (socket, next) => {
      try {
        const cookieHeader = socket.handshake.headers.cookie ?? ''
        const isSecure = process.env.NODE_ENV === 'production'
        const cookieName = isSecure
          ? '__Secure-authjs.session-token'
          : 'authjs.session-token'

        const token = await getToken({
          req: { headers: { cookie: cookieHeader } },
          secret: (process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET)!,
          cookieName,
          salt: cookieName,
        })

        if (!token || (token as { role?: string }).role !== 'ops') {
          return next(new Error('Unauthorized'))
        }

        next()
      } catch {
        next(new Error('Unauthorized'))
      }
    })

    io.on('connection', (socket) => {
      socket.join('ops')
    })

    g.__socketIO = io
  }

  return g.__socketIO ?? null
}
