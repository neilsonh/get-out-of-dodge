import * as THREE from 'three'
import { seated } from './fingers.ts'
import { shifted, type Fist } from './grips.ts'
import type { Model } from './guns'
import type { Person } from './person'

const UP = new THREE.Vector3(0, 1, 0)
const REACH = 0.97
const EASY = 0.9
const SLIDE = 0.09

const PALM = 0.08
const BEHIND = 0.95
const WRIST = 0.42
const CUPPED = 0.8
const GRIPPED = 0.85
const DROPPED = 0.75
const CLEAR = 0.06
const LOOSE = 0.25
const QUICK = 3
const SLID = 0.24
const ALIGNED = 0.65
const HUNG = 0.16
const SWAY = 22
const FIRM = 200
const SWIVEL = 6
const SLICE = 3

export const between = (share: number) => 4 * share * (1 - share)

export function eased(from: THREE.Vector3, to: THREE.Vector3, most: number) {
  const angle = from.angleTo(to)
  if (angle <= most) return to.clone()
  const axis = from.clone().cross(to).normalize()
  return from.clone().applyAxisAngle(axis, most)
}

export function slack(gap: THREE.Vector3, way: THREE.Vector3, reach: number) {
  const along = gap.dot(way)
  return Math.sqrt(Math.max(0, along * along - gap.lengthSq() + reach * reach)) - along
}

export interface Away {
  at: THREE.Vector3
  along: THREE.Vector3
  across: THREE.Vector3
  share: number
  clasp?: number
  roll?: number
  over?: number
  fist?: Fist | null
}

export interface Grip {
  at: THREE.Vector3
  toward: THREE.Vector3
  roll?: number
  slip?: number
  away?: { L?: Away | null; R?: Away | null }
  steady?: boolean
  loading?: number
}

export function stood(body: THREE.Object3D, at: THREE.Vector3, toward: THREE.Vector3, roll: number) {
  body.position.copy(at)
  body.up.copy(UP)
  body.lookAt(at.clone().add(toward))
  if (roll) body.rotateZ(roll)
  body.updateMatrixWorld(true)
}

