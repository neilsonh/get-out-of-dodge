import { createHash } from 'node:crypto'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { closest, photoLines, tileOf, ZOOM } from './coverage.ts'
import { APART, endAll } from './ending.ts'
import { sameSite } from './guard.ts'
import { checkUp } from './health.ts'
import type { Home } from './home.ts'
import { checkKey, readKey, writeKey } from './key.ts'
import { listen, openLog, type Note } from './log.ts'
import { Painter, type Page } from './painter.ts'
import { HEAVIEST, isTown, SENT, settle, stampOf, wrap } from './parcel.ts'
import type { openRenewal } from './renew.ts'
import { tradeOf } from './src/goods.ts'
import { merge, numbered, readAddresses, readPlaces } from './src/search.ts'
import type { Order } from './src/orders.ts'
import { nameTown, readRequest, type Build, type Place } from './src/places.ts'
import type { News, Whereabouts } from './src/roam.ts'

const PHOTO_TILES = 'https://tiles.mapillary.com/maps/vtp/mly1_public/2'
const PLACES = 'https://photon.komoot.io/api/'
const ADDRESSES = 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress'
const COUNTRY = '-125,24.4,-66.8,49.5'
const WAIT = 6000
const LISTED = 'photos.json'
const KEPT = new Set([LISTED, 'seen', 'elevation.tif', 'height.npy'])
const FARTHEST = 200
const SPOTS = 40
const NEARBY = 150
const LETTER = 2000
const UNFINISHED = 'unfinished'
const STUBBORN = { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }
const run = promisify(execFile)

