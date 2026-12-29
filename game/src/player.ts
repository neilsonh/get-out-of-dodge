import * as THREE from 'three'
import { Feel } from './feel'
import { Gait } from './gait'
import type { Person } from './person'
import { ahead, ease, nudge, room } from './steer'
import { crosses } from './inside'
import { Slide, travel } from './slide'
import { away, nearestOnSegment, type Ground, type Point } from './town'
import { breathe } from './wind'

const STEADY = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const RADIUS = 0.45
const CELL = 12
const WALK = 5
const SPRINT = 9
const CHASED = 8
const CREEP = 2.4
const WIDE = 60
const SHOULDER = 0.6
const EYE = 0.13
const GRAVITY = 22
const BEHIND = 2
const TIGHT = 0.75
const START = 16
const STOP = 22
const EDGE = 3.2

const NONE: [Point, Point][] = []
const keyOf = (x: number, z: number) => (x + 32768) * 65536 + z + 32768

export class Walls {
  private cells = new Map<number, [Point, Point][]>()

  constructor(buildings: { points: Point[] }[]) {
    for (const { points } of buildings) {
      this.edges(points, (key, edge) => {
        if (!this.cells.has(key)) this.cells.set(key, [])
        this.cells.get(key)!.push(edge)
      })
    }
  }

  private edges(points: Point[], visit: (key: number, edge: [Point, Point]) => void) {
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]
      const x1 = Math.floor((Math.max(a[0], b[0]) + 1) / CELL)
      const z1 = Math.floor((Math.max(a[1], b[1]) + 1) / CELL)
      for (let x = Math.floor((Math.min(a[0], b[0]) - 1) / CELL); x <= x1; x++) {
        for (let z = Math.floor((Math.min(a[1], b[1]) - 1) / CELL); z <= z1; z++) visit(keyOf(x, z), [a, b])
      }
    })
  }

  remove(points: Point[]) {
    this.edges(points, (key, [a]) => {
      const kept = this.cells.get(key)?.filter((edge) => edge[0] !== a)
      if (kept) this.cells.set(key, kept)
    })
  }

  private loose: [Point, Point][] = []
  moving: { x: number; z: number; reach: number; points: Point[] }[] = []

  private passing(x: number, z: number) {
    return this.moving.filter((box) => Math.hypot(box.x - x, box.z - z) < box.reach).flatMap(({ points }) => points.map((a, i): [Point, Point] => [a, points[(i + 1) % points.length]]))
  }

  add(a: Point, b: Point) {
    const edge: [Point, Point] = [a, b]
    this.loose.push(edge)
    return () => {
      this.loose = this.loose.filter((other) => other !== edge)
    }
  }

  private near(x: number, z: number) {
    return this.cells.get(keyOf(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NONE
  }

  push(position: THREE.Vector3, radius: number) {
    const passing = this.moving.length ? this.passing(position.x, position.z) : []
    for (let pass = 0; pass < 2; pass++) {
      for (const [a, b] of [...this.near(position.x, position.z), ...this.loose, ...passing]) {
        const hit = nearestOnSegment(position.x, position.z, a, b)
        if (hit.distance >= radius || hit.distance === 0) continue
        const scale = radius / hit.distance
        position.x = hit.x + (position.x - hit.x) * scale
        position.z = hit.z + (position.z - hit.z) * scale
      }
    }
  }

  step(position: THREE.Vector3, dx: number, dz: number, radius: number) {
    const { x, z } = position
    const edges = [...this.near(x, z), ...this.loose]
    for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
      position.x = x + mx
      position.z = z + mz
      this.push(position, radius)
      if (!edges.some(([a, b]) => crosses([x, z], [position.x, position.z], a, b))) return
    }
    position.x = x
    position.z = z
  }

  open(a: Point, b: Point) {
    return [...this.near(...a), ...this.near(...b)].every(([c, d]) => !crosses(a, b, c, d))
  }

  beside(x: number, z: number, radius: number) {
    return this.loose.some(([a, b]) => away(x, z, a, b) <= radius * radius)
  }

  clear(x: number, z: number, radius: number) {
    const edges = this.near(x, z)
    for (let i = 0; i < edges.length; i++) if (away(x, z, edges[i][0], edges[i][1]) <= radius * radius) return false
    return true
  }
}

