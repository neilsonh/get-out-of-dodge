import * as THREE from 'three'
import { bring, casting, shaped } from './arsenal/forge'
import { pause } from './breath'
import { FITTINGS, PIECES, SLOT, type Fitting, type Part, type Piece } from './fittings'
import type { Gun } from './goods'
import type { Flipped } from './flip'
import { gild, type Model } from './guns'
import { fingered, furnish, rolled, turned, type Magazine } from './magazines'
import type { Parts } from './parts'
import { send } from './ship'

const [WORN, LOOSE] = ['parts', 'round']
type Own = Pick<Model, 'mag' | 'rounds' | 'poses' | 'clasp'>
type Loose = Model['round']
interface Fitted { part: Part; fitting: Fitting }

const feeds = ({ part, fitting }: Fitted) => SLOT[part] === 'magazine' && !fitting.fixed
const MM = 0.001

export const isPiece = (name: string) => (PIECES as readonly string[]).includes(name)

function build(fittings: Fitted[]) {
  const group = new THREE.Group()
  group.name = WORN
  for (const { part, fitting: { piece, at, rings = [], wide = 1 } } of fittings.filter((one) => !feeds(one))) {
    const whole = new THREE.Group()
    whole.name = part
    whole.position.set(at[0], at[1], at[2]).multiplyScalar(MM)
    whole.scale.set(wide, wide, 1)
    for (const node of casting(piece)!.children) if (node.name !== LOOSE) for (const z of node.name === 'ring' ? rings : [0]) whole.add(node.clone().translateZ(z * MM))
    group.add(whole)
  }
  return group
}

export class Gunsmith {
  private coming = new Map<Piece, Promise<unknown>>()
  private here = new Set<Piece>()
  private worn = new Map<Gun, string>()
  private swapped = new Map<Gun, { own: Own; now: Magazine }>()
  private carried = new Map<Gun, { own: Loose; now: THREE.Object3D }>()

  constructor(private guns: Record<Gun, Model>) {}

  private async collect(piece: Piece) {
    if (!(await bring(piece))) return
    await send(casting(piece)!)
    this.here.add(piece)
  }

  fetch(gun: Gun, parts: Part[]) {
    return parts.flatMap((part) => {
      const fitting = FITTINGS[gun]?.[part]
      if (!fitting || fitting.unseen || !shaped(fitting.piece)) return []
      if (this.here.has(fitting.piece)) return [{ part, fitting }]
      if (!this.coming.has(fitting.piece)) this.coming.set(fitting.piece, this.collect(fitting.piece))
      return []
    })
  }

  async settled() {
    await Promise.all(this.coming.values())
  }

  mock(gun: Gun, parts: Part[]) {
    const fittings = this.fetch(gun, parts)
    const { body: real, mag } = this.guns[gun]
    const body = real.clone()
    const fresh = fittings.find(feeds)
    const well = this.swapped.get(gun)?.now.well
    const old = body.children.filter((node, i) => node.name === WORN || (fresh && (real.children[i] === mag || (well && real.children[i] === well))))
    body.remove(...old)
    if (fresh && mag) {
      const made = furnish(gun, casting(fresh.fitting.piece)!, fresh.part, this.swapped.get(gun)?.own ?? this.guns[gun])
      body.add(made.mag, ...(made.well ? [made.well] : []))
    }
    body.add(build(fittings))
    return { body, whole: fittings.length === parts.filter((part) => !FITTINGS[gun]?.[part]?.unseen).length }
  }

  strip(gun: Gun) {
    const { body } = this.guns[gun]
    for (const old of body.children.filter(({ name }) => name === WORN)) body.remove(old)
    this.worn.delete(gun)
    const loose = this.carried.get(gun)
    if (loose) {
      body.remove(loose.now)
      if (loose.own) body.add(loose.own)
      this.guns[gun].round = loose.own
      this.carried.delete(gun)
    }
    const past = this.swapped.get(gun)
    if (!past) return
    body.remove(past.now.mag)
    if (past.now.well) body.remove(past.now.well)
    if (past.own.mag) body.add(past.own.mag)
    Object.assign(this.guns[gun], past.own)
    this.swapped.delete(gun)
  }

  private swap(gun: Gun, { part, fitting }: Fitted) {
    const model = this.guns[gun]
    const { mag, rounds, poses, clasp } = model
    if (!mag) return
    const now = furnish(gun, casting(fitting.piece)!, part, model)
    this.swapped.set(gun, { own: { mag, rounds, poses, clasp }, now })
    model.body.remove(mag)
    model.body.add(now.mag, ...(now.well ? [now.well] : []))
    Object.assign(model, { mag: now.mag, rounds: now.rounds, poses: now.poses, clasp: now.clasp })
    this.coming.set(fitting.piece, fingered(now, clasp, pause))
  }

  private hand(gun: Gun, { fitting }: Fitted) {
    const now = casting(fitting.piece)!.getObjectByName(LOOSE)?.clone()
    const model = this.guns[gun]
    if (!now) return
    now.visible = false
    this.carried.set(gun, { own: model.round, now })
    if (model.round) model.body.remove(model.round)
    model.body.add(now)
    model.round = now
  }

  refill(gun: Gun, full: boolean) {
    const spare = this.swapped.get(gun)?.now.spare
    if (spare) spare.visible = full
  }

  swing(gun: Gun, palm: THREE.Vector3, { spin, roll }: Flipped) {
    const { mag, poses } = this.guns[gun]
    const { turn } = this.swapped.get(gun)?.now ?? {}
    if (!mag || !poses.mag || !turn) return false
    mag.rotation.z = spin
    mag.position.copy(turned(palm, poses.mag.at, turn, spin, roll))
    return true
  }

  roll(gun: Gun, flipped: Flipped, hand: { at: THREE.Vector3; along: THREE.Vector3; across: THREE.Vector3 }) {
    const { body, poses } = this.guns[gun]
    const { turn } = this.swapped.get(gun)?.now ?? {}
    if (turn && poses.mag && poses.pulled) rolled(body, poses.mag.at, turn, poses.mag.at.y - poses.pulled.at.y, flipped, hand)
  }

  dress(carried: Gun[], parts: Parts, busy: Gun | null = null) {
    const changed: Gun[] = []
    for (const gun of new Set([...carried, ...this.worn.keys()])) {
      if (gun === busy) continue
      const fittings = this.fetch(gun, carried.includes(gun) ? (parts[gun] ?? []) : [])
      const key = fittings.map(({ part }) => part).join(' ')
      if (key === (this.worn.get(gun) ?? '')) continue
      this.strip(gun)
      const fresh = fittings.find(feeds)
      if (fresh) this.swap(gun, fresh)
      for (const one of fittings) if (one.fitting.fixed) this.hand(gun, one)
      this.guns[gun].body.add(build(fittings))
      if (key) this.worn.set(gun, key)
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
