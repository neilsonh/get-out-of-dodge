import type * as THREE from 'three'
import { CAR, WALL, type Field } from './field'
import type { Person } from './person'
import { onward, type Stop } from './strolls.ts'
import type { Ground, Point } from './town'
import type { Walls } from './player'
import { Tumble, type Fate, type Scene } from './tumble.ts'

export const CROWD = 14
const [NEAR, FAR, GONE] = [38, 95, 115]
const [STROLL, SCARED] = [1.35, 5.4]
const [CLOSE, LINGER] = [14, 0.12]
const [FALLING, LYING] = [0.72, 9]
const DOORWAY = 2.6
const TURN = 7

interface Doorway {
  door: Point
}

export class Local {
  active = false
  hurt = false
  scared = 0
  private at = 0
  private from = -1
  private goal = 0
  private pace = STROLL
  private rest = 0
  private lying = 0
  private forward = false
  private spin = 0
  private side = 0
  private still = 0
  private mark: Point = [0, 0]
  tumble: Tumble | null = null

  constructor(readonly person: Person) {
    person.body.visible = false
    person.body.rotation.order = 'YXZ'
  }

  get position() {
    return this.person.body.position
  }

  get standing() {
    return this.active && !this.hurt
  }

  arrive(stops: Stop[], at: number, ground: Ground) {
    const { x, z } = stops[at]
    this.at = this.from = at
    this.goal = onward(stops, at, -1, Math.random())
    this.pace = STROLL * (0.82 + Math.random() * 0.36)
    this.active = true
    this.hurt = false
    this.tumble = null
    this.scared = this.lying = this.rest = 0
    this.side = (Math.random() - 0.5) * 1.1
    this.person.body.visible = true
    this.person.body.rotation.set(0, Math.atan2(stops[this.goal].x - x, stops[this.goal].z - z), 0, 'YXZ')
    this.position.set(x, ground.floor(x, z), z)
  }

  private reroute(stops: Stop[], field: Field) {
    const { x, z } = this.position
    const near = stops
      .flatMap((stop, i) => (i !== this.goal && Math.hypot(stop.x - x, stop.z - z) < 30 ? [{ i, away: Math.hypot(stop.x - x, stop.z - z) }] : []))
      .sort((a, b) => a.away - b.away)
      .find(({ i }) => field.clear(x, z, stops[i].x, stops[i].z, WALL | CAR, 0.8))
    if (!near) return false
    this.at = this.from = this.goal = near.i
    this.side = 0
    return true
  }

  private lost(delta: number) {
    this.still += delta
    if (this.still < 0.8) return false
    const stuck = Math.hypot(this.position.x - this.mark[0], this.position.z - this.mark[1]) < 0.35
    this.still = 0
    this.mark = [this.position.x, this.position.z]
    return stuck
  }

  flee(x: number, z: number, ground: Ground, stops: Stop[], field: Field) {
    this.active = true
    this.hurt = false
    this.tumble = null
    this.lying = this.rest = 0
    this.scared = 30
    this.pace = STROLL
    this.person.body.visible = true
    this.person.body.rotation.set(0, 0, 0, 'YXZ')
    this.position.set(x, ground.floor(x, z), z)
    this.still = 0
    this.goal = this.at = -1
    if (!this.reroute(stops, field)) this.goal = this.at = stops.reduce((best, stop, i) => (Math.hypot(stop.x - x, stop.z - z) < Math.hypot(stops[best].x - x, stops[best].z - z) ? i : best), 0)
  }

  leave() {
    this.active = false
    this.tumble = null
    this.person.body.visible = false
  }

  drop(push: THREE.Vector3) {
    if (this.hurt) return
    this.hurt = true
    this.lying = 0
    const { y } = this.person.body.rotation
    this.forward = Math.sin(y) * push.x + Math.cos(y) * push.z > 0
    const goal = Math.atan2(push.x, push.z) + (this.forward ? 0 : Math.PI)
    this.spin = Math.atan2(Math.sin(goal - y), Math.cos(goal - y))
  }

  bowl(fate: Fate, fast: number, way: Point) {
    this.hurt = true
    this.lying = 0
    this.tumble = new Tumble(fate, fast, way, this.person.body.rotation.y, this.position.x, this.position.z)
  }

  tumbling(delta: number, ground: Ground, scene: Scene) {
    const fall = this.tumble
    if (!fall) return null
    const event = fall.update(delta, fall.fate === 'knock', scene)
    this.lying += delta
    this.person.tumble(fall, ground)
    if (event !== 'risen') return event
    this.tumble = null
    this.hurt = false
    this.scared = 14
    this.rest = 0
    this.person.body.rotation.set(0, fall.yaw, 0)
    this.position.set(fall.x, ground.floor(fall.x, fall.z), fall.z)
    return event
  }

  private turn(goal: number, delta: number) {
    const { rotation } = this.person.body
    rotation.y += Math.atan2(Math.sin(goal - rotation.y), Math.cos(goal - rotation.y)) * Math.min(1, delta * TURN)
  }

  private collapse(delta: number) {
    const { body } = this.person
    const before = Math.min(1, this.lying / FALLING) ** 2
    this.lying += delta
    const share = Math.min(1, this.lying / FALLING) ** 2
    if (this.lying > FALLING + 0.3) return
    body.rotation.y += this.spin * Math.min(1, delta * 6)
    this.spin *= 1 - Math.min(1, delta * 6)
    body.rotation.x = ((share * Math.PI) / 2) * (this.forward ? 1 : -1)
    this.position.y += (share - before) * 0.27
    this.person.update(0, 'idle')
    body.updateWorldMatrix(true, true)
    this.person.crumple(share, { loose: Math.min(1, this.lying / 0.16), forward: this.forward })
  }

