import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { gather } from './arsenal/forging.ts'
import { bending, flexing, paired, rigged } from './worn.ts'

const FINGERS = [0, 1, 2, 3, 4].flatMap((digit) => ['', '1', '2'].map((joint) => `Finger${digit}${joint}`))

const half = (name: string) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial())
  mesh.name = name
  mesh.geometry.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(16), 4))
  mesh.geometry.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(16).fill(0.5), 4))
  return mesh
}

const scene = (sides = ['L', 'R']) => {
  const root = new THREE.Group()
  root.name = 'root'
  root.userData.bones = ['Hand', 'HandMid']
  root.add(...sides.map(half))
  return new THREE.Group().add(root)
}

const skeleton = () => {
  const arm = new THREE.Bone()
  const hands = ['L', 'R'].map((side) => {
    const hand = new THREE.Bone()
    hand.name = `Bip01 ${side} Hand`
    hand.position.x = 1
    arm.add(hand)
    return hand
  })
  arm.updateMatrixWorld(true)
  return { hands, whole: new THREE.Skeleton([arm, ...hands]) }
}

test('the hands file is small and has both hands and every finger', () => {
  const data = readFileSync(new URL('./worn/hands.glb', import.meta.url))
  const { nodes } = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh?: number; extras?: { bones?: string[] } }[] }
  assert.ok(data.length < 1.5e6)
  for (const side of ['L', 'R']) assert.ok(nodes.some(({ name, mesh }) => name === side && mesh !== undefined))
  const bones = nodes.find(({ extras }) => extras?.bones)!.extras!.bones!
  for (const name of ['Hand', 'Twist1', 'Twist2', ...FINGERS]) assert.ok(bones.includes(name), name)
})

test('both hands become one mesh with whole weights', () => {
  const { geometry, bones } = paired(scene())
  assert.deepEqual(bones, ['LHand', 'LHandMid', 'RHand', 'RHandMid'])
  const [index, weight] = ['skinIndex', 'skinWeight'].map((name) => geometry.getAttribute(name))
  assert.equal(index.count, 8)
  assert.equal(index.getX(4), 2)
  assert.equal(weight.getX(5), 0.25)
})

test('a file without both hands is refused', () => {
  assert.throws(() => paired(scene(['L'])), /No hands/)
  assert.throws(() => rigged(['LHand', 'LThumb'], skeleton().whole), /LThumb/)
})

test('a missing or broken file leaves nothing to wear', async () => {
  assert.equal((await gather({}, async () => 1, 50)).get('hands'), undefined)
  assert.equal((await gather({ './worn/hands.glb': 'x' }, async () => { throw new Error('gone') }, 50)).get('hands'), undefined)
})

test('a half joint turns half as far as its bone', () => {
  const { hands, whole } = skeleton()
  const own = rigged(['LHand', 'LHandMid'], whole)
  hands[0].rotation.z = 1
  hands[0].parent!.updateMatrixWorld(true)
  own.update()
  const turn = new THREE.Quaternion().setFromRotationMatrix(own.bones[1].matrixWorld)
  assert.ok(Math.abs(turn.angleTo(new THREE.Quaternion()) - 0.5) < 1e-6)
})

test('the sleeves file is small and has a straight and a bent sleeve for each arm', () => {
  const data = readFileSync(new URL('./worn/sleeves.glb', import.meta.url))
  const { nodes } = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh?: number; extras?: { bend?: number } }[] }
  assert.ok(data.length < 1.5e6)
  for (const name of ['L', 'R', 'LBent', 'RBent']) assert.ok(nodes.some((node) => node.name === name && node.mesh !== undefined), name)
  assert.ok(nodes.some(({ extras }) => extras?.bend! > 0))
})

test('bending one arm only moves its own sleeve', () => {
  const bent = ['LBent', 'RBent'].map((name) => {
    const mesh = half(name)
    mesh.geometry.translate(0, 0, 1)
    return mesh
  })
  const whole = scene()
  whole.children[0].add(...bent)
  const [left, right] = paired(whole).geometry.morphAttributes.position
  assert.deepEqual([left.getZ(0), left.getZ(4), right.getZ(0), right.getZ(4)], [1, 0, 0, 1])
  assert.equal(paired(scene()).geometry.morphAttributes.position, undefined)
})

