import * as THREE from 'three'
import { getawayCar } from './cars'
import type { Field } from './field'
import type { Shop } from './doors'
import type { Player, Walls } from './player'
import type { Ground, Point, Road } from './town'
import { exits, hide, Roads, WARM, type Hidden } from './trip'

const TOUCH = 3.4
const PICK = 1.9
const LONG = 2.35
const WIDE = 0.95
const [NEAR, FAR] = [35, 125]
const [FAST, BACK] = [23, 7]

export type Stage = 'none' | 'parts' | 'warming' | 'ready' | 'driving' | 'gone'

function beam(color: string, tall: number, wide: number) {
  return new THREE.Mesh(new THREE.CylinderGeometry(wide, wide, tall, 12, 1, true).translate(0, tall / 2, 0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }))
}

function item({ part }: Hidden) {
  const body = new THREE.Group()
  const add = (geometry: THREE.BufferGeometry, color: string, metal = 0.2) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: metal }))
    mesh.castShadow = true
    body.add(mesh)
  }
  if (part === 'gas') {
    add(new THREE.BoxGeometry(0.34, 0.42, 0.17).translate(0, 0.21, 0), '#a3231b')
    add(new THREE.BoxGeometry(0.2, 0.035, 0.05).translate(0, 0.49, 0), '#8a1c16')
    for (const x of [-0.09, 0.09]) add(new THREE.BoxGeometry(0.03, 0.08, 0.04).translate(x, 0.45, 0), '#8a1c16')
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10).rotateZ(-0.7).translate(0.19, 0.47, 0), '#d8b13a')
  }
  if (part === 'battery') {
    add(new THREE.BoxGeometry(0.4, 0.26, 0.24).translate(0, 0.13, 0), '#17191c')
    add(new THREE.BoxGeometry(0.41, 0.05, 0.25).translate(0, 0.27, 0), '#2d3238')
    for (const [x, color] of [[-0.12, '#b3231b'], [0.12, '#3d4248']] as const) add(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 10).translate(x, 0.32, 0.05), color, 0.7)
  }
  if (part === 'keys') {
    add(new THREE.TorusGeometry(0.09, 0.012, 8, 24).translate(0, 0.62, 0), '#c9ccd1', 0.9)
    for (const turn of [-0.35, 0.3]) add(new THREE.BoxGeometry(0.035, 0.24, 0.012).translate(0, -0.12, 0).rotateZ(turn).translate(0, 0.53, 0), '#d8b13a', 0.8)
  }
  body.add(beam('#ffd36a', 16, 0.07))
  return body
}

export class Getaway {
  stage: Stage = 'none'
  parts: (Hidden & { got: boolean; body: THREE.Group })[] = []
  readonly at = new THREE.Vector3()
  turn = 0
  speed = 0
  left = 0
  readonly ways: Point[]
  private roads: Roads
  private body = getawayCar()
  private light = beam('#7fd08a', 22, 0.22)
  private gates = new THREE.Group()
  private free: (() => void)[] = []
  private roll = 0

  constructor(private scene: THREE.Scene, private ground: Ground, private walls: Walls, private field: Field, private streets: Road[], private size: number) {
    const ends = exits(streets, size)
    this.roads = new Roads(size, (x, z) => field.solid(x, z), ends)
    this.ways = ends.filter((at) => this.roads.leads(at))
    for (const at of this.ways) {
      const gate = beam('#7fd08a', 40, 2.4)
      gate.position.set(at[0], ground.at(...at), at[1])
      this.gates.add(gate)
    }
    this.gates.visible = this.body.visible = this.light.visible = false
    scene.add(this.body, this.light, this.gates)
  }

  get missing() {
    return this.parts.filter(({ got }) => !got)
  }

