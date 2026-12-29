import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gone, places, sell, type Sales } from './pantry.ts'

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

test('two places with one name are kept apart', () => {
  const shops = [{ name: 'Subway' }, { name: 'Diner' }, { name: 'Subway' }]
  assert.deepEqual([...places(shops).values()], ['Subway', 'Diner', 'Subway 2'])
})
