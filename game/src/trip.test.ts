import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Point } from './town.ts'
import { exits, hide, Roads, rough, SEARCH } from './trip.ts'

const shop = (name: string, trade: 'gas' | 'food' | 'tools' | 'bar' | 'coffee', door: Point) => ({ name, trade, door })

test('each part goes to a shop that would have it', () => {
  const parts = hide([shop('Cafe', 'coffee', [40, 0]), shop('Pumps', 'gas', [0, 60]), shop('Hardware', 'tools', [-70, 0]), shop('Saloon', 'bar', [0, -80])], [0, 0], () => true)
  assert.deepEqual(parts.map(({ part, name }) => [part, name]), [['gas', 'Pumps'], ['battery', 'Hardware'], ['keys', 'Saloon']])
})

test('a town with few shops still hides three parts in three places', () => {
  const parts = hide([shop('A', 'coffee', [40, 0]), shop('B', 'coffee', [48, 0]), shop('C', 'coffee', [56, 0])], [0, 0], () => true)
  assert.equal(new Set(parts.map(({ at }) => at)).size, 3)
})

test('unreachable and next-door shops are left out', () => {
  assert.equal(hide([shop('Here', 'food', [5, 0]), shop('Sealed', 'tools', [60, 0])], [0, 0], ([x]) => x < 50).length, 0)
})

test('a car can only start where the road reaches the edge', () => {
  const wall = (x: number) => Math.abs(x - 10) < 1
  const roads = new Roads(100, wall, [[-45, 0]])
  assert.ok(roads.leads([0, 20]))
  assert.ok(!roads.leads([30, 0]))
  assert.ok(!roads.leads([8.6, 0]))
})

test('exits sit where roads meet the edge', () => {
  assert.deepEqual(exits([{ points: [[0, 0], [50, 0]] }, { points: [[0, 0], [0, 20]] }], 100).length, 1)
})

test('a search area always holds the store but never sits right on it', () => {
  for (let i = 0; i < 40; i++) {
    const [x, z] = rough([300, -200], 1600, () => (i * 0.137) % 1)
    const off = Math.hypot(x - 300, z + 200)
    assert.ok(off < SEARCH && off > SEARCH * 0.3)
  }
})
