import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assist, BUTTONS, keyName, kindOf, Presses, tilt } from './stick.ts'

const values = (...held: string[]) => BUTTONS.map((button) => Number(held.includes(button)))

test('a resting stick does not drift and a pushed one reaches full speed', () => {
  assert.deepEqual(tilt(0.08, -0.06), [0, 0])
  const [x, y] = tilt(0, -1)
  assert.ok(Math.abs(x) < 1e-9 && y === -1)
  assert.ok(Math.hypot(...tilt(0.5, 0.2)) < Math.hypot(...tilt(0.8, 0.3)))
})

test('a press fires once and its length is known on release', () => {
  const presses = new Presses()
  presses.read(values('square'), 100)
  assert.ok(presses.fresh.has('square'))
  presses.read(values('square'), 300)
  assert.ok(!presses.fresh.has('square') && presses.length('square', 300) === 200)
  presses.read(values(), 350)
  assert.equal(presses.freed.get('square'), 250)
})

test('a half pulled trigger counts and a brushed one does not', () => {
  const presses = new Presses()
  presses.read([0, 0, 0, 0, 0, 0, 0.1, 0.5], 0)
  assert.ok(!presses.has('l2') && presses.has('r2'))
})

test('aim is pulled toward a close target only while playing', () => {
  const near = [{ yaw: 0.05, pitch: 0 }]
  assert.ok(assist(near, 0.016, true, false).yaw > 0)
  assert.equal(assist(near, 0.016, false, false).yaw, 0)
  assert.ok(assist(near, 0.016, false, true).yaw > assist(near, 0.016, true, false).yaw)
  assert.ok(assist(near, 0.016, true, true).yaw < 0.05)
})

test('aim is left alone when nobody is close to it', () => {
  assert.deepEqual(assist([{ yaw: 0.6, pitch: 0 }], 0.016, true, true), { slow: 1, yaw: 0, pitch: 0 })
})

test('labels follow the controller in use', () => {
  assert.equal(kindOf('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'sony')
  assert.equal(kindOf('Xbox Wireless Controller (Vendor: 045e)'), 'other')
  assert.equal(kindOf('54c-ce6-DualSense Wireless Controller'), 'sony')
  assert.equal(keyName('E', null), 'E')
  assert.equal(keyName('E', 'sony'), '✕')
})