export function hold(person: Person, model: Model, { at, toward, roll = 0, slip = 0, away = {}, steady = false, loading = 0 }: Grip) {
  const { body, style, holds, clasp, action } = model
  const before = body.matrixWorld.clone().invert()
  stood(body, at, toward, roll)
  const [left, up, ahead] = [0, 1, 2].map((axis) => new THREE.Vector3().setFromMatrixColumn(body.matrixWorld, axis))
  const right = left.clone().negate()
  const mix = (x: number, y: number, z: number) => left.clone().multiplyScalar(x).addScaledVector(up, y).addScaledVector(ahead, z).normalize()
  const local = (x: number, y: number, z: number) => body.localToWorld(new THREE.Vector3(x, y, z))

  const facing = (way: THREE.Vector3) => mix(way.x, way.y, way.z)
  const [near, fore] = [seated(holds.R, 'R'), seated(holds.L, 'L', holds.L.over ? SLICE : Infinity)]
  const [pull, stack, cup, lift] = [near.along, near.across, fore.along, fore.across].map(facing)
  const fists = { L: away.L?.fist ?? null, R: away.R?.fist ?? null }
  const firm = (side: 'L' | 'R') => Math.max(holds[side].grip ? 1 - (away[side]?.share ?? 0) : 0, fists[side]?.tight ?? 0)
  const arms = { L: aimed('L'), R: aimed('R') }
  let slid = 0
  const main = () => local(near.palm.x, near.palm.y, near.palm.z).addScaledVector(pull, -PALM)
  const second = () => local(fore.palm.x, fore.palm.y, fore.palm.z + (holds.L.slides ? slip - (style === 'pump' ? 0 : slid) : 0)).addScaledVector(cup, -PALM)
  function aimed(side: 'L' | 'R') {
    const [own, fist] = [holds[side].grip?.arm, fists[side] && shifted(fists[side]).arm]
    if (!own && !fist) return null
    return facing((own ?? fist!).clone().lerp(fist ?? own!, away[side]?.share ?? 0))
  }
  if (steady) {
    const back = toward.clone().setY(0).normalize().multiplyScalar(-0.86).addScaledVector(UP, -0.5).normalize()
    const room = ([['L', second], ['R', main]] as const).map(([side, spot]) => slack(person.shoulder(side, new THREE.Vector3()).sub(spot()), back, person.span(side) * BEHIND))
    person.nudge(back.multiplyScalar(Math.max(0, Math.min(...room))))
  }

  for (let i = 0; i < 3; i++) {
    for (const [side, spot] of [['L', second], ['R', main]] as const) {
      const here = 1 - (away[side]?.share ?? 0)
      const from = person.shoulder(side, new THREE.Vector3())
      const target = spot()
      const over = target.distanceTo(from) - person.span(side) * (side === 'L' && !steady ? EASY : REACH)
      if (over > 0 && steady) person.nudge(from.sub(target).normalize().multiplyScalar(-over * here))
      else if (over > 0 && side === 'L' && holds.L.slides && !holds.L.grip) slid = Math.min(SLIDE, slid + over * 1.1)
      else if (over > 0) body.position.addScaledVector(from.sub(target).normalize(), over * here)
      body.updateMatrixWorld(true)
    }
  }
  const moved = before.premultiply(body.matrixWorld)
  for (const side of ['L', 'R'] as const) {
    const [gone, tight] = [away[side], fists[side]?.tight ?? 0]
    if (!gone || !tight) continue
    gone.at.lerp(gone.at.clone().applyMatrix4(moved), tight)
    gone.along.lerp(gone.along.clone().transformDirection(moved), tight).normalize()
    gone.across.lerp(gone.across.clone().transformDirection(moved), tight).normalize()
  }
  const elbows = { L: new THREE.Vector3(), R: new THREE.Vector3() }
  for (const [side, spot, along] of [['L', second, cup], ['R', main, pull]] as const) {
    const out = side === 'L' ? left : right
    const here = 1 - (away[side]?.share ?? 0)
    const { upper, fore } = person.arm(side)
    const low = side === 'R' ? loading : 0
    const crossed = side === 'R' ? Math.max(0, -person.chest().left.dot(ahead)) * loading : 0
    const upright = side === 'L' && !holds.L.over && !holds.L.slides
    const line = ahead.clone().addScaledVector(out, side === 'L' && !holds.L.over ? -0.75 : -0.42 + 0.14 * low).addScaledVector(up, upright ? 0.8 : 0.42 + 0.28 * low + 2 * crossed).normalize().lerp(along, 0.3).lerp(arms[side] ?? along, arms[side] ? firm(side) : 0).normalize()
    const elbow = person.trail(side, spot().addScaledVector(line, -fore))
    if (steady && (side === 'R' || holds.L.over || holds.L.grip)) {
      const from = person.shoulder(side, new THREE.Vector3())
      const way = elbow.clone().sub(from).normalize().lerp(ahead.clone().multiplyScalar(0.45).addScaledVector(up, -0.85).addScaledVector(out, 0.2).normalize(), 0.5).normalize()
      person.slide(side, elbow.clone().addScaledVector(way, -upper).sub(from).clampLength(0, SLID).multiplyScalar(here))
    }
    elbows[side].copy(elbow.sub(person.shoulder(side, new THREE.Vector3())).normalize())
  }
  const settle = (side: 'L' | 'R', wrist: THREE.Vector3, along: THREE.Vector3, across: THREE.Vector3, elbow: THREE.Vector3, most = WRIST) => {
    const palm = wrist.clone().addScaledVector(along, PALM)
    const hand = along.clone()
    const gone = away[side]?.share ?? 0
    if (gone) {
      const bent = wrist.clone().addScaledVector(arms[side] ? along.clone().lerp(arms[side], fists[side]?.tight ?? 0).normalize() : along, -person.arm(side).fore)
      bent.y = Math.min(bent.y, wrist.y - HUNG)
      elbow.lerp(bent.sub(person.shoulder(side, new THREE.Vector3())).normalize(), ALIGNED * gone * (1 - (away[side]?.over ?? 0))).normalize()
    }
    if (steady && firm(side)) {
      const from = person.shoulder(side, new THREE.Vector3())
      const over = from.distanceTo(wrist) - person.span(side) * REACH
      if (over > 0) person.slide(side, wrist.clone().sub(from).normalize().multiplyScalar(over * firm(side)))
    }
    person.sway(`${side}elbow`, elbow, gone ? SWAY * 0.6 : SWAY)
    person.swivel(side, elbow, wrist, gone ? SWIVEL * 3 : SWIVEL)
    for (let i = 0; i < 4; i++) {
      person.grasp(side, palm.clone().addScaledVector(hand, -PALM), elbow)
      hand.copy(eased(person.forearm(side), along, most + (Math.PI - most) * firm(side)))
    }
    const exact = hand.clone()
    person.sway(`${side}hand`, hand, gone ? SWAY : FIRM)
    hand.lerp(exact, firm(side)).normalize()
    person.grasp(side, palm.clone().addScaledVector(hand, -PALM), elbow)
    person.orient(side, hand, across.clone().addScaledVector(hand, -across.dot(hand)).normalize())
  }
  const mixed = (side: 'L' | 'R', wrist: THREE.Vector3, along: THREE.Vector3, across: THREE.Vector3) => {
    const gone = away[side]
    if (!gone?.share) return [wrist, along, across] as const
    const lead = along.clone().lerp(gone.along, gone.share).normalize()
    const spot = wrist.clone().addScaledVector(along, PALM).lerp(gone.at, gone.share)
    spot.addScaledVector(side === 'L' ? left : right, CLEAR * between(gone.share))
    return [spot.addScaledVector(lead, -PALM), lead, across.clone().lerp(gone.across, gone.share).normalize()] as const
  }
  const free = away.R?.share ?? 0
  const tucked = steady ? 0.15 : DROPPED
  settle('R', ...mixed('R', main(), pull, stack), elbows.R.lerp(right.clone().multiplyScalar(0.85).addScaledVector(UP, -1).addScaledVector(ahead, -0.15).normalize(), tucked + (1 - tucked) * free).normalize(), GRIPPED + (WRIST - GRIPPED) * free)
  const clutched = (side: 'L' | 'R') => {
    const fist = fists[side]
    if (!fist?.tight) return false
    person.wrap(side, body, { ...holds[side], grip: shifted(fist) }, true)
    if (fist.tight < 1) person.open(side, 1 - fist.tight, 0.72)
    return true
  }
  if (clutched('R')) person.squeeze = 0
  else if (free < 1) {
    person.wrap('R', body, holds.R, !free)
    if (free) person.open('R', Math.min(1, free * QUICK), 0.8 - LOOSE * between(free))
  } else person.curl('R', 0.8, 0.75)
  const { left: side, ahead: front } = person.chest()
  const gone = away.L?.share ?? 0
  const low = gone * (1 - (away.L?.over ?? 0))
  settle('L', ...mixed('L', second(), cup, lift), elbows.L.lerp(side.clone().multiplyScalar(0.3 + 0.3 * low).addScaledVector(UP, -1).addScaledVector(front, -0.45 * low).normalize(), holds.L.solid ? 0.15 + 0.85 * gone : 1).normalize(), CUPPED + (WRIST - CUPPED) * gone)
  if (clutched('L')) return
  const tight = clasp && !fists[clasp.side] ? away[clasp.side]?.clasp ?? 0 : 0
  if (clasp && tight > 0) {
    const turned = away.L?.roll ? new THREE.Matrix4().makeRotationZ(away.L.roll) : new THREE.Matrix4().makeRotationX(style === 'break' && action ? action.rotation.x : 0)
    const spot = body.worldToLocal(person.palm(clasp.side)).add(clasp.off.clone().applyMatrix4(turned))
    person.wrap(clasp.side, { matrixWorld: body.matrixWorld.clone().multiply(turned.setPosition(spot)) }, clasp.hold, tight === 1)
    if (tight < 1) person.open(clasp.side, 1 - tight, 0.72)
  }
  if (tight > 0 && clasp?.side === 'L') return
  if (gone < 1) {
    person.wrap('L', body, holds.L, !gone)
    if (gone) person.open('L', Math.min(1, gone * QUICK), 0.7 - LOOSE * between(gone))
  } else person.curl('L', 0.8)
}
