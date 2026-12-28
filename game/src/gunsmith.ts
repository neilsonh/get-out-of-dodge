import * as THREE from 'three'
import { bring, casting, shaped } from './arsenal/forge'
import { FITTINGS, PIECES, type Fitting, type Part, type Piece } from './fittings'
import type { Gun } from './goods'
import { gild, type Model } from './guns'
import type { Parts } from './parts'

const WORN = 'parts'
const MM = 0.001

export const isPiece = (name: string) => (PIECES as readonly string[]).includes(name)

function build(fittings: { part: Part; fitting: Fitting }[]) {
  const group = new THREE.Group()
  group.name = WORN
  for (const { part, fitting: { piece, at, rings = [], wide = 1 } } of fittings) {
    const whole = new THREE.Group()
    whole.name = part
    whole.position.set(at[0], at[1], at[2]).multiplyScalar(MM)
    whole.scale.set(wide, wide, 1)
    for (const node of casting(piece)!.children) for (const z of node.name === 'ring' ? rings : [0]) whole.add(node.clone().translateZ(z * MM))
    group.add(whole)
  }
  return group
}

export class Gunsmith {
  private coming = new Map<Piece, Promise<unknown>>()
  private worn = new Map<Gun, string>()

  constructor(private guns: Record<Gun, Model>) {}

  private fetch(gun: Gun, parts: Part[]) {
    return parts.flatMap((part) => {
      const fitting = FITTINGS[gun]?.[part]
      if (!fitting || !shaped(fitting.piece)) return []
      if (casting(fitting.piece)) return [{ part, fitting }]
      if (!this.coming.has(fitting.piece)) this.coming.set(fitting.piece, bring(fitting.piece))
      return []
    })
  }

  async settled() {
    await Promise.all(this.coming.values())
  }

  mock(gun: Gun, parts: Part[]) {
    const fittings = this.fetch(gun, parts)
    const body = this.guns[gun].body.clone()
    for (const old of body.children.filter(({ name }) => name === WORN)) body.remove(old)
    body.add(build(fittings))
    return { body, whole: fittings.length === parts.length }
  }

  strip(gun: Gun) {
    const { body } = this.guns[gun]
    for (const old of body.children.filter(({ name }) => name === WORN)) body.remove(old)
    this.worn.delete(gun)
  }

  dress(carried: Gun[], parts: Parts) {
    const changed: Gun[] = []
    for (const gun of new Set([...carried, ...this.worn.keys()])) {
      const fittings = this.fetch(gun, carried.includes(gun) ? (parts[gun] ?? []) : [])
      const key = fittings.map(({ part }) => part).join(' ')
      if (key === (this.worn.get(gun) ?? '')) continue
      this.strip(gun)
      if (!key) continue
      this.guns[gun].body.add(build(fittings))
      this.worn.set(gun, key)
      changed.push(gun)
    }
    return changed
  }

  gild(gun: Gun, on: boolean) {
    const clear = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
    this.guns[gun].body.traverse((node) => {
      if (node instanceof THREE.Mesh && node.name === 'lens') clear.set(node, node.material)
    })
    gild(gun, on)
    for (const [node, material] of clear) node.material = material
  }

  sights(gun: Gun, parts: Part[] = []): { sight: number; eye: number } {
    const scope = parts.includes('scope') ? FITTINGS[gun]?.scope : undefined
    return scope ? { sight: scope.at[1] * MM, eye: scope.at[0] * MM } : this.guns[gun]
  }

  muzzle(gun: Gun, parts: Part[] = []) {
    const { muzzle } = this.guns[gun]
    const tube = parts.includes('suppressor') ? FITTINGS[gun]?.suppressor : undefined
    return tube ? new THREE.Vector3(tube.at[0], tube.at[1], tube.at[2] + tube.long!).multiplyScalar(MM) : muzzle.clone()
  }
}
