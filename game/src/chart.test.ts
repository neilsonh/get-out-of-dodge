import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLOSEST, coasted, farthest, Flick, kept, opening, panned, seenAt, spotAt, zoomed, type Chart, type Room } from './chart.ts'

const room: Room = { town: 1600, wide: 1000, tall: 800 }
const near = (a: number, b: number, off = 1e-6) => assert.ok(Math.abs(a - b) <= off, `${a} is not ${b}`)
const middle: Chart = { x: 40, z: -60, scale: 2 }

test('a point on screen and its place in town turn into each other', () => {
  const [x, z] = spotAt(middle, room, 130, 640)
  const [px, py] = seenAt(middle, room, x, z)
  near(px, 130)
  near(py, 640)
})

test('zooming keeps the place under the pointer still', () => {
  for (const levels of [0.2, 1, 2.5, -0.4]) {
    const before = spotAt(middle, room, 700, 250)
    const after = spotAt(zoomed(middle, room, levels, 700, 250), room, 700, 250)
    near(before[0], after[0])
    near(before[1], after[1])
  }
})

test('many small zooms equal one big one', () => {
  let chart = middle
  for (let i = 0; i < 20; i++) chart = zoomed(chart, room, 0.1, 600, 300)
  const once = zoomed(middle, room, 2, 600, 300)
  near(chart.x, once.x)
  near(chart.scale, once.scale)
})

test('the view never leaves the town and never goes past its closest or farthest', () => {
  const far = panned(middle, room, 1e6, -1e6)
  const [right] = spotAt(far, room, room.wide, 0)
  const [, top] = spotAt(far, room, 0, 0)
  near(right, 800)
  near(top, -800)
  assert.equal(zoomed(middle, room, 20).scale, CLOSEST)
  const whole = zoomed(middle, room, -20)
  assert.equal(whole.scale, farthest(room))
  near(whole.x, 0)
  near(whole.z, 0)
})

test('the map opens close enough to read but never smaller than the town', () => {
  assert.ok(opening(room) > farthest(room))
  const huge = { town: 1600, wide: 5000, tall: 4000 }
  assert.equal(opening(huge), farthest(huge))
  assert.deepEqual(kept({ x: 9, z: 9, scale: 1 }, huge), { x: 0, z: 0, scale: 2.5 })
})

test('a flick carries on and a drag that stopped first does not', () => {
  const flick = new Flick()
  for (let at = 0; at <= 100; at += 10) flick.mark(at * 2, 0, at)
  const [speed] = flick.thrown(105)
  assert.ok(speed > 1500 && speed <= 2000, `${speed}`)
  for (let at = 0; at <= 100; at += 10) flick.mark(at * 2, 0, at)
  assert.deepEqual(flick.thrown(300), [0, 0])
  assert.deepEqual(flick.thrown(301), [0, 0])
})

test('coasting covers the same ground at any frame rate and comes to rest', () => {
  const far = (frame: number) => {
    let [speed, total]: [[number, number], number] = [[1200, 0], 0]
    for (let i = 0; i < 10000 && speed[0]; i++) {
      const step = coasted(speed, frame)
      total += step.moved[0]
      speed = step.speed
    }
    assert.equal(speed[0], 0)
    return total
  }
  near(far(1 / 60), far(1 / 144), 6)
})
