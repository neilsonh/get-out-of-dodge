import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import * as THREE from 'three'
import { GRIPS } from './arsenal/grips.ts'
import { Forelimb, palmed, wristed, wristing, type Side } from './forelimb.ts'
import { clasped, clutch, folded, grip, POISED } from './grips.ts'
import { posed, unpacked } from './page.ts'
import { isOdd } from './oddments.ts'
import { SHOTS } from './goods.ts'

type Spot = [number, number, number]
const WORN: Record<string, string> = { extended: 'long', taped: 'taped', quick: 'quick' }
const PINCHED = ['Finger0', 'Finger1']
const TOUCHING: Record<string, string[]> = { pull: [...PINCHED, 'Finger2'], slap: ['Hand'], 'm1911 mag': PINCHED, 'm1911 quick': PINCHED, 'glock mag': PINCHED, 'glock quick': PINCHED, round: PINCHED, 'nailgun mag': PINCHED, 'heater mag': PINCHED, 'bow R': ['Finger1', 'Finger2', 'Finger3'], 'chainsaw pull': ['Hand', 'Finger1', 'Finger2', 'Finger3', 'Finger4'], 'aa12 quick': PINCHED, 'garand mag': PINCHED, ...Object.fromEntries(['beretta', 'luger', 'p38', 'eagle'].flatMap((gun) => [[`${gun} mag`, PINCHED], [`${gun} quick`, PINCHED]])) }
const NEAR = 0.0015
const CLOSE = 0.0035
const BOTH = new Set(['m1911', 'glock', 'beretta', 'luger', 'p38', 'eagle', 'colt', 'python', 'heater'])
const REACH = 0.02

function triangles(file: string, left: string[] = [], only?: string) {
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
    if (mesh === undefined || left.includes(name) || (only && name !== only)) continue
    for (const { attributes, indices } of sheet.meshes[mesh].primitives) {
      const spots = column(attributes.POSITION)
      const corner = (i: number) => new THREE.Vector3(...spots.slice(i * 3, i * 3 + 3)).add(new THREE.Vector3(...(only ? [0, 0, 0] : translation)))
      const order = column(indices)
      for (let i = 0; i < order.length; i += 3) found.push(new THREE.Triangle(corner(order[i]), corner(order[i + 1]), corner(order[i + 2])))
    }
  }
  return found
}

const SHELL = [[-30, 34, 10.2]]
const CARTRIDGE = [[-46, 4, 5.4], [4, 23, 3.4]]
const ROUNDS: Record<string, number[][]> = {
  trench: SHELL, spas12: SHELL, kar98: CARTRIDGE, remington: CARTRIDGE, winchester: CARTRIDGE,
  coach: [[-30, 34, 10.2, 11.5], [-30, 34, 10.2, -11.5]], m79: [[-26, 34, 20], [34, 54, 13]],
  colt: [[-21, 11, 6], [11, 24, 4.4]], python: [[-22, -8, 10], [-8, -2, 17], [-2, 46, 17]],
}
const loose = (gun: string) => ROUNDS[gun].flatMap(([from, to, wide, aside = 0]) => {
  const rod = new THREE.CylinderGeometry(wide / 1000, wide / 1000, (to - from) / 1000, 20).rotateX(Math.PI / 2).translate(aside / 1000, 0, (from + to) / 2000).toNonIndexed().getAttribute('position')
  return Array.from({ length: rod.count / 3 }, (_, i) => new THREE.Triangle(...([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(rod, i * 3 + k)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3])))
})

const APART: Record<string, string[]> = { bow: ['load'], crossbow: ['tool'], chainsaw: ['round', 'cord'] }
const MOVING: Record<string, string> = { 'crossbow pull': 'tool', 'crossbow round': 'load', 'nailgun mag': 'load', 'chainsaw pull': 'cord', 'chainsaw mag': 'round' }
const string = () => {
  const spots = new THREE.CylinderGeometry(0.0017, 0.0017, 0.24, 20).toNonIndexed().getAttribute('position')
  return Array.from({ length: spots.count / 3 }, (_, i) => new THREE.Triangle(...([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(spots, i * 3 + k)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3])))
}

const page = async (name: string) => {
  const { buffer, byteOffset, byteLength } = readFileSync(new URL(`./reach/${name}.bin`, import.meta.url))
  return unpacked(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer)
}
const arms = await page('arms')
const pages = Object.fromEntries(await Promise.all(Object.keys(GRIPS).map(async (gun) => [gun, await page(gun)] as const)))

function gloved(gun: string, side: Side, slot: string) {
  const held = grip(gun, slot)!
  const { head, part } = arms
  const own = pages[gun]
  const limb = new Forelimb(side, head[side], { slim: head.slim, thin: head.thin, upper: head.sleeve.upper, fore: head.sleeve.fore, long: 28 })
  limb.pose({ wrist: held.wrist, turn: held.turn, arm: held.arm, rows: folded(held, slot === 'R' ? POISED : 1), shares: {} }, new THREE.Vector3(0, -0.2, -0.3))
  const [spots, moved, skin, weight] = [part(`${side}spots`), posed(arms, own, side, slot, 'moved'), part(`${side}skin`), part(`${side}weight`)]
  const digits = new Map<string, THREE.Vector3[]>()
  for (let i = 0; i < spots.length / 3; i++) {
    const from = new THREE.Vector3(...[0, 1, 2].map((k) => spots[i * 3 + k] / head.units.spots + moved[i * 3 + k]) as Spot)
    const spot = new THREE.Vector3()
    for (let k = 0; k < 4; k++) spot.addScaledVector(from.clone().applyMatrix4(limb.bones[skin[i * 4 + k]]), weight[i * 4 + k] / 255)
    const name = /^Finger\d/.exec(head[side].names[skin[i * 4]])?.[0] ?? 'Hand'
    digits.set(name, [...(digits.get(name) ?? []), spot])
  }
  return digits
}

