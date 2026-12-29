import { createReadStream, existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import type { Duplex } from 'node:stream'
import { openDesk } from './desk.ts'
import { welcome } from './guard.ts'
import { findHome, type Home } from './home.ts'
import { openLine, type Line } from './line.ts'
import type { Order } from './src/orders.ts'
import type { Whereabouts } from './src/roam.ts'

export const PORT = 47318
const HERE = '127.0.0.1'
const PART = /^(?!\.)[\w. -]+$/
const KINDS: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.m4a': 'audio/mp4',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}
const SAFE = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'cross-origin-resource-policy': 'same-origin', 'referrer-policy': 'strict-origin-when-cross-origin' }

export function locate(home: Pick<Home, 'built' | 'shared' | 'towns'>, path: string) {
  let parts: string[]
  try {
    parts = decodeURIComponent(path).split('/').slice(1)
  } catch {
    return null
  }
  if (parts.length === 1 && !parts[0]) return join(home.built, 'index.html')
  if (!parts.every((part) => PART.test(part))) return null
  if (parts[0] === 'shared') return join(home.shared, ...parts.slice(1))
  return join(parts.length === 1 || parts[0] === 'assets' ? home.built : home.towns, ...parts)
}

async function give(home: Home, request: IncomingMessage, reply: ServerResponse) {
  const { pathname } = new URL(request.url ?? '/', 'http://desk')
  const file = locate(home, pathname)
  const found = file ? await stat(file).catch(() => null) : null
  if (!file || !found?.isFile() || !['GET', 'HEAD'].includes(request.method ?? '')) return void reply.writeHead(404).end()
  const stamp = `"${found.size.toString(36)}-${Math.round(found.mtimeMs).toString(36)}"`
  reply.setHeader('etag', stamp)
  reply.setHeader('cache-control', pathname.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache')
  if (request.headers['if-none-match'] === stamp) return void reply.writeHead(304).end()
  reply.writeHead(200, { 'content-type': KINDS[extname(file)] ?? 'application/octet-stream', 'content-length': found.size })
  if (request.method === 'HEAD') return void reply.end()
  createReadStream(file).on('error', () => reply.destroy()).pipe(reply)
}

export async function serve(home = findHome(), wanted = PORT) {
  const lines = new Map<Line, Duplex>()
  const desk = openDesk(home, (news) => lines.forEach((_, line) => line.send('desk:walls', news)))
  const server = createServer((request, reply) => {
    for (const [name, value] of Object.entries(SAFE)) reply.setHeader(name, value)
    if (!welcome(request.headers, port())) return void reply.writeHead(403).end()
    if (request.url?.startsWith('/desk/')) {
      request.url = request.url.slice('/desk'.length)
      void desk.answer(request, reply)
    } else give(home, request, reply).catch(() => reply.destroy())
  })
  const port = () => (server.address() as AddressInfo).port
  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/desk/line' || !request.headers.origin || !welcome(request.headers, port())) return void socket.destroy()
    socket.unshift(head)
    const line = openLine(request, socket, async (name, data, page) => {
      if (name === 'desk:order') page.send('desk:answer', await desk.order(data as Order))
      if (name === 'desk:near') desk.near(data as Whereabouts, page)
    })
    if (!line) return
    lines.set(line, socket)
    socket.on('close', () => lines.delete(line))
  })
  const listen = (at: number) =>
    new Promise<void>((done, fail) => {
      server.once('error', fail)
      server.listen(at, HERE, () => {
        server.off('error', fail)
        done()
      })
    })
  await listen(wanted).catch(() => listen(0))
  let closing: Promise<void> | null = null
  return {
    url: `http://${HERE}:${port()}/`,
    close() {
      closing ??= desk.close().then(() => {
        for (const socket of lines.values()) socket.destroy()
        server.closeAllConnections()
        server.close()
      })
      return closing
    },
  }
}

if (import.meta.main) {
  const home = findHome()
  if (!existsSync(join(home.built, 'index.html'))) throw new Error(`no built game in ${home.built}`)
  const game = await serve(home, process.argv[2] ? Number(process.argv[2]) : undefined)
  console.log(game.url)
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => void game.close())
}
