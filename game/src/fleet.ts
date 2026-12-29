import * as THREE from 'three'
import { carBody, DESIGNED, PAINTS, POLICE, type Parked, type Steered } from './cars'
import type { Bustle } from './bustle'
import { WALL, type Field } from './field'
import { edge } from './flank'
import { pierced, rammed, SPARED, stage } from './garage/dents'
import { markOf } from './garage/plates'
import type { Rider } from './garage/riders'
import { CRUISE, FAST, handle, still, type Motion } from './drift'
import type { Controls } from './pedals'
import type { Player, Walls } from './player'
import type { Ground, Point, Road } from './town'
import { apart, battered, type Mover } from './traffic'
import type { Track } from './stretch'
import { LEVEL, Trail } from './trail'
import { BURN, exits, gasIn, LEAVE, LOCKED, Roads } from './trip'

const TOUCH = 1.3
const CELL = 8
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
  id: number
  driver: number | null
  riders: number[]
  turns: number
  lifted: boolean
  far: number
}

export interface CarSight {
  id: number
  design: number
  color: string
  mark: number
  x: number
  z: number
  angle: number
  gas: number
  health: number
  locked: boolean
  driver: number | null
  riders: number[]
  turns: number
}

export interface Parting {
  x: number
  z: number
  angle: number
  gas: number
  health: number
}

