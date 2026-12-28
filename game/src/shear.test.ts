import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { cap, lid, shorn } from './shear.ts'

const tail = (y: number, z: number, u: number, v: number) => ({ spots: [0, y, z, 1, y, z, 0, y + 1, z], uv: [u, v, u, v, u, v] })

const head = (parts: ReturnType<typeof tail>[], groups: number[]) => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(parts.flatMap(({ spots }) => spots), 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(parts.flatMap(({ uv }) => uv), 2))
  groups.forEach((material, i) => geometry.addGroup(i * 3, 3, material))
  return { geometry, bindMatrix: new THREE.Matrix4() } as THREE.SkinnedMesh
}

test('the hair file is small', () => {
  const data = readFileSync(new URL('./worn/hair.glb', import.meta.url))
  const { meshes, accessors } = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString()) as { meshes: { primitives: { indices: number }[] }[]; accessors: { count: number }[] }
  assert.ok(data.length < 5e5)
  assert.ok(meshes[0].primitives.every(({ indices }) => accessors[indices].count / 3 < 5000))
})

test('the old loose hair and ponytail go and the face stays', () => {
  const gone = shorn(head([tail(160, 5, 0.3, 0.3), tail(150, -12, 0.6, 0.2), tail(160, 5, 0.6, 0.2), tail(160, -12, 0.3, 0.3)], [1, 1, 1, 2]), 2, 1)
  assert.deepEqual([...gone], [3, 9])
})

test('hair is cut off at the rim only under a cap', () => {
  cap(true)
  assert.deepEqual([lid.value.x > 170 && lid.value.x < 175, lid.value.y], [true, 0])
  cap(true, true)
  assert.ok(lid.value.x > 170 && lid.value.y > 0)
  cap(false)
  assert.ok(lid.value.x > 200)
})
