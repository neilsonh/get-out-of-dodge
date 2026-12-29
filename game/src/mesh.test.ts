import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { BOLD, Chunks, FINE, THIN, type Vec } from './mesh.ts'

const [WHITE, UP] = [new THREE.Color('#ffffff'), [0, 1, 0] as Vec]
const square = (x: number): [Vec, Vec, Vec, Vec] => [[x, 0, 0], [x + 1, 0, 0], [x + 1, 0, 1], [x, 0, 1]]

test('fine edges go first with distance, then thin faces, and the walls stay', () => {
  const [scene, chunks] = [new THREE.Group(), new Chunks()]
  const batch = chunks.at(0, 0)
  for (const [x, level] of [[0, FINE], [4, BOLD], [8, THIN]]) {
    batch.level = level
    batch.quad(...square(x), UP, WHITE, 1, 0, 1)
  }
  const sharpen = chunks.addTo(scene, new THREE.MeshBasicMaterial(), false)
  const { geometry } = scene.children[0] as THREE.Mesh
  const drawn = (away: number) => {
    sharpen(away, 0)
    const last = Math.min(geometry.index!.count, geometry.drawRange.count)
    const spots = Array.from({ length: last }, (_, i) => geometry.getAttribute('position').getX(geometry.index!.getX(i)))
    return [...new Set(spots.map((x) => Math.floor(x / 4) * 4))].sort((a, b) => a - b)
  }
  assert.deepEqual(drawn(50), [0, 4, 8])
  assert.deepEqual(drawn(200), [4, 8])
  assert.deepEqual(drawn(500), [4])
})

test('the working copy of a town is let go once it is drawn', () => {
  const [scene, chunks] = [new THREE.Group(), new Chunks()]
  chunks.at(0, 0).quad(...square(0), UP, WHITE, 1, 0, 1)
  chunks.addTo(scene, new THREE.MeshBasicMaterial(), false)
  chunks.addTo(scene, new THREE.MeshBasicMaterial(), false)
  assert.equal(scene.children.length, 1)
})

test('a copy of one level leaves out the others and keeps to its own block', () => {
  const [scene, chunks] = [new THREE.Group(), new Chunks(undefined, null, BOLD, [0, 0])]
  for (const [x, level] of [[0, FINE], [4, BOLD], [8, THIN], [-3, BOLD], [203, BOLD]]) {
    const batch = chunks.at(x, 0)
    batch.level = level
    batch.quad(...square(x), UP, WHITE, 1, 0, 1)
  }
  chunks.addTo(scene, new THREE.MeshBasicMaterial(), false)
  assert.equal(scene.children.length, 1)
  assert.equal((scene.children[0] as THREE.Mesh).geometry.index!.count, 18)
})
