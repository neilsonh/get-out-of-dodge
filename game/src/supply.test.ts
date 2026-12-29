import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Gun } from './goods.ts'
import { around, MOST, Supply } from './supply.ts'

function bench(steps = 2, cost = 3) {
  let clock = 0
  const [done, begun, freed] = [new Set<Gun>(), new Map<Gun, number>(), [] as Gun[]]
  const supply = new Supply({
    made: () => [...done],
    advance: (gun) => {
      clock += cost
      begun.set(gun, (begun.get(gun) ?? 0) + 1)
      if (begun.get(gun)! >= steps) done.add(gun)
      return done.has(gun)
    },
    free: (gun) => (done.delete(gun), begun.delete(gun), freed.push(gun)),
  })
  return { supply, done, freed, now: () => clock }
}

test('shops are split into near and far, nearest first', () => {
  const shop = (x: number, ...guns: Gun[]) => ({ door: [x, 0] as [number, number], goods: [{}, ...guns.map((gun) => ({ gun }))] })
  assert.deepEqual(around([shop(50, 'ak47'), shop(400, 'mg42'), shop(-10, 'glock', 'uzi')], [0, 0]), { near: ['glock', 'uzi', 'ak47'], far: ['mg42'] })
})

test('one step a frame while playing, many while resting', () => {
  const { supply, done, now } = bench()
  supply.want({ near: ['glock', 'uzi', 'ak47'], far: [] }, 0)
  supply.spend(16, false, now)
  assert.deepEqual([now(), done.size], [3, 0])
  supply.spend(16, false, now)
  assert.deepEqual([...done], ['glock'])
  supply.spend(16, true, now)
  assert.equal(done.size, 3)
})

test('slow frames are mostly left alone but the work still ends', () => {
  const { supply, done, now } = bench()
  supply.want({ near: ['glock'], far: [] }, 0)
  for (let i = 0; i < 4; i++) supply.spend(40, false, now)
  assert.equal(now(), 3)
  for (let i = 0; i < 4; i++) supply.spend(40, false, now)
  assert.ok(done.has('glock'))
})

test('guns for far shops are only made while resting', () => {
  const { supply, done, now } = bench(1)
  supply.want({ near: [], far: ['glock'] }, 0)
  for (let i = 0; i < 50; i++) supply.spend(16, false, now)
  assert.equal(done.size, 0)
  supply.spend(16, true, now)
  assert.ok(done.has('glock'))
})

test('only so many guns are kept, and never at the cost of a near one', () => {
  const { supply, done, freed, now } = bench(1, 0.1)
  const many = Array.from({ length: MOST + 3 }, (_, i) => `gun ${i}` as Gun)
  supply.want({ near: many, far: ['glock'] }, 0)
  supply.spend(16, true, now)
  assert.equal(done.size, MOST + 3)
  const near = many.slice(0, 2)
  for (let i = 0; i < 200; i++) supply.want({ near, far: [] }, 1)
  assert.equal(done.size, MOST)
  assert.equal(freed.length, 3)
  assert.ok(near.every((gun) => done.has(gun)))
})
