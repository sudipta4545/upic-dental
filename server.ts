import { createServer, type IncomingMessage, type ServerResponse } from 'http'
import { parse } from 'url'
import next from 'next'
import { getSocketServer } from './src/lib/socket'
import { decode } from 'next-auth/jwt'

// eslint-disable-next-line @typescript-eslint/no-require-imports
const express = require('express') as () => {
  use(path: string, handler: unknown): void
  (req: IncomingMessage, res: ServerResponse): void
}

const dev = process.env.NODE_ENV !== 'production'
const hostname = process.env.HOSTNAME ?? 'localhost'
const port = parseInt(process.env.PORT ?? '3010', 10)

const app = next({ dev, hostname, port })
const handle = app.getRequestHandler()

// ── Bull-board setup ──────────────────────────────────────────────────────────
// Uses @bull-board/express (already a direct dep) + Express (transitive dep).
// Dynamic require bypasses missing @types/express — getRouter() returns any.

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ExpressAdapter } = require('@bull-board/express') as {
  ExpressAdapter: new () => {
    setBasePath(p: string): void
    getRouter(): (req: IncomingMessage, res: ServerResponse, next: () => void) => void
  }
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { BullMQAdapter } = require('@bull-board/api/bullMQAdapter') as {
  BullMQAdapter: new (q: unknown) => unknown
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createBullBoard } = require('@bull-board/api') as {
  createBullBoard: (opts: { queues: unknown[]; serverAdapter: unknown }) => void
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const {
  matchingQueue,
  outreachQueue,
  notificationQueue,
  followupQueue,
  expiryQueue,
} = require('./src/lib/queue') as typeof import('./src/lib/queue')

const boardAdapter = new ExpressAdapter()
boardAdapter.setBasePath('/admin/queues')

createBullBoard({
  queues: [
    new BullMQAdapter(matchingQueue),
    new BullMQAdapter(outreachQueue),
    new BullMQAdapter(notificationQueue),
    new BullMQAdapter(followupQueue),
    new BullMQAdapter(expiryQueue),
  ],
  serverAdapter: boardAdapter,
})

const expressApp = express()
expressApp.use('/admin/queues', boardAdapter.getRouter())

// ── Ops-session guard for /admin/queues ───────────────────────────────────────
// Decodes the NextAuth JWT directly from the cookie — no internal HTTP call.

async function isOpsSession(cookieHeader: string | undefined): Promise<boolean> {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET
  if (!cookieHeader || !secret) return false

  const cookieMap: Record<string, string> = {}
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=')
    if (eqIdx === -1) continue
    cookieMap[part.slice(0, eqIdx).trim()] = decodeURIComponent(part.slice(eqIdx + 1).trim())
  }

  const isSecure = process.env.NODE_ENV === 'production'
  const cookieName = isSecure ? '__Secure-authjs.session-token' : 'authjs.session-token'
  const token = cookieMap[cookieName]
  if (!token) return false

  try {
    const payload = await decode({ token, secret, salt: cookieName })
    return (payload as { role?: string } | null)?.role === 'ops'
  } catch {
    return false
  }
}

// ── HTTP server ───────────────────────────────────────────────────────────────

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const parsedUrl = parse(req.url!, true)

    if (parsedUrl.pathname?.startsWith('/admin/queues')) {
      isOpsSession(req.headers.cookie)
        .then((authed) => {
          if (!authed) {
            res.writeHead(302, { Location: '/admin/login' })
            res.end()
            return
          }
          expressApp(req, res)
        })
        .catch(() => {
          res.writeHead(302, { Location: '/admin/login' })
          res.end()
        })
      return
    }

    handle(req, res, parsedUrl)
  })

  // Attach Socket.io to the shared HTTP server so workers can emit events
  // through the Redis adapter without needing a direct server reference.
  getSocketServer(httpServer)

  httpServer.listen(port, () => {
    console.warn(`> Ready on http://${hostname}:${port} [${dev ? 'dev' : 'prod'}]`)
  })

  // In development, start workers in-process so `npm run dev` is the only
  // terminal needed. In production, workers run as a dedicated process via
  // `npm run workers:prod` to allow independent scaling.
  if (dev) {
    import('./src/workers/index').catch((err: Error) => {
      console.error('[server] worker startup failed:', err.message)
    })
  }
})
