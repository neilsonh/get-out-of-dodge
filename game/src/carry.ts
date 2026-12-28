import * as THREE from 'three'
import type { Melee } from './goods.ts'

export type Holder = 'sheath' | 'scabbard' | 'loop'
interface Hung {
  holder: Holder
  along: number
  tilt: number
  out: number
  front: [ahead: number, left: number]
  at: [ahead: number, left: number, up: number]
}

export const HUNG: Record<Melee, Hung> = {
  knife: { holder: 'sheath', along: 0, tilt: 0.3, out: 0.04, front: [1, 0], at: [0.02, 0.205, 0] },
  bat: { holder: 'loop', along: 0.072, tilt: 0.86, out: 0.03, front: [-1, 0], at: [0.05, 0.205, 0.03] },
  crowbar: { holder: 'loop', along: 0.072, tilt: 0.72, out: 0.03, front: [-1, 0], at: [0.05, 0.205, 0.03] },
  sword: { holder: 'scabbard', along: 0, tilt: 0.92, out: 0.03, front: [1, 0], at: [0.12, 0.21, 0.08] },
  golf: { holder: 'loop', along: 0.08, tilt: 0.98, out: 0.03, front: [-1, 0], at: [0.06, 0.205, 0.03] },
  guitar: { holder: 'loop', along: -0.03, tilt: 0.5, out: 0.02, front: [0, 1], at: [0.02, 0.21, 0] },
}

const [DRAW, RETURN] = [0.18, 0.18]
const [SLOW, HEFTY] = [0.3, 0.9]
export const ROUND = 0.22

const smooth = (share: number) => share * share * (3 - 2 * share)
const within = (share: number) => Math.max(0, Math.min(1, share))

export function sheathed(since: number, left: number) {
  const slow = since + left > HEFTY
  return 1 - smooth(within(Math.min(since / (slow ? SLOW : DRAW), left / (slow ? SLOW : RETURN))))
}

export const slung = (since: number, left: number) => 1 - smooth(within(Math.min(since, left) / ROUND))

export function basis(blade: THREE.Vector3, front: THREE.Vector3) {
  const up = blade.clone().normalize()
  const face = front.clone().addScaledVector(up, -front.dot(up)).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(face), up, face))
}

export function facing(barrel: THREE.Vector3, top: THREE.Vector3) {
  const ahead = barrel.clone().normalize()
  const side = top.clone().cross(ahead).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, ahead.clone().cross(side), ahead))
}

export function resting(melee: Melee, ahead: THREE.Vector3, left: THREE.Vector3) {
  const { tilt, out, front } = HUNG[melee]
  const way = ahead.clone().multiplyScalar(-Math.sin(tilt)).addScaledVector(left, out).addScaledVector(new THREE.Vector3(0, 1, 0), -Math.cos(tilt)).normalize()
  return basis(way, ahead.clone().multiplyScalar(front[0]).addScaledVector(left, front[1]))
}

export function drawn(held: THREE.Quaternion, rest: THREE.Quaternion, ahead: THREE.Vector3, left: THREE.Vector3, share: number) {
  const past = ahead.clone().multiplyScalar(0.9).addScaledVector(left, 0.45).normalize()
  const middle = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0).applyQuaternion(rest), past).multiply(rest)
  return held.clone().slerp(middle, share).slerp(middle.clone().slerp(rest, share), share)
}

export interface Placed {
  at: THREE.Vector3
  turn: THREE.Quaternion
}

const [WIDE, BEHIND] = [new THREE.Vector3(-0.5, 0, 0.01), new THREE.Vector3(-0.3, 0.02, -0.35)]
const HALF = 0.45

export function rounding(from: Placed, to: Placed, long: boolean, share: number): Placed {
  if (!long) {
    const wide = from.at.clone().lerp(to.at, 0.5).add(new THREE.Vector3(-0.24, 0, 0.08))
    return { at: from.at.clone().lerp(wide, share).lerp(wide.clone().lerp(to.at, share), share), turn: from.turn.clone().slerp(to.turn, share) }
  }
  const left = 1 - share
  const at = from.at.clone().multiplyScalar(left ** 3)
  at.addScaledVector(from.at.clone().add(WIDE), 3 * left * left * share).addScaledVector(to.at.clone().add(BEHIND), 3 * left * share * share).addScaledVector(to.at, share ** 3)
  const down = facing(new THREE.Vector3(-0.14, -1, 0.25), new THREE.Vector3(-0.35, 0, 1))
  const turn = share < HALF ? from.turn.clone().slerp(down, smooth(share / HALF)) : down.slerp(to.turn, smooth((share - HALF) / (1 - HALF)))
  return { at, turn }
}
