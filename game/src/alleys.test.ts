import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alleyEdges, alleyOpenings, sideWall, streetFronts } from './alleys.ts'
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

test('a side wall seen in a photo keeps its color and is brick only when it is red', () => {
  assert.deepEqual(sideWall('#96553f'), { skin: 'brick', color: '#96553f', alley: true })
  assert.equal(sideWall('#b9a48c').skin, 'stucco')
  assert.equal(sideWall('#8fa09b').skin, 'stucco')
  assert.equal(sideWall('#a08c74', 0.09).skin, 'stone')
})
