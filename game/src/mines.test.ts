import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BURST, down, faces, lean, patient, PLANT, reached, spotFor, TRIP, tripped, type Lot } from './mines.ts'
import { tread } from './tread.ts'

const mine = { x: 10, y: 2, z: 20, way: [0, 1] as [number, number] }
const open = () => true
const lot: Lot = { solid: () => false, walled: () => false, open, street: () => false }

test('only what walks into the front sets it off', () => {
  const at = (x: number, z: number, y = 2) => tripped(mine, { x, y, z }, open)
  assert.deepEqual([at(10, 22), at(11, 22.4), at(10, 18), at(12, 20), at(10, 24)], [true, true, false, false, false])
  assert.equal(at(10, 22, 6), false)
  assert.equal(tripped(mine, { x: 10, y: 2, z: 22 }, () => false), false)
})

test('the blast goes forward, never to the side or back', () => {
  const hit = (x: number, z: number) => faces(mine, x, z, BURST.far, BURST.half)
  assert.deepEqual([hit(10, 27), hit(13, 25), hit(10, 19.3), hit(12, 20), hit(10, 29)], [true, true, false, false, false])
  assert.ok(BURST.far > TRIP.far && BURST.half > TRIP.half)
})

test('it lets the head of a train come close when more are right behind, and never waits for one alone', () => {
  const [lead, next, third, far] = [{ x: 10, z: 22.8 }, { x: 11, z: 24 }, { x: 9.5, z: 24.2 }, { x: 10, z: 27 }]
  assert.deepEqual([[lead], [lead, far], [lead, next, third, far], [{ x: 10, z: 21.1 }, far]].map((train) => patient(mine, train)), [false, true, false, false])
})

test('it goes down ahead of the player, closer when there is less room, and nowhere it does not fit', () => {
  const near = spotFor([0, 0], 0, lot, [])!
  assert.ok(near.z < -0.5 && near.z > -1 && Math.abs(near.x) < 1e-9)
  assert.deepEqual(near.way.map(Math.round), [-0, -1])
  assert.ok(spotFor([0, 0], 0, { ...lot, walled: (_, z) => z < -0.6 }, [])!.z > near.z)
  for (const shut of [{ solid: open }, { walled: open }, { street: open }, { open: () => false }]) assert.equal(spotFor([0, 0], 0, { ...lot, ...shut }, []), null)
  assert.equal(spotFor([0, 0], 0, lot, [{ x: 0, z: -0.7 }]), null)
})

test('it leans with the ground', () => {
  assert.deepEqual(lean(() => 5, 0, 0).map(Math.abs), [0, 1, 0])
  const [x, y, z] = lean((px) => px * 0.5, 3, 4)
  assert.ok(x < -0.4 && y > 0.85 && Math.abs(z) < 1e-9)
})

test('the player goes down, lets go on the ground and comes back up', () => {
  assert.deepEqual([down(0), down(PLANT.touch), down(PLANT.long)], [0, 1, 0])
  assert.deepEqual([reached(0), reached(PLANT.let), reached(PLANT.long)], [0, 1, 0])
  assert.ok(PLANT.touch < PLANT.set && PLANT.set < PLANT.let)
})

test('it stands on the walk, the road or the bare ground as each is drawn', () => {
  const over = (from: number, to: number) => (x: number) => x >= from && x < to
  const laid = tread({ raised: (x) => Number(over(0, 5)(x)), road: over(5, 10), path: over(10, 12), street: () => true })
  assert.deepEqual([2, 7, 11, 20].map((x) => laid(x, 0)), [0.27, 0.09, 0.09, 0])
  const plain = tread({ raised: null, road: over(5, 10), path: () => false, street: over(2, 13) })
  assert.deepEqual([7, 12, 20].map((x) => plain(x, 0)), [0.09, 0.27, 0])
})
