import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { GRIPS } from './arsenal/grips.ts'
import { bent, clasped, clutch, folded, grip, POISED, type Grip } from './grips.ts'

type Spot = [number, number, number]
const { rest, pads } = JSON.parse(readFileSync(new URL('../../forge/joints.json', import.meta.url)).toString()) as { rest: Record<string, { at: Spot; turn: [number, number, number, number] }>; pads: Record<string, Spot[]> }
const WORN: Record<string, string> = { extended: 'long', taped: 'taped' }
const NEAR = 0.003
const REACH = 0.02

function triangles(file: string, left: string[] = []) {
  const data = readFileSync(new URL(`./arsenal/forged/${file}.glb`, import.meta.url))
  const long = data.readUInt32LE(12)
  const sheet = JSON.parse(data.subarray(20, 20 + long).toString())
  const blob = data.subarray(28 + long)
  const column = (number: number) => {
    const { bufferView, byteOffset = 0, componentType, count, type } = sheet.accessors[number]
    const { byteOffset: from = 0, byteStride } = sheet.bufferViews[bufferView]
    const wide = type === 'VEC3' ? 3 : 1
    const [size, read] = componentType === 5126 ? [4, (at: number) => blob.readFloatLE(at)] : componentType === 5125 ? [4, (at: number) => blob.readUInt32LE(at)] : [2, (at: number) => blob.readUInt16LE(at)]
    return Array.from({ length: count * wide }, (_, i) => read(from + byteOffset + Math.floor(i / wide) * (byteStride ?? size * wide) + (i % wide) * size))
  }
  const found: THREE.Triangle[] = []
  for (const { name, mesh, translation = [0, 0, 0] } of sheet.nodes) {
    if (mesh === undefined || left.includes(name)) continue
    for (const { attributes, indices } of sheet.meshes[mesh].primitives) {
      const spots = column(attributes.POSITION)
      const corner = (i: number) => new THREE.Vector3(...spots.slice(i * 3, i * 3 + 3)).add(new THREE.Vector3(...translation))
      const order = column(indices)
      for (let i = 0; i < order.length; i += 3) found.push(new THREE.Triangle(corner(order[i]), corner(order[i + 1]), corner(order[i + 2])))
    }
  }
  return found
}

function touching(held: Grip, side: 'L' | 'R', squeeze: number) {
  const hand = new THREE.Matrix4().compose(held.wrist, held.turn, new THREE.Vector3(0.01, 0.01, 0.01))
  const spots = new Map([['Hand', pads[`${side}Hand`].map((spot) => new THREE.Vector3(...spot).applyMatrix4(hand))]])
  let bone = hand
  folded(held, squeeze).forEach(([bend, spread, roll], i) => {
    const name = `Finger${Math.floor(i / 3)}${['', '1', '2'][i % 3]}`
    const { at, turn } = rest[side + name]
    const local = new THREE.Matrix4().compose(new THREE.Vector3(...at), bent(new THREE.Quaternion(...turn), new THREE.Quaternion(), bend, spread, roll), new THREE.Vector3(1, 1, 1))
    bone = (i % 3 ? bone : hand).clone().multiply(local)
    if (i % 3 === 2) spots.set(name, pads[side + name].map((spot) => new THREE.Vector3(...spot).applyMatrix4(bone)))
  })
  return spots
}

function gap(spots: THREE.Vector3[], faces: THREE.Triangle[]) {
  const around = new THREE.Box3().setFromPoints(spots).expandByScalar(REACH)
  const spot = new THREE.Vector3()
  let least = REACH
  for (const face of faces) if (around.intersectsTriangle(face)) for (const pad of spots) least = Math.min(least, face.closestPointToPoint(pad, spot).distanceTo(pad))
  return least
}

for (const [gun, poses] of Object.entries(GRIPS)) {
  test(`every authored hand on the ${gun} touches it`, () => {
    const whole = triangles(gun)
    for (const spot of Object.keys(poses).filter((name) => !['on', 'squeezed'].includes(name))) {
      const held = grip(gun, spot)!
      const faces = WORN[spot] ? [...triangles(gun, ['mag', 'rounds']), ...triangles(`${gun}-${WORN[spot]}`)] : whole
      const side = spot === 'R' ? 'R' : 'L'
      const spots = touching(held, side, spot === 'R' ? POISED : 1)
      const pressed = spot === 'pull' ? ['Finger02', 'Finger12', 'Finger22'] : [...spots.keys()]
      for (const name of pressed) assert.ok(gap(spots.get(name)!, faces) < NEAR, `${spot} ${name} ${gap(spots.get(name)!, faces)}`)
    }
  })
}

test('the palm sits ahead of the wrist and the axes are square', () => {
  for (const gun of Object.keys(GRIPS)) for (const side of ['L', 'R'] as const) {
    const held = grip(gun, side)
    if (!held) continue
    const { palm, along, across } = clasped(held, side)
    assert.ok(Math.abs(palm.distanceTo(held.wrist) - 0.08) < 1e-6)
    assert.ok(Math.abs(along.dot(across)) < 1e-6)
  }
})

test('the trigger finger moves smoothly from the frame to the trigger', () => {
  for (const gun of Object.keys(GRIPS)) {
    const held = grip(gun, 'R')
    if (!held?.index) continue
    let last = folded(held, 0)
    for (let squeeze = 0.02; squeeze <= 1; squeeze += 0.02) {
      const now = folded(held, squeeze)
      now.forEach((row, i) => row.forEach((value, k) => assert.ok(Math.abs(value - last[i][k]) < 0.12)))
      last = now
    }
  }
})

test('a hand closes on what it reaches and opens as it leaves', () => {
  const hold = clasped(grip('mp5', 'mag')!, 'L')
  const mag = { at: hold.palm, along: hold.along, across: hold.across, grip: hold.grip }
  assert.equal(clutch({ mag }, 'mag', 'mag', 0.3, false)!.tight, 1)
  assert.equal(clutch({ mag }, 'pouch', 'pouch', 0.5, true)!.tight, 1)
  assert.equal(clutch({ mag }, 'home', 'pouch', 0.3, false), null)
  assert.ok(clutch({ mag }, 'home', 'mag', 1, false)!.tight > 0.99)
})
