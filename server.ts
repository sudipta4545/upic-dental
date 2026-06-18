import { createServer } from 'http'
import { parse } from 'url'
import next from 'next'
import { getSocketServer } from './src/lib/socket'
import { startBoss } from './src/lib/boss'

const dev = process.env.NODE_ENV !== 'production'
const hostname = process.env.HOSTNAME ?? 'localhost'
const port = parseInt(process.env.PORT ?? '3010', 10)

const app = next({ dev, hostname, port })
const handle = app.getRequestHandler()

app.prepare().then(async () => {
  // Initialize pg-boss (creates pgboss schema on first run, starts scheduler)
  await startBoss()

  const httpServer = createServer((req, res) => {
    handle(req, res, parse(req.url!, true))
  })

  getSocketServer(httpServer)

  httpServer.listen(port, () => {
    console.warn(`> Ready on http://${hostname}:${port} [${dev ? 'dev' : 'prod'}]`)
  })

  // Workers always run in-process — shares pg-boss and socket singleton with
  // the web server, so no Redis or IPC is needed for real-time events.
  import('./src/workers/index').catch((err: Error) => {
    console.error('[server] worker startup failed:', err.message)
  })
})
