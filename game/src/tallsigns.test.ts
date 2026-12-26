import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tallSigns } from './tallsigns.ts'

const road = { name: 'Main', width: 24, points: [[-200, 0], [200, 0]] as [number, number][] }
const open = () => true

test('a store set back from a wide road gets a sign beside the road', () => {
  const [sign] = tallSigns([{ middle: [10, 70], names: ['Shop', 'Shop'] }], [road], open)
  assert.ok(Math.abs(sign.x - 10) < 0.1 && Math.abs(sign.z - 16.5) < 0.1)
  assert.deepEqual(sign.names, ['Shop'])
})

test('stores on the sidewalk or on small streets get none', () => {
  assert.equal(tallSigns([{ middle: [10, 20], names: ['Shop'] }], [road], open).length, 0)
  assert.equal(tallSigns([{ middle: [10, 70], names: ['Shop'] }], [{ ...road, width: 9 }], open).length, 0)
})

test('signs keep their distance and stay out of blocked spots', () => {
  const shops = [{ middle: [10, 70] as [number, number], names: ['A'] }, { middle: [20, 70] as [number, number], names: ['B'] }]
  assert.equal(tallSigns(shops, [road], open).length, 1)
  assert.equal(tallSigns(shops, [road], () => false).length, 0)
})
