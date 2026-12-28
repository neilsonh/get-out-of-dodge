import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve: (name, context, next) => {
    const file = name.startsWith('.') && context.parentURL ? new URL(`${name}.ts`, context.parentURL) : null
    return next(file && existsSync(fileURLToPath(file)) ? file.href : name, context)
  },
})

const { Footing, Gait, Settle } = await import('./gait.ts')

const STEP = 1 / 60
const still = { x: 0, z: 0, facing: 0, grounded: true, fall: 0, squat: 0, aim: 0, pitch: 0, locked: true, calm: 1, eyes: 0 }
const stood = (turn: number) => [1, -1].map((side) => ({ x: Math.cos(turn) * 0.12 * side, y: 0, z: -Math.sin(turn) * 0.12 * side, turn, high: 0 }))

test('feet stay put through a small turn and step round one at a time through a big one', () => {
  const footing = new Footing()
  const at = (turn: number) => {
    const goals = stood(turn)
    return footing.step(goals, STEP, { speed: 0, grounded: true }).map((off, i) => ({ x: goals[i].x + off.x, y: off.y, z: goals[i].z + off.z }))
  }
  const first = at(0)
  for (let i = 0; i < 30; i++) at(0.01 * i)
  for (const [i, foot] of at(0.3).entries()) assert.ok(Math.hypot(foot.x - first[i].x, foot.z - first[i].z) < 1e-6)
  let last = at(0.3)
  let up = 0
  for (let i = 0; i < 160; i++) {
    const now = at(Math.min(1.8, 0.3 + i * 0.03))
    up = Math.max(up, Math.max(...now.map(({ y }) => y)))
    assert.ok(now.some(({ y }, k) => y < 0.02 && Math.hypot(now[k].x - last[k].x, now[k].z - last[k].z) < 0.02))
    last = now
  }
  assert.ok(up > 0.03)
  for (const [i, goal] of stood(1.8).entries()) assert.ok(Math.hypot(last[i].x - goal.x, last[i].z - goal.z) < 0.09)
})

test('a planted foot does not slide while the body runs over it', () => {
  const footing = new Footing()
  const spots = Array.from({ length: 6 }, (_, i) => {
    const goals = [0, 1].map(() => ({ x: 0, y: 0, z: i * 0.02, turn: 0, high: 0.01 }))
    return goals[0].z + footing.step(goals, STEP, { speed: 5, grounded: true })[0].z
  })
  assert.ok(Math.max(...spots.slice(1)) - Math.min(...spots.slice(1)) < 1e-9)
})

test('the body leans into a start, back from a stop, and stands straight at rest', () => {
  const gait = new Gait()
  const run = (z: number, count: number) => {
    let far = 0
    for (let i = 0; i < count; i++) {
      gait.update(STEP, { ...still, z })
      if (Math.abs(gait.lean.z) > Math.abs(far)) far = gait.lean.z
    }
    return far
  }
  run(0, 20)
  assert.ok(run(9, 20) > 0.06)
  run(9, 90)
  assert.ok(run(0, 30) < -0.06)
  run(0, 120)
  assert.ok(Math.abs(gait.lean.z) < 0.002)
})

test('a landing sinks further from a longer fall and recovers', () => {
  const drop = (fall: number) => {
    const gait = new Gait()
    for (let i = 0; i < 30; i++) gait.update(STEP, { ...still, grounded: false, fall })
    let most = 0
    for (let i = 0; i < 90; i++) {
      gait.update(STEP, still)
      most = Math.max(most, gait.sink)
    }
    assert.ok(Math.abs(gait.sink) < 0.005)
    return most
  }
  assert.ok(drop(-9) > drop(-3) + 0.02)
})

test('first person gets none of the added body motion', () => {
  const gait = new Gait()
  gait.struck(1, 0, 1)
  for (let i = 0; i < 20; i++) gait.update(STEP, { ...still, z: 9, squat: 0.5, eyes: 1 })
  assert.ok([gait.lean.x, gait.lean.z, gait.hit, gait.loose, gait.shift.side].every((value) => Math.abs(value) < 1e-9))
  assert.equal(gait.squat, 0.5)
})

test('aim follows at once, and only changing what it follows is smoothed', () => {
  const settle = new Settle(15)
  settle.step(0, true, STEP)
  assert.equal(settle.step(1, true, STEP), 1)
  assert.ok(settle.step(2, false, STEP) < 1.2)
  let last = 0
  for (let i = 0; i < 60; i++) last = settle.step(2, false, STEP)
  assert.ok(Math.abs(last - 2) < 0.01)
})
