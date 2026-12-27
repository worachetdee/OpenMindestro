// Only the static client is public. There is no API or server-side workspace.
import { createServer } from 'node:http'
import { readdirSync, readFileSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = new URL('./apps/web/', import.meta.url)
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }
const assets = new Map(readdirSync(root).filter(name => Object.hasOwn(types, extname(name)))
  .map(name => ['/' + name, new URL(name, root)]))
assets.set('/', assets.get('/index.html'))

export function createApp() {
  return createServer((req, res) => {
    const file = assets.get(req.url.split('?')[0])
    const local = req.headers.host === '127.0.0.1:' + req.socket.localPort
    if (!local || !file || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(local ? 404 : 403).end()
      return
    }
    res.setHeader('Content-Security-Policy', [
      "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self'",
      "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
    ].join('; '))
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    try {
      res.setHeader('Content-Type', types[extname(file.pathname)] + '; charset=utf-8')
      res.end(readFileSync(file))
    } catch {
      res.writeHead(404).end()
    }
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4317)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT')
  const app = createApp()
  app.on('error', error => {
    console.error(error.code === 'EADDRINUSE'
      ? `Port ${port} is busy. Open your existing instance or stop it first. A different port has separate notes.`
      : error.message)
    process.exitCode = 1
  })
  app.listen(port, '127.0.0.1', () => console.log(`OpenMindestro   http://127.0.0.1:${port}`))
}
