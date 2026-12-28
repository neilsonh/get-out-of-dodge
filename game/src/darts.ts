import * as THREE from 'three'
import { FLIGHT, type Odd } from './oddments.ts'
import type { Person } from './person'

export type Dart = Exclude<Odd, 'chainsaw'>

export interface Mark {
  position: THREE.Vector3
  person: Pick<Person, 'bone'>
  active: boolean
  standing: boolean
}

export interface Ground {
  solid: (x: number, z: number) => boolean
  beside: (x: number, z: number) => boolean
  floor: (x: number, z: number) => number
  car: (from: THREE.Vector3, way: THREE.Vector3, reach: number) => number
}

export interface Struck<T> {
  kind: Dart
  who: T | null
  at: THREE.Vector3
  way: THREE.Vector3
  force: number
}

interface Flying {
  kind: Dart
  body: THREE.Object3D
  speed: THREE.Vector3
  force: number
  left: number
  long: number
}

const MOST = 80
const [STEP, WIDE, TALL] = [0.12, 0.3, 1.86]
const SUNK: Record<Dart, number> = { bow: 0.06, crossbow: 0.08, nailgun: 0.03 }
const BONES: [high: number, bone: string][] = [[0.5, 'LCalf'], [0.95, 'LThigh'], [1.52, 'Spine2'], [9, 'Head']]

export class Darts<T extends Mark> {
  private flying: Flying[] = []
  private stuck: { kind: Dart; body: THREE.Object3D; who: T | null }[] = []
  private readonly models = new Map<Dart, { body: THREE.Object3D; long: number }>()

  private scene: THREE.Scene
  private ground: Ground
  private make: (kind: Dart) => THREE.Object3D

  constructor(scene: THREE.Scene, ground: Ground, make: (kind: Dart) => THREE.Object3D) {
    this.scene = scene
    this.ground = ground
    this.make = make
  }

  get count() {
    return { flying: this.flying.length, stuck: this.stuck.length }
  }

  shoot(kind: Dart, from: THREE.Vector3, toward: THREE.Vector3, speed: number, force: number) {
    if (!this.models.has(kind)) {
      const made = this.make(kind)
      const box = new THREE.Box3().setFromObject(made)
      this.models.set(kind, { body: made, long: box.isEmpty() ? 0 : box.max.z })
    }
    const { body: model, long } = this.models.get(kind)!
    const body = model.clone()
    body.position.copy(from)
    body.lookAt(from.clone().add(toward))
    this.scene.add(body)
    this.flying.push({ kind, body, speed: toward.clone().normalize().multiplyScalar(speed), force, left: FLIGHT[kind].lasts, long })
  }

  update(delta: number, marks: T[]) {
    const struck: Struck<T>[] = []
    for (const dart of [...this.flying]) {
      const { kind, body, speed } = dart
      dart.left -= delta
      speed.y -= FLIGHT[kind].drop * delta
      const steps = Math.max(1, Math.ceil((speed.length() * delta) / STEP))
      const near = marks.filter(({ standing, position }) => standing && Math.hypot(position.x - body.position.x, position.z - body.position.z) < 1 + speed.length() * delta)
      const way = speed.clone().normalize()
      const reach = speed.length() * delta
      const car = this.ground.car(body.position, way, reach)
      const start = body.position.clone()
      let done = dart.left <= 0
      let kept = false
      for (let i = 0; i < steps && !done; i++) {
        body.position.addScaledVector(speed, delta / steps)
        const at = body.position
        const who = near.find(({ position }) => Math.hypot(position.x - at.x, position.z - at.z) < WIDE && at.y > position.y && at.y < position.y + TALL) ?? null
        if (!who && car < reach && at.distanceTo(start) >= car) {
          done = true
          struck.push({ kind, who, at: start.addScaledVector(way, car), way, force: dart.force })
          break
        }
        const low = this.ground.floor(at.x, at.z) > at.y
        if (!who && !low && !this.ground.solid(at.x, at.z)) continue
        done = kept = true
        if (!who && !low) this.flush(at, way)
        struck.push({ kind, who, at: at.clone(), way, force: dart.force })
        body.position.addScaledVector(way, SUNK[kind] - dart.long)
        this.stick(kind, body, who, at)
      }
      if (!done) {
        body.lookAt(body.position.clone().add(speed))
        continue
      }
      this.flying.splice(this.flying.indexOf(dart), 1)
      if (!kept) this.scene.remove(body)
    }
    for (const piece of [...this.stuck]) if (piece.who && !piece.who.active) this.pluck(piece)
    return struck
  }

  forget(kind: Dart) {
    this.models.delete(kind)
  }

  get out() {
    return new Set([...this.flying, ...this.stuck].map(({ kind }) => kind))
  }

  bounce(who: T) {
    const piece = [...this.stuck].reverse().find((other) => other.who === who)
    if (piece) this.pluck(piece)
  }

  private flush(at: THREE.Vector3, way: THREE.Vector3) {
    for (let off = -1.3; off < 1.4; off += 0.04) {
      if (!this.ground.beside(at.x + way.x * off, at.z + way.z * off)) continue
      at.addScaledVector(way, off)
      return
    }
  }

  private stick(kind: Dart, body: THREE.Object3D, who: T | null, at: THREE.Vector3) {
    if (who) {
      const high = at.y - who.position.y
      who.person.bone(BONES.find(([most]) => high < most)![1]).attach(body)
      const middle = new THREE.Vector3(who.position.x, at.y, who.position.z)
      body.parent!.worldToLocal(middle)
      body.position.lerp(middle, 0.55)
    }
    this.stuck.push({ kind, body, who })
    if (this.stuck.length > MOST) this.pluck(this.stuck[0])
  }

  private pluck(piece: (typeof this.stuck)[number]) {
    piece.body.removeFromParent()
    this.stuck.splice(this.stuck.indexOf(piece), 1)
  }
}
