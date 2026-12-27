import * as THREE from 'three'
import { BARRIER, CAR, WALL, type Field } from './field'
import type { Harm } from './harm'
import { modelGun } from './guns'
import { hold } from './hold'
import type { Person } from './person'
import type { Walls } from './player'
import type { Ground, Point } from './town'

const CLOSE = 1.5
const RANGE = 30
const CROWD = 0.9
const LYING = 5
const HURRY = 6.5
const TALL = 1.75
const PLATE = 650
const WATCH = 26
const POST = 5
const STOP = 12
const READY = 0.9
const LUNGE = 8
const FLINCH = { lasts: 0.45, pace: 0.2, again: 0.3 }
const [STUCK, STIRRED] = [10, 1.5]

export type Kind = 'patrol' | 'shield' | 'swat'

export interface Target {
  position: THREE.Vector3
  sprinting: boolean
  sight: number
  low: boolean
  noise: number
}

export interface Blow {
  harm: Harm
  shot: boolean
  hit: boolean
  from: THREE.Vector3
  board?: Point
}

function issued(kind: 'glock' | 'mp5') {
  const model = modelGun(kind)
  const body = model.body.clone()
  body.visible = false
  body.position.set(0, 0, 0)
  body.quaternion.identity()
  const { min } = new THREE.Box3().setFromObject(body)
  return { model: { ...model, body }, back: -min.z }
}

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
  armed = false
  active = false
  sees = false
  kind: Kind = 'patrol'
  post: Point | null = null
  notice = 0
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
  private flinch = 0
  private still = 0
  private mark: Point = [0, 0]
  private pose = 0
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
  private heading = new THREE.Vector3()
  readonly guns = { glock: issued('glock'), mp5: issued('mp5') }
  private raised = 0
  private kick = 0
  private dropped: THREE.Vector3 | null = null
  private stick = baton()

  constructor(readonly person: Person) {
    person.body.visible = this.shield.visible = this.sign.visible = false
    this.sign.scale.setScalar(0.42)
    person.wield(this.stick)
  }

  get standing() {
    return this.active && this.health > 0
  }

  arrive(x: number, y: number, z: number, health: number, speed: number, armed: boolean, kind: Kind = 'patrol', post: Point | null = null) {
    this.position.set(x, y, z)
    this.health = health
    this.speed = speed * (0.9 + Math.random() * 0.2)
    this.armed = armed
    this.active = true
    this.kind = kind
    this.post = post
    this.notice = this.alarm = this.pause = 0
    this.heard = null
    this.plate = kind === 'shield' ? PLATE : 0
    this.shield.visible = kind === 'shield'
    this.sees = false
    this.lying = this.rock = this.rocking = this.high = this.rising = 0
    this.fling.set(0, 0, 0)
    this.wait = this.rooted = 0.8
    this.dazed = this.flinch = this.still = 0
    this.mark = [x, z]
    this.roam = null
    this.raised = this.kick = 0
    this.dropped = null
    this.guns.glock.model.body.visible = armed && kind !== 'swat'
    this.guns.mp5.model.body.visible = armed && kind === 'swat'
    this.person.curl('R', armed ? 1 : 1.25, armed ? 0.7 : 1.25)
    this.person.curl('L', kind === 'shield' ? 1.25 : armed ? 0.9 : 0.35)
    this.stick.visible = !armed
    const { body } = this.person
    body.visible = true
    body.rotation.set(0, 0, 0, 'YXZ')
    body.position.copy(this.position)
  }

  stagger(time: number) {
    this.dazed = Math.max(this.dazed, time)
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

  again(time: number) {
    this.wait = time
  }

  leave() {
    this.active = false
    this.person.body.visible = this.shield.visible = this.sign.visible = false
    for (const { model } of Object.values(this.guns)) model.body.visible = false
  }

  alert() {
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

  stops(ray: THREE.Vector3, high: number, damage: number) {
    const facing = this.person.body.rotation.y
    if (this.plate <= 0 || this.dazed > 0 || high < 0.4 || high > 1.74 || (ray.x * Math.sin(facing) + ray.z * Math.cos(facing)) / (Math.hypot(ray.x, ray.z) || 1) > -0.5) return false
    this.plate -= damage
    if (this.plate <= 0) {
      this.shield.visible = false
      this.stagger(1.2)
    }
    return true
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
    body.position.y += this.high + 0.27 * share - 0.3 * share * (1 - share) - 0.27 * knees + bounce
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

  private walk(goal: Point, pace: number, delta: number, others: Cop[], walls: Walls, ground: Ground) {
    const { position } = this
    let [dx, dz] = [goal[0] - position.x, goal[1] - position.z]
    const long = Math.hypot(dx, dz) || 1
    dx /= long
    dz /= long
    for (const other of others) {
      if (other === this || !other.standing) continue
      const [ox, oz] = [position.x - other.position.x, position.z - other.position.z]
      const gap = Math.hypot(ox, oz)
      if (gap < CROWD && gap > 0.001) {
        dx += (ox / gap) * (1 - gap / CROWD) * 1.5
        dz += (oz / gap) * (1 - gap / CROWD) * 1.5
        if (other.move !== 'idle') continue
        const side = Math.sign(dx * oz - dz * ox) || 1
        dx += (oz / gap) * side * 0.7
        dz -= (ox / gap) * side * 0.7
      }
    }
    position.x += dx * pace * delta
    position.z += dz * pace * delta
    walls.push(position, 0.4)
    position.y = ground.floor(position.x, position.z)
    this.turn(Math.atan2(dx, dz), delta)
  }

  private turn(target: number, delta: number) {
    const { rotation } = this.person.body
    const off = Math.atan2(Math.sin(target - rotation.y), Math.cos(target - rotation.y))
    rotation.y += off * Math.min(1, delta * 9)
  }

  look(target: Target, field: Field) {
    if (this.dazed > 0) return
    if (this.post) return this.watch(target, field)
    const [dx, dz] = [target.position.x - this.position.x, target.position.z - this.position.z]
    const away = Math.hypot(dx, dz)
    const facing = this.person.body.rotation.y
    const ahead = away < (target.low ? 1.2 : 4) || (Math.sin(facing) * dx + Math.cos(facing) * dz) / away > (this.sees ? -0.3 : 0.2)
    this.sees = away < target.sight && ahead && (target.low ? field.clear(this.position.x, this.position.z, target.position.x, target.position.z, WALL | CAR, 1.3) : field.clear(this.position.x, this.position.z, target.position.x, target.position.z))
  }

  private watch(target: Target, field: Field) {
    const [dx, dz] = [target.position.x - this.position.x, target.position.z - this.position.z]
    const away = Math.hypot(dx, dz)
    const range = Math.min(target.sight, WATCH * (target.low ? 0.55 : 1))
    const facing = this.person.body.rotation.y
    const ahead = (Math.sin(facing) * dx + Math.cos(facing) * dz) / (away || 1) > 0.35
    const view = away < range && ahead && field.clear(this.position.x, this.position.z, target.position.x, target.position.z, target.low ? WALL | CAR : WALL)
    this.notice = Math.min(1, Math.max(0, this.notice + (view ? (0.12 + 0.75 * (1 - away / range) ** 1.5) * (target.low ? 0.5 : 1) : -0.05)))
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

  private guard(delta: number, field: Field, others: Cop[], walls: Walls, ground: Ground) {
    const { position } = this
    const [x, z] = this.post!
    this.pause -= delta
    if (this.pause > 0) {
      if (this.heard) this.turn(Math.atan2(this.heard.x - position.x, this.heard.z - position.z), delta * 0.45)
      return 'idle' as const
    }
    this.heard = null
    if (!this.roam) {
      for (let i = 0; i < 10 && !this.roam; i++) {
        const [turn, long] = [Math.random() * Math.PI * 2, 2 + Math.random() * POST]
        const goal: Point = [x + Math.sin(turn) * long, z + Math.cos(turn) * long]
        if (field.clear(position.x, position.z, ...goal, WALL | CAR, 0) && !field.solid(...goal)) this.roam = { goal, left: 8 }
      }
      if (!this.roam) this.pause = 2
      return 'idle' as const
    }
    this.roam.left -= delta
    if (this.roam.left < 0 || Math.hypot(this.roam.goal[0] - position.x, this.roam.goal[1] - position.z) < 0.5) {
      this.roam = null
      this.pause = 1.5 + Math.random() * 3
      return 'idle' as const
    }
    this.walk(this.roam.goal, 1.3, delta, others, walls, ground)
    return 'walk' as const
  }

  private level(target: Target) {
    const { model, back } = this.guns[this.kind === 'swat' ? 'mp5' : 'glock']
    const { body } = this.person
    body.updateWorldMatrix(true, true)
    const { left, ahead } = this.person.chest()
    const aim = target.position.clone().sub(this.position).setY(target.position.y - this.position.y + (target.low ? -0.35 : 0)).normalize()
    const rest = model.long ? ahead.clone().addScaledVector(left, 0.5).setY(-0.75).normalize() : ahead.clone().setY(-0.9).normalize()
    const toward = rest.lerp(aim, this.raised).setY(rest.y + this.kick * (model.long ? 0.05 : 0.2)).normalize()
    const at = model.long
      ? this.person.shoulder('R', new THREE.Vector3()).addScaledVector(left, 0.05).addScaledVector(ahead, 0.05).addScaledVector(toward, back).setY(this.position.y + 1.36 + toward.y * back)
      : this.person.shoulder('R', new THREE.Vector3()).addScaledVector(left, 0.15).addScaledVector(ahead, 0.26 + 0.2 * this.raised).setY(this.position.y + 1.12 + 0.36 * this.raised + aim.y * 0.4 * this.raised)
    hold(this.person, model, { at: at.addScaledVector(toward, -0.045 * this.kick), toward })
  }

  get muzzle() {
    const { body, muzzle } = this.guns[this.kind === 'swat' ? 'mp5' : 'glock'].model
    return body.localToWorld(muzzle.clone())
  }

  private release(delta: number, ground: Ground) {
    const { body } = this.guns[this.kind === 'swat' ? 'mp5' : 'glock'].model
    this.dropped ??= new THREE.Vector3((Math.random() - 0.5) * 1.2, 1, (Math.random() - 0.5) * 1.2)
    const floor = ground.at(body.position.x, body.position.z) + 0.2
    if (body.position.y <= floor) return
    this.dropped.y -= delta * 12
    body.position.addScaledVector(this.dropped, delta)
    body.rotation.z += delta * 3
    if (body.position.y > floor) return
    body.position.y = floor
    body.rotation.set(0, body.rotation.y, Math.PI / 2, 'YXZ')
  }

  private carry() {
    const { body } = this.person
    const [fx, fz] = [Math.sin(body.rotation.y), Math.cos(body.rotation.y)]
    if (this.shield.visible) {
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

  update(delta: number, target: Target, searching: boolean, field: Field, others: Cop[], walls: Walls, ground: Ground): Blow | null {
    const { body } = this.person
    this.alarm = Math.max(0, this.alarm - delta)
    if (this.health <= 0) {
      this.lying += delta
      this.sign.visible = false
      if (this.armed) this.release(delta, ground)
      if (this.shield.visible) {
        const drop = Math.min(1, this.lying / 0.5) ** 2
        this.shield.position.y = this.position.y + 1.13 - drop * 1.08
        this.shield.rotation.x = drop * 1.5
      }
      this.fly(delta, walls, ground)
      if (this.lying < LYING) {
        this.topple(delta, walls, ground)
        this.sway(delta)
      }
      if (this.lying > LYING) this.leave()
      return null
    }
    if (this.dazed > 0) {
      this.dazed -= delta
      body.position.copy(this.position)
      this.person.update(delta, 'idle')
      this.person.shield()
      if (this.armed) {
        const { body: gun } = this.guns[this.kind === 'swat' ? 'mp5' : 'glock'].model
        gun.position.copy(this.person.palm('R'))
      }
      this.shield.visible = false
      this.plate = 0
      this.sway(delta)
      return null
    }
    if (this.post) {
      const move = this.guard(delta, field, others, walls, ground)
      body.position.copy(this.position)
      body.rotation.x = 0
      this.move = move
      this.person.update(delta * (move === 'walk' ? 0.76 : 1), move)
      this.carry()
      this.sway(delta)
      if (this.armed) this.level(target)
      return null
    }
    const away = this.position.distanceTo(target.position)
    let blow: Blow | null = null
    let rate = 1
    let move: 'idle' | 'walk' | 'run' = 'idle'
    this.wait -= delta
    this.rooted -= delta
    this.flinch -= delta
    this.pose = Math.max(0, this.pose - delta)
    const firing = this.armed && this.sees && away < RANGE && (away < STOP || this.wait < READY)
    if (this.sees && (away < CLOSE || firing)) {
      this.turn(Math.atan2(target.position.x - this.position.x, target.position.z - this.position.z), delta)
      if (firing) this.pose = 0.4
      if (this.wait <= 0 && (!firing || this.raised > 0.85)) {
        if (firing) this.kick = 1
        else this.rooted = 0.5
        this.wait = away < CLOSE ? 1.2 : (1.3 + Math.random() * 0.8) * (this.kind === 'swat' ? 0.6 : 1)
        this.pose = 0.4
        const chance = Math.max(0.12, 0.7 - away / 50) * (target.sprinting ? 0.5 : 1)
        blow = firing ? { harm: this.kind === 'swat' ? 'rifle' : 'pistol', shot: true, hit: Math.random() < chance, from: this.position } : { harm: 'baton', shot: false, hit: true, from: this.position }
      }
    } else if (this.rooted <= 0) {
      const direct = this.sees && field.clear(this.position.x, this.position.z, target.position.x, target.position.z, WALL | CAR | BARRIER)
      let goal: Point | null = direct ? [target.position.x, target.position.z] : field.next(this.position.x, this.position.z) ?? (away < LUNGE ? [target.position.x, target.position.z] : null)
      if (searching && field.distance(this.position.x, this.position.z) < 18) {
        if (!this.roam || (this.roam.left -= delta) < 0 || Math.hypot(this.roam.goal[0] - this.position.x, this.roam.goal[1] - this.position.z) < 1) this.roam = this.wander(field)
        goal = this.roam?.goal ?? null
      } else this.roam = null
      if (goal) {
        const long = Math.hypot(goal[0] - this.position.x, goal[1] - this.position.z) || 1
        const board: Point = [this.position.x + ((goal[0] - this.position.x) / long) * 0.9, this.position.z + ((goal[1] - this.position.z) / long) * 0.9]
        if (field.solid(...board, BARRIER)) {
          this.turn(Math.atan2(goal[0] - this.position.x, goal[1] - this.position.z), delta)
          if (this.wait <= 0) {
            this.wait = 1.1
            this.pose = 0.4
            blow = { harm: 'baton', shot: false, hit: false, from: this.position, board }
          }
        } else {
          const pace = (this.roam ? 1.8 : away > 32 ? Math.max(this.speed, HURRY) : this.speed) * (this.flinch > 0 ? FLINCH.pace : 1)
          move = pace < 3.4 ? 'walk' : 'run'
          rate = move === 'walk' ? pace / 1.7 : pace / 5
          this.walk(goal, pace, delta, others, walls, ground)
        }
      }
    }
    body.position.copy(this.position)
    this.move = move
    this.person.update(delta * rate * (1 - Math.min(0.7, Math.abs(this.rock) * 0.7)), move)
    if (this.pose > 0) {
      this.heading.copy(target.position).sub(this.position).normalize()
      this.heading.y += Math.sin((0.4 - this.pose) * 8) * 0.8
      if (!this.armed) this.person.point('R', this.heading.normalize())
    }
    this.carry()
    this.sway(delta)
    this.raised += (Number(this.pose > 0) - this.raised) * Math.min(1, delta * 9)
    this.kick *= Math.exp(-delta * 13)
    if (this.armed) this.level(target)
    return blow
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
