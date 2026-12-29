import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { apart, wrap } from './fingers.ts'

const stock = { y: 0.02, wide: 0.02, tall: 0.03 }

test('a point on the side of the stock touches it', () => {
  assert.ok(Math.abs(apart(0.02, 0.02, stock)) < 1e-9)
  assert.ok(Math.abs(apart(0, -0.01, stock)) < 1e-9)
})

test('points outside are apart and points inside are not', () => {
  assert.ok(Math.abs(apart(0.03, 0.02, stock) - 0.01) < 1e-9)
  assert.ok(apart(0.005, 0.02, stock) < 0)
  assert.ok(apart(0, 0.02, stock) < 0)
})

test('fingers close round a handle and stop on it', () => {
  const hand = new THREE.Group()
  const digit = (z: number) => {
    const chain = [0.09, 0.04, 0.025].map((x) => new THREE.Object3D().translateX(x))
    chain[0].position.z = z
    hand.add(chain[0])
    chain[0].add(chain[1])
    chain[1].add(chain[2])
    return chain.map((bone) => ({ bone, rest: new THREE.Quaternion() }))
  }
  const fingers = [-0.03, -0.01, 0.01, 0.03].map(digit)
  hand.position.set(0.032, -0.07, 0)
  hand.rotation.z = Math.PI / 2
  hand.updateMatrixWorld(true)
  const section = { y: 0, wide: 0.016, tall: 0.022 }
  wrap(hand, fingers, digit(-0.04), { matrixWorld: new THREE.Matrix4() }, { frame: new THREE.Matrix4(), section, palm: new THREE.Vector3(), along: new THREE.Vector3(0, 1, 0), across: new THREE.Vector3(0, 0, 1), thumb: new THREE.Vector3(-0.02, 0, 0) }, true)
  for (const [, middle, last] of fingers) {
    assert.ok(middle.bone.quaternion.z > 0.1)
    const tip = last.bone.localToWorld(new THREE.Vector3(0.022, 0, 0))
    assert.ok(apart(tip.x, tip.y, section) < 0.02 && apart(tip.x, tip.y, section) > 0, `${tip.toArray()}`)
  }
})
