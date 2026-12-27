import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CAR, Field, WALL } from './field.ts'
import type { Point } from './town.ts'

const box = (x0: number, z0: number, x1: number, z1: number): Point[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]

test('a building blocks sight and a parked car does not', () => {
  const field = new Field(100, [box(-5, -5, 5, 5)], [box(20, -2, 22, 2)])
  assert.equal(field.clear(-15, 0, 15, 0), false)
  assert.equal(field.clear(12, 0, 30, 0), true)
  assert.equal(field.clear(12, 0, 30, 0, CAR), false)
})

test('crouching behind a car hides you from the far side only', () => {
  const field = new Field(100, [], [box(20, -2, 22, 2)])
  const low = (x: number) => field.clear(x, 0, 22.5, 0, WALL | CAR, 1.3)
  assert.equal(low(5), false)
  assert.equal(low(40), true)
})

test('following the field walks around a building to the target', () => {
  const field = new Field(100, [box(-10, -10, 10, 10)], [])
  field.toward(20, 0)
  let [x, z] = [-20, 0]
  for (let i = 0; i < 400 && Math.hypot(x - 20, z) > 1.5; i++) {
    const goal = field.next(x, z)
    assert.ok(goal)
    const long = Math.hypot(goal[0] - x, goal[1] - z) || 1
    x += ((goal[0] - x) / long) * 0.25
    z += ((goal[1] - z) / long) * 0.25
    assert.ok(Math.abs(x) > 9.9 || Math.abs(z) > 9.9)
  }
  assert.ok(Math.hypot(x - 20, z) <= 1.5)
})

test('a sealed courtyard cannot be reached', () => {
  const field = new Field(100, [box(-10, -10, 10, 10)], [])
  field.toward(20, 0)
  assert.equal(field.distance(0, 0), Infinity)
  assert.equal(field.next(0, 0), null)
})

test('a barricade is walked around when the detour is short and pushed through when it is not', () => {
  const street = [box(-40, -9, 40, -3), box(-40, 3, 40, 9)]
  const alley = new Field(100, street, [])
  alley.toward(20, 0)
  const open = alley.distance(-20, 0)
  alley.bar([0, -3], [0, 3], true)
  alley.toward(20, 0)
  assert.ok(alley.distance(-20, 0) > open + 20)
  alley.bar([0, -3], [0, 3], false)
  alley.toward(20, 0)
  assert.equal(alley.distance(-20, 0), open)
  const field = new Field(100, [], [])
  field.bar([0, -2], [0, 2], true)
  field.toward(20, 0)
  assert.ok(field.distance(-20, 0) < 50)
})

test('driving a car away clears only its own space', () => {
  const box = (x: number): [number, number][] => [[x, 0], [x + 2, 0], [x + 2, 4], [x, 4]]
  const [one, two] = [box(0), box(2.4)]
  const field = new Field(40, [], [one, two])
  field.unblock(one)
  assert.ok(!field.solid(0.2, 0.2) && field.solid(2.5, 0.5))
  field.unblock(two)
  assert.ok(!field.solid(2.5, 0.5))
})

test('hiding in a gap too narrow for the path grid still leaves a way to you', () => {
  const field = new Field(200, [box(-20, 1.1, 20, 6)], [box(-6, -2.5, 6, -0.6), box(5, -0.6, 6, 1.1), box(-6, -0.6, -5, 1.1)])
  field.toward(0, 0.25)
  assert.ok(field.distance(40, -30) < Infinity)
  assert.ok(field.next(0, -20))
})

test('someone boxed in by parked cars gets over them but never through a wall', () => {
  const cars = [box(-3, -3, 3, -2), box(-3, 2, 3, 3), box(-3, -3, -2, 3), box(2, -3, 3, 3)]
  const field = new Field(100, [], cars)
  field.toward(20, 0)
  assert.equal(field.next(0, 0), null)
  const out = field.escape(0, 0)
  assert.ok(out && field.next(...out) && Math.hypot(...out) < 5)
  assert.equal(field.escape(10, 0), null)
  const walled = new Field(100, cars, [])
  walled.toward(20, 0)
  assert.equal(walled.escape(0, 0), null)
})
