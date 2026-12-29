import assert from 'node:assert/strict'
import { test } from 'node:test'
import { banked, clipped, Corridor, profile, spans } from './grade.ts'
import type { Line } from './stretch.ts'
import type { Point } from './town'

const straight: Point[] = Array.from({ length: 101 }, (_, i): Point => [0, i * 10 - 500])
const hills = (x: number, z: number) => 100 + Math.sin(z / 25) * 6 + x * 0.1
const line = (points: Point[], more: Partial<Line> = {}): Line => ({ points, kind: 'secondary', oneway: false, ramp: false, bridge: false, ...more })

test('the road rides smoother than the land', () => {
  const high = profile(straight, hills, () => false)
  for (let far = 200; far < 800; far += 10) assert.ok(Math.abs(high(far + 10) - high(far)) < 0.9)
})

test('a bridge crosses a river without dipping into it', () => {
  const river = (_: number, z: number) => (Math.abs(z) < 60 ? 60 : 100)
  const high = profile(straight, river, (_, z) => Math.abs(z) < 80)
  assert.ok(Math.abs(high(500) - 100) < 0.5)
})

test('land is level on the road and untouched far from it', () => {
  const corridor = new Corridor([{ points: straight, half: 5 }], hills, () => false)
  const middle = corridor.shape(0, 0, hills(0, 0))
  assert.ok(Math.abs(corridor.shape(7, 0, hills(7, 0)) - middle) < 0.7)
  assert.equal(corridor.shape(90, 0, hills(90, 0)), hills(90, 0))
  assert.ok(corridor.near(20, 0)!.gap === 15 && corridor.near(200, 0) === null)
})

test('side roads stop before the highway', () => {
  const corridor = new Corridor([{ points: straight, half: 5 }], () => 0, () => false)
  const pieces = clipped(line([[-100, 0], [100, 0]]), corridor, 9)
  assert.equal(pieces.length, 2)
  assert.ok(pieces.flat().every(([x]) => Math.abs(x) >= 14))
})

test('a road over the highway gets a bridge with a slope up to it', () => {
  const corridor = new Corridor([{ points: straight, half: 5 }], () => 0, () => false)
  const [span, ...rest] = spans([line([[-150, 0], [150, 0]], { bridge: true })], corridor, () => 4)
  assert.equal(rest.length, 0)
  assert.ok(span.high > 6 && span.long > 28 && span.long < 36)
  assert.equal(banked(0, 0, 0, [span], 0), 0)
  assert.ok(banked(24, 0, 0, [span], 19) > 5)
  assert.ok(banked(60, 0, 0, [span], 55) < banked(30, 0, 0, [span], 25))
  assert.equal(banked(60, 90, 0, [span], 55), 0)
})