function gap(spots: THREE.Vector3[], faces: THREE.Triangle[]) {
  const around = new THREE.Box3().setFromPoints(spots).expandByScalar(REACH)
  const spot = new THREE.Vector3()
  let least = REACH
  for (const face of faces) if (around.intersectsTriangle(face)) for (const pad of spots) least = Math.min(least, face.closestPointToPoint(pad, spot).distanceTo(pad))
  return least
}

const nearest = (spots: THREE.Vector3[], others: THREE.Vector3[]) => Math.sqrt(Math.min(...spots.map((spot) => others.reduce((least, other) => Math.min(least, spot.distanceToSquared(other)), Infinity))))

for (const gun of Object.keys(GRIPS)) {
  test(`every gloved finger on the ${gun} touches it`, () => {
    const { slots } = pages[gun].head
    for (const side of ['L', 'R'] as const) for (const slot of slots[side]) {
      const moving = MOVING[`${gun} ${slot}`]
      const faces = moving ? triangles(gun, [], moving) : `${gun} ${slot}` === 'bow R' ? string() : slot === 'round' ? loose(gun) : WORN[slot] ? [...triangles(gun, ['mag', 'rounds']), ...triangles(`${gun}-${WORN[slot]}`)] : triangles(gun, APART[gun])
      const digits = gloved(gun, side, slot)
      for (const name of TOUCHING[`${gun} ${slot}`] ?? TOUCHING[slot] ?? [...digits.keys()]) {
        const off = gap(digits.get(name)!, faces)
        const other = BOTH.has(gun) && side === 'L' && (slot === 'L' || slot === 'pull') ? nearest(digits.get(name)!, [...gloved(gun, 'R', 'R').values()].flat()) : Infinity
        assert.ok(off < NEAR || other < CLOSE, `${slot} ${name} ${off} ${other}`)
      }
    }
  })
}

test('a palm put somewhere stays there', () => {
  for (const side of ['L', 'R'] as const) {
    const at = new THREE.Vector3(0.1, 0.2, 0.3)
    const { wrist, turn } = wristed(side, at, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))
    assert.ok(palmed(side, wrist, turn).distanceTo(at) < 1e-6)
  }
})

test('a wrist never bends further than it can', () => {
  const turn = new THREE.Quaternion()
  assert.ok(wristing(turn, new THREE.Vector3(-0.2, 1, 0).normalize()).angleTo(new THREE.Vector3(1, 0, 0)) < 1.11)
  const near = new THREE.Vector3(1, 0.2, 0).normalize()
  assert.equal(wristing(turn, near), near)
})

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
  assert.equal(clutch({ mag }, 'mag', 'mag', 0.3, null)!.tight, 1)
  assert.equal(clutch({ mag }, 'pouch', 'pouch', 0.5, hold.grip)!.tight, 1)
  assert.equal(clutch({ mag }, 'home', 'pouch', 0.3, null), null)
  assert.ok(clutch({ mag }, 'home', 'mag', 1, null)!.tight > 0.99)
})

test('the sleeve reaches the shoulder however far away it is', () => {
  const { head, part } = arms
  const long = Math.max(...part('run')) - head.sleeve.fore
  for (const side of ['L', 'R'] as const) for (const away of [0.2, 0.45, 0.8]) {
    const limb = new Forelimb(side, head[side], { slim: head.slim, thin: head.thin, upper: head.sleeve.upper, fore: head.sleeve.fore, long })
    const shoulder = new THREE.Vector3(0.1, -0.1, -away)
    const { wrist, turn } = wristed(side, new THREE.Vector3(), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))
    limb.pose({ wrist, turn, arm: new THREE.Vector3(0, 0, 1), rows: folded(grip('mp5', side)!, 1), shares: {} }, shoulder)
    const [x, y, z] = head.sleeve.upper
    const end = new THREE.Vector3(x, y, side === 'L' ? z : -z).multiplyScalar(long).add(new THREE.Vector3(head.sleeve.fore, 0, 0)).applyMatrix4(limb.sleeve[4])
    const elbow = new THREE.Vector3(head.sleeve.fore, 0, 0).applyMatrix4(limb.sleeve[4])
    assert.ok(end.distanceTo(elbow) > shoulder.distanceTo(elbow) - 1e-4)
    assert.ok(end.clone().sub(elbow).angleTo(shoulder.clone().sub(elbow)) < 1e-3)
  }
})

test('every gun has both hands and something to hold while reloading', () => {
  for (const gun of Object.keys(SHOTS)) {
    assert.ok(grip(gun, 'L') && grip(gun, 'R'), gun)
    if (isOdd(gun)) continue
    assert.ok(grip(gun, 'mag') || grip(gun, 'round'), gun)
  }
})
