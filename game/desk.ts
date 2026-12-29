import { createHash } from 'node:crypto'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { Plugin } from 'vite'
import { closest, photoLines, tileOf, ZOOM } from './coverage.ts'
import { endGroup } from './ending.ts'
import { arriving, Painter } from './painter.ts'
import { tradeOf } from './src/goods.ts'
import { merge, numbered, readAddresses, readPlaces } from './src/search.ts'
import type { Answer, Order } from './src/orders.ts'
import { nameTown, readRequest, type Build, type Place } from './src/places.ts'
import type { Whereabouts } from './src/roam.ts'

const ROOT = join(import.meta.dirname, '..')
const TOWNS = join(ROOT, 'towns')
const PYTHON = join(ROOT, '.venv', 'bin', 'python')
const PHOTO_TILES = 'https://tiles.mapillary.com/maps/vtp/mly1_public/2'
const PLACES = 'https://photon.komoot.io/api/'
const ADDRESSES = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress'
const COUNTRY = '-125,24.4,-66.8,49.5'
const WAIT = 6000
const LONGEST = 2000
const LISTED = 'photos.json'
const KEPT = new Set([LISTED, 'seen', 'elevation.tif', 'height.npy'])
const FARTHEST = 200
const NEARBY = 150
const run = promisify(execFile)

let job: { build: Build; child: ChildProcess; over: Promise<void> } | null = null
let last: Build | null = null
let ending = Promise.resolve()
let wanted = 0
let painter: Painter | null = null

function send(reply: ServerResponse, code: number, body: unknown) {
  reply.statusCode = code
  reply.setHeader('content-type', 'application/json')
  reply.end(JSON.stringify(body))
}

function listPlaces(): Place[] {
  return readdirSync(TOWNS)
    .filter((id) => existsSync(join(TOWNS, id, 'place.json')))
    .map((id) => ({ id, ...JSON.parse(readFileSync(join(TOWNS, id, 'place.json'), 'utf8')) }))
}

