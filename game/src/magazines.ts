import * as THREE from 'three'
import { beside, midst, shaped, type Clasp, type Hold } from './fingers'
import type { Flipped } from './flip'
import type { Gun } from './goods'
import { taken } from './grips'
import type { Model } from './guns'

export interface Magazine {
  mag: THREE.Object3D
  rounds?: THREE.Object3D
  spare?: THREE.Object3D
  well?: THREE.Object3D
  turn: THREE.Vector3 | null
  poses: Model['poses']
  clasp: Clasp | null
}

const PAST = 0.017
const THUMB = 0.02
const SIDEWAYS: Gun[] = ['sten', 'p90']
const APART = ['turn', 'well']
const DRUM = 0.05
const DEEP = 0.08

const aim = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize()

function gripped(mag: THREE.Object3D, height: number): { hold: Hold | null; at: THREE.Vector3 } {
  const { x, z, wide } = midst(mag, height)
  const at = new THREE.Vector3(x + wide + PAST, height, z - 0.006)
  return { hold: beside(mag, at, height + 0.02, height - 0.02, x, 0.032), at }
}

export function furnish(gun: Gun, root: THREE.Object3D, name: string, own: Pick<Model, 'mag' | 'poses' | 'clasp'>): Magazine {
  const mag = new THREE.Group()
  mag.name = name
  mag.add(...root.children.filter(({ name: kind }) => !APART.includes(kind)).map((node) => node.clone()))
  const turn = root.getObjectByName('turn')?.position.clone() ?? null
  const rounds = mag.getObjectByName('rounds')
  const spare = mag.getObjectByName('spare')
  const well = root.getObjectByName('well')?.clone()
  const worn = (poses: Model['poses'], clasp: Clasp | null): Magazine => {
    const authored = taken(gun, name, poses)
    return { mag, rounds, spare, well, turn, poses: { ...poses, ...authored?.poses }, clasp: authored?.clasp ?? clasp }
  }
  if (well || SIDEWAYS.includes(gun)) return worn(own.poses, own.clasp)
  const box = new THREE.Box3().setFromObject(mag)
  const old = new THREE.Box3().setFromObject(new THREE.Group().add(...own.mag!.children.map((node) => node.clone())))
  const inside = turn ? turn.y * 2 - old.min.y + THUMB : 0
  const size = box.getSize(new THREE.Vector3())
  let [hold, at]: [Hold | null, THREE.Vector3] = [null, new THREE.Vector3()]
  if (!turn && size.x > DRUM) {
    const height = box.min.y + size.z * 0.46
    const { x, wide } = midst(mag, height)
    at = new THREE.Vector3(x + wide + PAST, height, box.max.z - 0.052)
    hold = beside(mag, at, height + 0.02, height - 0.02, x, 0.05)
  } else ({ hold, at } = gripped(mag, turn ? turn.y : Math.max(box.min.y + Math.min(size.y * 0.4, 0.115), Math.min(own.poses.mag!.at.y, old.min.y) - 0.02)))
  const [along, across] = hold && at.equals(hold.palm) ? [hold.along, hold.across] : [aim(0.12, 0.12, 1), aim(0, 1, 0)]
  const down = turn ? box.max.y - inside + 0.012 : Math.min(0.17, size.y * 0.95)
  const poses = { ...own.poses, mag: { at, along, across }, pulled: { at: at.clone().add(new THREE.Vector3(0.015, -down, 0.02)), along: along.clone(), across: across.clone() } }
  return worn(poses, hold && { side: 'L', hold, off: at.clone().negate() })
}

export async function fingered({ clasp }: Magazine, own: Clasp | null, pause: () => Promise<void>) {
  if (!clasp || clasp === own || clasp.hold.grip) return
  const { solid } = clasp.hold
  clasp.hold.solid = undefined
  await shaped([{ ...clasp.hold, solid }], pause)
  clasp.hold.solid = solid
}

export function turned(palm: THREE.Vector3, grip: THREE.Vector3, turn: THREE.Vector3, spin: number, roll: number) {
  const over = new THREE.Vector3(0, 0, 1)
  const middle = palm.clone().sub(grip.clone().sub(turn).applyAxisAngle(over, roll))
  return middle.sub(turn.clone().applyAxisAngle(over, spin))
}

export function rolled(body: THREE.Object3D, grip: THREE.Vector3, turn: THREE.Vector3, down: number, { roll, ahead, above }: Flipped, hand: { at: THREE.Vector3; along: THREE.Vector3; across: THREE.Vector3 }) {
  const over = new THREE.Vector3(0, 0, 1)
  const off = grip.clone().sub(turn)
  const palm = body.worldToLocal(hand.at.clone()).sub(off).add(off.applyAxisAngle(over, roll))
  if (down > DEEP) palm.add(new THREE.Vector3(0, above * (down - 0.02), ahead * 0.11))
  hand.at.copy(body.localToWorld(palm))
  const axis = over.transformDirection(body.matrixWorld)
  hand.along.applyAxisAngle(axis, roll)
  hand.across.applyAxisAngle(axis, roll)
}
