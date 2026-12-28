import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { clip, closest, open, reached, snug, tucked, without } from './jacket.ts'

const corner = (x: number, y: number) => ({ at: new THREE.Vector3(x, y, 0), bones: new Map([[x > 0 ? 1 : 0, 1]]), shade: 1 })

test('cutting cloth leaves nothing past the cut', () => {
  const cut = clip([[corner(-1, 0), corner(1, 0), corner(0, 2)]], ({ x }) => x)
  assert.ok(cut.length > 0)
  for (const { at, bones } of cut.flat()) {
    assert.ok(at.x > -1e-9)
    assert.ok(Math.abs([...bones.values()].reduce((sum, weight) => sum + weight, 0) - 1) < 1e-9)
  }
})

test('the jacket opens wider toward the neck', () => {
  assert.ok(open(145) > open(90))
})

test('hidden skin is dropped and the rest keeps its material', () => {
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(27), 3))
  geometry.addGroup(0, 6, 0)
  geometry.addGroup(6, 3, 1)
  const slim = without(geometry, new Set([3]))
  assert.deepEqual([...slim.index!.array], [0, 1, 2, 6, 7, 8])
  assert.deepEqual(slim.groups.map(({ start, count, materialIndex }) => [start, count, materialIndex]), [[0, 3, 0], [3, 3, 1]])
})

test('the closest points match a full sort, nearest first', () => {
  const spots = Array.from({ length: 400 }, (_, i) => ({ i, at: new THREE.Vector3(Math.sin(i * 7.1), Math.cos(i * 3.3), Math.round(Math.sin(i) * 3)) }))
  const at = new THREE.Vector3(0.2, 0.1, 1)
  const sorted = spots.map((spot) => ({ spot, gap: spot.at.distanceToSquared(at) })).sort((a, b) => a.gap - b.gap).slice(0, 8)
  assert.deepEqual(closest(spots, at, 8).map(({ i }) => i), sorted.map(({ spot }) => spot.i))
})

test('taking faces out twice keeps the rest where they were', () => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3))
  geometry.addGroup(0, 6, 0)
  geometry.addGroup(6, 6, 1)
  const once = without(geometry, new Set([0]))
  const twice = without(once, new Set([3]))
  assert.deepEqual([...once.index!.array], [3, 4, 5, 6, 7, 8, 9, 10, 11])
  assert.deepEqual([...twice.index!.array], [3, 4, 5, 9, 10, 11])
  assert.deepEqual(twice.groups.map(({ start, count, materialIndex }) => [start, count, materialIndex]), [[0, 3, 0], [3, 3, 1]])
})

const arms = () => new THREE.Skeleton((['L', 'R'] as const).flatMap((side) => ([['Forearm', 20], ['Hand', 47]] as const).map(([name, x]) => {
  const bone = new THREE.Bone()
  bone.name = `Bip01 ${side} ${name}`
  bone.position.x = side === 'L' ? x : -x
  bone.updateMatrixWorld()
  return bone
})))

test('the cuffs reach down to the wrists and the shoulders stay put', () => {
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([10, 0, 3, 44.3, 0, 3, -10, 0, 3, -44.3, 0, 3], 3))
  const at = reached(geometry, arms()).getAttribute('position')
  assert.deepEqual([0, 1, 2, 3].map((i) => Math.round(at.getX(i) * 10) / 10), [10, 46.8, -10, -46.8])
})

test('skin under the cuff is drawn in and the hand keeps its shape', () => {
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([44, 0, 3, 47, 0, 3, -44, 0, 3, -47, 0, 3], 3))
  const at = tucked(geometry, arms()).getAttribute('position')
  assert.deepEqual([0, 1, 2, 3].map((i) => Math.round(at.getZ(i) * 100) / 100), [1.95, 3, 1.95, 3])
  assert.equal(geometry.getAttribute('position').getZ(0), 3)
})

test('the jeans draw in under the hem and stay put below it and at the fly', () => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([16, 84, 0, 16, 70, 0, 2, 84, 12], 3))
  const position = snug(geometry).getAttribute('position')
  assert.ok(position.getX(0) < 15)
  assert.deepEqual([position.getX(1), position.getX(2), position.getZ(2)], [16, 2, 12])
})