function readToken() {
  const line = readFileSync(join(ROOT, '.env'), 'utf8').split('\n').find((row) => row.split('=')[0].trim() === 'MAPILLARY_TOKEN')
  return line?.slice(line.indexOf('=') + 1).trim().replace(/^['"]|['"]$/g, '') ?? ''
}

function halt() {
  if (!job) return ending
  if (job.child.pid) void endGroup(job.child.pid)
  ending = job.over
  job = null
  last = null
  return ending
}

function stop() {
  wanted++
  if (job?.build.stage === 'building') void halt()
}

async function drop(asked: unknown) {
  const place = readRequest(asked)
  if (!place) return null
  if (job?.build.stage === 'building') return job.build
  const built = listPlaces().find(({ id }) => id === nameTown(place))
  if (built) return { ...built, done: {}, stage: 'ready' as const, started: Date.now() }
  const mine = ++wanted
  await Promise.all([halt(), painter?.stop()])
  return mine === wanted ? begin(place) : null
}

function begin(place: Omit<Place, 'id'>) {
  const id = nameTown(place)
  const build: Build = { id, ...place, done: {}, stage: 'building', started: Date.now() }
  const child = spawn(PYTHON, [join(ROOT, 'builder', 'make.py'), id, String(place.lon), String(place.lat)], { cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  const { promise: over, resolve: finish } = Promise.withResolvers<void>()
  const mine = { build, child, over }
  job = mine
  last = build
  let heard = ''
  let problem = ''
  child.stderr.on('data', (piece) => (problem = (problem + piece).slice(-LONGEST)))
  child.stdout.on('data', (piece) => {
    const lines = (heard + piece).split('\n')
    heard = lines.pop()!
    for (const line of lines) {
      const step = line.trim().replace(/^\d+s /, '')
      if (step !== 'ready to play') build.done[step] = (Date.now() - build.started) / 1000
      else {
        writeFileSync(join(TOWNS, id, 'place.json'), JSON.stringify(place))
        build.stage = 'ready'
      }
    }
  })
  child.on('error', (error) => (problem = error.message))
  child.on('close', async () => {
    if (child.pid) await endGroup(child.pid)
    if (build.stage === 'building') {
      build.stage = 'failed'
      rmSync(join(TOWNS, id), { recursive: true, force: true })
    }
    if (problem) console.error(problem)
    const raw = join(ROOT, 'raw', id)
    if (build.stage === 'failed') rmSync(raw, { recursive: true, force: true })
    else for (const name of readdirSync(raw)) if (!KEPT.has(name)) rmSync(join(raw, name), { recursive: true, force: true })
    if (job === mine) job = null
    finish()
  })
  return build
}

async function findTile(place: string) {
  return fetch(`${PHOTO_TILES}/${place}?access_token=${readToken()}`)
}

async function look(base: string, asked: Record<string, string>) {
  const reply = await fetch(`${base}?${new URLSearchParams(asked)}`, { signal: AbortSignal.timeout(WAIT) })
  if (!reply.ok) throw new Error('search unavailable')
  return reply.json()
}

async function search(text: string) {
  const [places, addresses] = await Promise.allSettled([
    look(PLACES, { q: text, limit: '12', lang: 'en', bbox: COUNTRY }).then(({ features }) => readPlaces(features)),
    numbered(text) ? look(ADDRESSES, { address: text, benchmark: 'Public_AR_Current', format: 'json' }).then(({ result }) => readAddresses(result.addressMatches)) : [],
  ])
  if (places.status === 'rejected' && addresses.status === 'rejected') throw places.reason
  return merge(...[addresses, places].map((one) => (one.status === 'fulfilled' ? one.value : [])))
}

async function findCovered(asked: URLSearchParams, signal: AbortSignal) {
  const stores: { lon: number; lat: number; kind: string; what: string; name: string }[] | null = await findStores(asked, signal)
  if (!stores) return null
  const file = join(ROOT, 'raw', 'stores', `covered_${createHash('sha1').update(JSON.stringify(stores)).digest('hex').slice(0, 16)}.json`)
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  const tiles = new Map<string, { key: string; at: [number, number]; meters: number }[]>()
  for (const store of stores) {
    const trade = tradeOf(store.kind, store.what, store.name)
    if (!trade || trade === 'gas') continue
    const { x, y, at, meters } = tileOf(store)
    const place = `${ZOOM}/${x}/${y}`
    tiles.set(place, [...(tiles.get(place) ?? []), { key: `${store.lon},${store.lat}`, at, meters }])
  }
  const [covered, waiting]: [string[], string[]] = [[], [...tiles.keys()]]
  await Promise.all(Array.from({ length: 12 }, async () => {
    for (let place = waiting.pop(); place; place = waiting.pop()) {
      const found = await findTile(place)
      if (!found.ok && found.status !== 404) throw new Error('photos unavailable')
      const lines = found.ok ? photoLines(new Uint8Array(await found.arrayBuffer())) : []
      for (const { key, at, meters } of tiles.get(place)!) if (closest(at, lines) * meters < NEARBY) covered.push(key)
    }
  }))
  writeFileSync(file, JSON.stringify(covered))
  return covered
}

async function findStores(asked: URLSearchParams, signal: AbortSignal) {
  const [lon, lat, miles] = ['lon', 'lat', 'miles'].map((key) => Number(asked.get(key)))
  const spot = readRequest({ label: 'stores', lon, lat })
  if (!spot || !(miles > 0 && miles <= FARTHEST)) return null
  const near = asked.has('all')
  const { stdout } = await run(PYTHON, [join(ROOT, 'builder', 'stores.py'), String(spot.lon), String(spot.lat), ...(near ? ['1', 'all'] : [String(Math.ceil(miles / 20) * 20)])], { cwd: ROOT, maxBuffer: 2 ** 26, signal })
  const found: { kind: string; what: string; name: string; lon: number; lat: number }[] = JSON.parse(stdout)
  return near ? found.filter(({ kind, what, name }) => tradeOf(kind, what, name)) : found
}

async function answer(request: IncomingMessage, reply: ServerResponse) {
  const { pathname: path, searchParams } = new URL(request.url ?? '', 'http://desk')
  const tile = path.match(/^\/photos\/(\d{1,2})\/(\d+)\/(\d+)$/)
  if (tile) {
    const found = await findTile(tile.slice(1).join('/'))
    reply.statusCode = found.ok ? 200 : 204
    if (found.ok) {
      reply.setHeader('content-type', 'application/x-protobuf')
      reply.setHeader('cache-control', 'max-age=86400')
    }
    return reply.end(found.ok ? Buffer.from(await found.arrayBuffer()) : undefined)
  }
  const hung = path.match(/^\/walls\/([a-z0-9-]+)\/([a-z0-9-]+\.(json|webp))$/)
  if (hung) {
    const found = await readFile(join(TOWNS, hung[1], 'walls', hung[2])).catch(() => null)
    if (!found) return send(reply, 404, null)
    reply.setHeader('content-type', hung[3] === 'json' ? 'application/json' : 'image/webp')
    reply.setHeader('cache-control', searchParams.has('v') ? 'max-age=31536000, immutable' : 'no-store')
    return reply.end(found)
  }
  if (path === '/stores' || path === '/covered') {
    const gone = new AbortController()
    reply.on('close', () => gone.abort())
    const stores = await (path === '/stores' ? findStores : findCovered)(searchParams, gone.signal)
    return send(reply, stores ? 200 : 400, stores)
  }
  if (path === '/search') {
    const text = searchParams.get('q')?.trim().slice(0, 120) ?? ''
    return send(reply, text.length > 2 ? 200 : 400, text.length > 2 ? await search(text) : null)
  }
  if (path === '/places') return send(reply, 200, listPlaces())
  return send(reply, 404, null)
}

export function desk(): Plugin {
  return {
    name: 'desk',
    configureServer(server) {
      server.middlewares.use('/desk', (request, reply) => {
        answer(request, reply).catch(() => send(reply, 500, null))
      })
      server.ws.on('desk:order', async (order: Order, page) => {
        if (order.kind === 'stop') stop()
        const build = order.kind === 'drop' ? await drop(order.place).catch(() => null) : last
        page.send('desk:answer', { turn: order.turn, build } satisfies Answer)
      })
      painter = new Painter(
        (town) => spawn(PYTHON, ['-W', 'ignore', join(ROOT, 'builder', 'follow.py'), town], { cwd: ROOT, detached: true, stdio: ['pipe', 'pipe', 'ignore'] }),
        (news) => server.ws.send('desk:walls', news),
      )
      const paintable = (town: string) => listPlaces().some(({ id }) => id === town && existsSync(join(ROOT, 'raw', id, LISTED)))
      server.middlewares.use((request, _, next) => {
        const town = arriving(request.url ?? '')
        if (town && paintable(town)) painter!.warm(town)
        next()
      })
      server.ws.on('desk:near', (where: Whereabouts, page) => {
        if (paintable(where.town)) painter!.near(where, page)
      })
      server.httpServer?.on('close', () => {
        void halt()
        void painter?.stop()
      })
    },
  }
}
