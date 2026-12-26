import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { eased } from './hold.ts'

test('a wrist never bends past its limit', () => {
  const forearm = new THREE.Vector3(0, 1, 0)
  const hand = eased(forearm, new THREE.Vector3(0, 0, 1), 0.4)
  assert.ok(Math.abs(hand.angleTo(forearm) - 0.4) < 1e-6)
})

test('a comfortable wrist is left alone', () => {
  const wanted = new THREE.Vector3(0, 0.2, 1).normalize()
  assert.ok(eased(new THREE.Vector3(0, 0, 1), wanted, 0.4).distanceTo(wanted) < 1e-9)
})
