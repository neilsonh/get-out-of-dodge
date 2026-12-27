import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { Fixed } from './fixed.ts'

test('things that never move are placed once and skipped after that', () => {
  const [scene, town, wall] = [new THREE.Scene(), new Fixed(), new THREE.Object3D()]
  wall.position.set(3, 0, 4)
  scene.add(town)
  town.add(wall)
  let asked = 0
  const own = wall.updateMatrixWorld
  wall.updateMatrixWorld = (force) => {
    asked++
    own.call(wall, force)
  }
  scene.updateMatrixWorld()
  assert.equal(asked, 0)
  assert.deepEqual(new THREE.Vector3().setFromMatrixPosition(wall.matrixWorld).toArray(), [3, 0, 4])
})
