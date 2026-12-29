import * as THREE from 'three'
import type { Field } from './field'
import { GUNS, type Gun } from './goods'
import { modelGun } from './guns'
import { isRare, type Prize } from './rare'
import { nooks } from './hiding'
import { lazily } from './lazily'
import type { Walls } from './player'
import { NearRoads, type Ground, type Point, type Road } from './town'
import { rough } from './trip'

const SPIN = 4
const HOLD = 10
const REACH = 2.6
const [NEAR, FAR] = [30, 170]
const SENSED = 40
const NEARBY = 60
const STREET = 11
const [WIDE, DEEP] = [1.5, 0.7]
const HAND = 8
const HUNG = { size: 0.6, high: 0.2, turns: 0.9 }

function dealt() {
  const deck = GUNS.filter((gun) => !isRare(gun))
  return Array.from({ length: HAND }, () => deck.splice(Math.floor(Math.random() * deck.length), 1)[0])
}

function planks(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 256
  const pen = canvas.getContext('2d')!
  for (let i = 0; i < 4; i++) {
    pen.fillStyle = ['#4b3420', '#543b25', '#46301d', '#50371f'][i]
    pen.fillRect(0, i * 64, 768, 64)
    for (let k = 0; k < 40; k++) {
      pen.fillStyle = `rgba(20, 10, 4, ${Math.random() * 0.25})`
      pen.fillRect(Math.random() * 700, i * 64 + Math.random() * 60, 60 + Math.random() * 300, 1 + Math.random() * 2)
    }
    pen.fillStyle = '#150c05'
    pen.fillRect(0, i * 64, 768, 4)
  }
  pen.font = '900 190px Georgia, serif'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillStyle = '#e8b23f'
  for (const x of text ? [150, 384, 618] : []) pen.fillText(text, x, 134)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function crate() {
  const body = new THREE.Group()
  const front = new THREE.MeshStandardMaterial({ map: planks('?'), roughness: 0.85 })
  const plain = new THREE.MeshStandardMaterial({ map: planks(''), roughness: 0.85 })
  const strap = new THREE.MeshStandardMaterial({ color: '#6c6455', roughness: 0.45, metalness: 0.7 })
  const add = (parent: THREE.Object3D, wide: number, tall: number, deep: number, x: number, y: number, z: number, material: THREE.Material | THREE.Material[]) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(wide, tall, deep), material)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
  }
  const glow = new THREE.MeshBasicMaterial({ color: '#ffd98a' })
  add(body, WIDE, 0.5, 0.05, 0, 0.3, DEEP / 2, front)
  add(body, WIDE, 0.5, 0.05, 0, 0.3, -DEEP / 2, front)
  for (const x of [-1, 1]) add(body, 0.05, 0.5, DEEP, (x * WIDE) / 2, 0.3, 0, plain)
  add(body, WIDE, 0.05, DEEP, 0, 0.08, 0, plain)
  add(body, WIDE - 0.08, 0.02, DEEP - 0.08, 0, 0.42, 0, glow)
  const lid = new THREE.Group()
  lid.position.set(0, 0.56, -DEEP / 2)
  add(lid, WIDE + 0.06, 0.09, DEEP + 0.08, 0, 0.045, DEEP / 2, plain)
  for (const x of [-0.62, 0.62]) {
    add(lid, 0.07, 0.1, DEEP + 0.1, x, 0.047, DEEP / 2, strap)
    for (const z of [-1, 1]) add(body, 0.07, 0.52, 0.02, x, 0.3, z * (DEEP / 2 + 0.028), strap)
  }
  add(lid, 0.1, 0.12, 0.03, 0, 0, DEEP + 0.05, strap)
  body.add(lid)
  return { body, lid }
}

function halo() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pen = canvas.getContext('2d')!
  const soft = pen.createRadialGradient(64, 64, 0, 64, 64, 64)
  soft.addColorStop(0, 'rgba(140, 195, 255, 0.8)')
  soft.addColorStop(0.4, 'rgba(90, 150, 255, 0.25)')
  soft.addColorStop(1, 'rgba(60, 110, 255, 0)')
  pen.fillStyle = soft
  pen.fillRect(0, 0, 128, 128)
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), blending: THREE.AdditiveBlending, depthWrite: false }))
  sprite.scale.setScalar(3.6)
  return sprite
}

export interface BoxSight {
  at: Point | null
  turn: number
  moves: number
  beat: number
  state: MysteryBox['state']
  prize: Prize
  user: number
}

