import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { Mien, type Feeling } from './face.ts'

const CALM: Feeling = { effort: 0, pain: 0, strain: 0 }
const AHEAD = { yaw: 0, pitch: 0 }
const dice = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const run = (mien: Mien, seconds: number, feeling = CALM, look = AHEAD, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    mien.step(1 / 60, feeling, look)
    each?.()
  }
}

test('blinks every few seconds and each blink closes fully and is over quickly', () => {
  const mien = new Mien(dice())
  let [blinks, closed, most] = [0, 0, 0]
  let last = 0
  run(mien, 60, CALM, AHEAD, () => {
    if (last <= 0.05 && mien.blink > 0.05) blinks++
    if (mien.blink > 0.05) closed++
    most = Math.max(most, mien.blink)
    last = mien.blink
  })
  assert.ok(blinks >= 10 && blinks <= 30, String(blinks))
  assert.ok(most > 0.9)
  assert.ok(closed / blinks < 16)
})

test('the eyes go where the player looks but never past what an eye can turn', () => {
  const mien = new Mien(dice())
  run(mien, 0.5, CALM, { yaw: 0.25, pitch: 0.1 })
  assert.ok(Math.abs(mien.gaze.yaw - 0.25) < 0.14)
  run(mien, 0.5, CALM, { yaw: 3, pitch: -2 })
  assert.ok(Math.abs(mien.gaze.yaw) <= 0.421 && Math.abs(mien.gaze.pitch) <= 0.261)
})

test('pain shuts the eyes at once and lets go within two seconds', () => {
  const mien = new Mien(dice())
  run(mien, 0.15, { ...CALM, pain: 1 })
  assert.ok(mien.shut > 0.95)
  run(mien, 2)
  assert.ok(mien.felt.pain < 0.01)
})

test('a calm face keeps every part but the lids where it was', () => {
  const mien = new Mien(dice())
  run(mien, 3)
  for (const part of ['InnerEyebrow', 'MouthCorner', 'Nose', 'BottomLip']) assert.equal(mien.move(part, new THREE.Vector3()).length(), 0)
  assert.equal(mien.jaw, 0)
})
