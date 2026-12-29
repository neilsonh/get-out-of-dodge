import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readTile, tileAt } from './tiles.ts'

const number = (value: number): number[] => (value < 128 ? [value] : [(value & 127) | 128, ...number(value >>> 7)])
const field = (at: number, bytes: number[]) => [...number((at << 3) | 2), ...number(bytes.length), ...bytes]
const plain = (at: number, value: number) => [...number(at << 3), ...number(value)]
const text = (value: string) => [...new TextEncoder().encode(value)]
const zig = (value: number) => (value << 1) ^ (value >> 31)

const road = [...field(2, [0, 0, 1, 1]), ...plain(3, 2), ...field(4, [9, 0, 0, 18, ...[2048, 2048, 2048, 0].flatMap((step) => number(zig(step)))])]
const layer = [...plain(15, 2), ...field(1, text('transportation')), ...field(2, road), ...field(3, text('class')), ...field(3, text('oneway')), ...field(4, field(1, text('motorway'))), ...field(4, plain(4, 1)), ...plain(5, 4096)]
const other = [...plain(15, 2), ...field(1, text('water')), ...plain(5, 4096)]
const bytes = new Uint8Array([...field(3, layer), ...field(3, other)])

test('a map tile gives back its roads with their labels at real places', () => {
  const found = readTile(bytes, { z: 0, x: 0, y: 0 }, ['transportation'])
  assert.deepEqual(Object.keys(found), ['transportation'])
  const [{ kind, tags, paths }] = found.transportation
  assert.equal(kind, 'line')
  assert.equal(tags.class, 'motorway')
  assert.equal(Number(tags.oneway), 1)
  assert.equal(paths[0].length, 3)
  assert.ok(Math.abs(paths[0][0][0] + 180) < 1e-9 && Math.abs(paths[0][0][1] - 85.0511) < 0.001)
  assert.ok(Math.abs(paths[0][1][0]) < 1e-9 && Math.abs(paths[0][1][1]) < 1e-9)
  assert.ok(Math.abs(paths[0][2][0] - 180) < 1e-9)
})

test('a place falls in the tile that covers it', () => {
  assert.deepEqual(tileAt(0.1, -0.1, 1), { z: 1, x: 1, y: 1 })
  assert.deepEqual(tileAt(-110.56, 45.66, 0), { z: 0, x: 0, y: 0 })
})
