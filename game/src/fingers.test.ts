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

const pointing = (side: number, thumb: number) => {
  const hand = new THREE.Group()
  const digit = (z: number) => {
    const chain = [0.09, 0.04, 0.025].map((x) => new THREE.Object3D().translateX(x))
    chain[0].position.z = z * side
    hand.add(chain[0])
    chain[0].add(chain[1])
    chain[1].add(chain[2])
    return chain.map((bone) => ({ bone, rest: new THREE.Quaternion() }))
  }
  const fingers = [-0.03, -0.01, 0.01, 0.03].map(digit)
  wrap(hand, fingers, digit(-0.04), { matrixWorld: new THREE.Matrix4() }, {
    frame: new THREE.Matrix4(), section: { y: 0, wide: 0.016, tall: 0.022 }, palm: new THREE.Vector3(), along: new THREE.Vector3(0, 0, 1), across: new THREE.Vector3(0, 1, 0),
    thumb: new THREE.Vector3(thumb, 0, 0), trigger: new THREE.Vector3(side * 0.02, 0.03, -0.03),
  }, true)
  return fingers[0].flatMap(({ bone }) => bone.quaternion.toArray())
}

test('the trigger finger reaches the same way whichever side the thumb lies', () => {
  for (const side of [1, -1]) assert.deepEqual(pointing(side, 0.03), pointing(side, -0.03))
})
