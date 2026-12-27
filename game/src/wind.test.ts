import assert from 'node:assert/strict'
import { test } from 'node:test'
import { breathe, READY } from './wind.ts'

const STEP = 1 / 60
const hold = (from: { left: number; spent: boolean }, seconds: number) => {
  let breath = from
  const ran: boolean[] = []
  for (let time = 0; time < seconds; time += STEP) {
    ran.push(!breath.spent)
    breath = breathe(breath, !breath.spent, STEP)
  }
  return { breath, ran }
}

test('sprint comes back by itself with Shift still held', () => {
  const { ran } = hold({ left: 0, spent: true }, 6)
  const back = ran.indexOf(true) * STEP
  assert.ok(back > 1 && back < 1.4)
  assert.ok(ran.slice(ran.indexOf(true)).filter(Boolean).length * STEP > 1.5)
})

test('running dry stops the sprint until there is a real amount', () => {
  const dry = breathe({ left: 0.001, spent: false }, true, STEP)
  assert.deepEqual(dry, { left: 0, spent: true })
  assert.equal(breathe({ left: READY - 0.1, spent: true }, false, STEP).spent, true)
  assert.equal(breathe({ left: READY, spent: true }, false, STEP).spent, false)
})

test('empty to full takes four seconds', () => {
  let breath = { left: 0, spent: true }
  for (let i = 0; i < 4 * 60; i++) breath = breathe(breath, false, STEP)
  assert.ok(breath.left > 0.999)
})
