import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { weld } from './weld.ts'

const drawn = (geometry: THREE.BufferGeometry, name: string) => {
  const one = geometry.getAttribute(name)
  const order = geometry.index ? Array.from(geometry.index.array) : Array.from({ length: one.count }, (_, i) => i)
  return order.flatMap((i) => Array.from({ length: one.itemSize }, (_, k) => one.getComponent(i, k)))
}

const ball = () => new THREE.SphereGeometry(1, 24, 16).toNonIndexed()

test('every corner drawn is exactly the one drawn before', () => {
  const before = ball()
  const after = weld(before)
  for (const name of ['position', 'normal', 'uv']) assert.deepEqual(drawn(after, name), drawn(before, name))
  assert.ok(after.getAttribute('position').count < before.getAttribute('position').count / 3)
})

test('corners that differ in anything stay apart', () => {
  const before = new THREE.BoxGeometry().toNonIndexed()
  assert.equal(weld(before).getAttribute('position').count, 24)
})

test('parts and the drawn range carry over', () => {
  const before = ball()
  before.clearGroups()
  before.addGroup(0, 300, 1)
  before.addGroup(300, 600, 0)
  before.setDrawRange(0, 900)
  const after = weld(before)
  assert.deepEqual(after.groups, before.groups)
  assert.deepEqual(after.drawRange, before.drawRange)
})

test('small whole numbers such as bones keep their kind', () => {
  const before = ball()
  const count = before.getAttribute('position').count
  before.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(count * 4).fill(3), 4))
  const bones = weld(before).getAttribute('skinIndex')
  assert.ok(bones.array instanceof Uint16Array)
  assert.equal(bones.getX(0), 3)
})

test('shapes that move or already share corners are left alone', () => {
  const moving = ball()
  ;(moving.getAttribute('position') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage)
  assert.equal(weld(moving), moving)
  const shared = new THREE.SphereGeometry()
  assert.equal(weld(shared), shared)
})
