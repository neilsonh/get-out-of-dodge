import * as THREE from 'three'
import { casting } from './arsenal/forge'
import { missile, ODDITIES } from './arsenal/oddities'
import { dress } from './arsenal/smith'
import type { Hold } from './fingers'
import type { Heavy, Odd } from './oddments'

export type Named = 'rightGrip' | 'leftGrip' | 'muzzle' | 'sights' | 'hang' | 'tip' | 'pull' | 'back' | 'mouth' | 'nockFree' | 'nockDrawn' | 'cordRest' | 'toolGrip' | 'boltGrip' | 'cordGrip' | 'canGrip' | 'stripGrip'
export type Part = 'load' | 'round' | 'limbA' | 'limbB' | 'limbATip' | 'limbBTip' | 'chainTop' | 'chainLow' | 'cord' | 'tool' | 'nut' | 'lever'

export interface Prop {
  body: THREE.Group
  spot: (name: Named) => THREE.Object3D
  has: (name: Named) => boolean
  part: (name: Part) => THREE.Object3D | null
}

const THUMB = 0.011
const THICK = 0.014
const props = new Map<Odd | Heavy, Prop>()

export function fitted(plain: THREE.Object3D, made?: THREE.Object3D) {
  if (!made) return plain
  const bare = (part: THREE.Object3D) => part.remove(...part.children.filter((child) => child instanceof THREE.Mesh))
  bare(plain)
  for (const piece of made.children.filter((child) => child instanceof THREE.Mesh)) {
    const mesh = piece.clone()
    const part = plain.getObjectByName(piece.name)
    if (!part) {
      plain.add(mesh)
      continue
    }
    bare(part)
    part.position.copy(mesh.position)
    mesh.position.set(0, 0, 0)
    part.add(Object.assign(mesh, { name: '' }))
  }
  return plain
}

export function furnished(kind: Odd | Heavy, made?: THREE.Object3D): Prop {
  dress()
  const body = new THREE.Group().add(fitted(ODDITIES[kind](), made))
  body.updateMatrixWorld(true)
  return {
    body,
    spot: (name) => body.getObjectByName(name) ?? body,
    has: (name) => Boolean(body.getObjectByName(name)),
    part: (name) => body.getObjectByName(name) ?? null,
  }
}

export function prop(kind: Odd | Heavy): Prop {
  if (!props.has(kind)) props.set(kind, furnished(kind))
  return props.get(kind)!
}

const plains = new Map<Heavy, THREE.Object3D[]>()

export function reforge(kind: Heavy) {
  const { body } = prop(kind)
  if (!plains.has(kind)) plains.set(kind, [...body.children])
  const made = casting(kind)
  body.clear().add(...(made ? [...furnished(kind, made).body.children] : plains.get(kind)!))
}

export function shotOf(kind: Exclude<Odd, 'chainsaw'>) {
  dress()
  const shaft = casting(kind)?.getObjectByName('load')
  if (kind === 'nailgun' || !(shaft instanceof THREE.Mesh)) return missile(kind)
  const mesh = shaft.clone()
  mesh.position.set(0, 0, -new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute).max.z)
  return new THREE.Group().add(mesh)
}

export const ways = (node: THREE.Object3D) => [0, 1, 2].map((axis) => new THREE.Vector3().setFromMatrixColumn(node.matrix, axis).normalize())

interface Grip {
  radius?: number
  deep?: number
  slant?: number
  finger?: [number, number, number] | null
}

export function gripped(node: THREE.Object3D, side: 'L' | 'R'): Hold {
  const out = side === 'L' ? 1 : -1
  const { radius = 15, deep = radius, slant = 0, finger = null } = node.userData as Grip
  const wide = radius / 1000
  node.updateMatrix()
  const [, across, along] = ways(node)
  const down = across.clone().negate()
  const beside = along.clone().cross(down)
  return {
    frame: new THREE.Matrix4().makeBasis(beside, along, down).setPosition(node.position),
    section: { y: 0, wide, tall: deep / 1000 },
    palm: node.position.clone().addScaledVector(beside, out * (wide + THICK)).addScaledVector(along, -0.018),
    along: along.clone().addScaledVector(across, slant).addScaledVector(beside, out * 0.2).normalize(),
    across: across.clone().addScaledVector(along, -slant).normalize(),
    thumb: new THREE.Vector3(-out * (wide + THUMB), 0.012, -0.012),
    trigger: finger ? new THREE.Vector3(...finger).multiplyScalar(0.001) : undefined,
  }
}
