import * as THREE from 'three'
import type { Hold } from './fingers'
import { slack } from './hold'
import type { Prop } from './mounts'
import { gripped } from './mounts'
import type { Person } from './person'

const [PALM, REACH, LONG, LEAN, QUICK] = [0.08, 0.97, 0.95, 0.5, 40]
const SINK = 0.1
const WORLD = { matrixWorld: new THREE.Matrix4() }
const holds = new Map<Prop, Record<'L' | 'R', Hold>>()
const turned: Record<'L' | 'R', THREE.Vector3 | null> = { L: null, R: null }

export function turning(from: THREE.Vector3, to: THREE.Vector3, axis: THREE.Vector3, delta: number) {
  const flat = to.clone().addScaledVector(axis, -to.dot(axis))
  const last = from.clone().addScaledVector(axis, -from.dot(axis))
  if (last.length() < 0.01) return flat.normalize()
  last.normalize()
  const angle = Math.atan2(last.clone().cross(flat).dot(axis), last.dot(flat))
  return last.applyAxisAngle(axis, angle * (1 - Math.exp(-delta * QUICK * flat.length())))
}

export interface Stance {
  at: THREE.Vector3
  blade: THREE.Vector3
  edge: THREE.Vector3
  chest: { left: THREE.Vector3; ahead: THREE.Vector3 }
  steady: boolean
  delta: number | null
}

export function wield(person: Person, prop: Prop, { at, blade, edge, chest, steady, delta }: Stance) {
  const { body, spot } = prop
  if (!holds.has(prop)) holds.set(prop, { L: gripped(spot('leftGrip'), 'L'), R: gripped(spot('rightGrip'), 'R') })
  const held = holds.get(prop)!
  const up = blade.clone().normalize()
  const front = edge.clone().addScaledVector(up, -edge.dot(up)).normalize()
  body.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(front), up, front))
  const middle = spot('rightGrip').position.clone().applyQuaternion(body.quaternion)
  body.position.copy(at).sub(middle)
  const sides = ['L', 'R'] as const
  const post = (side: 'L' | 'R') => spot(side === 'L' ? 'leftGrip' : 'rightGrip').position.clone().applyQuaternion(body.quaternion).add(body.position)
  const wristed = (side: 'L' | 'R', centre: THREE.Vector3, along: THREE.Vector3, tilt: number) => {
    const out = side === 'L' ? 1 : -1
    const beside = along.clone().cross(up.clone().negate())
    const palm = centre.clone().addScaledVector(beside, out * (held[side].section.wide + 0.014)).addScaledVector(along, -0.018)
    const lead = along.clone().addScaledVector(up, tilt).addScaledVector(beside, out * 0.12).normalize()
    return { beside, lead, wrist: palm.addScaledVector(lead, -PALM) }
  }
  const lasts = { L: delta === null ? null : turned.L, R: delta === null ? null : turned.R }
  const leant = (fore: THREE.Vector3) => Math.max(-LEAN, Math.min(LEAN, fore.dot(up)))
  const gapped = (side: 'L' | 'R') => {
    const from = person.shoulder(side, new THREE.Vector3())
    const fore = post(side).sub(from).normalize()
    return from.sub(wristed(side, post(side), turning(lasts[side] ?? fore, fore, up, delta ?? 1), leant(fore)).wrist)
  }
  if (steady) for (let i = 0; i < 3; i++) {
    const down = chest.ahead.clone().multiplyScalar(SINK).setY(-1).normalize()
    person.nudge(down.multiplyScalar(Math.max(0, Math.min(...sides.map((side) => slack(gapped(side), down, person.span(side) * LONG))))))
  }
  for (let i = 0; i < 4; i++) {
    for (const side of sides) {
      const gap = gapped(side)
      const over = gap.length() - person.span(side) * REACH
      if (over <= 0) continue
      gap.normalize().multiplyScalar(over)
      if (steady) person.nudge(gap.negate())
      else body.position.add(gap)
    }
  }
  body.updateMatrixWorld(true)
  for (const side of sides) {
    const { section, thumb } = held[side]
    const out = side === 'L' ? 1 : -1
    const centre = post(side)
    const elbow = new THREE.Vector3(0, -1, 0).addScaledVector(chest.left, out * 0.55).addScaledVector(chest.ahead, -0.25)
    let along = front.clone()
    let across = up.clone()
    let frame = new THREE.Matrix4()
    const lie = (fore: THREE.Vector3) => {
      along = turning(lasts[side] ?? fore, fore, up, delta ?? 1)
      turned[side] = along.clone()
      const tilt = leant(fore)
      const { beside, lead, wrist } = wristed(side, centre, along, tilt)
      frame = new THREE.Matrix4().makeBasis(beside, along, up.clone().negate()).setPosition(centre)
      across = up.clone().addScaledVector(along, -tilt).normalize()
      along = lead
      return wrist
    }
    let wrist = lie(centre.clone().sub(person.shoulder(side, new THREE.Vector3())).normalize())
    for (let i = 0; i < 4; i++) {
      person.grasp(side, wrist, elbow)
      wrist = lie(person.forearm(side))
    }
    person.grasp(side, wrist, elbow)
    across.addScaledVector(along, -across.dot(along)).normalize()
    person.orient(side, along, across)
    person.wrap(side, WORLD, { frame, section, palm: centre, along, across, thumb }, true)
  }
}