const looked = new THREE.Vector3()

export class Player {
  readonly body = new THREE.Group()
  private person: Person
  readonly position = new THREE.Vector3()
  yaw = 0
  pitch = 0.18
  readonly keys = new Set<string>()
  stick: [right: number, ahead: number] = [0, 0]
  chased = false
  stamina = 1
  spent = false
  wind = 1
  frozen = false
  still = false
  seated = false
  pointing: ((x: number, y: number) => void) | null = null
  moving = false
  aiming = 0
  low = false
  sighting = false
  zoom = 0
  lens = 34
  squat = 0
  deep = 0
  lean = 0
  eyes = 0
  first = false
  mouse = 1
  strode: ((kind: 'step' | 'land', loud: number) => void) | null = null
  private walked = 0
  private dropping = false
  readonly feel = new Feel()
  armed = false
  guard = 0
  slash = 0
  hips = 0
  lunge = 0
  pain = 0
  shake = 0
  loose = false
  private reading = false
  private asked = -Infinity
  private readonly sliding = new Slide()
  readonly gait = new Gait()
  private cursor: number | null = null
  private going: Point = [0, 0]
  private aside = SHOULDER
  private behind = BEHIND
  private held = 0
  private hold = 0
  private sighted = 0
  private wide = 1
  private turning = false
  private lift = 0
  pace = 0
  drift: [number, number] = [0, 0]
  private ground: Ground
  private walls: Walls
  readonly limit: number

  constructor(ground: Ground, walls: Walls, size: number, canvas: HTMLCanvasElement, person: Person) {
    this.person = person
    this.body.add(person.body)
    person.gait = this.gait
    this.gait.floor = (x, z) => ground.floor(x, z)
    this.ground = ground
    this.walls = walls
    this.limit = size / 2 - 5
    this.listen(canvas)
  }

