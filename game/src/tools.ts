import * as THREE from 'three'
import type { Hold } from './fingers'
import { eased } from './hold'
import type { Stop, Way } from './motions'
import { gripped, type Named, type Part, type Prop } from './mounts'
import type { Person } from './person'

const [PALM, REACH, WRIST, BOW, CATCH, LET] = [0.08, 0.97, 0.75, 0.05, 0.25, 3.2]
const LOOSE = 0.5

type Side = 'L' | 'R'

interface Place {
  thing: Part
  grip: Named
  by?: Way
  turn?: number
  loose?: boolean
}

const PLACES: Partial<Record<Stop, Place>> = {
  tool: { thing: 'tool', grip: 'toolGrip' },
  bolt: { thing: 'load', grip: 'boltGrip' },
  over: { thing: 'load', grip: 'boltGrip', by: [-0.02, 0.09, -0.05], loose: true },
  cord: { thing: 'cord', grip: 'cordGrip' },
  pour: { thing: 'round', grip: 'canGrip' },
  mouth: { thing: 'round', grip: 'canGrip', by: [-0.05, 0.09, -0.03], turn: 0.55, loose: true },
  strip: { thing: 'load', grip: 'stripGrip' },
  slid: { thing: 'load', grip: 'stripGrip', by: [0.02, -0.12, -0.09], loose: true },
}

export interface Reach {
  from: Stop
  to: Stop
  share: number
}

export interface Handling {
  at: THREE.Vector3
  blade: THREE.Vector3
  edge: THREE.Vector3
  chest: { left: THREE.Vector3; ahead: THREE.Vector3 }
  steady: boolean
  hands: Record<Side, Reach>
  pouch: Record<Side, THREE.Vector3>
}

interface Goal {
  at: THREE.Vector3
  turn: THREE.Quaternion
}

const holds = new WeakMap<THREE.Object3D, Hold>()
const held = (node: THREE.Object3D, side: Side) => holds.get(node) ?? holds.set(node, gripped(node, side)).get(node)!
const smooth = (share: number) => share * share * (3 - 2 * share)
const within = (share: number) => Math.max(0, Math.min(1, share))

function facing(along: THREE.Vector3, across: THREE.Vector3) {
  const third = along.clone().cross(across).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along.clone().normalize(), third.clone().cross(along).normalize(), third))
}

const goal = ({ palm, along, across }: Hold, frame: THREE.Matrix4): Goal => ({ at: palm.clone().applyMatrix4(frame), turn: facing(along.clone().transformDirection(frame), across.clone().transformDirection(frame)) })

export function closing({ from, to, share }: Reach) {
  if (from === to) return from === 'pouch' ? 0.6 : 1
  if ((from === 'pouch' && PLACES[to]) || (to === 'pouch' && PLACES[from])) return 1
  if (PLACES[from] && PLACES[from]?.thing === PLACES[to]?.thing) return 1
  return Math.max(from === 'pouch' ? 0 : 1 - share * LET, to === 'pouch' ? 0 : 1 - (1 - share) * LET, 0)
}

export function carried({ from, to, share }: Reach) {
  const [a, b] = [from, to].map((stop) => stop === 'pouch' || Boolean(PLACES[stop]?.loose))
  if (a && b) return 1
  if (a) return 1 - smooth(within((share - 1 + CATCH) / CATCH))
  return b ? smooth(within(share / CATCH)) : 0
}

export const thingOf = ({ from, to }: Reach) => (from === 'home' || to === 'home' ? null : (PLACES[from] ?? PLACES[to])?.thing ?? null)

