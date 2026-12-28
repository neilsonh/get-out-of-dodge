import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as THREE from 'three'
import { stage } from './garage/dents.ts'
import { dismantle, gather, LEVELS, PARTS, STAMPED } from './garage/forging.ts'
import { markOf, written } from './garage/plates.ts'
import { Herd, shaded } from './herd.ts'

const FORGED = join(import.meta.dirname, 'garage', 'forged')
const SIZES: Record<string, [number, number]> = { sedan: [4.78, 0.91], suv: [4.66, 0.94], pickup: [5.62, 0.98], hatch: [4.08, 0.87], van: [5.04, 0.98], boxy: [4.3, 0.93], police: [4.66, 0.94], saloon: [4.92, 0.9] }

interface Held {
  nodes: { name: string; mesh?: number; extras?: { hub: number[]; axles: number[]; seat: number[]; helm: number[] } }[]
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[]
  accessors: { count: number; min?: number[]; max?: number[] }[]
}

function read(name: string): Held {
  const file = readFileSync(join(FORGED, `${name}.glb`))
  return JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString())
}

const shape = (held: Held, name: string) => {
  const { attributes, indices } = held.meshes[held.nodes.find((node) => node.name === name)!.mesh!].primitives[0]
  return { faces: held.accessors[indices].count / 3, ...held.accessors[attributes.POSITION], attributes }
}

test('every car file holds every part at every level, and each level is much lighter than the last', () => {
  assert.deepEqual(readdirSync(FORGED).sort(), Object.keys(SIZES).map((name) => `${name}.glb`).sort())
  for (const name of Object.keys(SIZES)) {
    const held = read(name)
    const total = Array.from({ length: LEVELS }, (_, level) => PARTS.reduce((sum, part) => sum + shape(held, `${part}${level}`).faces * (part === 'wheel' ? 4 : 1), 0))
    assert.ok(total[0] < 45000 && total[1] < total[0] * 0.4 && total[2] < total[1] * 0.4, `${name} ${total}`)
    assert.ok('TEXCOORD_0' in shape(held, 'paint0').attributes)
  }
})

test('every car file keeps the size the driving and parking use', () => {
  for (const [name, [long, half]] of Object.entries(SIZES)) {
    const { min, max } = shape(read(name), 'paint0')
    const [reach, wide] = [(max![2] - min![2]) / 10000, Math.min(max![0], -min![0]) / 10000]
    assert.ok(Math.abs(reach - long) < 0.12, `${name} ${reach}`)
    assert.ok(wide > half - 0.03 && wide < half + 0.3, `${name} ${wide}`)
  }
})

test('all the car files together stay small', () => {
  assert.ok(Object.keys(SIZES).reduce((sum, name) => sum + statSync(join(FORGED, `${name}.glb`)).size, 0) < 8.2e6)
})

function scene(skip = '') {
  const root = new THREE.Group()
  root.name = 'car'
  root.userData = { hub: [0.8, 0.33, 1.4], axles: [-1.4, 1.42], seat: [0.36, 0.6, -0.1], helm: [0.36, 1, 0.4] }
  for (let level = 0; level < LEVELS; level++) {
    for (const part of PARTS) {
      if (`${part}${level}` === skip) continue
      const geometry = new THREE.BoxGeometry(1000, 1000, 1000)
      geometry.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(24 * 4).fill(255), 4, true))
      if (part === 'glass') geometry.deleteAttribute('uv')
      const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial())
      mesh.name = `${part}${level}`
      mesh.scale.setScalar(0.0001)
      root.add(mesh)
    }
  }
  return new THREE.Group().add(root)
}

test('one wheel in the file becomes four that know their axle, and the rest of the trim stays still', () => {
  const { levels, hub } = dismantle(scene())
  assert.equal(levels.length, LEVELS)
  assert.deepEqual(hub, [0.8, 0.33, 1.4])
  const hubs = [...levels[0].trim.getAttribute('hub').array].map((value) => Math.round(value * 100) / 100)
  assert.deepEqual([-1.4, 1.42, 0].map((at) => hubs.filter((value) => value === at).length), [48, 48, 48])
  levels[0].trim.computeBoundingBox()
  const { min, max } = levels[0].trim.boundingBox!
  assert.deepEqual([min.x, max.x, min.z, max.z].map((value) => Math.round(value * 100) / 100), [-0.85, 0.85, -1.45, 1.47])
})