const [FIRST, PLACES] = [100000, 4]
const unused = () => ({ driver: null, riders: [], turns: 0, lifted: false, far: 0 })
const neat = (value: number) => Math.round(value * 100) / 100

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
  private motion: Motion = still()
  met: (x: number, z: number) => number = () => 0
  private bound = 0
  private lift = 0
  private far = 0
  private aimed = 0
  private wait = 0
  private kept: Point = [0, 0]
  private cars = new Map<number, Car>()
  private touched = new Set<number>()
  private count = FIRST
  private out = new Set<number>()
  seat = 0
  guest = false
  full: () => boolean = () => true
  waiting = false
  riderOf: (seat: number) => Rider | null = () => null
  onBoard: (car: Car) => void = () => undefined
  onHarm: (car: Car, much: number) => void = () => undefined

  constructor(private scene: THREE.Scene, private ground: Ground, private walls: Walls, private field: Field, private streets: Road[], private size: number, parked: Parked[], private tour: Tour | null = null) {
    this.ways = tour ? [tour.finish] : this.leads(exits(streets, size))
    for (const at of this.ways) {
      const gate = beam('#7fd08a', 40, 2.4)
      gate.position.set(at[0], ground.at(...at), at[1])
      this.gates.add(gate)
    }
    this.gates.visible = false
    scene.add(this.gates)
    for (const [id, car] of parked.entries()) this.list({ ...car, ...unused(), id, gas: gasIn(Math.random()), health: TOUGH, locked: Math.random() < LOCKED, known: false, body: null, free: [] })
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
    this.cars.set(car.id, car)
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
    this.touched.add(car.id)
    this.onHarm(car, much)
    this.show(car)
  }

  shot(from: THREE.Vector3, ray: THREE.Vector3, reach: number, force: number, bustle: Pick<Bustle, 'traffic' | 'harm'>) {
    const [hit, passing] = [new Set<Car | Mover>(), bustle.traffic.movers.filter(({ x, z, long }) => Math.hypot(x - from.x, z - from.z) < reach + long)]
    for (let t = 0; t < reach + SHOT; t += SHOT) {
      const [x, y, z] = [from.x + ray.x * t, from.y + ray.y * t, from.z + ray.z * t]
      const high = y - this.ground.at(x, z)
      if (high < 0.15 || high > 1.6) continue
      const car = this.near(x, z, 0.05)
      if (car && !hit.has(car)) this.harm(car, pierced(force))
      if (car) hit.add(car)
      const mover = passing.find((one) => apart(one, x, z) < SHOT)
      if (mover && !hit.has(mover)) bustle.harm(mover, pierced(force))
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
    car.lifted = false
    car.points = this.corners(car)
    this.field.block(car.points)
    car.free = car.points.map((spot, i) => this.walls.add(spot, car.points[(i + 1) % 4]))
    this.list(car)
  }

  told(): CarSight[] {
    return [...this.touched].flatMap((id) => {
      const car = this.cars.get(id)
      if (!car) return []
      const { design, color, mark, x, z, angle, gas, health, locked, driver, riders, turns } = car
      return [{ id, design, color, mark, x: neat(x), z: neat(z), angle: neat(angle), gas: neat(gas), health: neat(health), locked, driver, riders, turns }]
    })
  }

  mirror(seen: CarSight[]) {
    const here = new Set(seen.map(({ id }) => id))
    for (const [id, car] of this.cars) if (id >= FIRST && !here.has(id)) this.tow(car)
    for (const one of seen) {
      let car = this.cars.get(one.id)
      if (!car) {
        const { long, half } = DESIGNED[one.design] ?? DESIGNED[0]
        car = { ...one, ...unused(), long, half, points: [], known: true, body: null, free: [] }
        this.park(car)
        this.rest(car)
      }
      if (car.driver !== this.seat || one.driver !== this.seat) Object.assign(car, { gas: one.gas, health: one.health })
      car.locked = one.locked
      this.show(car)
      if (one.turns !== car.turns) this.shift(car, one.driver, one.riders, one.turns, one)
    }
  }

  private rest(car: Car) {
    this.wear(car)
    car.body!.position.set(car.x, this.tilt(car.x, car.z, car.angle, car.half, car.body!, 0), car.z)
  }

  private shift(car: Car, driver: number | null, riders: number[], turns: number, at: Point | { x: number; z: number; angle: number } | null = null) {
    const steering = car.driver === this.seat
    Object.assign(car, { driver, riders: [...riders], turns })
    this.touched.add(car.id)
    if (driver === null && car.lifted) {
      if (at && !Array.isArray(at)) Object.assign(car, { x: at.x, z: at.z, angle: at.angle })
      this.park(car)
      this.rest(car)
    }
    if (driver !== null && !car.lifted) this.raise(car)
    this.sit(car)
    const aboard = driver === this.seat || riders.includes(this.seat)
    if (aboard && this.driving !== car) {
      this.enter(car)
      this.onBoard(car)
    } else if (aboard && driver === this.seat && !steering) this.motion = still()
  }

  lean(seat: number, out: boolean) {
    if (this.out.has(seat) === out) return
    out ? this.out.add(seat) : this.out.delete(seat)
    for (const car of this.cars.values()) if (car.riders.includes(seat)) this.sit(car)
  }

  sill(seat: number) {
    const car = [...this.cars.values()].find(({ riders }) => riders.includes(seat))
    return car?.body ? car.body.localToWorld(car.body.sill(car.riders.indexOf(seat) + 1)) : null
  }

  private sit(car: Car) {
    if (!car.body) return
    for (let place = 0; place < PLACES; place++) {
      const seat = place ? car.riders[place - 1] : car.driver
      car.body.seat(seat === undefined || seat === null || (place && this.out.has(seat)) ? null : seat === this.seat ? this.driver() : this.riderOf(seat), place)
    }
  }

  claim(id: number, seat: number) {
    const car = this.cars.get(id)
    if (!car || car.health <= 0 || [...this.cars.values()].some((other) => other.driver === seat || other.riders.includes(seat))) return
    if (car.driver !== null && car.riders.length >= PLACES - 1) return
    Object.assign(car, { locked: false, known: true })
    if (car.driver === null) this.shift(car, seat, [], car.turns + 1)
    else this.shift(car, car.driver, [...car.riders, seat], car.turns + 1)
  }

  release(id: number, seat: number, at: Parting | null = null) {
    const car = this.cars.get(id)
    if (!car) return
    if (car.riders.includes(seat)) return this.shift(car, car.driver, car.riders.filter((one) => one !== seat), car.turns + 1)
    if (car.driver !== seat) return
    if (at) Object.assign(car, { x: at.x, z: at.z, angle: at.angle, gas: at.gas, health: at.health })
    const [next = null, ...others] = car.riders
    this.shift(car, next, others, car.turns + 1)
  }

  keep(seats: number[]) {
    for (const car of this.cars.values()) for (const seat of [...car.riders, ...(car.driver === null ? [] : [car.driver])]) if (!seats.includes(seat)) this.release(car.id, seat)
  }

  bruise(id: number, much: number) {
    const car = this.cars.get(id)
    if (car && much > 0) this.harm(car, much)
  }

  ridden(x: number, z: number, touch = TOUCH) {
    return [...this.cars.values()].find((car) => car.lifted && car !== this.driving && car.riders.length < PLACES - 1 && car.health > 0 && this.gap(car, x, z) < touch) ?? null
  }

  get others() {
    return [...this.cars.values()].filter((car) => car.lifted && car !== this.driving)
  }

  get patrols() {
    return [...this.cars.values()].filter(({ id, design, lifted }) => id >= FIRST && design === POLICE && !lifted)
  }

  get passenger() {
    return this.driving !== null && this.driving.driver !== null && this.driving.driver !== this.seat
  }

  follow(delta: number, wheelOf: (seat: number) => { x: number; z: number; facing: number; speed: number; gas: number; health: number; aimed: number } | null) {
    for (const car of this.cars.values()) {
      if (!car.lifted || car.driver === null || car.driver === this.seat) continue
      const pose = wheelOf(car.driver)
      if (!pose) continue
      Object.assign(car, { x: pose.x, z: pose.z, angle: pose.facing })
      if (!this.guest) Object.assign(car, { gas: pose.gas, health: pose.health })
      car.far += pose.speed * delta
      this.rest(car)
      car.body!.roll(car.far, pose.aimed)
      this.show(car)
      if (car !== this.driving) continue
      this.at.copy(car.body!.position)
      this.turn = pose.facing
      this.speed = pose.speed
      this.aimed = pose.aimed
    }
  }

  get steering() {
    return this.aimed
  }

  private raise(car: Car) {
    this.unlist(car)
    car.hide?.()
    car.hide = undefined
    this.walls.remove(car.points)
    this.field.unblock(car.points)
    for (const release of car.free) release()
    car.free = []
    this.wear(car)
    car.lifted = true
  }

  enter(car: Car) {
    if (!car.lifted) this.raise(car)
    car.locked = false
    car.known = true
    this.driving = this.mine = car
    this.touched.add(car.id)
    if (car.driver === null) car.driver = this.seat
    this.sit(car)
    this.at.set(car.x, 0, car.z)
    this.turn = car.angle
    this.speed = this.roll = 0
    this.motion = still()
    this.settle(1)
    this.trail.begin()
    this.gates.visible = true
  }

  away(car: Car, x: number, z: number) {
    return this.gap(car, x, z)
  }

  adopt({ design, color, x, z, angle, long, half, id, harm = 0, chase }: Omit<Parked, 'points' | 'hide' | 'mark' | 'harm'> & Partial<Pick<Mover, 'id' | 'harm' | 'chase'>>) {
    const tough = toughness(design)
    const car: Car = { ...unused(), id: this.count++, design, color, mark: id === undefined ? Math.random() : markOf(id), x, z, angle, long, half, points: [], gas: design === POLICE ? 60 : gasIn(Math.random()), health: Math.max(tough * SPARED, tough - battered({ harm, chase })), locked: false, known: true, body: null, free: [] }
    this.park(car)
    this.wear(car)
    car.body!.position.set(x, this.tilt(x, z, angle, half, car.body!, 0), z)
    this.touched.add(car.id)
    return car
  }

  tow(car: Car) {
    if (car === this.driving) return
    this.cars.delete(car.id)
    this.touched.delete(car.id)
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
    if (this.passenger) {
      car.riders = car.riders.filter((seat) => seat !== this.seat)
      this.driving = null
      this.gates.visible = false
      this.sit(car)
      return spot
    }
    this.speed = this.roll = 0
    this.motion = still()
    this.settle(1)
    this.driving = null
    car.driver = null
    this.sit(car)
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
    const car: Car = { ...unused(), id: this.count++, x: found.at[0], z: found.at[1], angle: found.angle, design, color: color || PAINTS[0], mark: mark ?? Math.random(), long, half, points: [], gas, health: health ?? toughness(design), locked: false, known: true, body: null, free: [] }
    this.wear(car)
    this.at.set(car.x, 0, car.z)
    this.turn = car.angle
    this.driving = car
    this.settle(1)
    this.driving = null
    this.park(car)
    this.touched.add(car.id)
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

  drive(delta: number, controls: Controls, pad: [number, number] = [0, 0]) {
    const car = this.driving!
    const alive = car.gas > 0 && car.health > 0
    const { turned, skid, ...motion } = handle({ ...this.motion, speed: this.speed }, controls, pad, alive, this.fast, this.tour ? this.fast : FAST * CRUISE, delta)
    this.motion = motion
    this.speed = motion.speed
    this.turn += turned
    if (motion.gas && !this.tour) car.gas = Math.max(0, car.gas - (Math.abs(this.speed) * delta) / BURN)
    this.roll += ((delta ? turned / delta : 0) * Math.abs(this.speed) * 0.0015 - this.roll) * Math.min(1, delta * 6)
    const fast = Math.abs(this.speed)
    this.slip += (skid - this.slip) * Math.min(1, delta * 14)
    this.far += this.speed * delta
    this.aimed += (motion.wheel * AIM * (1 - (0.6 * Math.min(FAST, fast)) / FAST) - this.aimed) * Math.min(1, delta * 9)
    car.body!.roll(this.far, this.aimed)
    this.show(car)
    const reach = car.long / 2 - car.half
    const wide = car.half + 0.04
    const steps = Math.max(1, Math.ceil((Math.hypot(this.speed, this.motion.side) * delta) / 0.2))
    let [struck, carried, slid] = [0, 0, 0]
    for (let i = 0; i < steps; i++) {
      const [fx, fz] = [Math.sin(this.turn), Math.cos(this.turn)]
      this.at.x += ((fx * this.speed + fz * this.motion.side) * delta) / steps
      this.at.z += ((fz * this.speed - fx * this.motion.side) * delta) / steps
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
        const into = (-(px * fz - pz * fx) * this.motion.side) / shove
        if (into > 0) {
          slid = Math.max(slid, into)
          this.motion.side *= 0.3
        }
        struck = Math.max(struck, Math.max(0, (-(px * fx + pz * fz) * Math.sign(this.speed)) / shove))
        carried = this.met(x + fx * Math.sign(along) * (car.half + 0.6), z + fz * Math.sign(along) * (car.half + 0.6))
      }
    }
    const closing = Math.sign(this.speed) * Math.max(0, (this.speed - carried) * Math.sign(this.speed))
    const crash = Math.max(struck > 0.35 ? Math.abs(closing) * struck : 0, slid)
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
    this.waiting = over && !this.short && !this.full()
    if (!over) return
    if (!this.short && !this.waiting) {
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
