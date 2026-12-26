import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { share, twist } from './joints.ts'

const total = (weights: Map<string, number>) => [...weights.values()].reduce((sum, amount) => sum + amount, 0)

test('skin at the elbow follows the elbow bone', () => {
  const weights = share(new Map([['UpperArm', 0.5], ['Forearm', 0.5]]), 0, 1)
  assert.ok(weights.get('Elbow')! > 0.99)
})

test('no weight is lost anywhere along the arm', () => {
  for (let i = 0; i <= 10; i++) {
    const mix = i / 10
    assert.ok(Math.abs(total(share(new Map([['UpperArm', 1 - mix], ['Forearm', mix]]), mix, 1 - mix)) - 1) < 1e-6)
  }
})

test('the wrist end of the forearm takes the whole twist and the elbow end none', () => {
  assert.equal(share(new Map([['Forearm', 1]]), 1, 1).get('Twist2'), 1)
  assert.equal(share(new Map([['Forearm', 1]]), 0, 1).get('Forearm'), 1)
})

test('twist reads the roll along the arm', () => {
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.7)
  assert.ok(Math.abs(twist(turn) - 0.7) < 1e-6)
})
