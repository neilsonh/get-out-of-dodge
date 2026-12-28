import * as THREE from 'three'
import { casting } from './arsenal/forge'
import { missile, ODDITIES } from './arsenal/oddities'
import { dress } from './arsenal/smith'
import type { Hold } from './fingers'
import type { Heavy, Odd } from './oddments'

export type Named = 'rightGrip' | 'leftGrip' | 'muzzle' | 'sights' | 'hang' | 'tip' | 'pull' | 'back' | 'mouth' | 'nockFree' | 'nockDrawn' | 'cordRest'
export type Part = 'load' | 'round' | 'limbA' | 'limbB' | 'limbATip' | 'limbBTip' | 'chainTop' | 'chainLow' | 'cord'

export interface Prop {
  body: THREE.Group
  spot: (name: Named) => THREE.Object3D
  has: (name: Named) => boolean
  part: (name: Part) => THREE.Object3D | null
}

const THUMB = 0.011
const THICK = 0.014
const props = new Map<Odd | Heavy, Prop>()

export function prop(kind: Odd | Heavy): Prop {
  const known = props.get(kind)
  if (known) return known
  dress()
  const body = new THREE.Group().add(casting(kind) ?? ODDITIES[kind]())
  body.updateMatrixWorld(true)
  const made: Prop = {
    body,
    spot: (name) => body.getObjectByName(name) ?? body,
    has: (name) => Boolean(body.getObjectByName(name)),
    part: (name) => body.getObjectByName(name) ?? null,
  }
  props.set(kind, made)
  return made
}

export const shotOf = (kind: Exclude<Odd, 'chainsaw'>) => (dress(), missile(kind))

export const ways = (node: THREE.Object3D) => [0, 1, 2].map((axis) => new THREE.Vector3().setFromMatrixColumn(node.matrix, axis).normalize())

export function gripped(node: THREE.Object3D, side: 'L' | 'R'): Hold {
  const out = side === 'L' ? 1 : -1
  const { radius = 15, slant = 0, finger = null } = node.userData as { radius?: number; slant?: number; finger?: [number, number, number] | null }
  const wide = radius / 1000
  node.updateMatrix()
  const [, across, along] = ways(node)
  const down = across.clone().negate()
  const beside = along.clone().cross(down)
  return {
    frame: new THREE.Matrix4().makeBasis(beside, along, down).setPosition(node.position),
    section: { y: 0, wide, tall: wide },
    palm: node.position.clone().addScaledVector(beside, out * (wide + THICK)).addScaledVector(along, -0.018),
    along: along.clone().addScaledVector(across, slant).addScaledVector(beside, out * 0.2).normalize(),
    across: across.clone().addScaledVector(along, -slant).normalize(),
    thumb: new THREE.Vector3(-out * (wide + THUMB), 0.012, -0.012),
    trigger: finger ? new THREE.Vector3(...finger).multiplyScalar(0.001) : undefined,
  }
}
