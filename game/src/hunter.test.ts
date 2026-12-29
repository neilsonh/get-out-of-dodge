import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Hunter, type Hunt, type Placed } from './hunter.ts'

const size = { half: 0.95, long: 4.9 }
const room: [number, number] = [-7, 7]
const run = (hunter: Hunter, prey: Placed, seconds: number, { others = [], each }: { others?: Placed[]; each?: (time: number) => void } = {}) => {
  for (let i = 0; i < seconds * 60; i++) {
    prey.far += prey.speed / 60
    for (const other of others) other.far += other.speed / 60
    const hunt: Hunt = { delta: 1 / 60, prey: { ...prey, half: 0.92, long: 4.7 }, others, room }
    hunter.update(hunt)
    each?.(i / 60)
  }
}

test('he catches a car at full speed, comes alongside and slams it again and again', () => {
  const prey = { far: 200, off: 1.8, speed: 36 }
  const hunter = new Hunter({ far: 60, off: 1.8, speed: 36 }, size, 1, () => 0.3)
  let [slams, last, touched] = [0, 'chase', 0]
  run(hunter, prey, 60, { each: () => {
    if (hunter.mood === 'slam' && last !== 'slam') slams++
    last = hunter.mood
    const gap = Math.abs(hunter.off - prey.off)
    if (Math.abs(hunter.far - prey.far) < 3) assert.ok(gap > 1.86)
    if (hunter.mood === 'slam' && gap < 1.9) {
      touched++
      hunter.settle()
    }
    assert.ok(hunter.off >= room[0] && hunter.off <= room[1])
  } })
  assert.ok(slams >= 4 && slams <= 14, String(slams))
  assert.ok(touched >= 4)
})

test('he takes the side with room', () => {
  const hunter = new Hunter({ far: 100, off: 0, speed: 30 }, size, 1, () => 0.1)
  run(hunter, { far: 180, off: -6.5, speed: 30 }, 4)
  assert.equal(hunter.side, 1)
})

test('he brakes when the car ahead stops, and does not slam a stopped car', () => {
  const prey = { far: 200, off: 1.8, speed: 0 }
  const hunter = new Hunter({ far: 60, off: 1.8, speed: 36 }, size, 1, () => 0.3)
  run(hunter, prey, 25, { each: () => assert.notEqual(hunter.mood, 'slam') })
  assert.ok(Math.abs(hunter.far - prey.far) < 6 && hunter.speed < 1.5)
})

test('he goes round traffic', () => {
  const slow = { far: 130, off: 1.8, speed: 27 }
  const hunter = new Hunter({ far: 60, off: 1.8, speed: 40 }, size, 1, () => 0.3)
  run(hunter, { far: 330, off: 1.8, speed: 36 }, 12, { others: [slow], each: () => assert.ok(Math.abs(hunter.far - slow.far) > 4.5 || Math.abs(hunter.off - slow.off) > 1.9) })
  assert.ok(hunter.far > slow.far)
})
