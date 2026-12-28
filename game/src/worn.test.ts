import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { gather } from './arsenal/forging.ts'
import { paired, rigged } from './worn.ts'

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
