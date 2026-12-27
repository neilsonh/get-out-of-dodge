import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { BOMBS, line, Raids } from './raid.ts'

test('bombs follow the open street instead of the wall beside it', () => {
  const street = (x: number, z: number) => Math.abs(x - z * 0.5) > 6
  const { spots } = line([0, 0], [0, -20], street)
  assert.equal(spots.length, BOMBS)
  assert.ok(spots.every(([x, z]) => !street(x, z)))
})

test('bombs run away from whoever threw the marker', () => {
  const { spots } = line([0, 10], [0, 0], () => false)
  assert.ok(spots.every(([, z]) => z >= 10))
})

test('every bomb lands once, then the jets leave', () => {
  const scene = new THREE.Scene()
  const raids = new Raids(scene, () => 0)
  raids.call(new THREE.Vector3(), 0, line([0, 0], [0, -10], () => false).spots)
  let landed = 0
  for (let i = 0; i < 30 * 15; i++) landed += raids.update(1 / 30, () => undefined, () => undefined).length
  assert.equal(landed, BOMBS)
  assert.equal(scene.children.length, 0)
})
