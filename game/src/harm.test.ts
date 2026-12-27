import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Pockets } from './goods.ts'
import { bearing, BLEED, dent, HARM, REST } from './harm.ts'

const even = () => 0.5
const always = () => 0
const never = () => 0.999

test('four baton hits put a new player down and three never do', () => {
  const pockets = new Pockets()
  for (let i = 0; i < 3; i++) pockets.suffer('baton', 1, never)
  assert.ok(pockets.health > 0)
  const steady = new Pockets()
  for (let i = 0; i < 4; i++) steady.suffer('baton', 1, even)
  assert.equal(steady.health, 0)
})

test('swat rounds hurt more than pistol rounds, and armor takes a third off', () => {
  assert.ok(HARM.rifle.damage > HARM.pistol.damage)
  const [bare, armored] = [new Pockets(), new Pockets()]
  armored.perks.add('numb')
  assert.ok(Math.abs(armored.suffer('rifle', 1, even) / bare.suffer('rifle', 1, even) - 0.67) < 0.001)
})

test('a crash hurts by speed and never kills', () => {
  assert.deepEqual([dent(5), dent(23)], [0, 1])
  assert.ok(dent(18) > dent(12))
  const pockets = new Pockets()
  for (let i = 0; i < 9; i++) pockets.suffer('crash', 1, even)
  assert.equal(pockets.health, HARM.crash.spares)
  pockets.health = 4
  assert.equal(pockets.suffer('crash', 1, even), 0)
})

test('batons bruise, bullets can bleed', () => {
  const pockets = new Pockets()
  pockets.suffer('baton', 1, always)
  assert.equal(pockets.bleeding, 0)
  pockets.suffer('pistol', 1, never)
  assert.equal(pockets.bleeding, 0)
  pockets.suffer('pistol', 1, always)
  assert.equal(pockets.bleeding, BLEED.lasts)
})

test('bleeding drips, blocks healing, stops by itself, and never kills', () => {
  const pockets = Object.assign(new Pockets(), { health: 45, bleeding: BLEED.lasts })
  pockets.rest(10, 99)
  assert.equal(pockets.health, 35)
  for (let i = 0; i < 40; i++) pockets.rest(1, 0)
  assert.deepEqual([pockets.bleeding, pockets.health], [0, 15])
  Object.assign(pockets, { health: 12, bleeding: BLEED.lasts })
  for (let i = 0; i < 40; i++) pockets.rest(1, 0)
  assert.equal(pockets.health, BLEED.spares)
})

test('health comes back by itself only to half, and only after a quiet moment', () => {
  const pockets = Object.assign(new Pockets(), { health: 10 })
  pockets.rest(1, REST.after - 1)
  assert.equal(pockets.health, 10)
  for (let i = 0; i < 20; i++) pockets.rest(1, REST.after + 1)
  assert.equal(pockets.health, 50)
  pockets.health = 80
  pockets.rest(1, 99)
  assert.equal(pockets.health, 80)
})

test('a hit is marked on the side it came from', () => {
  const near = (value: number, wanted: number) => assert.ok(Math.abs(Math.sin(value) - Math.sin(wanted)) < 1e-9 && Math.abs(Math.cos(value) - Math.cos(wanted)) < 1e-9)
  near(bearing(0, 0, -5), 0)
  near(bearing(0, 5, 0), Math.PI / 2)
  near(bearing(0, 0, 5), Math.PI)
  near(bearing(Math.PI / 2, -5, 0), 0)
  near(bearing(Math.PI / 2, 0, -5), Math.PI / 2)
})
