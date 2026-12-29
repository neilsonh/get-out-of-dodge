import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { welcome } from '../guard.ts'
import { findHome } from '../home.ts'
import { locate, serve } from '../serve.ts'
import type { Answer, Order } from './orders.ts'

const folder = mkdtempSync(join(tmpdir(), 'dodge-'))
const [program, data] = [join(folder, 'program'), join(folder, 'data')]
const home = findHome({ ...process.env, DODGE_PROGRAM: program, DODGE_DATA: data, DODGE_PYTHON: process.execPath })
const HALF = 'half-39000-105000'
const PLACE = { label: 'Slow town', lon: -105.5, lat: 38.5 }
const ID = 'slow-town-38500-105500'
let game: Awaited<ReturnType<typeof serve>>

const put = (file: string, text: string) => {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, text)
}

before(async () => {
  put(join(home.built, 'index.html'), '<title>game</title>')
  put(join(home.built, 'assets', 'a.js'), 'export {}')
  put(join(home.shared, 'models', 'a.gltf'), '{}')
  put(join(home.towns, 'sonora', 'place.json'), JSON.stringify({ label: 'Sonora', lon: -120, lat: 38 }))
  put(join(home.towns, 'sonora', 'walls', 'walls.json'), JSON.stringify([{ credit: 'zoe' }, { credit: 'al' }, { credit: 'zoe' }, {}]))
  put(join(home.towns, HALF, 'town.json'), '{}')
  put(join(home.raw, HALF, 'aerial.tif'), '')
  put(join(data, 'unfinished'), HALF)
  put(join(program, 'builder', 'make.py'), `
    const { mkdirSync } = require('node:fs')
    for (const kind of ['towns', 'raw']) mkdirSync(process.env.DODGE_DATA + '/' + kind + '/' + process.argv[2], { recursive: true })
    console.log('  1s pull elevation')
    setInterval(() => {}, 1000)
  `)
  game = await serve(home, 0)
})
after(async () => {
  await game.close()
  rmSync(folder, { recursive: true })
})

function knock(path: string, headers: Record<string, string> = {}, method = 'GET', body = '') {
  const { port } = new URL(game.url)
  return new Promise<{ code: number; text: string; headers: Record<string, unknown> }>((done, fail) => {
    const asked = request({ host: '127.0.0.1', port, path, method, headers }, async (reply) => {
      let text = ''
      for await (const piece of reply) text += piece
      done({ code: reply.statusCode!, text, headers: reply.headers })
    })
    asked.on('error', fail)
    asked.end(body)
  })
}

function page() {
  const line = new WebSocket(`${game.url.replace('http', 'ws')}desk/line`, { headers: { origin: game.url.slice(0, -1) } } as unknown as string)
  let turn = 0
  const waiting = new Map<number, (answer: Answer) => void>()
  line.addEventListener('message', ({ data }) => {
    const { name, data: answer } = JSON.parse(data)
    if (name === 'desk:answer') waiting.get(answer.turn)?.(answer)
  })
  return {
    line,
    opened: once(line, 'open'),
    ask: (order: Record<string, unknown>) =>
      new Promise<Answer>((done) => {
        waiting.set(++turn, done)
        line.send(JSON.stringify({ name: 'desk:order', data: { ...order, turn } as Order }))
      }),
  }
}

test('the built game, shared files and towns are served, and nothing else', async () => {
  assert.equal((await knock('/')).text, '<title>game</title>')
  assert.equal((await knock('/?town=sonora')).code, 200)
  assert.equal((await knock('/shared/models/a.gltf')).headers['content-type'], 'model/gltf+json')
  const script = await knock('/assets/a.js')
  assert.match(String(script.headers['cache-control']), /immutable/)
  const place = await knock('/sonora/place.json')
  assert.equal(place.code, 200)
  assert.equal((await knock('/sonora/place.json', { 'if-none-match': String(place.headers.etag) })).code, 304)
  for (const path of ['/.env', '/sonora/../../.env', '/sonora/%2e%2e/%2e%2e/.env', '/..%2f.env', '/sonora/..%5c..%5c.env', '/%', '/sonora', '/nowhere/town.json', '/C:/a']) assert.equal((await knock(path)).code, 404, path)
  assert.equal((await knock('/', {}, 'POST')).code, 404)
})

test('a path never leaves its folder', () => {
  const places = { built: '/b', shared: '/s', towns: '/t' }
  assert.equal(locate(places, '/shared/people/a b.fbx'), join('/s', 'people', 'a b.fbx'))
  assert.equal(locate(places, '/sonora/town.json'), join('/t', 'sonora', 'town.json'))
  for (const path of ['/a/../b', '/a//b', '/a/\0', '/a/.env', '/a\\b/c', '/a/c:d']) assert.equal(locate(places, path), null, path)
})