export class MysteryBox {
  user = 0
  guest = false
  private moves = 0
  private beat = 0
  at: Point = [0, 0]
  state: 'shut' | 'spin' | 'offer' = 'shut'
  prize: Prize = 'thompson'
  luck = Math.random()
  clue: Point | null = null
  found = false
  added: (copy: THREE.Object3D) => void = () => undefined
  outfit: () => THREE.Object3D = () => new THREE.Group()
  readonly body: THREE.Group
  private aura = halo()
  private time = 0
  private lid: THREE.Group
  private left = 0
  private open = 0
  private tick = 0
  private shown: Prize = 'thompson'
  readonly hand = dealt()
  private uses = 0
  private copies = lazily<Prize, THREE.Object3D>([...GUNS, 'uniform'], (prize) => {
    const copy = prize === 'uniform' ? this.outfit() : modelGun(prize).body.clone()
    copy.scale.setScalar(prize === 'uniform' ? HUNG.size : 1.25)
    this.body.add(copy)
    this.added(copy)
    return copy
  })
  private light = new THREE.PointLight('#ffd58a', 0, 7)
  private free: (() => void)[] = []
  private streets: NearRoads

  constructor(scene: THREE.Scene, private ground: Ground, private walls: Walls, private field: Field, private roads: Road[], private trees: Point[], from: Point, private ready: (gun: Gun) => boolean = () => true) {
    const { body, lid } = crate()
    this.body = body
    this.lid = lid
    this.light.position.set(0, 1.1, 0.3)
    this.aura.position.set(0, 0.9, 0)
    body.add(this.light, this.aura)
    this.streets = new NearRoads(roads, 60)
    scene.add(body)
    this.move(from)
  }

  private hidden(from: Point) {
    const reached = this.field.reachable(...from)
    const blocked = (x: number, z: number) => this.field.solid(x, z)
    const open = (at: Point) => reached(at) && this.walls.clear(...at, 1) && !this.trees.some(([x, z]) => Math.hypot(x - at[0], z - at[1]) < 2.2)
    const exposed = (at: Point) => {
      const { x, z, distance } = this.streets.nearest(...at)
      return distance < STREET || this.field.clear(at[0], at[1], x, z)
    }
    return nooks(from, blocked, open, exposed)
  }

  renew(gun: Gun) {
    if (!this.copies.has(gun)) return
    const copy = this.copies.made[gun]
    copy.clear()
    copy.add(...modelGun(gun).body.clone().children)
  }

  drop(gun: Gun) {
    if (!this.copies.has(gun)) return
    this.copies.made[gun].removeFromParent()
    this.copies.drop(gun)
  }

  tip() {
    this.clue ??= rough(this.at, Infinity)
  }

  close(x: number, z: number) {
    return this.body.visible && (this.state !== 'shut' || Math.hypot(this.at[0] - x, this.at[1] - z) < NEARBY)
  }

  sense(x: number, z: number) {
    if (!this.body.visible) return 0
    const near = Math.max(0, 1 - Math.hypot(this.at[0] - x, this.at[1] - z) / SENSED)
    if (near > 0.35) this.found = true
    return near
  }

