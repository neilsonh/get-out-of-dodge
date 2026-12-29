import * as THREE from 'three'
import { GRIPS } from './arsenal/grips.ts'
import type { Hold } from './fingers.ts'
import type { Poses } from './guns.ts'
import type { Spot } from './reload.ts'
import { SHOTS, type Gun } from './goods.ts'
import { closing, letting } from './weight.ts'

export interface Grip {
  wrist: THREE.Vector3
  turn: THREE.Quaternion
  arm: THREE.Vector3
  digits: number[]
  index?: { on: number[]; pull: number[] }
  slot?: string
}

export const PALM = 0.08
export const POISED = 0.8
const KNUCKLES = [[9.44, -0.2, -2.24], [9.56, -0.19, 0.15], [8.02, 1.2, 3.97]] as const
const BENDS = new THREE.Vector3(0, 0, 1)
const SPREADS = new THREE.Vector3(0, 1, 0)
const ROLLS = new THREE.Vector3(1, 0, 0)

const part = new THREE.Quaternion()

export function grip(gun: string, spot: string): Grip | null {
  const row = GRIPS[gun]?.[spot]
  if (!row) return null
  const { on, squeezed } = GRIPS[gun]
  return {
    slot: spot,
    wrist: new THREE.Vector3(row[0], row[1], row[2]).multiplyScalar(1e-4),
    turn: new THREE.Quaternion(row[3], row[4], row[5], row[6]).normalize(),
    arm: new THREE.Vector3(row[7], row[8], row[9]).normalize(),
    digits: row.slice(10).map((value) => value / 1000),
    index: spot === 'R' && on ? { on: on.map((value) => value / 1000), pull: (squeezed ?? on).map((value) => value / 1000) } : undefined,
  }
}

export function clasped(held: Grip, side: 'L' | 'R'): Hold {
  const flip = side === 'L' ? 1 : -1
  const [first, middle, last] = KNUCKLES.map(([x, y, z]) => new THREE.Vector3(x, y, z * flip).applyQuaternion(held.turn))
  const along = middle.normalize()
  const across = first.sub(last)
  across.addScaledVector(along, -across.dot(along)).normalize()
  return { frame: new THREE.Matrix4(), section: { y: 0, wide: 0, tall: 0 }, thumb: new THREE.Vector3(), palm: held.wrist.clone().addScaledVector(along, PALM), along, across, grip: held }
}

export function pointing({ digits, index }: Grip, squeeze: number) {
  const off = digits.slice(5, 9)
  if (!index) return off
  const [from, to, share] = squeeze < POISED ? [off, index.on, squeeze / POISED] : [index.on, index.pull, (squeeze - POISED) / (1 - POISED)]
  return from.map((value, i) => value + (to[i] - value) * share)
}

export function bent(rest: THREE.Quaternion, into: THREE.Quaternion, bend: number, spread = 0, roll = 0) {
  into.copy(rest).multiply(part.setFromAxisAngle(BENDS, bend))
  if (spread) into.multiply(part.setFromAxisAngle(SPREADS, spread))
  if (roll) into.multiply(part.setFromAxisAngle(ROLLS, roll))
  return into
}

export interface Fist {
  from: Grip
  to: Grip
  share: number
  tight: number
}

export function clutch(poses: Poses, from: Spot, to: Spot, raw: number, carrying: Grip | null): Fist | null {
  const [a, b] = carrying ? [carrying, carrying] : [poses[from]?.grip, poses[to]?.grip]
  const near = raw < 0.5 ? a : b
  if (!near) return null
  return { from: near, to: near, share: 0, tight: a === b ? 1 : raw < 0.5 ? letting(raw) : closing(raw) }
}

export function shifted({ from, to, share }: Fist): Grip {
  if (from === to || !share) return from
  return { ...from, arm: from.arm.clone().lerp(to.arm, share).normalize(), digits: from.digits.map((value, i) => value + (to.digits[i] - value) * share) }
}

export function folded(held: Grip, squeeze: number): [bend: number, spread: number, roll: number][] {
  const [bend, spread, roll, middle, tip] = held.digits
  const rows: [number, number, number][] = [[bend, spread, roll], [middle, 0, 0], [tip, 0, 0]]
  for (let digit = 1; digit < 5; digit++) {
    const [a, b, c, d] = digit === 1 ? pointing(held, squeeze) : held.digits.slice(1 + digit * 4, 5 + digit * 4)
    rows.push([a, b, 0], [c, 0, 0], [d, 0, 0])
  }
  return rows
}

const FAR = 0.08
const LEAVES = new THREE.Vector3(0.015, 0, 0.02)

const posed = (held: Grip, side: 'L' | 'R') => {
  const hold = clasped(held, side)
  return { hold, pose: { at: hold.palm, along: hold.along, across: hold.across, grip: held } }
}

export function taken(gun: string, spot: string, { mag, pulled }: Poses, side: 'L' | 'R' = 'L') {
  const own = grip(gun, spot)
  if (!own) return null
  const { hold, pose } = posed(own, side)
  const down = mag && pulled ? mag.at.y - pulled.at.y : 0.12
  const off = mag && pulled ? pulled.at.clone().sub(mag.at) : LEAVES
  const clear = { ...pose, at: Math.abs(off.z) > FAR ? pose.at.clone().add(off) : pose.at.clone().add(LEAVES).setY(pose.at.y - down) }
  const tapped = { at: pose.at.clone().setY(pose.at.y - 0.045), along: pose.along, across: pose.across }
  return { poses: { mag: pose, pulled: clear, tapped }, clasp: { side, hold, off: pose.at.clone().negate() } }
}

export function drawn(gun: string, side: 'L' | 'R', stroke: number, turning = false): Poses {
  const own = grip(gun, 'pull')
  if (!own) return {}
  const { pose } = posed(own, side)
  if (turning) return { pull: { ...pose, rides: 'action' }, back: { ...pose, rides: 'action' } }
  return { pull: pose, back: { ...pose, at: pose.at.clone().setZ(pose.at.z - stroke) } }
}

export function loosened(gun: string) {
  const held = grip(gun, 'round')
  return held && { held, hold: clasped(held, ['top', 'strip'].includes(SHOTS[gun as Gun].feed) ? 'R' : 'L') }
}

export function riding(gun: string, spot: string, rides?: 'action' | 'lid', side: 'L' | 'R' = 'L') {
  const own = grip(gun, spot)
  return own && { ...posed(own, side).pose, rides }
}
