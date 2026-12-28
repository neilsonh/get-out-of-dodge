import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { apart, handle, seated, support, tray, wrap } from './fingers.ts'

const stock = { y: 0.02, wide: 0.02, tall: 0.03 }

test('a point on the side of the stock touches it', () => {
  assert.ok(Math.abs(apart(0.02, 0.02, stock)) < 1e-9)
  assert.ok(Math.abs(apart(0, -0.01, stock)) < 1e-9)
})

test('points outside are apart and points inside are not', () => {
  assert.ok(Math.abs(apart(0.03, 0.02, stock) - 0.01) < 1e-9)
  assert.ok(apart(0.005, 0.02, stock) < 0)
  assert.ok(apart(0, 0.02, stock) < 0)
})

const pointing = (side: number, thumb: number) => {
  const hand = new THREE.Group()
  const digit = (z: number) => {
    const chain = [0.09, 0.04, 0.025].map((x) => new THREE.Object3D().translateX(x))
    chain[0].position.z = z * side
    hand.add(chain[0])
    chain[0].add(chain[1])
    chain[1].add(chain[2])
    return chain.map((bone) => ({ bone, rest: new THREE.Quaternion() }))
  }
  const fingers = [-0.03, -0.01, 0.01, 0.03].map(digit)
  wrap(hand, fingers, digit(-0.04), { matrixWorld: new THREE.Matrix4() }, {
    frame: new THREE.Matrix4(), section: { y: 0, wide: 0.016, tall: 0.022 }, palm: new THREE.Vector3(), along: new THREE.Vector3(0, 0, 1), across: new THREE.Vector3(0, 1, 0),
    thumb: new THREE.Vector3(thumb, 0, 0), trigger: new THREE.Vector3(side * 0.02, 0.03, -0.03),
  }, true)
  return fingers[0].flatMap(({ bone }) => bone.quaternion.toArray())
}

test('the trigger finger reaches the same way whichever side the thumb lies', () => {
  for (const side of [1, -1]) assert.deepEqual(pointing(side, 0.03), pointing(side, -0.03))
})

test('a straight stock is held low from behind, with the trigger in reach', () => {
  const [wrist, receiver] = [new THREE.BoxGeometry(0.034, 0.045, 0.24, 4, 4, 30).translate(0, 0, -0.12).rotateX(-0.35).translate(0, 0.012, 0), new THREE.BoxGeometry(0.036, 0.06, 0.2, 4, 4, 30).translate(0, 0.022, 0.09)]
  const body = new THREE.Group().add(...[wrist, receiver].map((shape) => Object.assign(new THREE.Mesh(shape), { castShadow: true })))
  const trigger = new THREE.Vector3(-0.001, -0.012, 0.026)
  const held = seated(handle(body, 'R', -0.036, -0.014, trigger), 'R')
  assert.ok('hand' in held)
  const [heel, knuckle] = [new THREE.Vector3(), new THREE.Vector3(0.0944, -0.002, 0.0224)].map((at) => at.applyMatrix4(held.hand))
  assert.ok(heel.y < 0.02, `${heel.y}`)
  assert.ok(held.along.y > -0.5, `${held.along.y}`)
  assert.ok(knuckle.distanceTo(trigger) < 0.072, `${knuckle.distanceTo(trigger)}`)
})

const met = (late: boolean, first?: THREE.Matrix4) => {
  const blocks = [new THREE.BoxGeometry(0.034, 0.045, 0.24, 4, 4, 30).translate(0, 0, -0.12).rotateX(-0.35).translate(0, 0.012, 0), new THREE.BoxGeometry(0.036, 0.06, 0.2, 4, 4, 30).translate(0, 0.022, 0.09)]
  const body = new THREE.Group().add(...blocks.map((shape) => Object.assign(new THREE.Mesh(shape), { castShadow: true })))
  const hold = handle(body, 'R', -0.036, -0.014, new THREE.Vector3(-0.001, -0.012, 0.026))
  const fit = seated(hold, 'R')
  assert.ok('hand' in fit)
  const hand = new THREE.Group()
  const digit = (x: number, z: number) => {
    const chain = [x, 0.04, 0.025].map((long) => new THREE.Object3D().translateX(long))
    chain[0].position.z = z
    hand.add(chain[0])
    chain[0].add(chain[1])
    chain[1].add(chain[2])
    return chain.map((bone) => ({ bone, rest: new THREE.Quaternion() }))
  }
  const [fingers, thumb] = [[0.022, 0, -0.02, -0.04].map((z) => digit(0.094, z)), digit(0.03, 0.03)]
  const at = (matrix: THREE.Matrix4) => {
    matrix.decompose(hand.position, hand.quaternion, hand.scale)
    hand.scale.setScalar(1)
    hand.updateMatrixWorld(true)
    wrap(hand, fingers, thumb, body, hold, true, 0)
  }
  if (first) at(fit.hand.clone().premultiply(first))
  if (late) for (let i = 0; i < 40; i++) at(fit.hand.clone().multiply(new THREE.Matrix4().makeRotationY(0.4)))
  for (let i = 0; i < 10; i++) at(fit.hand.clone())
  return { bends: fingers.flat().flatMap(({ bone }) => bone.quaternion.toArray()), other: seated(support(hold), 'L').palm.toArray(), hold }
}

test('a grip met with a strained wrist is the same once the hand arrives', () => {
  const [late, early] = [met(true).bends, met(false).bends]
  late.forEach((value, i) => assert.ok(Math.abs(value - early[i]) < 1e-6))
})

test('the second hand settles the same wherever the first one was when it closed', () => {
  const [moved, still] = [met(false, new THREE.Matrix4().makeRotationZ(0.2).setPosition(0.01, -0.02, 0.015)).other, met(false).other]
  moved.forEach((value, i) => assert.ok(Math.abs(value - still[i]) < 1e-6, `${moved} ${still}`))
})

test('a grip found a slice at a time is the one found at once', () => {
  const { other, hold } = met(false)
  const second = support(hold)
  let turns = 0
  while (!('hand' in seated(second, 'L', 0))) turns++
  assert.ok(turns > 20)
  assert.deepEqual(seated(second, 'L').palm.toArray(), other)
})

test('a rocket is carried from below, palm up', () => {
  const [box, shape] = [new THREE.Box3(new THREE.Vector3(-0.02, 0.07, -0.64), new THREE.Vector3(0.02, 0.11, -0.52)), new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.4).translate(0, 0.09, -0.5))]
  const { palm, along, across } = seated(tray(box, Object.assign(shape, { castShadow: true })), 'L')
  assert.ok(palm.y < 0.07)
  assert.ok(along.clone().cross(across).y > 0.8)
})