test('other websites and other names for this computer are refused', async () => {
  const host = new URL(game.url).host
  assert.equal((await knock('/desk/places', { origin: 'https://example.com' })).code, 403)
  assert.equal((await knock('/desk/places', { 'sec-fetch-site': 'cross-site' })).code, 403)
  assert.equal((await knock('/desk/places', { host: `evil.example:${new URL(game.url).port}` })).code, 403)
  assert.equal((await knock('/desk/places', { origin: `http://${host}`, 'sec-fetch-site': 'same-origin' })).code, 200)
  assert.equal((await knock('/desk/key', {}, 'POST', 'MLY|1|abcdefghij')).code, 403)
  assert.equal(welcome({ host: 'localhost:5', 'sec-fetch-site': 'none' }, 5), true)
  assert.equal(welcome({ host: 'localhost:6' }, 5), false)
  assert.equal(welcome({ host: 'localhost:5', origin: 'http://localhost:6' }, 5), false)
})

test('a line from another website is not opened', async () => {
  const line = new WebSocket(`${game.url.replace('http', 'ws')}desk/line`, { headers: { origin: 'https://example.com' } } as unknown as string)
  await once(line, 'error')
})

test('the key itself is never told, only whether there is one', async () => {
  assert.equal((await knock('/desk/key')).text, '{"set":false}')
  put(home.key, 'MAPILLARY_TOKEN=secret-secret\n')
  assert.equal((await knock('/desk/key')).text, '{"set":true}')
  const origin = game.url.slice(0, -1)
  assert.equal((await knock('/desk/key', { origin }, 'POST', 'no key')).text, '{"state":"wrong"}')
  assert.equal((await knock('/desk/key')).text, '{"set":true}')
})

test('everyone whose photos are on the walls is named once', async () => {
  assert.deepEqual(JSON.parse((await knock('/desk/credits')).text), ['al', 'zoe'])
})

test('a town left half built when the game was cut off is cleared', () => {
  assert.ok(!existsSync(join(home.towns, HALF)))
  assert.ok(!existsSync(join(home.raw, HALF)))
  assert.ok(existsSync(join(home.towns, 'sonora')))
})

test('a page orders a town, sees it being built, and stops it', { timeout: 10_000 }, async () => {
  const { line, opened, ask } = page()
  await opened
  assert.equal((await ask({ kind: 'look' })).build, null)
  assert.equal((await ask({ kind: 'drop', place: PLACE })).build?.id, ID)
  let build = (await ask({ kind: 'look' })).build
  while (!build?.done['pull elevation']) build = (await ask({ kind: 'look' })).build
  assert.equal(build.stage, 'building')
  await ask({ kind: 'stop' })
  while (existsSync(join(home.towns, ID)) || existsSync(join(data, 'unfinished'))) await new Promise((done) => setTimeout(done, 20))
  assert.equal((await ask({ kind: 'look' })).build, null)
  line.close()
  await once(line, 'close')
})

test('a long or broken letter closes the line and nothing else', async () => {
  for (const letter of ['x'.repeat(70_000), 'not json']) {
    const { line, opened } = page()
    await opened
    line.send(letter)
    await once(line, 'close')
  }
  assert.equal((await knock('/')).code, 200)
})

test('another port is found when the usual one is taken', async () => {
  const other = createServer().listen(0, '127.0.0.1')
  await once(other, 'listening')
  const taken = (other.address() as AddressInfo).port
  const second = await serve(findHome({ ...process.env, DODGE_PROGRAM: program, DODGE_DATA: join(folder, 'second'), DODGE_PYTHON: process.execPath }), taken)
  assert.notEqual(new URL(second.url).port, String(taken))
  await second.close()
  other.close()
})

test('closing the game ends the build it was making', { timeout: 10_000 }, async () => {
  const mine = findHome({ ...process.env, DODGE_PROGRAM: program, DODGE_DATA: join(folder, 'third'), DODGE_PYTHON: process.execPath })
  const child = spawn(process.execPath, ['--input-type=module', '-e', `
    const { serve } = await import(${JSON.stringify(new URL('../serve.ts', import.meta.url).href)})
    const game = await serve(${JSON.stringify(mine)}, 0)
    const line = new WebSocket(game.url.replace('http', 'ws') + 'desk/line', { headers: { origin: game.url.slice(0, -1) } })
    line.onopen = () => line.send(JSON.stringify({ name: 'desk:order', data: { turn: 1, kind: 'drop', place: ${JSON.stringify(PLACE)} } }))
    line.onmessage = async () => { await game.close(); console.log('closed') }
  `], { stdio: ['ignore', 'pipe', 'inherit'] })
  let said = ''
  child.stdout.on('data', (piece) => (said += piece))
  assert.deepEqual(await once(child, 'exit'), [0, null])
  assert.equal(said, 'closed\n')
  assert.ok(!existsSync(join(mine.towns, ID)))
})
