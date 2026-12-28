import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
import { apart } from './elbow.ts'
import { slack } from './hold.ts'

registerHooks({
  resolve: (name, context, next) => {
    const file = name.startsWith('.') && context.parentURL ? new URL(`${name}.ts`, context.parentURL) : null
    return next(file && existsSync(fileURLToPath(file)) ? file.href : name, context)
  },
  load: (url, context, next) => {
    const loaded = next(url, context)
    if (!url.includes('/src/') || !loaded.source) return loaded
    return { ...loaded, source: String(loaded.source).replaceAll(/import\.meta\.glob\([^)]*\)/g, '({})') }
  },
})

const { Person } = await import('./person.ts')

const stander = () => {
  const chest = new THREE.Bone()
  for (const [side, out] of [['L', 1], ['R', -1]] as const) {
    let last: THREE.Object3D = chest
    for (const [name, x, y] of [['Clavicle', 0.05, 1.45], ['UpperArm', 0.15, 0], ['Forearm', 0.28, 0], ['Hand', 0.27, 0]] as const) {
      const bone = new THREE.Bone()
      bone.name = `Bip01 ${side} ${name}`
      bone.position.set(x * out, y, 0)
      last.add(bone)
      last = bone
    }
    for (const finger of [0, 1, 2, 3, 4]) {
      let root = last
      for (const joint of ['', '1', '2']) {
        const bone = new THREE.Bone()
        bone.name = `Bip01 ${side} Finger${finger}${joint}`
        root.add(bone)
        root = bone
      }
    }
  }
  const body = new THREE.Group().add(chest)
  new THREE.Group().add(body).updateMatrixWorld(true)
  return new Person(body, Array.from({ length: 4 }, (_, i) => new THREE.AnimationClip(`${i}`, 1, [])))
}

test('posing again before standing again starts from the same place', () => {
  const person = stander()
  const pose = () => {
    person.ready()
    person.nudge(new THREE.Vector3(0, -0.13, -0.05))
    person.slide('R', new THREE.Vector3(0, -0.1, 0))
    person.grasp('R', new THREE.Vector3(-0.1, 1.3, 0.3), new THREE.Vector3(0, -1, 0))
    return [person.shoulder('R', new THREE.Vector3()), person.shoulder('L', new THREE.Vector3())]
  }
  const first = pose()
  for (let i = 0; i < 90; i++) pose()
  pose().forEach((at, i) => assert.ok(at.distanceTo(first[i]) < 1e-6, `${at.distanceTo(first[i])}`))
})

test('slack reaches exactly as far as the arm', () => {
  const gap = new THREE.Vector3(0.1, 0.2, -0.1)
  const way = new THREE.Vector3(0, -1, 0.1).normalize()
  assert.ok(Math.abs(gap.clone().addScaledVector(way, slack(gap, way, 0.5)).length() - 0.5) < 1e-9)
})

test('an arm keeps clear of the eyes in first person whichever way its elbow is asked to go', () => {
  const least = (eye: boolean) => Math.min(...Array.from({ length: 24 }, (_, i) => {
    const person = stander()
    const at = person.shoulder('L', new THREE.Vector3()).add(new THREE.Vector3(-0.17, 0.2, -0.02))
    person.eye = eye ? { at, share: 1 } : null
    person.grasp('L', at.clone().add(new THREE.Vector3(-0.05, -0.1, 0.32)), new THREE.Vector3(Math.sin(i * 0.26), Math.cos(i * 0.26), 0))
    const [elbow, wrist] = ['LForearm', 'LHand'].map((name) => person.bone(name).getWorldPosition(new THREE.Vector3()))
    return Math.min(apart(at, person.shoulder('L', new THREE.Vector3()), elbow), apart(at, elbow, wrist))
  }))
  assert.ok(least(false) < 0.1, `${least(false)}`)
  assert.ok(least(true) > 0.165, `${least(true)}`)
})

test('a hand stays on the gun when the forearm rolls under it', () => {
  const person = stander()
  const gun = new THREE.Group()
  const [fore, hand] = [person.bone('LForearm'), person.bone('LHand')]
  const still = new THREE.Quaternion()
  const pose = (roll: number) => {
    fore.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll)
    fore.updateWorldMatrix(true, true)
    hand.quaternion.copy(fore.getWorldQuaternion(new THREE.Quaternion()).invert())
    hand.updateWorldMatrix(false, true)
    person.settle(0.1, gun)
    return hand.getWorldQuaternion(new THREE.Quaternion()).angleTo(still)
  }
  pose(0)
  assert.ok(pose(0.5) < 1e-6, `${pose(0.5)}`)
})

test('an elbow never whips round when it lines up with the arm', () => {
  const person = stander()
  person.lapse = 1 / 60
  const wrist = person.shoulder('L', new THREE.Vector3()).add(new THREE.Vector3(0, 0, 0.5))
  const turn = (x: number) => person.swivel('L', new THREE.Vector3(x, 0.02, 1).normalize(), wrist, 6).clone()
  let last = turn(0.2)
  for (let i = 1; i <= 20; i++) {
    const now = turn(0.2 - i * 0.04)
    assert.ok(now.angleTo(last) < 0.101, `${now.angleTo(last)}`)
    last = now
  }
})
