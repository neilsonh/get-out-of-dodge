import * as THREE from 'three'
import { bent, clasped, folded, PALM, type Grip } from './grips.ts'

export type Side = 'L' | 'R'
export type Row = [bend: number, spread: number, roll: number]

export interface Stance {
  wrist: THREE.Vector3
  turn: THREE.Quaternion
  arm: THREE.Vector3
  rows: Row[]
  shares: Record<string, number>
}

export interface Frame {
  names: string[]
  at: number[][]
  rest: number[][]
  bound: number[][]
  into: number[][]
}

export const FORE = 0.265
const UPPER = 0.3
const BENT = 0.8
const POLE = new THREE.Vector3(0.4, -0.9, -0.1)
export const SHOULDER = new THREE.Vector3(0.19, -0.24, -0.06)

const unturned = (side: Side) => {
  const { along, across } = clasped({ wrist: new THREE.Vector3(), turn: new THREE.Quaternion(), arm: new THREE.Vector3(), digits: [] }, side)
  return based(along, across).invert()
}

function based(along: THREE.Vector3, across: THREE.Vector3) {
  const flat = across.clone().addScaledVector(along, -across.dot(along)).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, flat, along.clone().cross(flat)))
}

const PALMS = { L: unturned('L'), R: unturned('R') }

export const wristed = (side: Side, at: THREE.Vector3, along: THREE.Vector3, across: THREE.Vector3) => ({ wrist: at.clone().addScaledVector(along, -PALM), turn: based(along, across).multiply(PALMS[side]) })

const HEADING = new THREE.Vector3(1, 0, 0)

export const palmed = (side: Side, wrist: THREE.Vector3, turn: THREE.Quaternion) => wrist.clone().addScaledVector(HEADING.clone().applyQuaternion(PALMS[side].clone().invert()).applyQuaternion(turn), PALM)

export function pointed(wrist: THREE.Vector3, shoulder: THREE.Vector3, pole: THREE.Vector3) {
  const line = wrist.clone().sub(shoulder)
  const far = line.length()
  line.divideScalar(far || 1)
  if (far >= UPPER + FORE) return line
  const along = (UPPER * UPPER - FORE * FORE + far * far) / (2 * far)
  const out = Math.sqrt(Math.max(0, UPPER * UPPER - along * along))
  const aside = pole.clone().addScaledVector(line, -pole.dot(line)).normalize()
  return wrist.clone().sub(shoulder.clone().addScaledVector(line, along).addScaledVector(aside, out)).normalize()
}

export const poled = (side: Side) => POLE.clone().setX(side === 'L' ? POLE.x : -POLE.x)

export function wristing(turn: THREE.Quaternion, arm: THREE.Vector3) {
  const hand = HEADING.clone().applyQuaternion(turn)
  const angle = hand.angleTo(arm)
  if (angle <= BENT) return arm
  return hand.applyAxisAngle(hand.clone().cross(arm).normalize(), BENT)
}

export function mingled(relaxed: Row[], parts: { grip: Grip; share: number; squeeze: number }[]) {
  const loose = Math.max(0, 1 - parts.reduce((sum, { share }) => sum + share, 0))
  const rows = relaxed.map((row) => row.map((value) => value * loose) as Row)
  for (const { grip, share, squeeze } of parts) if (share > 0) folded(grip, squeeze).forEach((row, i) => row.forEach((value, k) => (rows[i][k] += value * share)))
  return { rows, loose }
}

const quat = (values: number[]) => new THREE.Quaternion(values[0], values[1], values[2], values[3])

export class Forelimb {
  readonly bones: THREE.Matrix4[]
  readonly sleeve = Array.from({ length: 5 }, () => new THREE.Matrix4())
  private frame: Frame
  private rest: THREE.Quaternion[]
  private bound: THREE.Quaternion[]
  private at: THREE.Vector3[]
  private into: THREE.Matrix4[]
  private digits: { full: THREE.Matrix4; mid: THREE.Matrix4 }[]
  private slim: THREE.Matrix4
  private lift: THREE.Vector3
  private fore: number
  private long: number
  private home: { arm: THREE.Vector3; side: THREE.Vector3 } | null = null
  private root = new THREE.Matrix4()
  private spare = new THREE.Matrix4()
  private turn = new THREE.Quaternion()
  private half = new THREE.Quaternion()
  private one = new THREE.Vector3(1, 1, 1)
  private small = new THREE.Vector3(0.01, 0.01, 0.01)
  private swing = new THREE.Matrix4()

