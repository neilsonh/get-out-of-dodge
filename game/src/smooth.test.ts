import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { smooth } from './smooth.ts'

function ball() {
  const geometry = new THREE.SphereGeometry(10, 8, 6).toNonIndexed()
  const count = geometry.getAttribute('position').count
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(count * 4).map((_, i) => (i % 4 ? 0 : Math.floor(i / 4) % 5)), 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(count * 4).map((_, i) => (i % 4 ? 0 : 1)), 4))
  geometry.clearGroups()
  geometry.addGroup(0, count, 2)
  return geometry
}

test('smoothing rounds the shape out toward a true curve', () => {
  const [before, after] = [ball(), smooth(ball())]
  const dent = (geometry: THREE.BufferGeometry) => {
    const at = geometry.getAttribute('position')
    let worst = 0
    for (let i = 0; i < at.count; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
      const p = new THREE.Vector3().fromBufferAttribute(at, i + a).add(new THREE.Vector3().fromBufferAttribute(at, i + b)).multiplyScalar(0.5)
      worst = Math.max(worst, 10 - p.length())
    }
    return worst
  }
  assert.ok(dent(after) < dent(before) * 0.55)
})

test('smoothing leaves no cracks and keeps weights and groups whole', () => {
  const geometry = smooth(ball())
  const at = geometry.getAttribute('position')
  const edges = new Map<string, number>()
  const name = (i: number) => [at.getX(i), at.getY(i), at.getZ(i)].map((v) => Math.round(v * 1000) + 0).join()
  for (let i = 0; i < at.count; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const [p, q] = [name(i + a), name(i + b)]
    if (p !== q) edges.set([p, q].sort().join('|'), (edges.get([p, q].sort().join('|')) ?? 0) + 1)
  }
  assert.ok([...edges.values()].every((uses) => uses === 2))
  const weight = geometry.getAttribute('skinWeight')
  for (let i = 0; i < weight.count; i++) assert.ok(Math.abs(weight.getX(i) + weight.getY(i) + weight.getZ(i) + weight.getW(i) - 1) < 1e-5)
  assert.deepEqual(geometry.groups, [{ start: 0, count: at.count, materialIndex: 2 }])
})
