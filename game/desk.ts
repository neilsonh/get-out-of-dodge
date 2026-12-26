import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { Plugin } from 'vite'
import { nameTown, readRequest, type Build, type Place } from './src/places.ts'

const ROOT = join(import.meta.dirname, '..')
const TOWNS = join(ROOT, 'towns')
const PYTHON = join(ROOT, '.venv', 'bin', 'python')
const PHOTO_TILES = 'https://tiles.mapillary.com/maps/vtp/mly1_public/2'
const LONGEST = 2000
const FARTHEST = 200
const run = promisify(execFile)

let job: { build: Build; child: ChildProcess } | null = null
let last: Build | null = null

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

async function readBody(request: IncomingMessage) {
  let text = ''
  for await (const piece of request) {
    text += piece
    if (text.length > LONGEST) throw new Error('too long')
  }
  return JSON.parse(text)
}

function halt() {
  if (!job?.child.pid) return
  try {
    process.kill(-job.child.pid, 'SIGTERM')
  } catch {
    job = null
  }
}

function begin(place: Omit<Place, 'id'>) {
  const id = nameTown(place)
  const build: Build = { id, ...place, done: [], stage: 'building', started: Date.now() }
  const child = spawn(PYTHON, [join(ROOT, 'builder', 'make.py'), id, String(place.lon), String(place.lat), '--rest'], { cwd: ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
  const mine = { build, child }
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
      if (step !== 'ready to play') build.done.push(step)
      else {
        writeFileSync(join(TOWNS, id, 'place.json'), JSON.stringify(place))
        build.stage = 'ready'
      }
    }
  })
  child.on('error', (error) => (problem = error.message))
  child.on('close', () => {
    if (build.stage === 'building') {
      build.stage = 'failed'
      rmSync(join(TOWNS, id), { recursive: true, force: true })
      if (problem) console.error(problem)
    }
    rmSync(join(ROOT, 'raw', id), { recursive: true, force: true })
    if (job === mine) job = null
  })
  return build
}

async function findStores(asked: URLSearchParams) {
  const [lon, lat, miles] = ['lon', 'lat', 'miles'].map((key) => Number(asked.get(key)))
  const spot = readRequest({ label: 'stores', lon, lat })
  if (!spot || !(miles > 0 && miles <= FARTHEST)) return null
  const { stdout } = await run(PYTHON, [join(ROOT, 'builder', 'stores.py'), String(spot.lon), String(spot.lat), String(Math.ceil(miles / 20) * 20)], { cwd: ROOT, maxBuffer: 2 ** 26 })
  return JSON.parse(stdout)
}

async function answer(request: IncomingMessage, reply: ServerResponse) {
  const { pathname: path, searchParams } = new URL(request.url ?? '', 'http://desk')
  const tile = path.match(/^\/photos\/(\d{1,2})\/(\d+)\/(\d+)$/)
  if (tile) {
    const found = await fetch(`${PHOTO_TILES}/${tile.slice(1).join('/')}?access_token=${readToken()}`)
    reply.statusCode = found.ok ? 200 : 204
    if (found.ok) {
      reply.setHeader('content-type', 'application/x-protobuf')
      reply.setHeader('cache-control', 'max-age=86400')
    }
    return reply.end(found.ok ? Buffer.from(await found.arrayBuffer()) : undefined)
  }
  if (path === '/stores') {
    const stores = await findStores(searchParams)
    return send(reply, stores ? 200 : 400, stores)
  }
  if (path === '/places') return send(reply, 200, listPlaces())
  if (path !== '/build') return send(reply, 404, null)
  if (request.method === 'GET') return send(reply, 200, last)
  if (request.headers.origin !== `http://${request.headers.host}`) return send(reply, 403, null)
  if (request.method === 'DELETE') {
    if (job?.build.stage === 'building') halt()
    return send(reply, 200, null)
  }
  const place = readRequest(await readBody(request))
  if (!place) return send(reply, 400, null)
  if (job?.build.stage === 'building') return send(reply, 409, job.build)
  const built = listPlaces().find(({ id }) => id === nameTown(place))
  if (built) return send(reply, 200, { ...built, done: [], stage: 'ready', started: Date.now() })
  halt()
  return send(reply, 200, begin(place))
}

export function desk(): Plugin {
  return {
    name: 'desk',
    configureServer(server) {
      server.middlewares.use('/desk', (request, reply) => {
        answer(request, reply).catch(() => send(reply, 500, null))
      })
      server.httpServer?.on('close', halt)
    },
  }
}
