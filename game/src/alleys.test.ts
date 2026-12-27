import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alleyEdges, alleyOpenings, alleyWall, leftovers, sideSkin, streetFronts } from './alleys.ts'
import type { Building } from './town'

const block = (x: number, z: number, wide: number, deep: number) => ({ points: [[x, z], [x, z + deep], [x + wide, z + deep], [x + wide, z]] }) as unknown as Building
const all = [0, 1, 2, 3].map((edge) => ({ edge }))
const kept = (building: Building, others: Building[]) => streetFronts(building, all, others).map(({ edge }) => edge)

test('a wall on an alley is not a shop front when the shop also faces a street', () => {
  const shop = block(0, 0, 20, 30)
  const [near, wide] = [block(26, 0, 20, 30), block(36, 0, 20, 30)]
  assert.equal(kept(shop, [shop, near]).length, 3)
  assert.equal(kept(shop, [shop, wide]).length, 4)
})

test('a shop boxed in by alleys keeps its fronts', () => {
  const shop = block(0, 0, 20, 30)
  assert.equal(kept(shop, [block(-26, 0, 20, 30), block(26, 0, 20, 30), block(0, -36, 20, 30), block(0, 36, 20, 30)]).length, 4)
})

test('a narrow corner shop fronts the street, not the alley beside it', () => {
  const shop = block(0, 0, 20, 4)
  assert.deepEqual(kept(shop, [block(0, 10, 20, 30), block(0, -26, 20, 20)]), [0, 2])
})

test('a corner wall that only looks onto the street is used before an alley wall', () => {
  const shop = block(0, 0, 20, 30)
  assert.deepEqual(streetFronts(shop, [{ edge: 2 }], [block(26, 0, 20, 30)], [{ edge: 0 }]), [{ edge: 0 }])
})

test('only a wall with a gap in front of it is an alley, not one that touches its neighbor', () => {
  const shop = block(0, 0, 20, 30)
  assert.deepEqual([...alleyEdges(shop, [shop, block(20.1, 0, 20, 30), block(-26, 0, 20, 30)])], [0])
})

test('alley openings stay inside the wall', () => {
  for (let seed = 0; seed < 200; seed++) {
    const [length, height] = [5 + (seed % 40), 3 + (seed % 9)]
    for (const { u, wide, top } of alleyOpenings(seed, length, height)) {
      assert.ok(u - wide / 2 > 0 && u + wide / 2 < length)
      assert.ok(top < height)
    }
  }
})

test('a side wall seen in a photo is brick only when it is red', () => {
  assert.deepEqual(['#96553f', '#b9a48c', '#8fa09b'].map(sideSkin), ['brick', 'stucco', 'stucco'])
})

test('an alley wall nobody photographed is old brick or painted like its own building', () => {
  assert.deepEqual(alleyWall(4, '#96553f'), { skin: 'brick', color: '#96553f' })
  const walls = Array.from({ length: 300 }, (_, seed) => alleyWall(seed, '#b9a48c'))
  const painted = walls.filter(({ skin }) => skin === 'painted')
  assert.ok(painted.length > 90 && painted.length < 150)
  assert.ok(painted.every(({ color }) => color === '#b9a48c'))
  assert.ok(walls.every(({ skin, color }) => skin === 'painted' || sideSkin(color) === 'brick'))
})

const seeded = (building: Building, seed: number) => Object.assign(building, { seed, height: 5 })
const alley = (gap: number, seed: number) => [seeded(block(0, 0, 20, 60), seed), seeded(block(-20 - gap, 0, 20, 60), seed + 1)]
const strewn = (gap: number, food: boolean, blocked = () => false) =>
  Array.from({ length: 40 }, (_, seed) => alley(gap, seed * 13)).flatMap((both) => leftovers(both.map((building) => ({ building, food })), both, blocked))

test('things left in an alley hug a wall and leave room to run past', () => {
  const pieces = strewn(6, false)
  assert.ok(pieces.length > 40)
  for (const { points } of pieces) for (const [x] of points) assert.ok((x < 0 && x > -1.3) || (x > -6 && x < -4.7))
})

test('a tight alley and a blocked spot are left empty', () => {
  assert.equal(strewn(3.5, false).length, 0)
  assert.equal(strewn(6, false, () => true).length, 0)
})

test('tables only stand outside places that serve food', () => {
  assert.ok(strewn(6, true).some(({ kind }) => kind === 'table'))
  assert.ok(strewn(6, false).every(({ kind }) => kind !== 'table'))
})
