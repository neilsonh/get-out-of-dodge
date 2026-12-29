import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Field } from './field.ts'
import type { Point } from './town.ts'
import { Train, type Follower } from './train.ts'

const cop = (x: number, z: number): Follower => ({ standing: true, post: null, tail: null, order: null, position: { x, z } })
const line = (a: Point, b: Point): Point[] => {
  const count = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2)
  return Array.from({ length: count }, (_, i): Point => [a[0] + ((b[0] - a[0]) * i) / count, a[1] + ((b[1] - a[1]) * i) / count])
}
const lead = (train: Train, path: Point[], cops: Follower[], pace = 5) => {
  for (const at of path) {
    train.update(1 / 30, at, true, cops)
    for (const { tail, position } of cops) {
      const goal = tail?.next(position.x, position.z)
      if (!goal) continue
      const long = Math.hypot(goal[0] - position.x, goal[1] - position.z) || 1
      position.x += ((goal[0] - position.x) / long) * (pace / 30)
      position.z += ((goal[1] - position.z) / long) * (pace / 30)
    }
  }
}
const block: Point[] = [[-20, -20], [20, -20], [20, 20], [-20, 20]]

test('a cop falls in behind and goes round the corner the player took instead of cutting across', () => {
  const train = new Train(new Field(200, [], []))
  const last = cop(-60, 1)
  lead(train, [...line([-60, 0], [0, 0]), ...line([0, 0], [0, 40])], [last])
  assert.ok(last.tail && train.moving && train.size === 1)
  const { x, z } = last.position
  assert.ok(Math.abs(z) < 3.5 || Math.abs(x) < 3.5, `${x} ${z}`)
})

test('the old lap of a loop is not joined ahead of the player', () => {
  const train = new Train(new Field(200, [block], []))
  const lap: Point[] = [...line([-25, -25], [25, -25]), ...line([25, -25], [25, 25]), ...line([25, 25], [-25, 25]), ...line([-25, 25], [-25, -25])]
  const early = cop(24, -10)
  lead(train, lap, [])
  lead(train, line([-25, -25], [-5, -25]), [early])
  assert.equal(early.tail, null)
})

test('nobody joins through a wall or behind a player who stands still', () => {
  const walled = new Train(new Field(200, [[[-40, 2], [40, 2], [40, 2.5], [-40, 2.5]]], []))
  const over = cop(0, 4)
  lead(walled, line([-30, 0], [20, 0]), [over])
  assert.equal(over.tail, null)
  const still = new Train(new Field(200, [], []))
  const near = cop(-3, 0)
  lead(still, Array.from({ length: 200 }, (): Point => [0, 0]), [near])
  assert.ok(!still.moving && !near.tail && !still.seeds().length && !still.behind(20))
})

test('cops lose the trail where the player was last seen, and driving off ends the train', () => {
  const train = new Train(new Field(300, [], []))
  const last = cop(-60, 1)
  lead(train, line([-60, 0], [0, 0]), [last])
  for (const at of line([0, 0], [80, 0])) {
    train.update(1 / 30, at, false, [last])
    const goal = last.tail?.next(last.position.x, last.position.z)
    if (goal) [last.position.x, last.position.z] = goal
  }
  assert.ok(!last.tail && last.position.x < 3)
  lead(train, line([80, 0], [100, 0]), [last])
  train.halt([last])
  assert.ok(!train.moving && !last.tail && train.size === 0)
})

test('those still coming are led to the trail behind the player, not in front', () => {
  const field = new Field(300, [], [])
  const train = new Train(field)
  lead(train, line([-60, 0], [20, 0]), [])
  field.toward(20, 0, train.seeds())
  assert.ok(field.distance(-60, 0) > field.distance(5, 0) && field.distance(8, 0) < field.distance(20, 0))
  assert.ok(train.ahead([50, 0]) && !train.ahead([-20, 5]))
  assert.ok(Math.abs(train.behind(25)![0] + 5) < 2)
})
