import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gone, places, sell, serving, type Sales } from './pantry.ts'

test('a sold item is gone at that place only', () => {
  const sales = sell({}, 'sonora', 'Diner', 'Ribeye')
  assert.ok(gone(sales, 'sonora', 'Diner', 'Ribeye'))
  for (const [town, place, label] of [['ogden', 'Diner', 'Ribeye'], ['sonora', 'Cafe', 'Ribeye'], ['sonora', 'Diner', 'Fries']]) assert.ok(!gone(sales, town, place, label))
})

test('sales survive a save and pile up without repeats', () => {
  let sales: Sales = {}
  for (const label of ['Fries', 'Ribeye', 'Fries']) sales = sell(JSON.parse(JSON.stringify(sales)), 'sonora', 'Diner', label)
  assert.deepEqual(sales, { sonora: { Diner: ['Fries', 'Ribeye'] } })
})

test('the nearest place always serves, luck picks the rest, and small towns open everything', () => {
  const town = Array.from({ length: 20 }, (_, i) => i)
  const open = (seed: number, places = town) => [...serving(places, (one) => one, (one) => (one * 37 + seed * 11) % 23, 6)]
  for (let seed = 0; seed < 10; seed++) {
    assert.equal(open(seed).length, 6)
    assert.equal(open(seed)[0], 0)
    assert.deepEqual(open(seed, [...town].reverse()), open(seed))
  }
  assert.notDeepEqual(open(1), open(2))
  assert.deepEqual(open(1, [4, 2]).sort(), [2, 4])
  assert.equal(open(1, []).length, 0)
})

test('two places with one name are kept apart', () => {
  const shops = [{ name: 'Subway' }, { name: 'Diner' }, { name: 'Subway' }]
  assert.deepEqual([...places(shops).values()], ['Subway', 'Diner', 'Subway 2'])
})
