import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Spot } from './reload.ts'
import { bowed, closing, joining, letting, paced, staggered, Weight } from './weight.ts'

const SPOTS: Spot[] = ['home', 'raised', 'mag', 'pouch', 'pull', 'back', 'pushed', 'under', 'pressed', 'port', 'breech']

test('every reach starts and ends where its track says and never goes back', () => {
  for (const from of SPOTS) for (const to of SPOTS) {
    assert.ok(Math.abs(paced(from, to, 0)) < 1e-9 && Math.abs(paced(from, to, 1) - 1) < 1e-9, from + to)
    for (let i = 1; i <= 50; i++) assert.ok(paced(from, to, i / 50) >= paced(from, to, (i - 1) / 50) - 1e-9, from + to)
  }
})

test('a hand closes late, lets go early and bows only on the way', () => {
  assert.equal(closing(0.4), 0)
  assert.equal(closing(1), 1)
  assert.equal(letting(0), 1)
  assert.equal(letting(0.5), 0)
  assert.equal(bowed(0, 1) + bowed(1, 1), 0)
  assert.ok(bowed(0.5, 0.2) > 0.03)
})

test('fingers never all move together and all finish', () => {
  const half = [1, 2, 3, 4].map((finger) => staggered(0.5, finger))
  assert.equal(new Set(half).size, 4)
  for (const finger of [1, 2, 3, 4]) assert.deepEqual([staggered(0, finger), staggered(1, finger)], [0, 1])
})

test('the support hand has joined once the gun is up', () => {
  assert.equal(joining(0), 1)
  assert.equal(joining(1), 0)
})

test('seating a magazine pushes the gun up and it settles again', () => {
  const weight = new Weight()
  let most = 0
  for (let i = 0; i < 18; i++) {
    weight.step(1 / 60, { from: 'pouch', to: 'mag', raw: i / 18 }, 0)
    most = Math.max(most, weight.lift)
  }
  for (let i = 0; i < 20; i++) {
    weight.step(1 / 60, null, 0)
    most = Math.max(most, weight.lift)
  }
  assert.ok(most > 0.003)
  for (let i = 0; i < 120; i++) weight.step(1 / 60, null, 0)
  assert.ok(Math.abs(weight.lift) + Math.abs(weight.tip) + Math.abs(weight.cant) < 1e-3)
})
