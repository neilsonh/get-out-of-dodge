import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { Chunks, type Vec } from './mesh.ts'

const [WHITE, UP] = [new THREE.Color('#ffffff'), [0, 1, 0] as Vec]
const square = (x: number): [Vec, Vec, Vec, Vec] => [[x, 0, 0], [x + 1, 0, 0], [x + 1, 0, 1], [x, 0, 1]]

test('fine edges are drawn near the player and left out far away', () => {
  const [scene, chunks] = [new THREE.Group(), new Chunks()]
  const batch = chunks.at(0, 0)
  batch.fine = true
  batch.quad(...square(0), UP, WHITE, 1, 0, 1)
  batch.fine = false
  batch.quad(...square(4), UP, WHITE, 1, 0, 1)
  const sharpen = chunks.addTo(scene, new THREE.MeshBasicMaterial(), false)
  const { geometry } = scene.children[0] as THREE.Mesh
  sharpen(50, 0)
  assert.equal(geometry.drawRange.count, Infinity)
  sharpen(400, 0)
  assert.equal(geometry.drawRange.count, 6)
  const { index } = geometry
  const kept = Array.from({ length: 6 }, (_, i) => geometry.getAttribute('position').getX(index!.getX(i)))
  assert.ok(kept.every((x) => x >= 4))
})

test('the working copy of a town is let go once it is drawn', () => {
  const [scene, chunks] = [new THREE.Group(), new Chunks()]
  chunks.at(0, 0).quad(...square(0), UP, WHITE, 1, 0, 1)
  chunks.addTo(scene, new THREE.MeshBasicMaterial(), false)
  chunks.addTo(scene, new THREE.MeshBasicMaterial(), false)
  assert.equal(scene.children.length, 1)
})
