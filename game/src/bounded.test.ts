import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { bounded } from './bounded.ts'

function someone() {
  const body = new THREE.Group()
  const mesh = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
  const bone = new THREE.Bone()
  mesh.rotation.x = -Math.PI / 2
  body.add(mesh, bone)
  body.scale.setScalar(0.01)
  mesh.bind(new THREE.Skeleton([bone]))
  return { body, mesh, bone }
}

test('a person is skipped behind the camera and drawn as soon as any part could show', () => {
  const { body, mesh } = someone()
  bounded(body)
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 500)
  camera.updateMatrixWorld()
  const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
  const shows = (x: number, y: number, z: number) => {
    body.position.set(x, y, z)
    body.updateMatrixWorld()
    return view.intersectsObject(mesh)
  }
  assert.ok(mesh.frustumCulled)
  assert.equal(shows(0, -1.6, 10), false)
  assert.equal(shows(0, -1.6, -10), true)
  assert.equal(shows(0, -1.6, 1), true)
  assert.equal(shows(15.5, -1.6, -10), true)
})

test('a hidden person is not worked out until shown again', () => {
  const { body, bone } = someone()
  bounded(body)
  body.visible = false
  body.position.x = 7
  body.updateMatrixWorld()
  assert.equal(bone.matrixWorld.elements[12], 0)
  body.visible = true
  body.updateMatrixWorld()
  assert.equal(bone.matrixWorld.elements[12], 7)
})