test('a sleeve folds with its elbow and stops at the limit', () => {
  const [upper, fore, other, last] = ['L UpperArm', 'L Forearm', 'R UpperArm', 'R Forearm'].map((name) => Object.assign(new THREE.Bone(), { name: `Bip01 ${name}` }))
  upper.add(fore)
  other.add(last)
  const geometry = new THREE.PlaneGeometry()
  geometry.morphAttributes.position = [0, 1].map(() => geometry.getAttribute('position').clone() as THREE.BufferAttribute)
  const mesh = new THREE.SkinnedMesh(geometry)
  mesh.bind(new THREE.Skeleton([upper, fore, other, last]), new THREE.Matrix4())
  const bends = bending(mesh, 1)
  fore.rotation.z = -0.5
  last.rotation.z = -3
  mesh.skeleton.update()
  assert.ok(Math.abs(bends[0] - 0.5) < 1e-6)
  assert.equal(bends[1], 1.35)
})

test('a body on its own keeps its bones and gets whole weights', () => {
  const whole = scene()
  const body = half('body')
  whole.children[0].add(body)
  const { bones, geometry, bend } = paired(whole)
  assert.deepEqual(bones, whole.children[0].userData.bones)
  assert.equal(geometry.getAttribute('position').count, body.geometry.getAttribute('position').count)
  assert.equal(bend, 0)
  const weights = geometry.getAttribute('skinWeight')
  assert.ok(Math.abs([0, 1, 2, 3].reduce((sum, k) => sum + weights.getComponent(0, k), 0) - 1) < 1e-6)
})

test('the jacket file is small and light', () => {
  const data = readFileSync(new URL('./worn/jacket.glb', import.meta.url))
  const { nodes, accessors, meshes } = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString())
  assert.ok(data.length < 1.3e6)
  assert.ok(nodes.some(({ name }: { name: string }) => name === 'body'))
  assert.ok(accessors[meshes[0].primitives[0].indices].count / 3 < 35000)
})

test('the jacket creases on the side of the raised arm and when the back bends', () => {
  const places: Record<string, [number, number, number]> = { Pelvis: [0, 90, 0], Spine2: [0, 120, 0], Neck: [0, 150, 0], LUpperArm: [18, 142, 0], LForearm: [20, 115, 0], RUpperArm: [-18, 142, 0], RForearm: [-20, 115, 0], LThigh: [10, 88, 0], LCalf: [10, 48, 0], RThigh: [-10, 88, 0], RCalf: [-10, 48, 0] }
  const parents: Record<string, string> = { Spine2: 'Pelvis', Neck: 'Spine2', LUpperArm: 'Spine2', RUpperArm: 'Spine2', LForearm: 'LUpperArm', RForearm: 'RUpperArm', LThigh: 'Pelvis', RThigh: 'Pelvis', LCalf: 'LThigh', RCalf: 'RThigh' }
  const bones = Object.fromEntries(Object.keys(places).map((name) => [name, Object.assign(new THREE.Bone(), { name: `Bip01 ${name}` })]))
  for (const [name, bone] of Object.entries(bones)) {
    const from = places[parents[name]] ?? [0, 0, 0]
    bone.position.set(places[name][0] - from[0], places[name][1] - from[1], 0)
    bones[parents[name]]?.add(bone)
  }
  const skeleton = new THREE.Skeleton(Object.values(bones))
  const bends = flexing(skeleton)
  const settle = () => {
    bones.Pelvis.updateMatrixWorld(true)
    skeleton.update()
    return bends.toArray()
  }
  assert.deepEqual(settle(), [0, 0, 0])
  bones.LUpperArm.rotation.x = -1.5
  assert.deepEqual(settle(), [1, 0, 0])
  bones.Spine2.rotation.x = 0.5
  assert.ok(settle()[2] > 0.5)
})
