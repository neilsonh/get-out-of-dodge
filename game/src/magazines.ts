import * as THREE from 'three'
import type { Clasp } from './fingers'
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

const THUMB = 0.02
const SIDEWAYS: Gun[] = ['sten', 'p90']
const APART = ['turn', 'well']
const DEEP = 0.08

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
  const down = turn ? box.max.y - inside + 0.012 : Math.min(0.17, size.y * 0.95)
  const { mag: held } = own.poses
  return worn({ ...own.poses, pulled: held && { ...held, at: held.at.clone().add(new THREE.Vector3(0.015, -down, 0.02)) } }, own.clasp)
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
