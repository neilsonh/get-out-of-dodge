import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { Passing } from './passing.ts'

test('a hand travels to its new place instead of jumping there', () => {
  const passing = new Passing()
  const [gun, side] = [new THREE.Vector3(0, 0, 0.5), new THREE.Vector3(0, -0.6, 0)]
  assert.equal(passing.mix(false, gun, 1 / 60), null)
  let last = gun
  let most = 0
  for (let i = 0; i < 20; i++) {
    const at = passing.mix(true, side, 1 / 60) ?? side
    most = Math.max(most, at.distanceTo(last))
    last = at
  }
  assert.ok(most < 0.15)
  assert.equal(passing.mix(true, side, 1 / 60), null)
})
