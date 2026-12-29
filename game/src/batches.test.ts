import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fused } from './batches.ts'
import { finish } from './lazily.ts'

const [steel, wood] = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()]

function fuse(parts: THREE.Mesh[]) {
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  for (const { geometry, material } of parts) buckets.set(material as THREE.Material, [...(buckets.get(material as THREE.Material) ?? []), geometry.toNonIndexed()])
  return new THREE.Group().add(...[...buckets].map(([material, all]) => new THREE.Mesh(mergeGeometries(all), material)))
}

test('fusing in batches gives the same shape as fusing at once', () => {
  const parts = [steel, wood, steel, steel, wood].map((material, i) => new THREE.Mesh(new THREE.BoxGeometry(1 + i, 1, 1), material))
  const told = (group: THREE.Group) => (group.children as THREE.Mesh[]).map(({ material, geometry }) => [material, Object.entries(geometry.attributes).map(([name, { array }]) => [name, [...array]])])
  for (const most of [1, 72, 80, 1e6]) assert.deepEqual(told(finish(fused(parts, fuse, most))), told(fuse(parts)))
})
