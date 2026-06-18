import { createServer } from 'http'
import { parse } from 'url'
import next from 'next'
import { getSocketServer } from './src/lib/socket'

const dev = process.env.NODE_ENV !== 'production'
const hostname = process.env.HOSTNAME ?? 'localhost'
const port = parseInt(process.env.PORT ?? '3010', 10)

const app = next({ dev, hostname, port })
const handle = app.getRequestHandler()

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const parsedUrl = parse(req.url!, true)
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
