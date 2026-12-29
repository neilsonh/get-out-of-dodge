import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { choose, newer, openRenewal, settled, spans } from '../renew.ts'
import { wording } from './renewal.ts'

const own = { version: '1.2.0', base: 1 }
const put = (file: string, text: string) => {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}

function release(files: Record<string, string>, { version = '1.3.0', base = 1, spoiled = false } = {}) {
  const listed: Record<string, [string, number, number]> = {}
  const pieces: Buffer[] = []
  let at = 0
  for (const [path, text] of Object.entries(files)) {
    const small = gzipSync(text)
    listed[path] = [createHash('sha256').update(spoiled ? `${text}!` : text).digest('hex'), at, small.length]
    pieces.push(small)
    at += small.length
  }
  const pack = Buffer.concat(pieces)
  const asked: string[] = []
  const ask = (async (url: string, how: { headers?: { range: string } }) => {
    asked.push(url)
    if (url.endsWith('update.json')) return Response.json({ version, base, files: listed })
    const [from, to] = how.headers!.range.slice(6).split('-').map(Number)
    return new Response(pack.subarray(from, to + 1), { status: 206 })
  }) as typeof fetch
  return { ask, asked }
}

function installed() {
  const root = mkdtempSync(join(tmpdir(), 'dodge-renew-'))
  put(join(root, 'program', 'main.mjs'), 'old')
  put(join(root, 'program', 'game', 'same.js'), 'same')
  return { data: join(root, 'data'), folder: join(root, 'program') }
}

const until = async (done: () => boolean) => {
  for (let i = 0; i < 300 && !done(); i++) await new Promise((next) => setTimeout(next, 10))
  assert.ok(done())
}
const quiet = () => undefined

test('versions are compared by number', () => {
  assert.ok(newer('1.10.0', '1.9.9') && newer('2.0.0', '1.9.9'))
  assert.ok(!newer('1.2.0', '1.2.0') && !newer('1.1.9', '1.2.0'))
})

test('files close together come in one piece', () => {
  assert.deepEqual(spans([['b', 10, 5], ['a', 0, 10], ['c', 900_000, 5]]).map(({ from, to, files }) => [from, to, files.length]), [[0, 15, 2], [900_000, 900_005, 1]])
})

test('an update brings what changed, keeps the rest and is used at the next start', async () => {
  const { data, folder } = installed()
  const { ask, asked } = release({ 'main.mjs': 'new', 'game/same.js': 'same', 'game/added.js': 'added' })
  let restarted = 0
  const renewal = openRenewal({ data, folder, own, note: quiet, again: () => restarted++, ask })
  await until(() => renewal.read().stage === 'ready')
  assert.equal(choose(data, own), null)
  renewal.act()
  await until(() => renewal.read().stage === 'done')
  assert.ok(asked.at(-1)!.endsWith('/download/v1.3.0/update.pack'))
  const found = choose(data, own)!
  assert.equal(found.edition.version, '1.3.0')
  assert.deepEqual(['main.mjs', 'game/same.js', 'game/added.js'].map((path) => readFileSync(join(found.folder, path), 'utf8')), ['new', 'same', 'added'])
  renewal.act()
  assert.equal(restarted, 1)
})

test('an update that never opens is dropped for the version that was installed', async () => {
  const { data, folder } = installed()
  const renewal = openRenewal({ data, folder, own, note: quiet, again: quiet, ask: release({ 'main.mjs': 'new' }).ask })
  await until(() => renewal.read().stage === 'ready')
  renewal.act()
  await until(() => renewal.read().stage === 'done')
  assert.ok(choose(data, own))
  settled(data)
  assert.ok(choose(data, own) && choose(data, own))
  assert.equal(choose(data, own), null)
  assert.ok(!existsSync(join(data, 'updates')))
})

test('a damaged download changes nothing and can be tried again', async () => {
  const { data, folder } = installed()
  const renewal = openRenewal({ data, folder, own, note: quiet, again: quiet, ask: release({ 'main.mjs': 'new' }, { spoiled: true }).ask })
  await until(() => renewal.read().stage === 'ready')
  renewal.act()
  await until(() => renewal.read().stage === 'failed')
  assert.equal(choose(data, own), null)
})

test('nothing is offered for the same version, a strange list or no internet', async () => {
  const { data, folder } = installed()
  const offers = [release({ 'main.mjs': 'new' }, { version: '1.2.0' }).ask, release({ 'main.mjs': 'new', '../out': 'x' }).ask, (async () => Promise.reject(new Error('offline'))) as typeof fetch]
  for (const ask of offers) {
    const renewal = openRenewal({ data, folder, own, note: quiet, again: quiet, ask })
    await new Promise((next) => setTimeout(next, 30))
    assert.equal(renewal.read().stage, 'none')
  }
})

test('a version with new big parts asks for the whole download', async () => {
  const { data, folder } = installed()
  const renewal = openRenewal({ data, folder, own, note: quiet, again: quiet, ask: release({ 'main.mjs': 'new' }, { base: 2 }).ask })
  await until(() => renewal.read().stage === 'whole')
  assert.equal(renewal.act().stage, 'whole')
})

test('a newer install wins over an older update', async () => {
  const { data } = installed()
  put(join(data, 'updates', '1.3.0', 'main.mjs'), 'new')
  put(join(data, 'updates', 'current.json'), JSON.stringify({ version: '1.3.0', base: 1 }))
  assert.equal(choose(data, { version: '1.4.0', base: 1 }), null)
})

test('the button says what happens next', () => {
  assert.equal(wording({ stage: 'ready', version: '1.3.0' }), 'Update to 1.3.0')
  assert.equal(wording({ stage: 'loading', version: '1.3.0', share: 0.429 }), 'Updating 42%')
})