export function handle(person: Person, { body, spot, part }: Prop, { at, blade, edge, chest, steady, hands, pouch }: Handling) {
  const front = blade.clone().normalize()
  const up = edge.clone().addScaledVector(front, -edge.dot(front)).normalize()
  body.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(front), up, front))
  body.position.copy(at)
  const rests = new Map<Part, { at: THREE.Vector3; turn: THREE.Quaternion }>()
  for (const { thing } of Object.values(PLACES)) {
    const node = part(thing)
    if (node) rests.set(thing, { at: node.position.clone(), turn: node.quaternion.clone() })
  }
  const stop = (side: Side, name: Stop, other: Stop): Goal => {
    if (name === 'home') return goal(held(spot(side === 'L' ? 'leftGrip' : 'rightGrip'), side), body.matrixWorld)
    if (name === 'pouch') {
      const out = side === 'L' ? 1 : -1
      const lead = chest.ahead.clone().multiplyScalar(0.6).addScaledVector(chest.left, out * -0.25).setY(-0.75).normalize()
      const next = PLACES[other] ? stop(side, other, name).turn : facing(lead, chest.left.clone().multiplyScalar(-out).addScaledVector(chest.ahead, 0.4))
      return { at: pouch[side].clone(), turn: facing(lead, chest.left.clone().multiplyScalar(-out).addScaledVector(chest.ahead, 0.4)).slerp(next, 0.5) }
    }
    const { thing, grip, by = [0, 0, 0], turn = 0 } = PLACES[name]!
    const rest = rests.get(thing)!
    const frame = new THREE.Matrix4().compose(rest.at.clone().add(new THREE.Vector3(...by)), rest.turn.clone().slerp(new THREE.Quaternion(), turn), new THREE.Vector3(1, 1, 1))
    return goal(held(spot(grip), side), frame.premultiply(body.matrixWorld))
  }
  const target = (side: Side): Goal => {
    const { from, to, share } = hands[side]
    const [a, b] = [stop(side, from, to), from === to ? null : stop(side, to, from)]
    if (!b) return a
    const swing = Math.min(BOW, a.at.distanceTo(b.at) * 0.22) * 4 * share * (1 - share)
    return { at: a.at.lerp(b.at, share).addScaledVector(chest.left, side === 'L' ? swing : -swing), turn: a.turn.slerp(b.turn, share) }
  }
  body.updateMatrixWorld(true)
  if (steady) person.nudge(chest.ahead.clone().multiplyScalar(-0.06).setY(-0.12))
  const sides = ['R', 'L'] as const
  for (let i = 0; i < 4; i++) for (const side of sides) {
    const { at: palm, turn } = target(side)
    const gap = person.shoulder(side, new THREE.Vector3()).sub(palm.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(turn), -PALM))
    const over = gap.length() - person.span(side) * REACH
    if (over <= 0) continue
    gap.normalize().multiplyScalar(over)
    if (steady) person.nudge(gap.negate())
    else if (hands[side].from === 'home' && hands[side].to === 'home') {
      body.position.add(gap)
      body.updateMatrixWorld(true)
    }
  }
  for (const side of sides) {
    const out = side === 'L' ? 1 : -1
    const reach = hands[side]
    const { at: palm, turn } = target(side)
    const [along, across] = [new THREE.Vector3(1, 0, 0).applyQuaternion(turn), new THREE.Vector3(0, 1, 0).applyQuaternion(turn)]
    const elbow = new THREE.Vector3(0, -1, 0).addScaledVector(chest.left, out * (side === 'L' ? 0.5 : 0.8)).addScaledVector(chest.ahead, -0.2)
    const lead = along.clone()
    for (let i = 0; i < 4; i++) {
      person.grasp(side, palm.clone().addScaledVector(lead, -PALM), elbow)
      lead.copy(eased(person.forearm(side), along, WRIST))
    }
    person.grasp(side, palm.clone().addScaledVector(lead, -PALM), elbow)
    const flat = across.clone().addScaledVector(lead, -across.dot(lead)).normalize()
    person.orient(side, lead, flat)
    const place = PLACES[reach.from] && (reach.share < 0.5 || reach.to === 'pouch' || !PLACES[reach.to]) ? PLACES[reach.from]! : PLACES[reach.to] ?? PLACES[reach.from]
    const near = reach.share < 0.5 ? reach.from : reach.to
    const thing = thingOf(reach)
    const share = thing ? carried(reach) : 0
    if (thing && share) {
      const node = part(thing)!
      const grip = held(spot(place!.grip), side)
      const own = facing(grip.along, grip.across)
      const hand = facing(lead, flat)
      const spin = hand.multiply(own.invert())
      const spotted = person.palm(side).sub(grip.palm.clone().applyQuaternion(spin))
      const rest = rests.get(thing)!
      node.position.copy(rest.at).lerp(body.worldToLocal(spotted), share)
      node.quaternion.copy(rest.turn).slerp(body.quaternion.clone().invert().multiply(spin), share)
      node.updateMatrixWorld(true)
    }
    const closed = closing(reach)
    const taking = place && (thing || near !== 'home')
    if (closed > 0 && (taking || near === 'home')) {
      if (taking) person.wrap(side, part(place.thing)!, held(spot(place.grip), side), closed === 1)
      else person.wrap(side, body, held(spot(side === 'L' ? 'leftGrip' : 'rightGrip'), side), closed === 1)
      if (closed < 1) person.open(side, 1 - closed, LOOSE)
    } else person.curl(side, LOOSE)
  }
}
