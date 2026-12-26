import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { clip, open, without } from './jacket.ts'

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
