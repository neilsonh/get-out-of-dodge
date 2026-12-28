import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { handle, shaped } from './fingers.ts'
import { depth, shell, solidify } from './touch.ts'

const box = (shadow = true) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.1))
  mesh.castShadow = shadow
  return mesh
}

test('distance to a box is right outside it and negative inside', () => {
  const solid = solidify(shell(box()), new THREE.Vector3())
  assert.ok(Math.abs(depth(solid, 0.025, 0, 0) - 0.01) < 0.002)
  assert.ok(Math.abs(depth(solid, 0, 0.03, 0.01) - 0.01) < 0.002)
  assert.ok(depth(solid, 0.005, 0, 0) < -0.007)
  assert.ok(depth(solid, 0, 0, 0) < -0.01)
})

test('an open shell still knows its inside', () => {
  const mesh = box()
  mesh.geometry.setIndex([...mesh.geometry.index!.array].slice(6))
  assert.ok(depth(solidify(shell(mesh), new THREE.Vector3()), -0.01, 0, 0) < 0)
})

test('parts that cast no shadow are not solid and far points are clear', () => {
  assert.equal(shell(box(false)).length, 0)
  assert.ok(depth(solidify(shell(box()), new THREE.Vector3()), 0.5, 0, 0) > 0.02)
})

test('a hold shaped in steps matches one shaped at once', async () => {
  const [slow, quick] = [0, 1].map(() => handle(box(), new THREE.Vector3()))
  let pauses = 0
  await shaped([slow, undefined], async () => void pauses++)
  assert.ok(pauses > 0)
  assert.deepEqual(slow.solid!(), quick.solid!())
})
