import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CRUISE, FAST, handle, still, type Motion } from './drift.ts'
import type { Controls } from './pedals.ts'

const free: Controls = { throttle: 0, steer: 0, brake: false, floor: false }
const cap = FAST * CRUISE

function run(from: Motion, controls: Partial<Controls>, seconds: number, step = 1 / 60) {
  let [motion, turned, x, z] = [from, 0, 0, 0]
  for (let i = 0; i < Math.round(seconds / step); i++) {
    const next = handle(motion, { ...free, ...controls }, [0, 0], true, FAST, cap, step)
    turned += next.turned
    x += (Math.sin(turned) * next.speed + Math.cos(turned) * next.side) * step
    z += (Math.cos(turned) * next.speed - Math.sin(turned) * next.side) * step
    motion = next
  }
  return { ...motion, turned, x, z }
}

test('a tap of gas nudges the car and holding it pulls away', () => {
  assert.ok(run(still(), { throttle: 1 }, 0.15).speed < 0.3)
  assert.ok(run(still(), { throttle: 1 }, 2).speed > 6)
})

test('gas alone cruises, and flooring it is quicker and goes to the top', () => {
  const [easy, hard] = [false, true].map((floor) => run(still(), { throttle: 1, floor }, 12).speed)
  assert.ok(easy > cap * 0.93 && easy <= cap)
  assert.ok(hard > FAST * 0.95)
  assert.ok(run(still(), { throttle: 1, floor: true }, 1).speed > run(still(), { throttle: 1 }, 1).speed * 1.5)
})

test('letting off rolls on, a tap of brake trims, and holding it slams', () => {
  assert.ok(run(still(15), {}, 1).speed > 11)
  const tapped = run(still(15), { throttle: -1 }, 0.15).speed
  assert.ok(tapped > 13 && tapped < 14.6)
  assert.ok(run(still(15), { throttle: -1 }, 1.4).speed < 0.5)
})

test('a slower car turns tighter, and braking into a corner tightens it more', () => {
  const [slow, quick] = [9, 21].map((speed) => {
    const { turned, speed: left } = run(still(speed), { steer: 1, throttle: 1, floor: speed > cap }, 0.8)
    return turned / left
  })
  assert.ok(slow > quick * 2)
  assert.ok(run(still(18), { steer: 1, throttle: -1 }, 0.7).turned > run(still(18), { steer: 1 }, 0.7).turned)
})

test('the handbrake swings the tail out while the car keeps sliding the way it was going', () => {
  const swung = run(still(16), { steer: 1, brake: true }, 0.8)
  const plain = run(still(16), { steer: 1 }, 0.8)
  assert.ok(swung.turned > plain.turned * 1.2)
  assert.ok(Math.abs(swung.side) > 5 && Math.abs(plain.side) < 2.5)
  const caught = run(swung, { throttle: 1, floor: true }, 1.2)
  assert.ok(Math.abs(caught.side) < 0.8 && caught.speed > 6)
})

test('a straight handbrake stops the car without a slide', () => {
  const stopped = run(still(20), { brake: true }, 1.3)
  assert.ok(stopped.speed < 0.1 && stopped.side === 0)
})

test('an empty tank still brakes and steers', () => {
  const dry = (throttle: number) => handle(still(10), { ...free, throttle, steer: 1 }, [0, 0], false, FAST, cap, 0.1)
  assert.ok(dry(1).speed < 10 && dry(-1).speed < dry(1).speed && dry(1).turned > 0)
})

test('it drives the same at 30 and 120 frames a second', () => {
  const [low, high] = [1 / 30, 1 / 120].map((step) => run(still(14), { steer: 1, throttle: 1 }, 2, step))
  assert.ok(Math.abs(low.turned - high.turned) < 0.12 && Math.abs(low.speed - high.speed) < 0.6)
})