  private spots(from: Point) {
    const spots: { at: Point; turn: number }[] = []
    for (const { points, width } of this.streets) {
      points.slice(1).forEach((b, i) => {
        const a = points[i]
        const long = Math.hypot(b[0] - a[0], b[1] - a[1])
        const [dx, dz] = [(b[0] - a[0]) / (long || 1), (b[1] - a[1]) / (long || 1)]
        for (let along = 4; along < long - 4; along += 6) {
          const off = Math.min(2, width / 4)
          const at: Point = [a[0] + dx * along - dz * off, a[1] + dz * along + dx * off]
          const away = Math.hypot(at[0] - from[0], at[1] - from[1])
          if (away < NEAR || away > FAR || this.field.distance(...at) === Infinity) continue
          if ([-2.6, -1.3, 0, 1.3, 2.6].every((t) => this.roads.leads([at[0] + dx * t, at[1] + dz * t]))) spots.push({ at, turn: Math.atan2(dx, dz) })
        }
      })
    }
    return spots
  }

  appear(shops: Shop[], from: Point) {
    this.field.toward(...from)
    const reached = (at: Point) => this.field.distance(...at) < Infinity
    const spots = this.spots(from)
    const parts = hide(shops, from, reached)
    if (!spots.length || !parts.length) return false
    const { at, turn } = spots[Math.floor(Math.random() * spots.length)]
    this.at.set(at[0], 0, at[1])
    this.turn = turn
    this.settle(1)
    const corner = (s: number, t: number): Point => [this.at.x + Math.sin(turn) * s * LONG + Math.cos(turn) * t * WIDE, this.at.z + Math.cos(turn) * s * LONG - Math.sin(turn) * t * WIDE]
    const corners = [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)]
    this.free = corners.map((spot, i) => this.walls.add(spot, corners[(i + 1) % 4]))
    this.parts = parts.map((part) => {
      const body = item(part)
      body.position.set(part.at[0], this.ground.at(...part.at) + 0.16, part.at[1])
      this.scene.add(body)
      return { ...part, got: false, body }
    })
    this.stage = 'parts'
    this.body.visible = this.light.visible = true
    return true
  }

  private settle(share: number) {
    const [fx, fz] = [Math.sin(this.turn), Math.cos(this.turn)]
    const [ahead, behind] = [1.4, -1.4].map((t) => this.ground.at(this.at.x + fx * t, this.at.z + fz * t))
    this.at.y += ((ahead + behind) / 2 + 0.11 - this.at.y) * share
    this.body.position.copy(this.at)
    this.body.rotation.set(-Math.atan2(ahead - behind, 2.8) + (this.stage === 'warming' ? Math.random() * 0.004 : 0), this.turn, this.roll, 'YXZ')
    this.light.position.copy(this.at)
  }

  beside(x: number, z: number) {
    return this.stage !== 'none' && this.stage !== 'driving' && Math.hypot(this.at.x - x, this.at.z - z) < TOUCH
  }

  collect(delta: number, x: number, z: number) {
    const taken = this.missing.filter(({ at }) => Math.hypot(at[0] - x, at[1] - z) < PICK)
    for (const part of this.missing) part.body.children.forEach((node, i, all) => i < all.length - 1 && (node.rotation.y += delta * 1.5))
    for (const part of taken) {
      part.got = true
      this.scene.remove(part.body)
    }
    return taken.map(({ part }) => part)
  }

  start() {
    this.stage = 'warming'
    this.left = WARM
  }

  update(delta: number) {
    if (this.stage !== 'warming') return false
    this.settle(1)
    this.left = Math.max(0, this.left - delta)
    if (this.left > 0) return false
    this.stage = 'ready'
    this.settle(1)
    return true
  }

  enter() {
    this.stage = 'driving'
    this.speed = 0
    for (const release of this.free) release()
    this.free = []
    this.light.visible = false
    this.gates.visible = true
  }

  drive(delta: number, keys: Set<string>, [push, bend]: [number, number] = [0, 0]) {
    const axis = (plus: string[], minus: string[]) => Number(plus.some((key) => keys.has(key))) - Number(minus.some((key) => keys.has(key)))
    const throttle = Math.min(1, Math.max(-1, axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']) + push))
    const steer = Math.min(1, Math.max(-1, axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + bend))
    const braking = throttle * this.speed < 0 || keys.has('Space')
    this.speed += (keys.has('Space') ? -Math.sign(this.speed) * Math.min(Math.abs(this.speed), 26 * delta) : throttle * (braking ? 24 : 9.5 * (1 - Math.max(0, this.speed) / (FAST * 1.35))) * delta)
    this.speed *= Math.exp(-delta * (throttle ? 0.05 : 0.7))
    this.speed = Math.min(FAST, Math.max(-BACK, this.speed))
    const grip = Math.min(1, Math.abs(this.speed) / 6) * Math.sign(this.speed) * (1 - (0.45 * Math.abs(this.speed)) / FAST)
    this.turn += steer * grip * 1.9 * delta
    this.roll += (steer * grip * Math.abs(this.speed) * 0.0028 - this.roll) * Math.min(1, delta * 6)
    const steps = Math.max(1, Math.ceil((Math.abs(this.speed) * delta) / 0.2))
    let struck = 0
    for (let i = 0; i < steps; i++) {
      const [fx, fz] = [Math.sin(this.turn), Math.cos(this.turn)]
      this.at.x += (fx * this.speed * delta) / steps
      this.at.z += (fz * this.speed * delta) / steps
      for (const along of [1.45, -1.45, 0]) {
        const spot = new THREE.Vector3(this.at.x + fx * along, 0, this.at.z + fz * along)
        const [x, z] = [spot.x, spot.z]
        this.walls.push(spot, WIDE)
        const [px, pz] = [spot.x - x, spot.z - z]
        const shove = Math.hypot(px, pz)
        if (shove < 0.0001) continue
        this.at.x += px
        this.at.z += pz
        this.turn += ((px * fz - pz * fx) * Math.sign(along) * 0.35) / 1.45
        struck = Math.max(struck, Math.max(0, (-(px * fx + pz * fz) * Math.sign(this.speed)) / shove))
      }
    }
    const crash = struck > 0.35 ? Math.abs(this.speed) * struck : 0
    if (struck > 0) this.speed *= Math.max(0, 1 - struck * Math.min(1, delta * 22))
    this.settle(Math.min(1, delta * 14))
    if (Math.max(Math.abs(this.at.x), Math.abs(this.at.z)) > this.size / 2 - 9) this.stage = 'gone'
    return crash
  }

  runs(x: number, z: number) {
    const [dx, dz] = [x - this.at.x, z - this.at.z]
    const [fx, fz] = [Math.sin(this.turn), Math.cos(this.turn)]
    return Math.abs(dx * fx + dz * fz) < LONG + 0.4 && Math.abs(dx * fz - dz * fx) < WIDE + 0.35
  }

  chase(camera: THREE.PerspectiveCamera, player: Player, delta: number) {
    const behind = this.turn + Math.PI
    const off = Math.atan2(Math.sin(behind - player.yaw), Math.cos(behind - player.yaw))
    player.yaw += off * Math.min(1, delta * 2.6 * Math.min(1, Math.abs(this.speed) / 5))
    const [bx, bz] = [Math.sin(player.yaw), Math.cos(player.yaw)]
    let reach = 1.2
    while (reach < 6.4 && this.walls.clear(this.at.x + bx * (reach + 0.4), this.at.z + bz * (reach + 0.4), 0.3)) reach += 0.4
    const [x, z] = [this.at.x + bx * reach, this.at.z + bz * reach]
    camera.position.set(x, Math.max(this.ground.at(x, z) + 0.8, this.at.y + 2.5 + Math.max(0, 3 - reach) * 0.4), z)
    camera.fov = 62 + (Math.abs(this.speed) / FAST) * 12
    camera.near = 0.1
    camera.updateProjectionMatrix()
    camera.lookAt(this.at.x - bx * 4, this.at.y + 1.1, this.at.z - bz * 4)
  }
}
