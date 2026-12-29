import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Trade } from './goods.ts'
import { apart } from './places.ts'
import { marks, NEAREST, VAGUE, vaguely } from './vague.ts'
import { squared } from './wares.ts'

const stores = Array.from({ length: 400 }, (_, i) => ({ trade: (['guns', 'outdoors', 'pawn', 'mart'] as Trade[])[i % 4], name: `Store ${i}`, lon: -120 + i * 0.13, lat: 26 + (i % 90) * 0.25 }))

test('a gun mark is near its store, never on it, and always the same', () => {
  for (const store of stores) {
    const mark = vaguely(store)
    const off = apart(store, mark)
    assert.ok(off > NEAREST * 0.98 && off < VAGUE * 1.02, `${off}`)
    assert.deepEqual(mark, vaguely({ ...store }))
  }
})

test('dropping in on a mark always takes in its store', () => {
  for (const store of stores) assert.ok(squared(vaguely(store), store))
})

test('marks lean no particular way', () => {
  const [east, north] = stores.reduce(([x, y], store) => [x + (vaguely(store).lon - store.lon), y + (vaguely(store).lat - store.lat)], [0, 0])
  assert.ok(Math.abs(east / stores.length) < 0.001 && Math.abs(north / stores.length) < 0.001)
})

test('every kind of gun store looks alike, gas is exact, and army places are not marked', () => {
  const at = { lon: -100, lat: 40 }
  const all = marks((['guns', 'outdoors', 'pawn', 'mart', 'gas', 'army', 'surplus'] as Trade[]).map((trade) => ({ trade, ...at })))
  assert.deepEqual(all.map(({ kind }) => kind), ['guns', 'guns', 'guns', 'guns', 'gas'])
  assert.deepEqual([all[4].lon, all[4].lat], [at.lon, at.lat])
})
