import type { Server as HTTPServer } from 'http'
import { Server } from 'socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import { getToken } from 'next-auth/jwt'
import type { SocketEvents } from '@/types'

let io: Server | null = null

export function getSocketServer(httpServer?: HTTPServer): Server | null {
  if (!io) {
    if (!httpServer) {
      // Called from worker process — no HTTP server available, emit is a no-op
      return null
    }

    io = new Server(httpServer, {
      cors: {
        origin: process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000',
        credentials: true,
      },
      path: '/api/socket',
    })

    // Redis adapter enables emitting from worker processes via pub/sub
    const { createClient } = require('ioredis')
    const pubClient = createClient(process.env.REDIS_URL ?? 'redis://localhost:6379')
    const subClient = pubClient.duplicate()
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
          secret: process.env.AUTH_SECRET!,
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
  }

  return io!
}

// Emit from the Next.js API routes (same process as the HTTP server)
export function emitToOps<K extends keyof SocketEvents>(
  event: K,
  data: SocketEvents[K]
): void {
  if (!io) return
  io.to('ops').emit(event, data)
}