  private listen(canvas: HTMLCanvasElement) {
    addEventListener('keydown', (event) => {
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault()
      if (event.code === 'KeyC' && !event.repeat && !this.frozen && !this.still && !this.seated) this.low = !this.low
      this.keys.add(event.code)
      if (event.code === 'KeyX' && !event.repeat && !this.frozen && !this.seated) this.first = !this.first
    })
    addEventListener('keyup', (event) => this.keys.delete(event.code))
    addEventListener('blur', () => this.keys.clear())
    for (const kind of ['mousedown', 'click', 'keydown'] as const) {
      addEventListener(kind, (event) => {
        if (this.loose && !this.frozen && (event as KeyboardEvent).code !== 'Escape' && !document.querySelector('dialog[open]')) this.lock(canvas)
      })
    }
    canvas.addEventListener('click', () => {
      if (!this.frozen) this.lock(canvas)
    })
    document.addEventListener('pointerlockerror', () => this.refused())
    document.addEventListener('pointerlockchange', () => {
      this.asked = -Infinity
      if (this.reading) document.exitPointerLock()
      else if (document.pointerLockElement) this.free(false)
    })
    document.documentElement.addEventListener('mouseleave', (event) => {
      if (this.cursor !== null) this.cursor = event.clientX < innerWidth / 2 ? 0 : innerWidth
    })
    addEventListener('contextmenu', (event) => event.preventDefault())
    addEventListener('mousedown', (event) => {
      if (event.button === 2 && !this.frozen && !this.still) this.sighting = true
    })
    addEventListener('mouseup', (event) => {
      if (event.button === 2) this.sighting = false
    })
    addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || this.frozen || this.still || (document.pointerLockElement !== canvas && !event.buttons && !this.loose) || document.querySelector('dialog[open]')) return
      this.cursor = event.clientX
      this.pan(...travel(event))
    })
  }

  private pan(x: number, y: number) {
    if (this.pointing) return this.pointing(x, y)
    this.look(-x * 0.0025 * this.fine * this.mouse, y * 0.002 * this.fine * this.mouse)
  }

  slide(event: WheelEvent) {
    const way = (event as WheelEvent & { webkitDirectionInvertedFromDevice?: boolean }).webkitDirectionInvertedFromDevice ? -1 : 1
    const [x, y] = event.deltaMode ? [0, 0] : this.sliding.read(event.deltaX, event.deltaY, performance.now())
    if ((x || y) && !this.frozen && !this.still) this.pan(x * way, y * way)
    return this.sliding.turning
  }

  read(reading: boolean) {
    this.reading = reading
    if (!reading) return
    this.free(false)
    for (const code of this.keys) if (code.startsWith('Arrow')) this.keys.delete(code)
    document.exitPointerLock()
  }

  free(wanted: boolean) {
    const loose = wanted && !this.reading
    if (this.loose === loose) return
    this.loose = loose
    this.cursor = null
    document.body.toggleAttribute('data-loose', loose)
  }

  private refused() {
    this.asked = -Infinity
    this.free(true)
  }

  lock(canvas: HTMLCanvasElement) {
    const now = performance.now()
    if (this.reading || document.pointerLockElement || now - this.asked < 500) return
    this.asked = now
    Promise.resolve(canvas.requestPointerLock()).catch(() => this.refused())
  }

  private get leaping() {
    return !this.still && this.keys.has('Space')
  }

  get fine() {
    return 1 - this.zoom * (1 - this.lens / WIDE)
  }

  look(yaw: number, pitch: number) {
    this.yaw += yaw
    this.pitch = Math.min(1.2, Math.max(-0.35, this.pitch + pitch))
  }

  private axis(plus: string[], minus: string[]) {
    if (this.still) return 0
    const held = (codes: string[]) => (codes.some((code) => this.keys.has(code)) ? 1 : 0)
    return held(plus) - held(minus)
  }

  breathe(running: boolean, delta: number) {
    const { left, spent } = breathe({ left: this.stamina, spent: this.spent }, running, delta, this.wind)
    this.stamina = left
    this.spent = spent
  }

  sweep(delta: number) {
    if (this.loose && this.cursor !== null && !this.pointing && !this.still) this.yaw += nudge(this.cursor, innerWidth) * EDGE * this.fine * this.mouse * delta
  }

  update(delta: number) {
    this.yaw += this.axis(['ArrowLeft'], ['ArrowRight']) * delta * 2
    this.sweep(delta)
    const ahead = this.axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']) + (this.still ? 0 : this.stick[1])
    const right = this.axis(['KeyD'], ['KeyA']) + (this.still ? 0 : this.stick[0])
    const amount = Math.hypot(ahead, right)
    const pushing = amount > 0 && !this.sighting && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.spent
    if (pushing || this.leaping) this.low = false
    this.squat += (Math.max(Number(this.low), this.deep) - this.squat) * Math.min(1, delta * 12)
    this.zoom += (Number(this.sighting) - this.zoom) * Math.min(1, delta * 14)
    this.eyes += (Number(this.sighting || this.first) - this.eyes) * Math.min(1, delta * 14)
    this.shake *= Math.exp(-delta * 5)
    if (this.sighting || this.first) this.face()
    const locked = !pushing && (this.armed || this.aiming > 0)
    const aim = this.yaw + Math.PI
    let heading = this.body.rotation.y
    const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
    const speed = (this.low || this.sighting ? CREEP : pushing ? (this.chased ? CHASED : SPRINT) : WALK) * Math.min(1, amount || 1)
    this.breathe(pushing && this.chased, delta)
    this.moving = pushing
    this.aiming = Math.max(0, this.aiming - delta)
    if (amount) {
      const dx = (-Math.sin(this.yaw) * ahead + Math.cos(this.yaw) * right) / amount
      const dz = (-Math.cos(this.yaw) * ahead - Math.sin(this.yaw) * right) / amount
      this.going = [ease(this.going[0], dx * speed, START, delta), ease(this.going[1], dz * speed, START, delta)]
      heading = Math.atan2(dx, dz)
      if (locked) {
        const off = wrap(heading - aim)
        heading = aim + wrap(Math.abs(off) > 1.75 ? off + Math.PI : off) * 0.85
      }
      this.turning = false
    } else if (locked) {
      const off = Math.abs(wrap(aim - heading))
      if (off > 0.8) this.turning = true
      if (off < 0.08) this.turning = false
      if (this.turning) heading = aim
    }
    if (!amount) this.going = [ease(this.going[0], 0, STOP, delta), ease(this.going[1], 0, STOP, delta)]
    const rush = Math.hypot(...this.going)
    this.pace = rush
    this.drift = [...this.going]
    if (rush > 0.05) {
      const steps = Math.ceil((rush * delta) / 0.25)
      for (let i = 0; i < steps; i++) this.walls.step(this.position, (this.going[0] * delta) / steps, (this.going[1] * delta) / steps, RADIUS)
    }
    const stepping = !amount && this.turning
    this.body.rotation.y += wrap(heading - this.body.rotation.y) * Math.min(1, delta * (stepping ? 7 : 11))
    this.position.x = Math.min(this.limit, Math.max(-this.limit, this.position.x))
    this.position.z = Math.min(this.limit, Math.max(-this.limit, this.position.z))
    const floor = this.ground.floor(this.position.x, this.position.z)
    const grounded = this.position.y <= floor + (this.dropping ? 0.01 : 0.35) && this.lift <= 0
    if (grounded) {
      this.position.y = floor
      this.lift = this.leaping ? 8 : 0
    } else this.lift -= GRAVITY * delta
    this.position.y = Math.max(floor, this.position.y + this.lift * delta)
    const pace = amount ? speed : stepping ? 1 : 0
    this.stride(pace, delta, grounded)
    this.bear(delta, { amount, speed, side: (right * speed) / (amount || 1), pace, rush, locked, pushing, grounded, floor, aim })
  }

  perch(delta: number, spot: THREE.Vector3, turned: number) {
    this.yaw += turned
    this.sweep(delta)
    this.squat = 0
    this.zoom += (Number(this.sighting) - this.zoom) * Math.min(1, delta * 14)
    this.eyes = 1
    this.shake *= Math.exp(-delta * 5)
    this.face()
    this.breathe(false, delta)
    this.moving = false
    this.pace = this.lift = 0
    this.going = [0, 0]
    this.drift = [0, 0]
    this.position.copy(spot)
    const aim = this.yaw + Math.PI
    this.body.rotation.y = aim
    this.bear(delta, { amount: 0, speed: 0, side: 0, pace: 0, rush: 0, locked: true, pushing: false, grounded: true, floor: spot.y, aim })
  }

  private bear(delta: number, { amount, speed, side, pace, rush, locked, pushing, grounded, floor, aim }: { amount: number; speed: number; side: number; pace: number; rush: number; locked: boolean; pushing: boolean; grounded: boolean; floor: number; aim: number }) {
    this.feel.update(delta, { yaw: this.yaw, pitch: this.pitch, speed: amount ? speed : 0, side, grounded: this.position.y <= floor + 0.01, fall: this.lift, squat: this.squat })
    this.person.update(delta, !amount ? 'idle' : pace > 6.5 ? 'sprint' : pace > 2.8 ? 'run' : 'walk', amount ? Math.max(rush, speed * 0.25) * (grounded ? 1 : 0.35) : undefined)
    this.hold += (Number(locked && this.armed) - this.hold) * Math.min(1, delta * 14)
    this.held += (this.hold - this.held) * Math.min(1, delta * 15)
    this.sighted += (Number(this.aiming > 0) - this.sighted) * Math.min(1, delta * 14)
    this.guard += (Number(!this.armed && this.aiming > 0 && !pushing) - this.guard) * Math.min(1, delta * 11)
    this.wide += (Number(!pace) - this.wide) * Math.min(1, delta * 9)
    this.body.position.copy(this.position)
    this.follow(delta)
    const { shove, dip, lean, breathing } = this.feel
    this.gait.update(delta, {
      x: this.going[0],
      z: this.going[1],
      facing: this.body.rotation.y,
      grounded: this.position.y <= floor + 0.01,
      fall: this.lift,
      squat: this.squat,
      aim,
      locked,
      pitch: locked ? Math.min(0.9, Math.max(-0.7, this.pitch)) : 0.05,
      calm: (1 - this.zoom) * (1 - 0.5 * this.held),
      eyes: this.eyes,
      y: this.position.y,
      going: amount > 0,
    })
    this.person.stand({
      aim: this.gait.aim,
      pitch: this.gait.pitch,
      armed: this.held,
      guard: this.guard,
      slash: this.slash,
      hips: this.hips,
      lunge: this.lunge,
      sighted: this.held * this.sighted,
      squat: this.gait.squat,
      wide: this.wide,
      shove,
      dip: -dip,
      lean,
      breath: breathing.lift,
    })
    if (this.eyes < 0.4) this.person.feel(delta, { effort: this.lunge, pain: this.pain, strain: this.feel.pace > 6.5 ? 0.35 + 0.65 * (1 - this.stamina) : 0.6 * (1 - this.stamina) }, looked.set(-Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)))
  }

  private follow(delta: number) {
    if (this.first && this.eyes > 0.99) return
    const { x, z } = this.position
    const aside = ahead((turn) => {
      const [sin, cos] = [Math.sin(this.yaw + turn), Math.cos(this.yaw + turn)]
      return room((along) => this.walls.clear(x + cos * along, z - sin * along, 0.25), SHOULDER)
    }, SHOULDER)
    this.aside = ease(this.aside, aside, aside < this.aside ? 18 : 5, delta)
    const flat = Math.cos(this.pitch)
    const behind = ahead((turn) => {
      const [sin, cos] = [Math.sin(this.yaw + turn), Math.cos(this.yaw + turn)]
      const [sx, sz] = [x + cos * this.aside, z - sin * this.aside]
      return room((along) => this.walls.clear(sx + sin * flat * along, sz + cos * flat * along, 0.2), BEHIND, 0.1)
    }, BEHIND)
    this.behind = ease(this.behind, behind, behind < this.behind ? 18 : 5, delta)
  }

  private stride(pace: number, delta: number, grounded: boolean) {
    if (this.dropping && grounded) this.strode?.('land', 1)
    this.dropping = !grounded
    if (!grounded || !pace) return
    this.walked += pace * delta
    if (this.walked < 0.7 + pace * 0.14) return
    this.walked = 0
    this.strode?.('step', this.low ? 0.3 : Math.min(1.4, 0.4 + pace * 0.12))
  }

  face() {
    this.aiming = 0.8
  }

  aim(camera: THREE.PerspectiveCamera) {
    const wobble = STEADY ? 0 : this.shake * 0.02
    const pitch = this.pitch - this.feel.view + (Math.random() - 0.5) * wobble
    const flat = Math.cos(pitch)
    const head = this.position.y + 1.7 - this.squat * 0.55
    const [sx, sz] = [this.position.x + Math.cos(this.yaw) * this.aside, this.position.z - Math.sin(this.yaw) * this.aside]
    const reach = this.behind
    const x = sx + Math.sin(this.yaw) * flat * reach
    const z = sz + Math.cos(this.yaw) * flat * reach
    const y = Math.max(this.ground.at(x, z) + 0.4, head + Math.sin(pitch) * reach)
    const base = WIDE + 8 * this.eyes
    const fov = base + (this.lens - base) * this.zoom
    const near = this.eyes > 0.5 ? 0.035 : 0.1
    if (Math.abs(camera.fov - fov) > 0.05 || camera.near !== near) {
      camera.fov = fov
      camera.near = near
      camera.updateProjectionMatrix()
    }
    this.person.veil(this.eyes > 0.4 || Math.hypot(this.behind, this.aside) < TIGHT)
    const ease = this.eyes * this.eyes * (3 - 2 * this.eyes)
    const mix = (from: number, to: number) => from + (to - from) * ease
    const { stride, pace, dip } = this.feel
    const [ex, ey, ez] = [this.position.x - Math.sin(this.yaw) * (EYE + this.lean), this.position.y + 1.63 - this.squat * 0.62 - dip * 0.6 + stride.lift * Math.min(0.022, pace * 0.0035) * (1 - this.zoom * 0.8), this.position.z - Math.cos(this.yaw) * (EYE + this.lean)]
    camera.position.set(mix(x, ex), mix(y, ey), mix(z, ez))
    const { position: at } = camera
    camera.lookAt(at.x - Math.sin(this.yaw) * flat, at.y - Math.sin(pitch), at.z - Math.cos(this.yaw) * flat)
    camera.rotateZ((Math.random() - 0.5) * wobble)
  }
}