test('a car file with a part missing is refused, and a file that fails leaves the others', async () => {
  assert.throws(() => dismantle(scene('glass1')), /glass1/)
  const warn = console.warn
  console.warn = () => undefined
  const read = async (url: string) => {
    if (url === 'bad') throw new Error('Not found')
    if (url === 'slow') return new Promise<string>(() => undefined)
    return url
  }
  const found = await gather({ './forged/sedan.glb': 'good', './forged/van.glb': 'bad', './forged/suv.glb': 'slow' }, read, 20)
  console.warn = warn
  assert.deepEqual([...found], [['sedan', 'good']])
})

test('the finest level is only drawn for the closest cars, and without one nothing changes', () => {
  const places = [0, 0, 20, 0, 60, 0, 150, 0, 500, 0]
  const matrices = new Float32Array(16 * 5)
  const [prime, near, far, distant, dot] = Array.from({ length: 5 }, () => new THREE.BufferGeometry())
  const drawn = (first: number, geometry: THREE.BufferGeometry) => {
    const scene = new THREE.Group()
    new Herd(scene, new Float32Array(places), [{ prime, near, far, distant, dot, material: new THREE.Material(), matrices }], 40, 400, 95, 220, first).update(0, 0)
    return (scene.children as THREE.InstancedMesh[]).filter((mesh) => mesh.geometry === geometry && mesh.visible).reduce((sum, mesh) => sum + mesh.count, 0)
  }
  assert.deepEqual([prime, near, far, distant, dot].map((geometry) => drawn(12, geometry)), [1, 1, 1, 1, 1])
  assert.deepEqual([prime, near, far, distant, dot].map((geometry) => drawn(0, geometry)), [0, 2, 1, 1, 1])
})

test('every car file says where the driver sits and holds the wheel, behind and below it', () => {
  for (const name of Object.keys(SIZES)) {
    const { seat, helm } = read(name).nodes.find((node) => node.name === 'car')!.extras!
    assert.ok(seat[0] > 0 && seat[0] === helm[0] && seat[1] < helm[1] - 0.2 && seat[2] < helm[2] - 0.3, `${name} ${seat} ${helm}`)
  }
})

test('plates are flat squares marked for the number, and far away a car is one shape where only the body takes the paint', () => {
  const { levels, whole, hull } = dismantle(scene())
  const spots = levels[0].trim.getAttribute('uv')
  assert.equal(Array.from({ length: spots.count }, (_, i) => spots.getX(i)).filter((x) => x >= STAMPED).length, 24)
  assert.ok(Math.max(...whole.getAttribute('uv').array) <= 1)
  assert.equal(hull.getAttribute('hub'), undefined)
  assert.ok(hull.index!.count >= 24 * 6 * 3 / 2 && hull.index!.count < whole.index!.count)
  assert.deepEqual([1, 0].map((tint) => [...whole.getAttribute('tint').array].filter((value) => value === tint).length), [24, 24 * 7])
})

test('every car gets its own plate, three letters and four digits, and keeps it', () => {
  const plates = Array.from({ length: 3000 }, (_, id) => written(markOf(id)))
  assert.ok(plates.every((plate) => /^[B-DF-HJ-NP-TV-Z]{3}\d{4}$/.test(plate)))
  assert.ok(new Set(plates).size > 2990)
  assert.equal(written(markOf(12)), plates[12])
})

test('damage shows in two steps', () => {
  assert.deepEqual([1, 0.66, 0.64, 0.31, 0.29, 0].map(stage), [0, 0, 1, 1, 2, 2])
})

test('one simple shape throws the shadow of every close car and is never drawn itself', () => {
  const scene = new THREE.Group()
  const [prime, near, far, shape] = Array.from({ length: 4 }, () => new THREE.BufferGeometry())
  const marks = new Float32Array([0.1, 0, 0.2, 0, 0.3, 0])
  const matrices = new Float32Array(48)
  new Herd(scene, new Float32Array([0, 0, 20, 0, 60, 0]), [{ prime, near, far, material: new THREE.Material(), matrices, marks }], 32, 400, 80, 220, 10, shape).update(0, 0)
  const meshes = scene.children as THREE.InstancedMesh[]
  const casting = meshes.filter(({ castShadow }) => castShadow)
  assert.deepEqual(casting.map(({ geometry, count }) => [geometry === shape, count]), [[true, 0]])
  const call = (when: 'onBeforeShadow' | 'onAfterShadow') => (casting[0][when] as () => void)()
  call('onBeforeShadow')
  assert.equal(casting[0].count, 3)
  call('onAfterShadow')
  assert.equal(casting[0].count, 0)
  const drawn = meshes.filter(({ visible, castShadow, count }) => visible && !castShadow && count === 1).map(({ geometry }) => Math.round(geometry.getAttribute('mark').getX(0) * 10))
  assert.deepEqual(drawn.sort(), [1, 2, 3])
  assert.equal(shaded(shape, 4).mesh.count, 0)
})
