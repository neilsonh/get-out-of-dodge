import * as THREE from 'three'
import { carBody, DESIGNED, PAINTS, POLICE, type Parked, type Steered } from './cars'
import { WALL, type Field } from './field'
import { edge } from './flank'
import { pierced, rammed, SPARED, stage } from './garage/dents'
import { markOf } from './garage/plates'
import type { Rider } from './garage/riders'
import type { Controls } from './pedals'
import type { Player, Walls } from './player'
import type { Ground, Point, Road } from './town'
import { apart, battered, type Mover } from './traffic'
import type { Track } from './stretch'
import { LEVEL, Trail } from './trail'
import { BURN, exits, gasIn, LEAVE, LOCKED, Roads } from './trip'

const TOUCH = 1.3
const CELL = 8
const [FAST, BACK] = [23, 7]
const PARKED = 2.5
const EDGE = 9
const [NEAR, FAR] = [4, 70]
const TUCK = 0.3
const [CRASH, AGAIN, SHOT] = [3, 0.7, 0.35]
const AIM = 0.5
const [TOUGH, ARMORED] = [100, 170]

export interface Tour {
  finish: Point
  path: { track: Track; at: (far: number, off: number) => { x: number; z: number; angle: number } }
  room: [left: number, right: number]
  start: number
  threat: number
  fast: number
  within: (x: number, z: number) => boolean
  done: (x: number, z: number) => boolean
}

export interface Car extends Parked {
  gas: number
  health: number
  locked: boolean
  known: boolean
  body: Steered | null
  free: (() => void)[]
}

function beam(color: string, tall: number, wide: number) {
  return new THREE.Mesh(new THREE.CylinderGeometry(wide, wide, tall, 12, 1, true).translate(0, tall / 2, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }))
}

export const toughness = (design: number) => (design === POLICE ? ARMORED : TOUGH)

export class Fleet {
  driving: Car | null = null
  mine: Car | null = null
  gone = false
  driver: () => Rider | null = () => null
  short = false
  readonly at = new THREE.Vector3()
  turn = 0
  speed = 0
  readonly ways: Point[]
  private gates = new THREE.Group()
  private grid = new Map<string, Car[]>()
  private roll = 0
  private trail = new Trail()
  slip = 0
  met: (x: number, z: number) => number = () => 0
  private bound = 0
  private lift = 0
  private far = 0
  private aimed = 0
  private wait = 0
  private kept: Point = [0, 0]

  constructor(private scene: THREE.Scene, private ground: Ground, private walls: Walls, private field: Field, private streets: Road[], private size: number, parked: Parked[], private tour: Tour | null = null) {
    this.ways = tour ? [tour.finish] : this.leads(exits(streets, size))
    for (const at of this.ways) {
      const gate = beam('#7fd08a', 40, 2.4)
      gate.position.set(at[0], ground.at(...at), at[1])
      this.gates.add(gate)
    }
    this.gates.visible = false
    scene.add(this.gates)
    for (const car of parked) this.list({ ...car, gas: gasIn(Math.random()), health: TOUGH, locked: Math.random() < LOCKED, known: false, body: null, free: [] })
  }

  private leads(ends: Point[]) {
    const roads = new Roads(this.size, (x, z) => this.field.solid(x, z), ends)
    return ends.filter((at) => roads.leads(at))
  }

  get fast() {
    return this.tour?.fast ?? FAST
  }

  place([x, z]: Point, angle: number, speed: number) {
    this.at.set(x, this.at.y, z)
    this.kept = [x, z]
    this.turn = angle
    this.speed = speed
    this.settle(1)
  }

