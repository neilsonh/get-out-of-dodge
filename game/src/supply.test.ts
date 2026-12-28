import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Gun } from './goods.ts'
import { around, Supply } from './supply.ts'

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

test('the nearest shop comes first and far ones do not count', () => {
  const shop = (x: number, ...guns: Gun[]) => ({ door: [x, 0] as [number, number], goods: [{}, ...guns.map((gun) => ({ gun }))] })
  assert.deepEqual(around([shop(50, 'ak47'), shop(400, 'mg42'), shop(-10, 'glock', 'uzi')], [0, 0]), ['glock', 'uzi', 'ak47'])
})

test('one step a frame while playing, many while resting', () => {
  const { supply, done, now } = bench()
  supply.want(['glock', 'uzi', 'ak47'], 0)
  supply.spend(16, false, now)
  assert.deepEqual([now(), done.size], [3, 0])
  supply.spend(16, false, now)
  assert.deepEqual([...done], ['glock'])
  supply.spend(16, true, now)
  assert.equal(done.size, 3)
})

test('slow frames are mostly left alone but the work still ends', () => {
  const { supply, done, now } = bench()
  supply.want(['glock'], 0)
  for (let i = 0; i < 4; i++) supply.spend(40, false, now)
  assert.equal(now(), 3)
  for (let i = 0; i < 4; i++) supply.spend(40, false, now)
  assert.ok(done.has('glock'))
})

test('guns left behind are let go after a while, wanted ones never', () => {
  const { supply, freed, now } = bench(1)
  supply.want(['glock', 'uzi'], 0)
  supply.spend(16, true, now)
  for (let i = 0; i < 200; i++) supply.want(['glock'], 1)
  assert.deepEqual(freed, ['uzi'])
})
