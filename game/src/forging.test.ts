import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { assemble, cast, gather, MARKS } from './arsenal/forging.ts'
import { PIECES } from './fittings.ts'
import { SHOTS, type Gun } from './goods.ts'
import { between } from './hold.ts'
import { HEAVY, ODD } from './oddments.ts'

const FORGED = new URL('./arsenal/forged/', import.meta.url)
const ODDS = new Set<string>([...ODD, ...HEAVY])

interface Node {
  name: string
  mesh?: number
  translation?: [number, number, number]
  children?: number[]
  extras?: { style?: string }
}

const read = (file: string) => {
  const data = readFileSync(new URL(file, FORGED))
  const { nodes, materials } = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString()) as { nodes: Node[]; materials: unknown[] }
  return { size: data.length, nodes, materials }
}

const model = (left: string[] = []) => {
  const gun = new THREE.Group()
  gun.name = 'gun'
  gun.userData = { style: 'slide', stroke: 0.03, low: true, pull: 'over' }
  for (const name of ['body', 'action', 'trigger', 'mag', 'rounds'].filter((name) => !left.includes(name))) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), new THREE.MeshStandardMaterial())
    mesh.name = name
    if (name === 'trigger') mesh.position.set(0, 0.018, 0.036)
    gun.add(mesh)
  }
  for (const name of [...MARKS, 'pull', 'rightGrip'].filter((name) => !left.includes(name))) {
    const mark = new THREE.Object3D()
    mark.name = name
    if (name === 'muzzle') mark.position.set(0, 0.044, 0.16)
    gun.add(mark)
  }
  return new THREE.Group().add(gun)
}

test('every model file is small and has the parts and spots a gun needs', () => {
  for (const file of readdirSync(FORGED).filter((file) => file.endsWith('.glb'))) {
    const { size, nodes, materials } = read(file)
    const names = nodes.map(({ name }) => name)
    assert.ok(size < 2.1e6, file)
    assert.equal(materials.length, 1, file)
    if (file === 'melee.glb') {
      for (const name of ['knife', 'bat', 'crowbar', 'sheath', 'scabbard', 'loop']) assert.ok(names.includes(name), name)
      continue
    }
    if (ODDS.has(file.replace('.glb', ''))) {
      assert.ok(names.includes('body'), file)
      continue
    }
    if (file === 'claymore.glb' || (PIECES as readonly string[]).includes(file.replace('.glb', ''))) {
      assert.ok(['body', 'mag', 'tube', 'box', 'holder', 'round'].some((name) => names.includes(name)) && size < 1.2e6, file)
      continue
    }
    const style = nodes.find(({ name }) => name === 'gun')?.extras?.style
    assert.ok(style, file)
    const { feed } = SHOTS[file.replace('.glb', '') as Gun]
    const fed = feed === 'mag' || feed === 'belt' ? ['mag', 'rounds', 'magazine'] : feed === 'clip' ? ['mag', 'magazine'] : feed === 'gate' ? ['drum', 'cases', 'lid', 'hammer', 'bolt'] : []
    for (const name of ['body', feed === 'gate' ? 'drum' : 'action', 'trigger', 'rightGrip', 'finger', ...(style === 'toggle' ? ['link', 'bolt', 'pull'] : []), ...fed, ...MARKS].filter((name) => style !== 'tube' || !['action', 'rounds'].includes(name))) assert.ok(names.includes(name), `${file} ${name}`)
    const [x, y, z] = nodes.find(({ name }) => name === 'muzzle')!.translation!
    assert.ok(Math.abs(x) < 0.001 && y > 0.03 && z > 0.1, file)
  }
})

test('a model keeps its moving parts apart and measures in millimetres', () => {
  const build = assemble(cast(model()))
  assert.deepEqual(build.parts.map(({ name }) => name), ['body'])
  assert.deepEqual(build.mag!.map(({ name }) => name), ['mag', 'rounds'])
  assert.deepEqual(build.trigger!.pivot.map(Math.round), [18, 36])
  assert.deepEqual(build.muzzle.map(Math.round), [44, 160])
  assert.equal(build.stroke, 30)
  assert.equal(build.pull![0], 'over')
  assert.ok(build.parts.every(({ castShadow, geometry }) => castShadow && geometry.userData.forged))
})

test('a model can bring a lid and facts of its own', () => {
  const scene = model()
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), new THREE.MeshStandardMaterial())
  lid.name = 'lid'
  lid.position.set(0, 0.074, -0.07)
  scene.children[0].add(lid)
  scene.children[0].userData.facts = '{"held":[25,-86,95,20,108]}'
  const build = assemble(cast(scene))
  assert.deepEqual(build.lid!.pivot.map(Math.round), [74, -70])
  assert.deepEqual(build.held, [25, -86, 95, 20, 108])
  assert.deepEqual(build.parts.map(({ name }) => name), ['body'])
})

test('a model without a body or a spot is refused', () => {
  assert.throws(() => assemble(cast(model(['body']))), /body/)
  assert.throws(() => assemble(cast(model(['muzzle']))), /muzzle/)
  assert.throws(() => cast(new THREE.Group()), /No gun/)
})

test('a missing, broken or slow file leaves the others alone', async () => {
  const { warn } = console
  console.warn = () => undefined
  const found = await gather({ './forged/good.glb': 'good', './forged/gone.glb': 'gone', './forged/slow.glb': 'slow' }, (url) => (url === 'good' ? Promise.resolve(7) : url === 'gone' ? Promise.reject(new Error('404')) : new Promise<number>(() => undefined)), 20)
  console.warn = warn
  assert.deepEqual([...found], [['good', 7]])
})

test('a travelling hand swings clear in the middle and lands where it should', () => {
  assert.deepEqual([between(0), between(0.5), between(1)], [0, 1, 0])
})
