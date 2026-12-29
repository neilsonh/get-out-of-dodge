import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { settle, stampOf, unwrap, wrap } from '../parcel.ts'

const JPG = Buffer.from([0xff, 0xd8, 0xff, 1, 2])
const WEBP = Buffer.from('RIFF0000WEBPxx', 'latin1')

function town() {
  const base = mkdtempSync(join(tmpdir(), 'parcel-'))
  const folder = join(base, 'towns', 'ely-39000-114000')
  mkdirSync(join(folder, 'walls'), { recursive: true })
  const files = { 'place.json': '{"label":"Ely","lon":-114,"lat":39}', 'town.json': '{"size":1}', 'terrain.bin': 'abcd', 'ground.jpg': JPG, 'secret.txt': 'no', 'walls/0-1.webp': WEBP, 'walls/walls.json': '[]', 'walls/drift.npz': 'no' }
  for (const [name, bytes] of Object.entries(files)) writeFileSync(join(folder, name), bytes)
  return { base, folder, end: () => rmSync(base, { recursive: true }) }
}

function forged(files: [string, Buffer | string][], place: unknown = { label: 'Ely', lon: -114, lat: 39 }) {
  const all = files.map(([name, bytes]) => [name, Buffer.from(bytes)] as const)
  const head = Buffer.from(JSON.stringify({ place, files: all.map(([name, bytes]) => [name, bytes.length]) }))
  const size = Buffer.alloc(4)
  size.writeUInt32LE(head.length)
  return Buffer.concat([size, head, ...all.map(([, bytes]) => bytes)])
}
const WHOLE: [string, Buffer | string][] = [['town.json', '{}'], ['terrain.bin', 'x'], ['ground.jpg', JPG]]

test('a town arrives the same, with only the files the game reads', () => {
  const { base, folder, end } = town()
  const there = join(base, 'friend')
  mkdirSync(there)
  const place = settle(wrap(folder), 'ely-39000-114000', there, join(base, 'arriving'))
  const home = join(there, 'ely-39000-114000')
  assert.deepEqual(place, { id: 'ely-39000-114000', label: 'Ely', lon: -114, lat: 39 })
  assert.equal(stampOf(home), stampOf(folder))
  assert.deepEqual(readFileSync(join(home, 'walls', '0-1.webp')), WEBP)
  assert.deepEqual(readdirSync(home).sort(), ['ground.jpg', 'place.json', 'sent', 'terrain.bin', 'town.json', 'walls'])
  assert.deepEqual(readdirSync(join(home, 'walls')).sort(), ['0-1.webp', 'walls.json'])
  assert.ok(!existsSync(join(base, 'arriving')))
  end()
})

test('a different town has a different stamp', () => {
  const { folder, end } = town()
  const before = stampOf(folder)
  writeFileSync(join(folder, 'town.json'), '{"size":2}')
  assert.notEqual(stampOf(folder), before)
  end()
})

test('a parcel can only hold town files, whole and of the right kind', () => {
  assert.equal(unwrap(forged(WHOLE)).files.size, 3)
  for (const name of ['../x.json', 'walls/../../x.json', '/etc/x.json', 'place.json', 'walls/a.npz', 'walls\\a.json', 'x.js', 'walls/a/b.json']) assert.throws(() => unwrap(forged([...WHOLE, [name, '{}']])), name)
  assert.throws(() => unwrap(forged([...WHOLE, ['tint.jpg', '<html>']])))
  assert.throws(() => unwrap(forged([...WHOLE, ['lots.json', '{']])))
  assert.throws(() => unwrap(forged([...WHOLE, ['town.json', '{}']])))
  assert.throws(() => unwrap(forged(WHOLE.slice(1))))
  assert.throws(() => unwrap(forged(WHOLE).subarray(0, -1)))
  assert.throws(() => unwrap(forged(WHOLE, { label: 'Paris', lon: 2, lat: 48 })))
})

test('a bad parcel or name leaves the towns alone', () => {
  const { base, folder, end } = town()
  const before = stampOf(folder)
  const into = (id: string, parcel: Buffer) => () => settle(parcel, id, join(base, 'towns'), join(base, 'arriving'))
  assert.throws(into('ely-39000-114000', forged(WHOLE.slice(1))))
  for (const id of ['shared', '..', 'a/b', '', 'A']) assert.throws(into(id, forged(WHOLE)), id)
  assert.equal(stampOf(folder), before)
  end()
})
