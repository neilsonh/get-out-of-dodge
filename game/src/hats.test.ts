import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { ballcap, glazed } from './hats.ts'
import { paired } from './worn.ts'

const read = (name: string) => {
  const data = readFileSync(new URL(`./worn/${name}.glb`, import.meta.url))
  const { meshes, accessors } = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString()) as { meshes: { name: string; primitives: { indices: number }[] }[]; accessors: { count: number }[] }
  return { size: data.length, names: meshes.map(({ name }) => name), triangles: accessors[meshes[0].primitives[0].indices].count / 3 }
}

const one = (name: string) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial({ map: new THREE.Texture(), normalMap: new THREE.Texture() }))
  mesh.name = name
  return new THREE.Group().add(mesh)
}

test('the cap and sunglasses files are small', () => {
  const [cap, pair] = ['cap', 'shades'].map(read)
  assert.deepEqual([cap.names, pair.names], [['cap'], ['shades']])
  assert.ok(cap.triangles + pair.triangles < 2040)
  assert.ok(cap.size + pair.size < 5e5)
})

test('a cap takes the color of the outfit and shares its pictures', () => {
  const pair = paired(one('cap'))
  const [red, blue] = ['#ff0000', '#0000ff'].map((color) => ballcap(pair, color).material)
  assert.deepEqual([red.color.getHexString(), blue.color.getHexString()], ['ff0000', '0000ff'])
  assert.equal(red.map, blue.map)
})

test('the lenses are drawn apart from the frame', () => {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0.9, 0, 0, 0, 0.9, 0, 0, 0, 0.9]), 4))
  geometry.setIndex([0, 1, 2, 3, 4, 5])
  assert.deepEqual(glazed(glazed(geometry)).groups, [{ start: 0, count: 3, materialIndex: 0 }, { start: 3, count: 3, materialIndex: 1 }])
})