  private key(x: number, z: number) {
    return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`
  }

  private list(car: Car) {
    const key = this.key(car.x, car.z)
    this.grid.set(key, [...(this.grid.get(key) ?? []), car])
  }

  private unlist(car: Car) {
    const key = this.key(car.x, car.z)
    this.grid.set(key, (this.grid.get(key) ?? []).filter((other) => other !== car))
  }

  private gap({ x, z, angle, long, half }: Car, px: number, pz: number) {
    const [dx, dz] = [px - x, pz - z]
    const [fx, fz] = [Math.sin(angle), Math.cos(angle)]
    return Math.hypot(Math.max(0, Math.abs(dx * fx + dz * fz) - long / 2), Math.max(0, Math.abs(dx * fz - dz * fx) - half))
  }

  near(x: number, z: number, touch = TOUCH) {
    let best: Car | null = null
    let least = touch
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const car of this.grid.get(this.key(x + dx * CELL, z + dz * CELL)) ?? []) {
          const gap = this.gap(car, x, z)
          if (gap >= least) continue
          best = car
          least = gap
        }
      }
    }
    return best
  }

  private corners({ x, z, angle, long, half }: Parked): Point[] {
    const corner = (s: number, t: number): Point => [x + (Math.sin(angle) * s * long) / 2 + Math.cos(angle) * t * half, z + (Math.cos(angle) * s * long) / 2 - Math.sin(angle) * t * half]
    return [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)]
  }

  private wear(car: Car) {
    if (car.body) return
    car.body = carBody(car.design, car.color, car.mark)
    this.show(car)
    this.scene.add(car.body)
  }

  private show({ body, health, design, harm }: Car) {
    const worst = stage(health / toughness(design))
    if (body) body.hurt(worst)
    else harm?.(worst)
  }

  private harm(car: Car, much: number) {
    const least = toughness(car.design) * SPARED
    if (car === this.driving || car.health <= least) return
    car.health = Math.max(least, car.health - much)
    this.show(car)
  }

  shot(from: THREE.Vector3, ray: THREE.Vector3, reach: number, force: number, movers: Mover[]) {
    const [hit, passing] = [new Set<Car | Mover>(), movers.filter(({ x, z, long }) => Math.hypot(x - from.x, z - from.z) < reach + long)]
    for (let t = 0; t < reach + SHOT; t += SHOT) {
      const [x, y, z] = [from.x + ray.x * t, from.y + ray.y * t, from.z + ray.z * t]
      const high = y - this.ground.at(x, z)
      if (high < 0.15 || high > 1.6) continue
      const car = this.near(x, z, 0.05)
      if (car && !hit.has(car)) this.harm(car, pierced(force))
      if (car) hit.add(car)
      const mover = passing.find((one) => apart(one, x, z) < SHOT)
      if (mover && !hit.has(mover)) mover.harm = (mover.harm ?? 0) + pierced(force)
      if (mover) hit.add(mover)
    }
  }

  private ram(car: Car, crash: number) {
    const way = Math.sign(this.speed) || 1
    const [fx, fz] = [Math.sin(this.turn) * way, Math.cos(this.turn) * way]
    for (const across of [0, 0.75, -0.75]) {
      const [ahead, aside] = [car.long / 2 + 0.3, across * car.half]
      const met = this.near(this.at.x + fx * ahead + fz * aside, this.at.z + fz * ahead - fx * aside, 0.6)
      if (!met) continue
      this.wait = AGAIN
      return this.harm(met, rammed(crash))
    }
  }

  private park(car: Car) {
    car.points = this.corners(car)
    this.field.block(car.points)
    car.free = car.points.map((spot, i) => this.walls.add(spot, car.points[(i + 1) % 4]))
    this.list(car)
  }

  enter(car: Car) {
    this.unlist(car)
    car.hide?.()
    car.hide = undefined
    this.walls.remove(car.points)
    this.field.unblock(car.points)
    for (const release of car.free) release()
    car.free = []
    car.locked = false
    car.known = true
    this.wear(car)
    this.driving = this.mine = car
    car.body!.seat(this.driver())
    this.at.set(car.x, 0, car.z)
    this.turn = car.angle
    this.speed = this.roll = 0
    this.settle(1)
    this.trail.begin()
    this.gates.visible = true
  }

  away(car: Car, x: number, z: number) {
    return this.gap(car, x, z)
  }

  adopt({ design, color, x, z, angle, long, half, id, harm = 0, chase }: Omit<Parked, 'points' | 'hide' | 'mark' | 'harm'> & Partial<Pick<Mover, 'id' | 'harm' | 'chase'>>) {
    const tough = toughness(design)
    const car: Car = { design, color, mark: id === undefined ? Math.random() : markOf(id), x, z, angle, long, half, points: [], gas: design === POLICE ? 60 : gasIn(Math.random()), health: Math.max(tough * SPARED, tough - battered({ harm, chase })), locked: false, known: true, body: null, free: [] }
    this.park(car)
    this.wear(car)
    car.body!.position.set(x, this.tilt(x, z, angle, half, car.body!, 0), z)
    return car
  }

  tow(car: Car) {
    if (car === this.driving) return
    this.unlist(car)
    this.field.unblock(car.points)
    for (const release of car.free) release()
    car.free = []
    if (car.body) this.scene.remove(car.body)
  }

  get slow() {
    return Math.abs(this.speed) < PARKED
  }

  leave(): Point | null {
    const car = this.driving
    if (!car || !this.slow) return null
    const spot = this.beside(car)
    if (!spot) return null
    this.speed = this.roll = 0
    this.settle(1)
    this.driving = null
    car.body!.seat(null)
    this.show(car)
    this.gates.visible = false
    this.park(car)
    return spot
  }

  private beside({ x, z, angle, long, half }: Car): Point | null {
    const [fx, fz] = [Math.sin(angle), Math.cos(angle)]
    for (let out = 0.65; out < 4; out += 0.5) {
      const spots = [...[0.3, -0.8, 1.2].flatMap((along) => [1, -1].map((side) => [along, side * (half + out)])), [-long / 2 - out, 0], [long / 2 + out, 0]]
      for (const [along, across] of spots) {
        const at: Point = [x + fx * along + fz * across, z + fz * along - fx * across]
        if (!this.field.solid(...at, WALL) && this.walls.clear(...at, 0.5) && this.field.clear(x, z, ...at, WALL, 0)) return at
      }
    }
    return null
  }

  arrive({ design, color, gas, health, mark }: { design: number; color: string; gas: number; health?: number; mark?: number }, [x, z]: Point) {
    const spots: { at: Point; angle: number; away: number }[] = []
    for (const { points, width } of this.streets) {
      points.slice(1).forEach((b, i) => {
        const a = points[i]
        const long = Math.hypot(b[0] - a[0], b[1] - a[1])
        const [dx, dz] = [(b[0] - a[0]) / (long || 1), (b[1] - a[1]) / (long || 1)]
        for (let along = 3; along < long - 3; along += 3) {
          const off = Math.min(2, width / 4)
          const at: Point = [a[0] + dx * along - dz * off, a[1] + dz * along + dx * off]
          const away = Math.hypot(at[0] - x, at[1] - z)
          if (away > NEAR && away < FAR) spots.push({ at, angle: Math.atan2(dx, dz), away })
        }
      })
    }
    const { long, half } = DESIGNED[design] ?? DESIGNED[0]
    const open = ({ at, angle }: (typeof spots)[number]) => [-1, -0.5, 0, 0.5, 1].every((t) => {
      const spot: Point = [at[0] + (Math.sin(angle) * t * long) / 2, at[1] + (Math.cos(angle) * t * long) / 2]
      return !this.field.solid(...spot) && this.walls.clear(...spot, half + 0.3)
    })
    const found = spots.sort((a, b) => a.away - b.away).find(open)
    if (!found) return null
    const car: Car = { x: found.at[0], z: found.at[1], angle: found.angle, design, color: color || PAINTS[0], mark: mark ?? Math.random(), long, half, points: [], gas, health: health ?? toughness(design), locked: false, known: true, body: null, free: [] }
    this.wear(car)
    this.at.set(car.x, 0, car.z)
    this.turn = car.angle
    this.driving = car
    this.settle(1)
    this.driving = null
    this.park(car)
    this.mine = car
    return car
  }

  private settle(share: number) {
    const car = this.driving
    if (!car) return
    this.at.y += (this.tilt(this.at.x, this.at.z, this.turn, car.half, car.body!, this.roll) - this.at.y) * share
    Object.assign(car, { x: this.at.x, z: this.at.z, angle: this.turn })
    car.body!.position.copy(this.at)
    car.body!.position.y += this.lift
    car.body!.rotation.x -= this.lift * 0.35
  }

  private tilt(x: number, z: number, angle: number, half: number, body: THREE.Group, roll: number) {
    const [fx, fz] = [Math.sin(angle), Math.cos(angle)]
    const [ahead, behind] = [1.4, -1.4].map((t) => this.ground.at(x + fx * t, z + fz * t))
    const [left, right] = [1, -1].map((side) => this.ground.at(x + fz * side * half, z - fx * side * half))
    body.rotation.set(-Math.atan2(ahead - behind, 2.8), angle, roll + Math.atan2(left - right, half * 2), 'YXZ')
    return (ahead + behind) / 2 + 0.11
  }

  drive(delta: number, { throttle: pressed, steer: turned, brake }: Controls, [push, bend]: [number, number] = [0, 0]) {
    const car = this.driving!
    const throttle = car.gas > 0 && car.health > 0 && !brake ? Math.min(1, Math.max(-1, pressed + push)) : 0
    const steer = Math.min(1, Math.max(-1, turned + bend))
    const braking = throttle * this.speed < 0
    this.speed += (brake ? -Math.sign(this.speed) * Math.min(Math.abs(this.speed), 26 * delta) : throttle * (braking ? 24 : 9.5 * (1 - Math.max(0, this.speed) / (this.fast * 1.35))) * delta)
    this.speed *= Math.exp(-delta * (throttle ? 0.05 : 0.7))
    this.speed = Math.min(this.fast, Math.max(-BACK, this.speed))
    if (throttle && !this.tour) car.gas = Math.max(0, car.gas - (Math.abs(this.speed) * delta) / BURN)
    const grip = Math.min(1, Math.abs(this.speed) / 6) * Math.sign(this.speed) * (1 - (0.45 * Math.min(FAST, Math.abs(this.speed))) / FAST) * Math.min(1, FAST / (Math.abs(this.speed) || 1))
    this.turn += steer * grip * 1.9 * delta
    this.roll += (steer * grip * Math.abs(this.speed) * 0.0028 - this.roll) * Math.min(1, delta * 6)
    const fast = Math.abs(this.speed)
    const skid = Math.max(brake || braking ? (fast - 5) / 8 : 0, (Math.abs(steer * grip) * fast - 6) / 5, throttle && !braking && fast < 4 && fast > 0.5 ? 0.45 : 0)
    this.slip += (Math.min(1, Math.max(0, skid)) - this.slip) * Math.min(1, delta * 14)
    this.far += this.speed * delta
    this.aimed += (steer * AIM * (1 - (0.6 * Math.min(FAST, fast)) / FAST) - this.aimed) * Math.min(1, delta * 9)
    car.body!.roll(this.far, this.aimed)
    this.show(car)
    const reach = car.long / 2 - car.half
    const wide = car.half + 0.04
    const steps = Math.max(1, Math.ceil((Math.abs(this.speed) * delta) / 0.2))
    let [struck, carried] = [0, 0]
    for (let i = 0; i < steps; i++) {
      const [fx, fz] = [Math.sin(this.turn), Math.cos(this.turn)]
      this.at.x += (fx * this.speed * delta) / steps
      this.at.z += (fz * this.speed * delta) / steps
      for (const along of [reach, -reach, 0]) {
        const spot = new THREE.Vector3(this.at.x + fx * along, 0, this.at.z + fz * along)
        const [x, z] = [spot.x, spot.z]
        this.walls.push(spot, wide)
        const [px, pz] = [spot.x - x, spot.z - z]
        const shove = Math.hypot(px, pz)
        if (shove < 0.0001) continue
        this.at.x += px
        this.at.z += pz
        this.turn += ((px * fz - pz * fx) * Math.sign(along) * 0.35) / reach
        struck = Math.max(struck, Math.max(0, (-(px * fx + pz * fz) * Math.sign(this.speed)) / shove))
        carried = this.met(x + fx * Math.sign(along) * (car.half + 0.6), z + fz * Math.sign(along) * (car.half + 0.6))
      }
    }
    const closing = Math.sign(this.speed) * Math.max(0, (this.speed - carried) * Math.sign(this.speed))
    const crash = struck > 0.35 ? Math.abs(closing) * struck : 0
    this.wait -= delta
    if (crash > CRASH && this.wait <= 0) this.ram(car, crash)
    if (struck > 0) this.speed -= closing * Math.min(1, struck * Math.min(1, delta * 22))
    this.border(car)
    this.bound -= 15 * delta
    this.lift = Math.max(0, this.lift + this.bound * delta)
    if (!this.lift) this.bound = 0
    this.settle(Math.min(1, delta * 14))
    return crash
  }

  private border({ gas }: Car) {
    if (this.tour) {
      if (this.tour.within(this.at.x, this.at.z)) this.kept = [this.at.x, this.at.z]
      else {
        this.at.set(this.kept[0], this.at.y, this.kept[1])
        this.speed *= 0.5
      }
      return
    }
    const limit = this.size / 2 - EDGE
    const over = Math.max(Math.abs(this.at.x), Math.abs(this.at.z)) > limit
    this.short = over && gas < LEAVE
    if (!over) return
    if (!this.short) {
      this.gone = true
      return
    }
    this.at.x = Math.min(limit + 0.5, Math.max(-limit - 0.5, this.at.x))
    this.at.z = Math.min(limit + 0.5, Math.max(-limit - 0.5, this.at.z))
  }

  top(x: number, z: number) {
    const car = this.driving
    if (!car || this.gap(car, x, z) > 0.25) return 0
    const ahead = (x - car.x) * Math.sin(car.angle) + (z - car.z) * Math.cos(car.angle)
    return Math.abs(ahead) > car.long / 2 - 1.2 ? 1 : DESIGNED[car.design].bar - 0.1
  }

  aside(x: number, z: number): Point {
    const [sx, sz] = [Math.cos(this.turn), -Math.sin(this.turn)]
    const side = Math.sign((x - this.at.x) * sx + (z - this.at.z) * sz) || 1
    return [sx * side, sz * side]
  }

  slam(side: number, hard: number) {
    this.turn += side * Math.min(0.09, hard * 0.007)
    this.roll -= side * Math.min(0.06, hard * 0.006)
  }

  hop(hard: number) {
    this.bound = Math.max(this.bound, hard)
  }

  runs(x: number, z: number) {
    const car = this.driving
    return car !== null && this.gap(car, x, z) < 0.35
  }

  shove(at: THREE.Vector3, most: number) {
    const { angle, half } = this.driving!
    if (this.gap(this.driving!, at.x, at.z) > 0) return
    const [sx, sz] = [Math.cos(angle), -Math.sin(angle)]
    const over = (at.x - this.at.x) * sx + (at.z - this.at.z) * sz
    const out = Math.min(most, half + 0.1 - Math.abs(over)) * (Math.sign(over) || 1)
    at.x += sx * out
    at.z += sz * out
    this.walls.push(at, 0.4)
  }

  rim(x: number, z: number): Point {
    const { angle, long, half } = this.driving!
    return edge([this.at.x, this.at.z], angle, long / 2 - TUCK, half - TUCK, [x, z])
  }

  chase(camera: THREE.PerspectiveCamera, player: Player, delta: number) {
    player.sweep(delta)
    ;[player.yaw, player.pitch] = this.trail.follow([player.yaw, player.pitch], this.turn + Math.PI, this.speed, delta)
    const tilt = player.pitch - LEVEL
    const [bx, bz] = [Math.sin(player.yaw), Math.cos(player.yaw)]
    let reach = 1.2
    while (reach < 6.4 && this.walls.clear(this.at.x + bx * (reach + 0.4), this.at.z + bz * (reach + 0.4), 0.3)) reach += 0.4
    const flat = reach * Math.cos(tilt)
    const [x, z] = [this.at.x + bx * flat, this.at.z + bz * flat]
    const high = this.at.y + 2.5 + Math.max(0, 3 - reach) * 0.4
    camera.position.set(x, Math.max(this.ground.at(x, z) + 0.8, high + Math.sin(tilt) * reach), z)
    camera.fov = 62 + (Math.abs(this.speed) / this.fast) * 12
    camera.near = 0.1
    camera.updateProjectionMatrix()
    const down = Math.atan2(high - this.at.y - 1.1, reach + 4) + tilt
    camera.lookAt(x - bx * Math.cos(down), camera.position.y - Math.sin(down), z - bz * Math.cos(down))
  }
}
