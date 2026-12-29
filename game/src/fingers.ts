import * as THREE from 'three'
import type { Grip } from './grips.ts'

export interface Section {
  y: number
  wide: number
  tall: number
}

export interface Hold {
  frame: THREE.Matrix4
  section: Section
  palm: THREE.Vector3
  along: THREE.Vector3
  across: THREE.Vector3
  thumb: THREE.Vector3
  grip?: Grip
}

export interface Clasp {
  side: 'L' | 'R'
  hold: Hold
  off: THREE.Vector3
  grip?: Grip
}

const SQUARE = 4
const PAD = 0.009
const STEPS = 22
const MOST = [1.35, 1.75, 1.15]
const TIP = [0.022, 0.026]
const SHARES = [0.45, 0.75, 1]
const BEND = new THREE.Vector3(0, 0, 1)
const SPREAD = new THREE.Vector3(0, 1, 0)
const ENOUGH = 20

export function apart(x: number, y: number, { y: middle, wide, tall }: Section) {
  const [p, q] = [Math.abs(x) / wide, Math.abs(y - middle) / tall]
  const reach = (p ** SQUARE + q ** SQUARE) ** (1 / SQUARE)
  if (reach < 1e-4) return -Math.min(wide, tall)
  return Math.hypot(x, y - middle) * (1 - 1 / reach)
}

type Thumb = [bend: number, spread: number, fold: number]

const found = new WeakMap<object, Thumb>()
const tried = new WeakMap<object, number>()

function solve(key: object, cost: (at: Thumb) => number, settled: boolean) {
  const known = found.has(key)
  const times = settled ? (tried.get(key) ?? 0) + 1 : 0
  if (settled) tried.set(key, times)
  let best = found.get(key)
  if (!best) {
    let least = Infinity
    for (let bend = -1.5; bend <= 1.5; bend += 0.15) for (let spread = -1.5; spread <= 1.5; spread += 0.15) for (const fold of [0, 0.25, 0.5, 0.9]) {
      const value = cost([bend, spread, fold])
      if (value < least) [least, best] = [value, [bend, spread, fold]]
    }
  }
  for (const size of settled && known && times < ENOUGH ? [0.06, 0.02] : known ? [] : [0.08, 0.04, 0.02, 0.01]) for (const axis of [0, 1, 2]) for (const way of [-size, size]) {
    const next = [...best!] as Thumb
    next[axis] = axis === 2 ? Math.max(0, next[2] + way) : next[axis] + way
    if (cost(next) < cost(best!)) best = next
  }
  found.set(key, best!)
  return best!
}

interface Link {
  bone: THREE.Object3D
  rest: THREE.Quaternion
}

const [turn, spot, tip] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3()]
const frames = [0, 1, 2, 3].map(() => new THREE.Matrix4())
const own = new THREE.Matrix4()

function place(link: Link, bend: number, spread: number, parent: THREE.Matrix4, into: THREE.Matrix4) {
  turn.setFromAxisAngle(BEND, bend)
  link.bone.quaternion.copy(link.rest).multiply(turn)
  if (spread) link.bone.quaternion.multiply(turn.setFromAxisAngle(SPREAD, spread))
  own.compose(link.bone.position, link.bone.quaternion, link.bone.scale)
  into.multiplyMatrices(parent, own)
}

export function wrap(hand: THREE.Object3D, fingers: Link[][], thumb: Link[], body: { matrixWorld: THREE.Matrix4 }, { frame, section, thumb: rest }: Hold, settled: boolean) {
  const unit = 1 / hand.getWorldScale(spot).x
  const start = new THREE.Matrix4().multiplyMatrices(body.matrixWorld, frame).invert().multiply(hand.matrixWorld)
  const gap = (at: THREE.Matrix4, long: number) => {
    let least = Infinity
    for (const share of SHARES) {
      tip.set(long * share, 0, 0).applyMatrix4(at)
      least = Math.min(least, apart(tip.x, tip.y, section))
    }
    return least - PAD
  }
  for (const chain of fingers) {
    let parent = start
    chain.forEach((link, joint) => {
      const long = chain[joint + 1]?.bone.position.x ?? TIP[0] * unit
      const into = frames[joint + 1]
      let bend = joint ? 0.05 : -0.5
      const step = (MOST[joint] - bend) / STEPS
      place(link, bend, 0, parent, into)
      for (let i = 0; i < STEPS && gap(into, long) > 0; i++) place(link, (bend += step), 0, parent, into)
      if (gap(into, long) < -0.001) place(link, bend - step / 2, 0, parent, into)
      parent = into
    })
  }
  const [base, middle, last] = thumb
  const pose = ([bend, spread, fold]: Thumb) => {
    place(base, bend, spread, start, frames[1])
    place(middle, fold * 0.6, 0, frames[1], frames[2])
    place(last, fold, 0, frames[2], frames[3])
  }
  const cost = (at: Thumb) => {
    pose(at)
    const gaps = [gap(frames[1], middle.bone.position.x), gap(frames[2], last.bone.position.x), gap(frames[3], TIP[1] * unit)]
    const inside = gaps.reduce((sum, value) => sum + Math.max(0, 0.001 - value), 0)
    const loose = gaps.reduce((sum, value) => sum + Math.max(0, value - 0.002), 0) * 0.3
    spot.setFromMatrixPosition(frames[1])
    tip.set(TIP[1] * unit, 0, 0).applyMatrix4(frames[3])
    return inside * 9 + Math.hypot(tip.x - rest.x, tip.y - rest.y, (tip.z - spot.z - rest.z) * 0.7) + loose + at[2] * 0.006
  }
  pose(solve(rest, cost, settled))
  hand.updateWorldMatrix(false, true)
}
