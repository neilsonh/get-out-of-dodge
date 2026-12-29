import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Pedals } from './pedals.ts'

const board = () => {
  const pedals = new Pedals()
  const keys = new Set<string>()
  return {
    pedals,
    down: (code: string, repeat = false) => {
      keys.add(code)
      pedals.press(code, repeat)
    },
    up: (code: string) => {
      keys.delete(code)
      pedals.lift(code)
    },
    read: () => pedals.read(keys),
  }
}

test('the pedal pressed last wins, and a stuck one does not come back', () => {
  const { down, up, read } = board()
  down('KeyW')
  assert.equal(read().throttle, 1)
  down('KeyS')
  assert.equal(read().throttle, -1)
  up('KeyS')
  assert.equal(read().throttle, 0)
  down('KeyW')
  assert.equal(read().throttle, 1)
})

test('letting go needs a fresh press, not a repeat', () => {
  const { pedals, down, read } = board()
  down('KeyW')
  down('KeyA')
  pedals.release()
  down('KeyW', true)
  assert.deepEqual(read(), { throttle: 0, steer: 0, brake: false, floor: false })
  down('KeyW')
  assert.equal(read().throttle, 1)
})

test('the handbrake beats the gas whichever came first', () => {
  const { down, up, read } = board()
  down('Space')
  down('KeyW')
  assert.deepEqual(read(), { throttle: 0, steer: 0, brake: true, floor: false })
  up('Space')
  assert.equal(read().throttle, 1)
})

test('steering follows the last side pressed and returns to the one still held', () => {
  const { down, up, read } = board()
  down('KeyA')
  down('KeyD')
  assert.equal(read().steer, -1)
  up('KeyD')
  assert.equal(read().steer, 1)
})

test('shift floors the gas for as long as it is held', () => {
  const { down, up, read } = board()
  down('KeyW')
  assert.equal(read().floor, false)
  down('ShiftLeft')
  assert.deepEqual(read(), { throttle: 1, steer: 0, brake: false, floor: true })
  up('ShiftLeft')
  assert.equal(read().floor, false)
})
