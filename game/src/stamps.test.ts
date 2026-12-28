import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stamped } from './stamps.ts'

const spot = (trade: string, x: number, y = 0) => ({ trade, at: [x, y] as [number, number] })

test('a crowded street shows one of each kind and never stacks the rest', () => {
  const food = Array.from({ length: 20 }, (_, i) => spot('meals', i * 5))
  const spots = [...food, spot('coffee', 7), spot('clothes', 400)]
  const shown = [...stamped(spots, 26, 60)]
  assert.deepEqual([...new Set(shown.map(({ trade }) => trade))].sort(), ['clothes', 'coffee', 'meals'])
  for (const a of shown) for (const b of shown) assert.ok(a === b || Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) >= (a.trade === b.trade ? 60 : 26))
})

test('icons keep clear of what is already on the map', () => {
  assert.deepEqual([...stamped([spot('meals', 5), spot('meals', 60)], 26, 26, [[0, 0]])].map(({ at }) => at[0]), [60])
})
