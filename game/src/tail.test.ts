import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { above, Tail, type Patch, tied } from './tail.ts'

const POINTS = [[0, 160, -12], [0, 154.4, -14.6], [0, 149, -15.4], [0, 143, -16]].map(([x, y, z]) => new THREE.Vector3(x, y, z))
const posed = ({ x = 0, y = 0, z = 0, tip = 0, roll = 0 }) => {
  const neck = new THREE.Matrix4().makeTranslation(0, -152, 0)
  const turned = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tip, 0, roll)).multiply(neck).premultiply(new THREE.Matrix4().makeTranslation(0, 152, 0))
  return new THREE.Matrix4().makeScale(0.01, 0.01, 0.01).setPosition(x, y, z).multiply(turned)
}
const wall = (z: number): Patch[] => Array.from({ length: 60 }, (_, i) => ({ at: new THREE.Vector3((i % 6) * 3 - 7.5, 135 + Math.floor(i / 6) * 3, z), out: new THREE.Vector3(0, 0, -1) }))

const run = (frames: number, pose: (i: number) => Parameters<typeof posed>[0], step = 1 / 60, cloth = (_: number) => wall(-8)) => {
  const tail = new Tail(POINTS)
  return Array.from({ length: frames }, (_, i) => {
    return { ...tail.swing(step, posed(pose(i)), cloth(i)) }
  })
}
const most = (track: { x: number; z: number }[]) => Math.max(...track.slice(1).map(({ x, z }, i) => Math.hypot(x - track[i].x, z - track[i].z)))

test('the tail settles when nothing moves', () => {
  const track = run(240, () => ({}))
  assert.ok(most(track.slice(-30)) < 1e-4)
  assert.ok(Math.abs(track.at(-1)!.z) < 0.02)
})

test('the tail hangs away from a head tipped back and swings to the side of a tilted one', () => {
  assert.ok(run(240, () => ({ tip: -0.7 })).at(-1)!.x > run(240, () => ({})).at(-1)!.x + 0.3)
  assert.ok(Math.abs(run(240, () => ({ roll: 0.4 })).at(-1)!.z) > 0.2)
})

test('no frame jumps when running, stopping, teleporting or stalling', () => {
  assert.ok(most(run(200, (i) => ({ z: Math.min(i, 100) * 0.12, y: Math.abs(Math.sin(i * 0.17)) * 0.05 }))) < 0.16)
  assert.ok(most(run(200, (i) => ({ x: i > 100 ? 500 : 0 }))) < 0.16)
  assert.ok(run(60, (i) => ({ z: i * 0.4 }), 0.5).every(({ x, z }) => Number.isFinite(x + z)))
})

test('the tail is pushed out by the coat and never jumps doing so', () => {
  const free = run(200, () => ({})).at(-1)!.x
  const track = run(200, () => ({}), 1 / 60, (i) => wall(-8 - Math.min(8, i * 0.4)))
  assert.ok(track.at(-1)!.x > free + 0.1)
  assert.ok(most(track) < 0.16)
})

test('height above the coat is signed', () => {
  assert.ok(above(new THREE.Vector3(0, 150, -12), wall(-8)) > 3.9)
  assert.ok(above(new THREE.Vector3(0, 150, -5), wall(-8)) < -2.9)
})

test('the ponytail finds the jacket again after its corners are renumbered', () => {
  const corners = (list: number[][]) => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(list.flatMap(() => [0, 0, -1]), 3))
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(list.flatMap(() => [0, 0, 0, 0]), 4))
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(list.flatMap(() => [1, 0, 0, 0]), 4))
    return geometry
  }
  const back = [0, 140, -12]
  const bone = new THREE.Bone()
  const coat = new THREE.SkinnedMesh(corners([...Array(40).fill([0, 0, 0]), back]))
  coat.bind(new THREE.Skeleton([bone], [new THREE.Matrix4()]), new THREE.Matrix4())
  const points = [0, 1, 2, 3].map((i) => new THREE.Vector3(0, 165 - i * 10, -12))
  const { swing } = tied(points, bone, new THREE.Matrix4(), coat)
  const asked: number[] = []
  const move = coat.applyBoneTransform.bind(coat)
  coat.applyBoneTransform = ((i: number, spot: THREE.Vector3) => (asked.push(i), move(i, spot))) as typeof coat.applyBoneTransform
  swing(1 / 60)
  coat.geometry = corners([back])
  swing(1 / 60)
  assert.deepEqual(asked, [40, 40, 0, 0])
})