  update(delta: number, stops: Stop[], threat: Point, ground: Ground, field: Field, walls: Walls, close: (x: number, z: number) => boolean) {
    if (this.tumble) return this.lying < LYING
    if (this.hurt) {
      this.collapse(delta)
      return this.lying < LYING
    }
    this.scared = Math.max(0, this.scared - delta)
    this.rest -= delta
    if (this.rest > 0 && !this.scared) {
      this.person.update(delta, 'idle')
      return true
    }
    const stop = stops[this.goal]
    const next = stops[onward(stops, this.goal, this.at, 0)] ?? stop
    const long = Math.hypot(next.x - stop.x, next.z - stop.z) || 1
    const [gx, gz] = [stop.x - ((next.z - stop.z) / long) * this.side, stop.z + ((next.x - stop.x) / long) * this.side]
    const [tx, tz] = field.solid(gx, gz) ? [stop.x, stop.z] : [gx, gz]
    const [dx, dz] = [tx - this.position.x, tz - this.position.z]
    const away = Math.hypot(dx, dz)
    if (away < 0.7) {
      this.from = this.at
      this.at = this.goal
      this.goal = onward(stops, this.at, this.from, Math.random(), this.scared ? threat : null)
      if (!this.scared && close(stop.x, stop.z) && Math.random() < LINGER) this.rest = 3 + Math.random() * 9
    }
    const pace = this.scared ? SCARED : this.pace
    this.turn(Math.atan2(dx, dz), delta)
    const { y } = this.person.body.rotation
    walls.step(this.position, Math.sin(y) * pace * delta, Math.cos(y) * pace * delta, 0.32)
    this.position.y = ground.floor(this.position.x, this.position.z)
    this.person.update(delta, this.scared ? 'run' : 'walk', pace)
    if (this.lost(delta)) this.reroute(stops, field)
    return true
  }
}

export class Locals {
  readonly people: Local[]
  calm = true
  private near: number[] = []
  private wait = 0
  private lively: Uint8Array

  constructor(people: Person[], private stops: Stop[], private shops: Doorway[], private ground: Ground, private field: Field, private walls: Walls) {
    this.people = people.map((person) => new Local(person))
    this.lively = Uint8Array.from(stops, ({ x, z }) => Number(shops.some(({ door }) => Math.abs(door[0] - x) < CLOSE && Math.abs(door[1] - z) < CLOSE && Math.hypot(door[0] - x, door[1] - z) < CLOSE)))
  }

  private look(x: number, z: number) {
    this.near = this.stops.flatMap((stop, i) => (stop.next.length && Math.hypot(stop.x - x, stop.z - z) < FAR ? [i] : []))
  }

  get wanted() {
    const busy = this.near.reduce((sum, i) => sum + this.lively[i], 0)
    return this.calm ? Math.min(CROWD, Math.round(this.near.length / 45 + busy / 6)) : 0
  }

  private free(): Local | undefined {
    const idle = this.people.filter(({ active }) => !active)
    return idle[Math.floor(Math.random() * idle.length)]
  }

  private add(x: number, z: number, least: number, fits: (x: number, z: number) => boolean) {
    const free = this.free()
    const at = this.near[Math.floor(Math.random() * this.near.length)]
    if (!free || at === undefined || (!this.lively[at] && Math.random() < 0.75)) return
    const stop = this.stops[at]
    if (Math.hypot(stop.x - x, stop.z - z) < least || !fits(stop.x, stop.z) || this.field.solid(stop.x, stop.z)) return
    if (this.people.some(({ active, position }) => active && Math.hypot(position.x - stop.x, position.z - stop.z) < 2)) return
    free.arrive(this.stops, at, this.ground)
  }

  get count() {
    return this.people.filter(({ standing }) => standing).length
  }

  fill(x: number, z: number) {
    this.look(x, z)
    for (let i = 0; i < 400 && this.count < this.wanted; i++) this.add(x, z, 8, () => true)
  }

  scare(x: number, z: number, reach: number) {
    let seen = 0
    for (const local of this.people) {
      if (!local.standing || Math.hypot(local.position.x - x, local.position.z - z) > reach) continue
      if (!local.scared) seen++
      local.scared = 12 + Math.random() * 6
    }
    return seen
  }

  eject(x: number, z: number) {
    const free = this.free() ?? this.people.reduce((a, b) => (Math.hypot(a.position.x - x, a.position.z - z) > Math.hypot(b.position.x - x, b.position.z - z) ? a : b))
    if (free && this.stops.length) free.flee(x, z, this.ground, this.stops, this.field)
  }

  update(delta: number, x: number, z: number, hidden: (x: number, z: number) => boolean) {
    this.wait -= delta
    if (this.wait <= 0) {
      this.wait = 0.6
      this.look(x, z)
      for (let i = 0; i < 10 && this.count < this.wanted; i++) this.add(x, z, NEAR, hidden)
      for (const local of this.people) {
        if (!local.active) continue
        const { position } = local
        const away = Math.hypot(position.x - x, position.z - z)
        const indoors = local.standing && local.scared > 0 && this.shops.some(({ door }) => Math.hypot(door[0] - position.x, door[1] - position.z) < DOORWAY)
        if (away > GONE || (away > (this.calm ? FAR - 15 : 18) && hidden(position.x, position.z)) || (indoors && away > 6)) local.leave()
        else if (!this.calm && local.standing) local.scared = Math.max(local.scared, 3)
      }
    }
    const close = (px: number, pz: number) => this.shops.some(({ door }) => Math.hypot(door[0] - px, door[1] - pz) < 7)
    for (const local of this.people) if (local.active && !local.update(delta, this.stops, [x, z], this.ground, this.field, this.walls, close)) local.leave()
  }
}