function send(reply: ServerResponse, code: number, body: unknown) {
  reply.statusCode = code
  reply.setHeader('content-type', 'application/json')
  reply.end(JSON.stringify(body))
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

async function readLetter(request: IncomingMessage) {
  let letter = ''
  for await (const piece of request.setEncoding('utf8')) {
    letter += piece
    if (letter.length > LETTER) throw new RangeError('too long')
  }
  return letter
}

async function readParcel(request: IncomingMessage) {
  const pieces: Buffer[] = []
  let size = 0
  for await (const piece of request) {
    size += piece.length
    if (size > HEAVIEST) throw new RangeError('too heavy')
    pieces.push(piece)
  }
  return Buffer.concat(pieces)
}

function clearUnfinished({ data, towns, raw }: Home) {
  const note = join(data, UNFINISHED)
  const id = existsSync(note) ? readFileSync(note, 'utf8').trim() : ''
  if (/^[a-z0-9-]+-\d+-\d+$/.test(id) && !existsSync(join(towns, id, 'place.json'))) for (const folder of [towns, raw]) rmSync(join(folder, id), STUBBORN)
  rmSync(note, { force: true })
}

export type Desk = ReturnType<typeof openDesk>

export function openDesk(home: Home, tell: (news: News) => void, renewal?: ReturnType<typeof openRenewal>) {
  let job: { build: Build; child: ChildProcess; over: Promise<void> } | null = null
  let last: Build | null = null
  let ending = Promise.resolve()
  let wanted = 0
  const unfinished = join(home.data, UNFINISHED)
  const note: Note = home.app ? openLog(home.log, () => readKey(home.key)) : (source, text) => source === 'builder' && console.error(text)
  const painter = new Painter(
    (town) => {
      note('painter', `${town} started`)
      const child = spawn(home.python, ['-W', 'ignore', join(home.program, 'builder', 'follow.py'), town], { cwd: home.data, env: home.env, ...APART, stdio: ['pipe', 'pipe', 'pipe'] })
      listen(child.stderr, (line) => note('painter', line))
      child.on('error', (error) => note('painter', error.message))
      child.on('exit', (code) => code && note('painter', `ended with ${code}`))
      return child
    },
    (news) => {
      note('painter', `${news.town} ${news.walls.length} storefronts`)
      tell(news)
    },
  )
  for (const folder of [home.towns, home.raw]) mkdirSync(folder, { recursive: true })
  if (home.app) clearUnfinished(home)
  const arriving = join(home.data, 'arriving')
  rmSync(arriving, STUBBORN)
  const health = checkUp(home, note)

  function listPlaces(): Place[] {
    return readdirSync(home.towns)
      .filter((id) => existsSync(join(home.towns, id, 'place.json')))
      .map((id) => ({ id, ...JSON.parse(readFileSync(join(home.towns, id, 'place.json'), 'utf8')) }))
  }

  async function listCredits() {
    const walls = await Promise.all(listPlaces().map(({ id }) => readFile(join(home.towns, id, 'walls', 'walls.json'), 'utf8').catch(() => '[]')))
    const names = walls.flatMap((file) => (JSON.parse(file) as { credit?: string }[]).flatMap(({ credit }) => credit ?? []))
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'en'))
  }

  function halt() {
    if (!job) return ending
    void endAll(job.child)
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
    await Promise.all([halt(), painter.stop()])
    return mine === wanted ? begin(place) : null
  }

  function begin(place: Omit<Place, 'id'>) {
    const id = nameTown(place)
    const build: Build = { id, ...place, done: {}, stage: 'building', started: Date.now() }
    const child = spawn(home.python, [join(home.program, 'builder', 'make.py'), id, String(place.lon), String(place.lat)], { cwd: home.data, env: home.env, ...APART, stdio: ['ignore', 'pipe', 'pipe'] })
    if (home.app) writeFileSync(unfinished, id)
    const { promise: over, resolve: finish } = Promise.withResolvers<void>()
    const mine = { build, child, over }
    job = mine
    last = build
    let heard = ''
    if (home.app) note('builder', `${id} started`)
    listen(child.stderr, (line) => note('builder', line))
    child.stdout.on('data', (piece) => {
      const lines = (heard + piece).split('\n')
      heard = lines.pop()!
      for (const line of lines) {
        const step = line.trim().replace(/^\d+s /, '')
        if (home.app) note('builder', `${id} ${line.trim()}`)
        const count = /^sweep (\d+) of (\d+)$/.exec(step)
        if (count) build.count = [Number(count[1]), Number(count[2])]
        else if (step !== 'ready to play') build.done[step] = (Date.now() - build.started) / 1000
        else {
          writeFileSync(join(home.towns, id, 'place.json'), JSON.stringify(place))
          build.stage = 'ready'
        }
      }
    })
    child.on('error', (error) => note('builder', error.message))
    child.on('close', async (code) => {
      await endAll(child)
      if (build.stage === 'building') {
        build.stage = 'failed'
        if (last === build) note('builder', `${id} failed, ended with ${code}`)
        rmSync(join(home.towns, id), STUBBORN)
      }
      const raw = join(home.raw, id)
      if (build.stage === 'failed') rmSync(raw, STUBBORN)
      else for (const name of readdirSync(raw)) if (!KEPT.has(name)) rmSync(join(raw, name), STUBBORN)
      rmSync(unfinished, { force: true })
      if (job === mine) job = null
      finish()
    })
    return build
  }

  async function findTile(place: string) {
    return fetch(`${PHOTO_TILES}/${place}?access_token=${readKey(home.key)}`)
  }

  function readSpots(text: string) {
    const spots = text.split(';').slice(0, SPOTS).map((pair) => pair.split(',').map(Number))
    return spots.every(([lon, lat]) => readRequest({ label: 'spot', lon, lat })) ? spots.map(([lon, lat]) => ({ lon, lat })) : null
  }

  async function findCovered(asked: URLSearchParams, signal: AbortSignal) {
    const stores = asked.has('at') ? readSpots(asked.get('at')!) : await findStores(asked, signal)
    if (!stores) return null
    const file = join(home.raw, 'stores', `covered_${createHash('sha1').update(JSON.stringify(stores)).digest('hex').slice(0, 16)}.json`)
    if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
    const tiles = new Map<string, { key: string; at: [number, number]; meters: number }[]>()
    for (const store of stores) {
      const trade = 'kind' in store ? tradeOf(store.kind, store.what, store.name) : 'guns'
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
    const { stdout } = await run(home.python, [join(home.program, 'builder', 'stores.py'), String(spot.lon), String(spot.lat), ...(near ? ['1', 'all'] : [String(Math.ceil(miles / 20) * 20)])], { cwd: home.data, env: home.env, windowsHide: true, maxBuffer: 2 ** 26, signal })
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
      const found = await readFile(join(home.towns, hung[1], 'walls', hung[2])).catch(() => null)
      if (!found) return send(reply, 404, null)
      reply.setHeader('content-type', hung[3] === 'json' ? 'application/json' : 'image/webp')
      reply.setHeader('cache-control', searchParams.has('v') ? 'max-age=31536000, immutable' : 'no-store')
      return reply.end(found)
    }
    const parcel = path.match(/^\/(parcel|stamp)\/([a-z0-9-]+)$/)
    if (parcel) {
      const [, kind, id] = parcel
      if (kind === 'parcel' && request.method === 'POST') {
        if (!sameSite(request.headers)) return send(reply, 403, null)
        if (!isTown(id)) return send(reply, 400, null)
        const heard = await readParcel(request)
        if (job?.build.id === id) return send(reply, 409, null)
        try {
          return send(reply, 200, settle(heard, id, home.towns, arriving))
        } catch (error) {
          rmSync(arriving, STUBBORN)
          note('server', `${id} did not arrive: ${(error as Error).message}`)
          return send(reply, 400, null)
        }
      }
      if (!isTown(id) || !existsSync(join(home.towns, id, 'place.json'))) return send(reply, 404, null)
      if (kind === 'stamp') return send(reply, 200, stampOf(join(home.towns, id)))
      reply.setHeader('content-type', 'application/octet-stream')
      reply.setHeader('cache-control', 'no-store')
      return reply.end(wrap(join(home.towns, id)))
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
    if (path === '/key') {
      if (request.method !== 'POST') return send(reply, 200, { set: Boolean(readKey(home.key)) })
      if (!sameSite(request.headers)) return send(reply, 403, null)
      const key = (await readLetter(request)).trim()
      const state = await checkKey(key)
      if (state === 'saved') writeKey(home.key, key)
      return send(reply, 200, { state })
    }
    if (path === '/renewal') {
      if (request.method !== 'POST') return send(reply, 200, renewal?.read() ?? { stage: 'none' })
      if (!sameSite(request.headers)) return send(reply, 403, null)
      return send(reply, 200, renewal?.act() ?? { stage: 'none' })
    }
    if (path === '/health') return send(reply, 200, health.read())
    if (path === '/credits') return send(reply, 200, await listCredits())
    if (path === '/places') return send(reply, 200, listPlaces())
    return send(reply, 404, null)
  }

  return {
    async answer(request: IncomingMessage, reply: ServerResponse) {
      await answer(request, reply).catch((error: Error) => {
        if (home.app && error.name !== 'AbortError') note('server', `${request.url?.split('?')[0]} ${error.message}${error.cause ? ` (${error.cause})` : ''}`)
        if (reply.headersSent) reply.destroy()
        else send(reply, 500, null)
      })
    },
    async order(order: Order) {
      if (order.kind === 'stop') stop()
      const build = order.kind === 'drop' ? await drop(order.place).catch(() => null) : last
      return { turn: order.turn, build }
    },
    near(where: Whereabouts, page: Page) {
      if (listPlaces().some(({ id }) => id === where.town && existsSync(join(home.raw, id, LISTED)) && !existsSync(join(home.towns, id, SENT)))) painter.near(where, page)
    },
    async close() {
      health.stop()
      await Promise.all([halt(), painter.stop()])
    },
  }
}
