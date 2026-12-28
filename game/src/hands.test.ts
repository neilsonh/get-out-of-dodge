import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { divide, relax } from './hands.ts'

const solid = () => ({
  spots: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  faces: [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]] as [number, number, number][],
})
const split = (faces: readonly (readonly number[])[]) => faces.flatMap(([a, b, c, d, e, f]) => [[a, d, f], [d, b, e], [f, e, c], [d, e, f]])

test('splitting a closed shape leaves no cracks', () => {
  const { spots, faces } = divide(solid())
  const edges = new Map<string, number>()
  for (const face of split(faces)) for (let k = 0; k < 3; k++) {
    const name = [face[k], face[(k + 1) % 3]].sort((a, b) => a - b).join()
    edges.set(name, (edges.get(name) ?? 0) + 1)
  }
  assert.equal(spots.length, 18)
  assert.ok([...edges.values()].every((count) => count === 2))
})

test('an open edge stays where it was so the wrist still meets the sleeve', () => {
  const sheet = () => ({ spots: [[0, 0, 0], [2, 0, 0], [0, 2, 0], [2, 2, 1]].map(([x, y, z]) => new THREE.Vector3(x, y, z)), faces: [[0, 1, 2], [1, 3, 2]] as [number, number, number][] })
  const [before, after] = [sheet(), divide(relax(sheet(), 5))]
  before.spots.forEach((spot, i) => assert.ok(spot.distanceTo(after.spots[i]) < 1e-9))
})