  private spots(from: Point) {
    const spots: { at: Point; turn: number }[] = []
    for (const { points, width } of this.roads) {
      points.slice(1).forEach((b, i) => {
        const a = points[i]
        const long = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (long < 1) return
        const [dx, dz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
        for (let along = 4; along < long; along += 9) {
          for (const side of [-1, 1]) {
            const off = (width / 2 + 1.5) * side
            const at: Point = [a[0] + dx * along - dz * off, a[1] + dz * along + dx * off]
            const away = Math.hypot(at[0] - from[0], at[1] - from[1])
            if (away < NEAR || away > FAR) continue
            const tight = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, z]) => this.field.solid(at[0] + x, at[1] + z))
            if (this.trees.some(([x, z]) => Math.hypot(x - at[0], z - at[1]) < 2.2)) continue
            if (!tight && this.walls.clear(...at, 1.1) && this.field.clear(at[0], at[1], a[0] + dx * along, a[1] + dz * along)) spots.push({ at, turn: Math.atan2(dz * side, -dx * side) })
          }
        }
      })
    }
    return spots
  }

  private move(from: Point) {
    const hidden = this.hidden(from)
    const spots = hidden.length ? hidden : this.spots(from)
    this.clue = null
    this.found = false
    this.moves++
    if (!spots.length) {
      this.body.visible = false
      this.at = [Infinity, Infinity]
      return
    }
    const { at, turn } = spots[Math.floor(Math.random() * spots.length)]
    this.settle(at, turn)
  }

  private settle(at: Point, turn: number) {
    this.clue = null
    this.found = false
    this.body.visible = true
    this.at = at
    this.uses = 0
    this.body.position.set(at[0], this.ground.floor(...at), at[1])
    this.body.rotation.y = turn
    for (const release of this.free) release()
    const corner = (x: number, z: number): Point => [at[0] + Math.cos(turn) * x + Math.sin(turn) * z, at[1] - Math.sin(turn) * x + Math.cos(turn) * z]
    const [w, d] = [WIDE / 2, DEEP / 2]
    const corners = [corner(-w, -d), corner(w, -d), corner(w, d), corner(-w, d)]
    this.free = corners.map((spot, i) => this.walls.add(spot, corners[(i + 1) % 4]))
  }

  told(): BoxSight {
    return { at: this.body.visible ? this.at : null, turn: this.body.rotation.y, moves: this.moves, beat: this.beat, state: this.state, prize: this.prize, user: this.user }
  }

  mirror({ at, turn, moves, beat, state, prize, user }: BoxSight) {
    if (moves !== this.moves) {
      this.moves = moves
      if (at) this.settle(at, turn)
      else this.leave()
    }
    if (beat <= this.beat) return
    if (state === 'spin') this.spin(prize, user)
    if (state === 'offer') {
      Object.assign(this, { prize, shown: prize, user })
      if (this.state !== 'offer') this.left = HOLD
      this.state = 'offer'
    }
    if (state === 'shut') this.state = 'shut'
    this.beat = beat
  }

  leave() {
    for (const release of this.free) release()
    this.free = []
    this.body.visible = false
    this.at = [Infinity, Infinity]
    this.clue = null
    this.found = false
  }

  near(x: number, z: number) {
    return this.body.visible && Math.hypot(this.at[0] - x, this.at[1] - z) < REACH
  }

  spin(prize: Prize, user = 0) {
    this.user = user
    this.beat = Math.floor(this.beat / 3) * 3 + 4
    this.copies.made.uniform.visible = false
    this.prize = prize
    this.luck = Math.random()
    this.state = 'spin'
    this.left = SPIN
    this.tick = 0
    this.uses++
  }

  private shut() {
    this.state = 'shut'
    this.beat = Math.floor(this.beat / 3) * 3 + 3
  }

  take() {
    this.shut()
    return this.prize
  }

  update(delta: number, from: Point): 'tick' | 'offer' | null {
    this.open += (Number(this.state !== 'shut') - this.open) * Math.min(1, delta * 7)
    this.lid.rotation.x = -this.open * 1.75
    this.time += delta
    const near = this.sense(...from)
    const pulse = 0.75 + Math.sin(this.time * 2.6) * 0.25
    this.light.intensity = Math.max(this.open * 9, near > 0 ? 2.5 * pulse : 0)
    this.aura.visible = near > 0 && (this.state === 'shut' || this.shown !== 'uniform')
    this.aura.material.opacity = Math.min(1, near * 2.5) * pulse * 0.5
    let event: 'tick' | 'offer' | null = null
    this.left -= delta
    if (this.state === 'spin') {
      this.tick -= delta
      if (this.left <= 0) {
        this.state = 'offer'
        this.beat = Math.floor(this.beat / 3) * 3 + 2
        this.left = HOLD
        this.shown = this.prize
        event = 'offer'
      } else if (this.tick <= 0) {
        this.tick = 0.07 + (1 - this.left / SPIN) ** 3 * 0.45
        const ready = GUNS.filter((gun) => this.ready(gun))
        const from = [...(ready.length ? ready : this.hand), 'uniform' as const].filter((one) => one !== this.shown)
        this.shown = from[Math.floor(Math.random() * from.length)]
        event = 'tick'
      }
    } else if (this.state === 'offer' && this.left <= 0) this.shut()
    if (!this.guest && this.state === 'shut' && this.open < 0.03 && this.uses >= 3 && Math.random() < 0.4) this.move(from)
    else if (this.state === 'shut' && this.open < 0.03) this.uses = Math.min(this.uses, 2)
    const rise = this.state === 'spin' ? 1 - (this.left / SPIN) ** 2 : this.state === 'offer' ? Math.min(1, this.left / HOLD + 0.25) : 0
    for (const gun of Object.values(this.copies.made)) gun.visible = false
    if (this.state !== 'shut') {
      const copy = this.copies.made[this.shown]
      const hung = this.shown === 'uniform'
      copy.visible = true
      copy.position.set(hung ? 0 : -0.22, 0.45 + rise * (hung ? HUNG.high : 0.55), 0)
      copy.rotation.set(0, hung ? Math.sin(this.time * HUNG.turns) * 0.4 : Math.PI / 2, 0)
    }
    return event
  }
}