  constructor(side: Side, frame: Frame, { slim, thin, upper, fore, long }: { slim: number; thin: number; upper: number[]; fore: number; long: number }) {
    this.frame = frame
    this.rest = frame.rest.map(quat)
    this.bound = frame.bound.map(quat)
    this.at = frame.at.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    this.into = frame.into.map((values) => new THREE.Matrix4().fromArray(values))
    this.digits = frame.at.map(() => ({ full: new THREE.Matrix4(), mid: new THREE.Matrix4() }))
    this.bones = frame.names.map(() => new THREE.Matrix4())
    this.slim = new THREE.Matrix4().makeScale(slim, thin, thin)
    this.lift = new THREE.Vector3(upper[0], upper[1], side === 'L' ? upper[2] : -upper[2])
    this.fore = fore
    this.long = long
  }

  rested(grip: Grip) {
    this.home = { arm: grip.arm.clone(), side: new THREE.Vector3(0, 0, 1).applyQuaternion(grip.turn) }
  }

  pose({ wrist, turn, arm, rows }: Stance, shoulder: THREE.Vector3) {
    const { frame, spare, one, half } = this
    this.root.compose(wrist, turn, this.small)
    rows.forEach(([bend, spread, roll], i) => {
      const above = i % 3 ? this.digits[i - 1].full : this.root
      const full = bent(this.rest[i], this.turn, bend, spread, roll)
      const { full: whole, mid } = this.digits[i]
      half.copy(this.bound[i]).slerp(full, 0.5)
      mid.multiplyMatrices(above, spare.compose(this.at[i], half, one))
      whole.multiplyMatrices(above, spare.compose(this.at[i], full, one))
    })
    const swung = this.half.setFromUnitVectors(HEADING, arm.clone().applyQuaternion(this.turn.copy(turn).invert()))
    this.swing.multiplyMatrices(this.root, spare.makeRotationFromQuaternion(swung))
    frame.names.forEach((name, i) => {
      const out = this.bones[i]
      if (name === 'Hand') return void out.multiplyMatrices(this.root, this.into[i])
      if (name.startsWith('Twist')) return void out.copy(this.swing)
      const [, digit, joint = '', mid] = /^Finger(\d)([12]?)(Mid)?$/.exec(name)!
      const part = this.digits[Number(digit) * 3 + Number(joint || 0)]
      out.copy(mid ? part.mid : part.full)
      if (digit === '0' && joint) out.multiply(this.slim)
      out.multiply(this.into[i])
    })
    this.clothe(wrist, turn, arm, shoulder)
  }

  private clothe(wrist: THREE.Vector3, turn: THREE.Quaternion, arm: THREE.Vector3, shoulder: THREE.Vector3) {
    const along = arm.clone().negate()
    const palm = new THREE.Vector3(0, 0, 1).applyQuaternion(turn)
    const flat = (way: THREE.Vector3) => way.addScaledVector(along, -way.dot(along)).normalize()
    const calm = flat(this.home ? this.home.side.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(this.home.arm, arm)) : palm.clone())
    flat(palm)
    const twist = Math.atan2(calm.clone().cross(palm).dot(along), calm.dot(palm))
    const base = new THREE.Matrix4().makeBasis(along, calm.clone().cross(along), calm)
    const size = new THREE.Matrix4().makeScale(0.01, 0.01, 0.01)
    const place = new THREE.Matrix4().makeTranslation(wrist.x, wrist.y, wrist.z).multiply(base).multiply(size)
    for (let i = 0; i < 4; i++) this.sleeve[i].copy(place).multiply(this.spare.makeRotationX(twist * (1 - i / 3)))
    const elbow = wrist.clone().addScaledVector(along, this.fore / 100)
    const above = shoulder.clone().sub(elbow)
    const stretch = Math.max(1, (above.length() * 100) / this.long)
    const up = above.normalize().transformDirection(base.clone().invert())
    const level = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(this.lift, HEADING))
    const stretched = level.clone().invert().multiply(new THREE.Matrix4().makeScale(stretch, 1, 1)).multiply(level)
    const lifted = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(this.lift, up))
    this.sleeve[4].copy(place).multiply(this.spare.makeTranslation(this.fore, 0, 0)).multiply(lifted).multiply(stretched).multiply(this.spare.makeTranslation(-this.fore, 0, 0))
  }
}
