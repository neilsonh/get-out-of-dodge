import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Field } from './field.ts'
import { choose, MIDDLE, Tactics, turning, type Trooper } from './tactics.ts'
import type { Point } from './town.ts'
import { Ways } from './ways.ts'

const box = (x0: number, z0: number, x1: number, z1: number): Point[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
const surveyed = (field: Field, middle: Point) => {
  const ways = new Ways(field, middle)
  let slices = 0
  for (const _ of ways.survey()) slices++
  return { ways, slices }
}
const alley = (shut = false) => new Field(240, [box(-30, -40, -3, 40), box(3, -40, 30, 40), ...(shut ? [box(-4, 30, 4, 34)] : [])], [])

test('an alley has two ways in, a dead end one, and an open field one', () => {
  assert.equal(surveyed(alley(), [0, 0]).ways.entries.length, 2)
  assert.equal(surveyed(alley(true), [0, 18]).ways.entries.length, 1)
  assert.equal(surveyed(new Field(240, [], []), [0, 0]).ways.entries.length, 1)
})

test('parked cars do not split one way in into two', () => {
  const field = new Field(240, [box(-30, -40, -8, 40), box(8, -40, 30, 40), box(-9, 30, 9, 34)], [box(-1, -16, 1, -11)])
  assert.equal(surveyed(field, [0, 10]).ways.entries.length, 1)
})

test('a route through the far way in goes around the building and never through the near one', () => {
  const field = alley()
  const { ways } = surveyed(field, [0, 0])
  const far = ways.nearest(Math.atan2(0, 1))
  let [x, z] = [2, -46]
  let around = false
  for (let i = 0; i < 1200 && Math.hypot(x, z) > 2; i++) {
    const goal = ways.next(far, x, z)
    assert.ok(goal)
    const long = Math.hypot(goal[0] - x, goal[1] - z) || 1
    x += ((goal[0] - x) / long) * 0.25
    z += ((goal[1] - z) / long) * 0.25
    around ||= Math.abs(x) > 29
    assert.ok(Math.abs(x) < 3.1 || Math.abs(x) > 29.9 || Math.abs(z) > 39.9)
  }
  assert.ok(Math.hypot(x, z) <= 2 && around)
})

test('the survey is spread over many small steps', () => {
  assert.ok(surveyed(alley(), [0, 0]).slices > 30)
})

test('cops only turn from the middle rounds on, towards the emptier way, and not for a long walk', () => {
  assert.equal(turning(MIDDLE - 1), 0)
  assert.equal(choose([40, 60], [3, 0], 0, MIDDLE - 1), 0)
  assert.equal(choose([40, 60], [3, 0], 0, MIDDLE), 1)
  assert.equal(choose([40, 60], [0, 3], 0, MIDDLE), 0)
  assert.equal(choose([40, 60], [3, 0], 0.99, MIDDLE), 0)
  assert.equal(choose([40, 280], [3, 0], 0, MIDDLE), 0)
})

const trooper = (x: number, z: number, plated = false): Trooper => ({ standing: true, post: null, plated, sees: false, order: null, position: { x, z } })
const settle = (tactics: Tactics, cops: Trooper[], barriers: Point[] = [], level = MIDDLE) => {
  for (let i = 0; i < 330; i++) tactics.update(1 / 60, level, [0, 18], [0, 18], cops, barriers)
}

test('after a mine goes off near a cop the cops there rush in, then the shield leads and the others stay behind it', () => {
  const tactics = new Tactics(alley(true))
  const [shield, near, back] = [trooper(0, -30, true), trooper(1, -20), trooper(0, -42)]
  const cops = [shield, near, back]
  settle(tactics, cops)
  assert.ok(!shield.order!.lead && !near.order!.hold)
  tactics.heard([0, 8], cops, MIDDLE)
  assert.ok(tactics.due)
  for (let i = 0; i < 30; i++) tactics.update(1 / 60, MIDDLE, [0, 18], [0, 18], cops, [])
  assert.ok(shield.order!.lead)
  assert.ok(!near.order!.hold)
  for (let i = 0; i < 260; i++) tactics.update(1 / 60, MIDDLE, [0, 18], [0, 18], cops, [])
  assert.ok(near.order!.hold)
  assert.ok(!back.order!.hold)
  for (let i = 0; i < 600; i++) tactics.update(1 / 60, MIDDLE, [0, 18], [0, 18], cops, [])
  assert.ok(!near.order!.hold)
})

test('nobody learns about a mine that no cop was near, or in the early rounds', () => {
  const tactics = new Tactics(alley())
  tactics.heard([0, 8], [trooper(0, 70)], MIDDLE)
  tactics.heard([0, 8], [trooper(0, 12)], MIDDLE - 1)
  assert.ok(!tactics.due)
})

test('barricades can be seen, so a shield leads there without a blast', () => {
  const tactics = new Tactics(alley(true))
  const cops = [trooper(0, -30, true), trooper(1, -20)]
  settle(tactics, cops, [[0, 8]])
  assert.ok(cops[0].order!.lead)
})

test('walking away from the spot drops the orders', () => {
  const tactics = new Tactics(alley(true))
  const cops = [trooper(0, -30)]
  settle(tactics, cops)
  assert.ok(cops[0].order)
  tactics.update(1 / 60, MIDDLE, [0, 5], [0, 5], cops, [])
  assert.equal(cops[0].order, null)
})

test('a cop that gets nowhere on its route goes back to the usual one', () => {
  const tactics = new Tactics(alley(true))
  const cops = [trooper(0, -30, true)]
  settle(tactics, cops, [[0, 8]])
  assert.ok(cops[0].order!.next(0, -30))
  settle(tactics, cops, [[0, 8]])
  settle(tactics, cops, [[0, 8]])
  assert.equal(cops[0].order!.next(0, -30), null)
})

test('new cops can start on the quieter side of a held alley, and never do in the early rounds', () => {
  const tactics = new Tactics(alley())
  const cops = [trooper(0, -46), trooper(1, -47)]
  for (let i = 0; i < 330; i++) tactics.update(1 / 60, MIDDLE - 0.01, [0, 0], [0, 0], cops, [])
  const spots: { spot: Point }[] = [{ spot: [0, -50] }, { spot: [0, 50] }]
  assert.equal(tactics.from(spots, cops, MIDDLE, 0).length, 2)
  for (let i = 0; i < 330; i++) tactics.update(1 / 60, MIDDLE, [0, 0], [0, 0], cops, [])
  const way = tactics.ways!.nearest(Math.PI)
  for (const cop of cops) cop.order = { ...cop.order!, way }
  assert.deepEqual(tactics.from(spots, cops, MIDDLE, 0), [{ spot: [0, 50] }])
  assert.equal(tactics.from(spots, cops, MIDDLE - 1, 0).length, 2)
})
