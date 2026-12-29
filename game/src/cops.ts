import * as THREE from 'three'
import { BARRIER, CAR, WALL, type Field } from './field'
import { around, longest, opening, parted, Side } from './flank'
import type { Harm } from './harm'
import type { Person } from './person'
import type { Walls } from './player'
import { guarded, noticed } from './spotted'
import { lasting, swinging } from './swing'
import type { Act, Spot3 } from './deeds'
import { Track, type Pose } from './pose'
import type { Order } from './tactics'
import type { Link } from './train'
import { Tumble, type Fate, type Scene } from './tumble'
import type { Ground, Point } from './town'

const CLOSE = 1.5
const SWIPE = 1.8
const NEXT = 2.6
const ELBOWS = 3
const ROOM = 0.95
const TOUCHING = 0.7
const YIELD = 2.2
const RING = { from: 5, at: 1.3, front: 2, wide: 0.7, second: 2.6 }
const SPELL = { swings: 2, waits: 2, lasts: 2, most: 6, room: 0.75, near: 6 }
const [GRIP, TREAD] = [12, 14]
const [STANDS, RUNS] = [0.6, 3.4]
const CHOPS = 1.1
const HEARD = 20
const NIMBLE = 0.45
const LEAP = { pace: 7, lasts: 0.45, again: 2.5 }
const STEPPING = 0.55
const VAULT = { pace: 4.5, high: 1.05, after: 1.2 }
const LANE = 1.8
const LYING = 5
const SINK = 0.4
const [LED, LEADS, BRACED, WARY, CUT] = [9, 1.4, 1.6, 0.35, 5]
const HURRY = { pace: 6.5, from: 16, spread: 20, last: 35, most: 7.3 }
const CHECKS = { share: 0.4, near: 3 }
const TALL = 1.75
const PLATE = 650
const POST = 5
const LUNGE = 8
const FLINCH = { lasts: 0.45, pace: 0.2, again: 0.3 }
const [STUCK, STIRRED] = [10, 1.5]

export type Kind = 'patrol' | 'shield' | 'swat'

export interface Target {
  position: THREE.Vector3
  sight: number
  cover: number
  low: boolean
  noise: number
}

export interface Blow {
  harm: Harm
  from: THREE.Vector3
  board?: Point
}

export interface Seen {
  life: number
  kind: Kind
  pose: Pose
  health: number
  plate: number
  sees: boolean
  post: boolean
  notice: number
  alarm: number
  clock: number
  winding: number
  wind: number
  dazed: number
  rolls: number
  roll: { fate: Fate; fast: number; way: Point } | null
  fell: { toward: Spot3; fling: Spot3; high: number; twist: number } | null
}

const neat = (value: number) => Math.round(value * 1000) / 1000

function baton() {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.55, 8).rotateX(Math.PI / 2).translate(0, 0, 0.2), new THREE.MeshStandardMaterial({ color: '#101114', roughness: 0.5 }))
  return new THREE.Group().add(mesh)
}

function plate() {
  const body = new THREE.Group()
  const shell = new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide })
  const pane = new THREE.MeshStandardMaterial({ color: '#9fc0cf', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
  const curve = (tall: number, y: number, material: THREE.Material, wide = 0.95) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, tall, 14, 1, true, -wide / 2, wide), material)
    mesh.position.set(0, y, -0.62)
    mesh.castShadow = true
    body.add(mesh)
  }
  curve(0.72, -0.24, shell)
  curve(0.36, 0.3, pane)
  curve(0.07, 0.51, shell)
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.14, 0.03), shell)
    rim.position.set(Math.sin(0.475) * 0.62 * side, -0.03, Math.cos(0.475) * 0.62 - 0.62)
    body.add(rim)
  }
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const pen = canvas.getContext('2d')!
  pen.font = '800 54px ui-sans-serif, system-ui, sans-serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillStyle = '#eceae2'
  pen.fillText('POLICE', 128, 34)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.626, 0.626, 0.11, 10, 1, true, -0.36, 0.72), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6 }))
  label.position.set(0, -0.02, -0.62)
  body.add(label)
  return body
}

const marks = new Map<string, THREE.Texture>()

function mark(text: string, color: string) {
  if (!marks.has(text)) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const pen = canvas.getContext('2d')!
    pen.font = '900 112px ui-sans-serif, system-ui, sans-serif'
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.lineWidth = 14
    pen.strokeStyle = '#0b0d10'
    pen.strokeText(text, 64, 68)
    pen.fillStyle = color
    pen.fillText(text, 64, 68)
    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    marks.set(text, map)
  }
  return marks.get(text)!
}

export class Cop {
  readonly position = new THREE.Vector3()
  health = 0
  active = false
  sees = false
  kind: Kind = 'patrol'
  post: Point | null = null
  notice = 0
  order: Order | null = null
  tail: Link | null = null
  tight = 1
  seat = 0
  life = 0
  far: ((act: Act) => void) | null = null
  private track = new Track()
  private rolls = 0
  private rolled: Seen['roll'] = null
  readonly shield = plate()
  readonly sign = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, transparent: true }))
  private plate = 0
  private alarm = 0
  private pause = 0
  private heard: THREE.Vector3 | null = null
  private speed = 5
  private wait = 0
  private dazed = 0
  private rooted = 0
  private winding = 0
  private lane = 0
  private trail = 0
  private checked = false
  private whole = 0
  strike = { wind: 0.45, rest: 1.3 }
  private flinch = 0
  private still = 0
  private mark: Point = [0, 0]
  private clock = Infinity
  private force = 0
  private stun = 0
  private shed = 0
  private board: Point | null = null
  private swung = 0
  private waited = 0
  private yielding = 0
  private called = 0
  private relief: Cop | null = null
  private aside: Point = [0, 0]
  private going: Point = [0, 0]
  private around = new Side()
  private past = new Side()
  private tread = 0
  private walked = 0
  private quiet = 0
  voice = 1
  private nimble = false
  private leap: { x: number; z: number; left: number } | null = null
  private leapt = 0
  tumble: Tumble | null = null
  private exit: { from: Point; to: Point; left: number; long: number; high: number } | null = null
  private began = false
  private last: Point = [0, 0]
  private lying = 0
  private rock = 0
  private rocking = 0
  private struck = { toward: new THREE.Vector3(0, 0, 1), high: 1.2, twist: 0 }
  private fall = { from: 0, spin: 0, forward: false, buckle: 0, long: 0.7 }
  private move: 'idle' | 'walk' | 'run' = 'idle'
  private high = 0
  private rising = 0
  private fling = new THREE.Vector3()
  private roam: { goal: Point; left: number } | null = null
  private stick = baton()

  constructor(readonly person: Person) {
    person.body.visible = this.shield.visible = this.sign.visible = false
    this.sign.scale.setScalar(0.42)
    person.wield(this.stick)
  }

  get standing() {
    return this.active && this.health > 0
  }

  arrive(x: number, y: number, z: number, health: number, speed: number, kind: Kind = 'patrol', post: Point | null = null) {
    this.life++
    this.rolls = 0
    this.rolled = null
    this.position.set(x, y, z)
    this.health = health
    this.speed = speed * (0.88 + Math.random() * 0.3)
    this.lane = Math.random() * 2 - 1
    this.trail = HURRY.from + Math.random() * HURRY.spread
    this.checked = false
    this.whole = health
    this.active = true
    this.kind = kind
    this.post = post
    this.notice = this.alarm = this.pause = 0
    this.heard = null
    this.order = this.tail = null
    this.plate = kind === 'shield' ? PLATE : 0
    this.shield.visible = kind === 'shield'
    this.sees = false
    this.lying = this.rock = this.rocking = this.high = this.rising = 0
    this.fling.set(0, 0, 0)
    this.wait = this.rooted = 0.8
    this.winding = this.tread = this.stun = this.shed = 0
    this.clock = Infinity
    this.board = null
    this.quiet = Math.random() * 2
    this.nimble = kind === 'patrol' && Math.random() < NIMBLE
    this.leap = this.exit = this.tumble = null
    this.leapt = 0
    this.voice = 0.84 + Math.random() * 0.18
    this.swung = this.waited = this.yielding = this.called = 0
    this.going = [0, 0]
    this.last = [x, z]
    this.dazed = this.flinch = this.still = 0
    this.mark = [x, z]
    this.roam = null
    this.person.curl('R', 1.25)
    this.person.curl('L', kind === 'shield' ? 1.25 : 0.35)
    const { body } = this.person
    body.visible = true
    body.rotation.set(0, 0, 0, 'YXZ')
    body.position.copy(this.position)
  }

  get boxed() {
    return this.still > VAULT.after && !this.exit && this.dazed <= 0 && this.winding <= 0
  }

  vault(to: Point) {
    const from: Point = [this.position.x, this.position.z]
    this.step(from, to, Math.max(STEPPING, Math.hypot(to[0] - from[0], to[1] - from[1]) / VAULT.pace), VAULT.high)
  }

  step(from: Point, to: Point, long = STEPPING, high = 0) {
    this.exit = { from, to, left: long, long, high }
    this.still = 0
    this.position.set(from[0], this.position.y, from[1])
    this.person.body.rotation.y = Math.atan2(to[0] - from[0], to[1] - from[1])
    this.person.body.position.copy(this.position)
    this.wait = this.rooted = 0
  }

  told(): Seen {
    const { toward, high, twist } = this.struck
    const { fling, position, strike } = this
    return {
      life: this.life,
      kind: this.kind,
      pose: { x: neat(position.x), y: neat(position.y), z: neat(position.z), facing: neat(this.person.body.rotation.y), speed: neat(this.move === 'idle' ? 0 : this.tread) },
      health: this.health,
      plate: this.plate,
      sees: this.sees,
      post: this.post !== null,
      notice: neat(this.notice),
      alarm: neat(this.alarm),
      clock: neat(Math.min(this.clock, 99)),
      winding: neat(this.winding),
      wind: strike.wind,
      dazed: neat(this.dazed),
      rolls: this.rolls,
      roll: this.rolled,
      fell: this.health <= 0 ? { toward: toward.toArray(), fling: fling.toArray(), high, twist } : null,
    }
  }

  mirror(seen: Seen, sent: number, now: number) {
    const { x, y, z, facing } = seen.pose
    if (!this.active || seen.life !== this.life) {
      if (seen.fell) return
      this.arrive(x, y, z, seen.health, 1, seen.kind)
      this.life = seen.life
      this.rolls = seen.rolls
      this.track = new Track()
      this.person.body.rotation.y = facing
      this.clock = seen.clock
    }
    this.track.add(sent, seen.pose, now)
    if (seen.roll && seen.rolls !== this.rolls && !this.tumble) this.topples(seen.roll.fate, seen.roll.fast, seen.roll.way)
    this.rolls = seen.rolls
    if (this.health <= 0) return
    this.health = seen.health
    this.plate = seen.plate
    if (this.kind === 'shield' && seen.plate > 0) this.shed = 0
    else if (this.shield.visible) this.shed ||= 0.001
    this.sees = seen.sees
    this.post = seen.post ? [x, z] : null
    this.notice = seen.notice
    this.alarm = seen.alarm
    this.dazed = seen.dazed
    this.strike = { ...this.strike, wind: seen.wind }
    if (seen.winding > 0 && this.winding <= 0) {
      this.began = true
      this.clock = seen.clock
    }
    this.winding = seen.winding
    if (!seen.fell) return
    this.struck = { toward: new THREE.Vector3(...seen.fell.toward), high: seen.fell.high, twist: seen.fell.twist }
    this.fling.set(...seen.fell.fling)
    this.rocking = 24 + this.fling.length() * 6
    this.drop(this.fling.lengthSq() > 0)
  }

  shadow(delta: number, now: number, walls: Walls, ground: Ground) {
    if (this.tumble) return
    const { body } = this.person
    this.alarm = Math.max(0, this.alarm - delta)
    this.cast(delta, ground)
    this.stun = Math.min(1, Math.max(0, this.stun + (this.dazed > 0 ? delta / 0.16 : -delta / 0.28)))
    if (this.health <= 0) return this.dying(delta, walls, ground)
    const pose = this.track.at(now)
    if (!pose) return
    this.position.set(pose.x, pose.y, pose.z)
    body.position.copy(this.position)
    body.rotation.set(0, pose.facing, 0)
    this.tread = pose.speed
    this.move = pose.speed < STANDS ? 'idle' : pose.speed < RUNS ? 'walk' : 'run'
    this.person.update(delta, this.move, this.tread)
    this.striking(delta)
    if (this.stun > 0) this.person.shield(this.stun)
    this.carry()
    this.sway(delta)
  }

  act(act: Act) {
    if (act.act === 'daze') this.stagger(act.time)
    if (act.act === 'batter') this.batter(act.much)
    if (act.act === 'bruise') this.bruise(act.much)
    if (act.act === 'alert') this.alert()
    if (act.act === 'bowl' && !this.tumble) this.bowl(act.fate, act.fast, act.way)
    if (act.act === 'dodge') this.dodge(...act.way)
  }

  dodge(x: number, z: number) {
    if (this.far) {
      if (this.leapt <= 0) this.far({ act: 'dodge', way: [x, z] })
      this.leapt = LEAP.again
      return false
    }
    if (!this.nimble || this.leapt > 0 || this.dazed > 0 || this.exit) return false
    this.leap = { x, z, left: LEAP.lasts }
    this.leapt = LEAP.again
    this.winding = 0
    return true
  }

  bowl(fate: Fate, fast: number, way: Point) {
    this.far?.({ act: 'bowl', fate, fast, way })
    this.rolls++
    this.rolled = { fate, fast, way }
    this.topples(fate, fast, way)
  }

  private topples(fate: Fate, fast: number, way: Point) {
    this.daze(0.1)
    this.leap = this.exit = null
    this.rock = this.rocking = 0
    this.tumble = new Tumble(fate, fast, way, this.person.body.rotation.y, this.position.x, this.position.z)
  }

  bruise(damage: number) {
    if (this.far) return this.far({ act: 'bruise', much: damage })
    this.health = Math.max(1, this.health - damage)
    this.sees = true
    if (this.post) this.alert()
  }

  private roll(delta: number, fall: Tumble, ground: Ground, scene: Scene) {
    const event = fall.update(delta, this.health > 0, scene)
    this.position.set(fall.x, ground.floor(fall.x, fall.z), fall.z)
    this.last = [fall.x, fall.z]
    this.dazed = 0.1
    this.stun = this.still = 0
    this.sign.visible = false
    if (this.health <= 0 && fall.landed) this.lying += delta
    this.person.tumble(fall, ground, SINK * Math.max(0, this.lying - LYING + 1))
    if (this.lying > LYING) this.leave()
    if (event !== 'risen') return event
    this.tumble = null
    this.dazed = this.rock = this.rocking = 0
    this.fling.set(0, 0, 0)
    this.wait = this.rooted = 0.35
    this.person.body.rotation.set(0, fall.yaw, 0)
    this.person.body.position.copy(this.position)
    return event
  }

  tumbling(delta: number, ground: Ground, scene: Scene) {
    if (!this.tumble) return null
    this.cast(delta, ground)
    return this.roll(delta, this.tumble, ground, scene)
  }

  stagger(time: number) {
    this.far?.({ act: 'daze', time })
    this.daze(time)
  }

  private daze(time: number) {
    this.dazed = Math.max(this.dazed, time)
    this.plate = this.winding = this.tread = 0
    this.going = [0, 0]
    if (this.shield.visible) this.shed ||= 0.001
    this.sees = false
  }

  lost(delta: number) {
    this.still += delta
    if (this.post || this.dazed > 0 || Math.hypot(this.position.x - this.mark[0], this.position.z - this.mark[1]) > STIRRED) {
      this.still = 0
      this.mark = [this.position.x, this.position.z]
    }
    return this.still > STUCK
  }

  get fresh() {
    return this.standing && !this.post && this.health === this.whole
  }

  forget() {
    this.sees = false
    this.winding = this.notice = this.alarm = 0
    this.heard = this.roam = null
  }

  again(time: number) {
    this.wait = time
  }

  leave() {
    this.active = false
    this.tumble = null
    this.person.body.visible = this.shield.visible = this.sign.visible = false
  }

  alert() {
    if (this.post) this.far?.({ act: 'alert' })
    if (this.post) this.alarm = 1.1
    this.post = null
    this.notice = 1
  }

  get unaware() {
    return this.standing && !this.sees && this.notice < 1
  }

  behind(from: THREE.Vector3) {
    const { x, z } = this.position
    const facing = this.person.body.rotation.y
    const away = Math.hypot(from.x - x, from.z - z) || 1
    return (Math.sin(facing) * (from.x - x) + Math.cos(facing) * (from.z - z)) / away < 0.1
  }

  get plated() {
    return this.standing && this.plate > 0
  }

  braves({ x, z }: { x: number; z: number }) {
    const facing = this.person.body.rotation.y
    const [dx, dz] = [x - this.position.x, z - this.position.z]
    if (!this.plated || this.dazed > 0 || (dx * Math.sin(facing) + dz * Math.cos(facing)) / (Math.hypot(dx, dz) || 1) < 0.5) return false
    this.stagger(BRACED)
    return true
  }

  stops(ray: THREE.Vector3, high: number, damage: number) {
    const facing = this.person.body.rotation.y
    if (this.plate <= 0 || this.dazed > 0 || high < 0.4 || high > 1.74 || (ray.x * Math.sin(facing) + ray.z * Math.cos(facing)) / (Math.hypot(ray.x, ray.z) || 1) > -0.5) return false
    this.far?.({ act: 'batter', much: damage })
    this.batter(damage)
    return true
  }

  private batter(damage: number) {
    if (this.plate <= 0) return
    this.plate -= damage
    if (this.plate <= 0) this.daze(1.2)
  }

  hurt(damage: number, push?: THREE.Vector3, spot?: THREE.Vector3) {
    this.health -= damage
    if (push) {
      const { toward } = this.struck
      toward.copy(push).setY(0).normalize()
      const off = spot ? (spot.x - this.position.x) * toward.z - (spot.z - this.position.z) * toward.x : 0
      this.struck.high = spot ? spot.y - this.position.y : 1.2
      this.struck.twist = Math.max(-1, Math.min(1, -off / 0.2))
      this.rocking = Math.min(40, this.rocking + 24 + push.length() * 6)
      this.fling.copy(push)
    }
    if (this.health <= 0) this.drop(Boolean(push))
    if (this.flinch <= -FLINCH.again) {
      this.flinch = FLINCH.lasts
      this.wait = Math.max(this.wait, FLINCH.lasts)
      this.winding = 0
    }
    return this.health <= 0
  }

  private drop(pushed: boolean) {
    const { toward, high } = this.struck
    const from = this.person.body.rotation.y
    const forward = pushed && Math.sin(from) * toward.x + Math.cos(from) * toward.z > 0.35
    const goal = pushed ? Math.atan2(toward.x, toward.z) + (forward ? 0 : Math.PI) : from
    const force = this.fling.length()
    const buckle = this.fling.y > 0 || force > 2.6 ? 0 : high > 1.5 || high < 0.95 ? 1 : Math.random()
    this.fall = { from, spin: Math.atan2(Math.sin(goal - from), Math.cos(goal - from)), forward, buckle, long: 0.72 + buckle * 0.22 - Math.min(0.2, force * 0.04) }
  }

  private topple(delta: number, walls: Walls, ground: Ground) {
    const { body } = this.person
    const { position } = this
    const { from, spin, forward, buckle, long } = this.fall
    const time = Math.min(1, this.lying / long)
    const start = buckle * 0.3
    const share = Math.max(0, (time - start) / (1 - start)) ** 2
    const angle = (share * Math.PI) / 2
    const way = from + spin + (forward ? 0 : Math.PI)
    const [ax, az] = [Math.sin(way), Math.cos(way)]
    const reach = TALL * Math.sin(angle)
    const open = [0.35, 0.7, 1].every((part) => walls.clear(position.x + ax * reach * part, position.z + az * reach * part, 0.2))
    const slide = 3.2 * delta
    if (!open && walls.clear(position.x - ax * slide, position.z - az * slide, 0.3)) {
      position.x -= ax * slide
      position.z -= az * slide
      position.y = ground.floor(position.x, position.z)
    }
    const slope = Math.atan2(ground.floor(position.x + ax * TALL, position.z + az * TALL) - position.y, TALL)
    const knees = buckle * Math.min(1, time / 0.35) * (1 - share)
    const turned = Math.min(1, this.lying / 0.4)
    const since = this.lying - long
    const bounce = since > 0 && since < 0.2 ? Math.sin((since / 0.2) * Math.PI) * 0.03 : 0
    body.rotation.set((angle - Math.max(-0.35, Math.min(0.35, slope)) * share) * (forward ? 1 : -1), from + spin * turned * (2 - turned), 0)
    body.position.copy(this.position)
    body.position.y += this.high + 0.27 * share - 0.3 * share * (1 - share) - 0.27 * knees + bounce - SINK * Math.max(0, this.lying - LYING + 1)
    this.person.update(0, this.move)
    body.updateWorldMatrix(true, true)
    this.person.crumple(share, { loose: Math.min(1, this.lying / 0.16), buckle: knees, forward })
  }

  private sway(delta: number) {
    this.rocking += (-260 * this.rock - 17 * this.rocking) * delta
    this.rock = Math.min(1.25, this.rock + this.rocking * delta)
    if (Math.abs(this.rock) < 0.01) return
    this.person.body.updateWorldMatrix(true, true)
    this.person.flinch(this.struck.toward, this.rock, this.struck.high, this.struck.twist)
  }

  private swerve(goal: Point, direct: boolean, away: number, field: Field): Point {
    const { x, z } = this.position
    const long = Math.hypot(goal[0] - x, goal[1] - z) || 1
    const wide: Point = direct ? around([x, z], goal, this.lane) : [goal[0] + ((goal[1] - z) / long) * this.lane * LANE, goal[1] - ((goal[0] - x) / long) * this.lane * LANE]
    return away > 2.5 && !field.solid(...wide) && field.clear(x, z, wide[0], wide[1], WALL | CAR | BARRIER) ? wide : goal
  }

  private close(target: Target, away: number, others: Cop[], field: Field, walls: Walls, delta: number): Point | null {
    const { x, z } = target.position
    const bearing = ({ position }: Cop) => Math.atan2(position.x - x, position.z - z)
    const mine = bearing(this)
    const front = others.filter((other) => other !== this && other.standing && other.yielding <= 0 && Math.hypot(other.position.x - x, other.position.z - z) < Math.min(away, RING.front)).map(bearing)
    const spot = (at: number, far: number): Point => [x + Math.sin(at) * far, z + Math.cos(at) * far]
    const off = opening(mine, front, RING.wide, (at) => !field.solid(...spot(at, RING.at)) || walls.clear(...spot(at, RING.at), 0.4))
    const queued = away > CLOSE && this.called <= 0 && others.some((other) => other.standing && other.called > 0)
    if (off === null || queued) return away < RING.second ? null : spot(mine, RING.second - 0.3)
    return Math.abs(off) < 0.3 ? spot(mine + off, RING.at) : spot(mine + this.around.pick(Math.sign(off), delta) * Math.min(0.6, Math.abs(off)), Math.max(RING.second, away - 0.6))
  }

  private relieve(target: Target, others: Cop[], field: Field) {
    if (this.swung < SPELL.swings) return
    const waiting = others.filter((other) => other !== this && other.standing && other.yielding <= 0)
    const relief = waiting[longest(waiting.map(({ waited }) => waited), others.filter(({ standing, yielding }) => standing && yielding > 0).length, SPELL.waits)]
    if (!relief) return
    const { x, z } = this.position
    const spots = Array.from({ length: 24 }, (_, i): Point => [x + Math.sin((i * Math.PI) / 6) * (i < 12 ? 2 : 3.2), z + Math.cos((i * Math.PI) / 6) * (i < 12 ? 2 : 3.2)])
      .filter((spot) => Math.hypot(spot[0] - target.position.x, spot[1] - target.position.z) > RING.second && !field.solid(...spot) && field.clear(x, z, ...spot, WALL | CAR | BARRIER))
      .map((spot) => ({ spot, room: Math.min(3, ...waiting.map(({ position }) => Math.hypot(position.x - spot[0], position.z - spot[1]))) }))
      .sort((a, b) => b.room - a.room)
    if (!spots.length) return
    this.aside = spots[0].spot
    this.relief = relief
    relief.called = SPELL.most
    this.yielding = SPELL.most
    this.swung = 0
  }

  private retreat(facing: number, delta: number, others: Cop[]) {
    this.yielding -= delta
    const { relief, aside, position } = this
    if (this.yielding < SPELL.most - SPELL.lasts && (!relief?.standing || relief.waited < SPELL.waits)) this.yielding = 0
    const back = Math.hypot(aside[0] - position.x, aside[1] - position.z) > 0.3
    if (back) this.walk(aside, this.speed * 0.8, delta, others, 0, facing)
    else this.turn(facing, delta)
    return back
  }

  private walk(goal: Point, pace: number, delta: number, others: Cop[], elbows = 0, facing: number | null = null) {
    const { position } = this
    let [dx, dz] = [goal[0] - position.x, goal[1] - position.z]
    let step = delta
    const long = Math.hypot(dx, dz) || 1
    dx /= long
    dz /= long
    for (const other of others) {
      if (other === this || !other.standing) continue
      const [ox, oz] = [position.x - other.position.x, position.z - other.position.z]
      const gap = Math.hypot(ox, oz)
      if (gap > Math.max(elbows, ROOM * 1.4) || gap < 0.001) continue
      const push = elbows ? (1 - gap / elbows) * 0.6 : 0
      dx += (ox / gap) * push
      dz += (oz / gap) * push
      if (gap > ROOM * 1.4 || dx * ox + dz * oz > 0) continue
      const side = this.past.pick(Math.sign(dx * oz - dz * ox), step)
      step = 0
      dx += (oz / gap) * side * 0.7
      dz -= (ox / gap) * side * 0.7
    }
    const strong = Math.max(1, Math.hypot(dx, dz))
    const speed = Math.min(pace, long / delta)
    const grip = Math.min(1, delta * GRIP)
    this.going[0] += ((dx / strong) * speed - this.going[0]) * grip
    this.going[1] += ((dz / strong) * speed - this.going[1]) * grip
    this.turn(facing ?? Math.atan2(dx, dz), delta)
  }

  private advance(delta: number, walking: boolean, target: Target, others: Cop[], walls: Walls, ground: Ground): 'idle' | 'walk' | 'run' {
    const { position, going, last } = this
    if (!delta) return this.move
    if (!walking) {
      const grip = Math.min(1, delta * GRIP)
      going[0] -= going[0] * grip
      going[1] -= going[1] * grip
    }
    position.x += going[0] * delta
    position.z += going[1] * delta
    const near = others.filter((other) => other !== this && other.standing).map(({ position: at, yielding, called }) => ({ x: at.x, z: at.z, room: yielding > 0 || called > 0 || this.yielding > 0 || this.called > 0 ? SPELL.room : ROOM, share: 0.5 }))
    const [px, pz] = parted([position.x, position.z], [...near, { x: target.position.x, z: target.position.z, room: TOUCHING, share: 1.5 }], YIELD * delta)
    position.x += px
    position.z += pz
    walls.push(position, 0.4)
    position.y = ground.floor(position.x, position.z)
    const moved = Math.hypot(position.x - last[0], position.z - last[1]) / delta
    this.tread += (moved - this.tread) * Math.min(1, delta * TREAD)
    this.last = [position.x, position.z]
    return this.tread < (this.move === 'idle' ? STANDS * 1.4 : STANDS) ? 'idle' : this.tread < (this.move === 'run' ? RUNS - 0.4 : RUNS) ? 'walk' : 'run'
  }

  private turn(target: number, delta: number) {
    const { rotation } = this.person.body
    const off = Math.atan2(Math.sin(target - rotation.y), Math.cos(target - rotation.y))
    rotation.y += off * Math.min(1, delta * 9)
  }

  private faces(target: Target, away: number, field: Field, walls: Walls) {
    const [from, to]: Point[] = [[this.position.x, this.position.z], [target.position.x, target.position.z]]
    return field.clear(...from, ...to) || (away < NEXT && walls.open(from, to))
  }

  look(target: Target, field: Field, walls: Walls) {
    if (this.dazed > 0) return
    if (this.post) return this.watch(target, field)
    const [dx, dz] = [target.position.x - this.position.x, target.position.z - this.position.z]
    const away = Math.hypot(dx, dz)
    const facing = this.person.body.rotation.y
    const ahead = away < (target.low ? 1.2 : 4) || (Math.sin(facing) * dx + Math.cos(facing) * dz) / away > (this.sees ? -0.3 : 0.2)
    this.sees = away < target.sight && ahead && ((target.low && field.clear(this.position.x, this.position.z, target.position.x, target.position.z, WALL | CAR, 1.3)) || ((!target.low || away < NEXT) && this.faces(target, away, field, walls)))
  }

  private watch(target: Target, field: Field) {
    const [dx, dz] = [target.position.x - this.position.x, target.position.z - this.position.z]
    const away = Math.hypot(dx, dz)
    const range = guarded(target.sight, target.low, target.cover)
    const facing = this.person.body.rotation.y
    const ahead = (Math.sin(facing) * dx + Math.cos(facing) * dz) / (away || 1) > 0.35
    const view = away < range && ahead && field.clear(this.position.x, this.position.z, target.position.x, target.position.z, target.low ? WALL | CAR : WALL)
    this.notice = Math.min(1, Math.max(0, this.notice + (view ? noticed(away, range, target.low, target.cover) : -0.05)))
    if (!view && away < target.noise) {
      this.heard = target.position.clone()
      this.pause = 2.5
      this.notice = Math.max(this.notice, 0.3)
    } else if (view && this.notice > 0.25) {
      this.heard = target.position.clone()
      this.pause = 1.5
    }
    if (this.notice >= 1) {
      this.sees = true
      this.alert()
    }
  }

  private guard(delta: number, field: Field, others: Cop[]) {
    const { position } = this
    const [x, z] = this.post!
    this.pause -= delta
    if (this.pause > 0) {
      if (this.heard) this.turn(Math.atan2(this.heard.x - position.x, this.heard.z - position.z), delta * 0.45)
      return false
    }
    this.heard = null
    if (!this.roam) {
      for (let i = 0; i < 10 && !this.roam; i++) {
        const [turn, long] = [Math.random() * Math.PI * 2, 2 + Math.random() * POST]
        const goal: Point = [x + Math.sin(turn) * long, z + Math.cos(turn) * long]
        if (field.clear(position.x, position.z, ...goal, WALL | CAR, 0) && !field.solid(...goal)) this.roam = { goal, left: 8 }
      }
      if (!this.roam) this.pause = 2
      return false
    }
    this.roam.left -= delta
    if (this.roam.left < 0 || Math.hypot(this.roam.goal[0] - position.x, this.roam.goal[1] - position.z) < 0.5) {
      this.roam = null
      this.pause = 1.5 + Math.random() * 3
      return false
    }
    this.walk(this.roam.goal, 1.3, delta, others)
    return true
  }

  private cast(delta: number, ground: Ground) {
    if (!this.shed) return
    this.shed += delta
    const { position, rotation } = this.shield
    const drop = Math.min(1, this.shed / 0.5) ** 2
    position.y = ground.floor(position.x, position.z) + 1.13 - drop * 1.08 - SINK * Math.max(0, this.shed - LYING + 1)
    rotation.x = drop * 1.5
    if (this.shed > LYING) this.shield.visible = false
  }

  private carry() {
    const { body } = this.person
    const [fx, fz] = [Math.sin(body.rotation.y), Math.cos(body.rotation.y)]
    if (this.shield.visible && !this.shed) {
      this.shield.position.set(this.position.x + fx * 0.52 + fz * 0.1, this.position.y + 1.13, this.position.z + fz * 0.52 - fx * 0.1)
      this.shield.rotation.set(0, body.rotation.y, 0)
      body.updateWorldMatrix(true, true)
      this.person.grasp('L', this.shield.position.clone().add(new THREE.Vector3(-fx * 0.13 + fz * 0.05, -0.06, -fz * 0.13 - fx * 0.05)), new THREE.Vector3(fz, -0.8, -fx))
    }
    const shown = this.alarm > 0 ? '!' : this.post && this.notice > 0.02 ? '?' : ''
    this.sign.visible = shown !== ''
    if (!shown) return
    const map = mark(shown, shown === '!' ? '#ff5a45' : '#ffd36a')
    if (this.sign.material.map !== map) {
      this.sign.material.map = map
      this.sign.material.needsUpdate = true
    }
    this.sign.material.opacity = shown === '!' ? 1 : 0.35 + this.notice * 0.65
    this.sign.position.set(this.position.x, this.position.y + 2.2, this.position.z)
  }

  private fly(delta: number, walls: Walls, ground: Ground) {
    const { fling, position } = this
    if (fling.lengthSq() < 0.01 && this.high <= 0) return
    if (this.lying <= delta * 1.5) this.rising = fling.y
    this.rising -= 13 * delta
    this.high = Math.max(0, this.high + this.rising * delta)
    const next = [position.x + fling.x * delta, position.z + fling.z * delta] as const
    if (walls.clear(...next, 0.4)) {
      position.x = next[0]
      position.z = next[1]
    } else fling.multiplyScalar(0)
    position.y = ground.floor(position.x, position.z)
    const slow = Math.max(0, 1 - delta * (this.high > 0 ? 0.5 : 6))
    fling.x *= slow
    fling.z *= slow
  }

  private dying(delta: number, walls: Walls, ground: Ground) {
    this.lying += delta
    this.sign.visible = false
    if (this.shield.visible) this.shed ||= 0.001
    this.fly(delta, walls, ground)
    if (this.lying < LYING) {
      this.topple(delta, walls, ground)
      this.sway(delta)
    }
    if (this.lying > LYING) this.leave()
  }

  private striking(delta: number) {
    if (this.force === 1) this.clock += delta
    this.force = this.winding > 0 || this.clock > this.strike.wind - 0.02 ? 1 : Math.max(0, this.force - delta * 7)
    if (this.clock >= lasting(this.strike.wind) || this.force <= 0) return
    const pose = swinging(this.clock, this.strike.wind)
    this.person.strike({ ...pose, share: pose.share * this.force })
  }

  update(delta: number, target: Target, searching: boolean, field: Field, others: Cop[], walls: Walls, ground: Ground): Blow | null {
    if (this.tumble) return null
    const { body } = this.person
    this.alarm = Math.max(0, this.alarm - delta)
    this.cast(delta, ground)
    this.stun = Math.min(1, Math.max(0, this.stun + (this.dazed > 0 ? delta / 0.16 : -delta / 0.28)))
    if (this.health <= 0) {
      this.dying(delta, walls, ground)
      return null
    }
    if (this.exit) {
      const { from, to, long, high } = this.exit
      this.exit.left -= delta
      const share = 1 - Math.max(0, this.exit.left) / long
      const ease = share * share * (3 - 2 * share)
      this.position.set(from[0] + (to[0] - from[0]) * ease, 0, from[1] + (to[1] - from[1]) * ease)
      this.position.y = ground.floor(this.position.x, this.position.z) + Math.sin(share * Math.PI) * high
      if (this.exit.left <= 0) this.exit = null
      this.last = [this.position.x, this.position.z]
      body.position.copy(this.position)
      this.person.update(delta, 'walk', 2.4)
      this.carry()
      return null
    }
    this.leapt = Math.max(0, this.leapt - delta)
    if (this.dazed > 0) {
      this.dazed -= delta
      body.position.copy(this.position)
      this.person.update(delta, 'idle')
      this.person.shield(this.stun)
      this.sway(delta)
      return null
    }
    if (this.post) {
      this.move = this.advance(delta, this.guard(delta, field, others), target, others, walls, ground)
      body.position.copy(this.position)
      body.rotation.x = 0
      this.person.update(delta, this.move, this.tread)
      this.carry()
      this.sway(delta)
      return null
    }
    if (this.sees) this.checked = false
    const away = this.position.distanceTo(target.position)
    const facing = Math.atan2(target.position.x - this.position.x, target.position.z - this.position.z)
    let blow: Blow | null = null
    let walking = false
    this.waited = this.yielding > 0 || this.winding > 0 || away > SPELL.near ? 0 : this.waited + delta
    this.called = this.waited ? this.called - delta : 0
    this.wait -= delta
    this.rooted -= delta
    this.flinch -= delta
    if (this.leap) {
      const { x, z } = this.leap
      this.walk([this.position.x + x * 3, this.position.z + z * 3], LEAP.pace, delta, [])
      walking = true
      if ((this.leap.left -= delta) <= 0) this.leap = null
    } else if (this.winding > 0) {
      const { board } = this
      this.turn(board ? Math.atan2(board[0] - this.position.x, board[1] - this.position.z) : facing, delta)
      this.winding -= delta
      if (this.winding <= 0) {
        this.winding = 0
        if (!board) {
          this.swung++
          this.relieve(target, others, field)
        }
        this.rooted = board ? 0 : 0.5
        this.wait = board ? CHOPS - this.strike.wind : this.strike.rest
        if (board) blow = { harm: 'baton', from: this.position, board }
        else if (away < SWIPE && this.faces(target, away, field, walls)) blow = { harm: 'baton', from: this.position }
      }
    } else if (this.yielding > 0 && this.rooted <= 0) {
      walking = this.retreat(facing, delta, others)
    } else if (this.sees && away < CLOSE) {
      this.turn(facing, delta)
      if (this.wait <= 0) this.swing(null)
    } else if (this.rooted <= 0) {
      const { order } = this
      const led = order && !(this.sees && away < LED) ? order.next(this.position.x, this.position.z) : !(this.sees && away < CUT) ? (this.tail?.next(this.position.x, this.position.z, this.lane) ?? null) : null
      const direct = !led && this.sees && (away < NEXT || field.clear(this.position.x, this.position.z, target.position.x, target.position.z, WALL | CAR | BARRIER))
      let goal: Point | null = led ?? (direct ? [target.position.x, target.position.z] : field.next(this.position.x, this.position.z) ?? (away < LUNGE ? [target.position.x, target.position.z] : null))
      const left = field.distance(this.position.x, this.position.z)
      if (left < CHECKS.near) this.checked = true
      if (searching && left < 18 && (this.checked || Math.abs(this.lane) > CHECKS.share)) {
        if (!this.roam || (this.roam.left -= delta) < 0 || Math.hypot(this.roam.goal[0] - this.position.x, this.roam.goal[1] - this.position.z) < 1) this.roam = this.wander(field)
        goal = this.roam?.goal ?? null
      } else {
        this.roam = null
        if (goal) goal = direct && away < RING.from ? this.close(target, away, others, field, walls, delta) : led && !order?.turned && !order?.lead ? goal : this.swerve(goal, direct, away, field)
        if (!goal && direct) this.turn(facing, delta)
      }
      if (order?.hold && !this.sees) {
        goal = null
        this.turn(facing, delta)
      }
      if (goal) {
        const long = Math.hypot(goal[0] - this.position.x, goal[1] - this.position.z) || 1
        const board: Point = [this.position.x + ((goal[0] - this.position.x) / long) * 0.9, this.position.z + ((goal[1] - this.position.z) / long) * 0.9]
        if (field.solid(...board, BARRIER)) {
          this.turn(Math.atan2(goal[0] - this.position.x, goal[1] - this.position.z), delta)
          if (this.wait <= 0) this.swing(board)
        } else {
          const pace = (this.roam ? 1.8 : (this.tail?.gap() ?? away) > this.trail * this.tight ? Math.max(this.speed, (this.tail?.gap() ?? 0) > HURRY.last ? HURRY.most : HURRY.pace) : this.speed * (order?.lead && this.plate > 0 ? LEADS : 1)) * (order?.hold ? WARY : 1) * (this.flinch > 0 ? FLINCH.pace : 1)
          this.walk(goal, pace, delta, others, away > RING.from ? ELBOWS : 0)
          walking = true
        }
      }
    }
    this.move = this.advance(delta, walking, target, others, walls, ground)
    body.position.copy(this.position)
    this.person.update(delta * (1 - Math.min(0.7, Math.abs(this.rock) * 0.7)), this.move, this.tread)
    this.striking(delta)
    if (this.stun > 0) this.person.shield(this.stun)
    this.carry()
    this.sway(delta)
    return blow
  }

  steps(delta: number) {
    if (!this.standing || this.tread < STANDS) return 0
    this.walked += this.tread * delta
    if (this.walked < 0.7 + this.tread * 0.14) return 0
    this.walked = 0
    return Math.min(1.3, 0.4 + this.tread * 0.14)
  }

  charges(delta: number, away: number) {
    this.quiet -= delta
    return this.standing && this.sees && this.dazed <= 0 && this.quiet <= 0 && away < HEARD
  }

  hush() {
    this.quiet = 5 + Math.random() * 7
  }

  winds() {
    const began = this.began
    this.began = false
    return began
  }

  private swing(board: Point | null) {
    this.winding = this.strike.wind
    this.board = board
    this.clock = 0
    this.began = true
    this.force = 1
  }

  private wander(field: Field) {
    for (let i = 0; i < 12; i++) {
      const [turn, long] = [Math.random() * Math.PI * 2, 8 + Math.random() * 14]
      const goal: Point = [this.position.x + Math.sin(turn) * long, this.position.z + Math.cos(turn) * long]
      if (field.distance(...goal) < 60 && field.clear(this.position.x, this.position.z, goal[0], goal[1], 3)) return { goal, left: 9 }
    }
    return null
  }
}
