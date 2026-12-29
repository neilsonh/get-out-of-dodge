import * as THREE from 'three'
import type { Field } from './field'
import type { Walls } from './player'
import type { Ground, Point } from './town'

const HALF = 2.1
const BOARDS = 5
const TOUCH = 2.4
const SPLINTER = 0.8

export type Fence = [id: number, x: number, z: number, yaw: number, up: number]

interface Barrier {
  id: number
  from: [x: number, z: number, yaw: number]
  a: Point
  b: Point
  middle: Point
  boards: THREE.Mesh[]
  up: number
  since: number
  body: THREE.Group
  free: () => void
}

export class Barriers {
  readonly all: Barrier[] = []
  private count = 0
  private wood = new THREE.MeshStandardMaterial({ color: '#a98552', roughness: 0.85 })
  private frame = new THREE.MeshStandardMaterial({ color: '#6f5434', roughness: 0.9 })

  constructor(private scene: THREE.Scene, private field: Field, private walls: Walls, private ground: Ground) {}

  told(): Fence[] {
    return this.all.map(({ id, from, up }) => [id, ...from, up])
  }

  mirror(seen: Fence[], broke: (at: Point) => void) {
    const here = new Map(seen.map((one) => [one[0], one]))
    for (const barrier of [...this.all]) if (!here.has(barrier.id)) (broke(barrier.middle), this.fell(barrier))
    for (const [id, x, z, yaw, up] of seen) {
      const barrier = this.all.find((one) => one.id === id) ?? this.build(x, z, yaw, id)
      if (up < barrier.up) broke(barrier.middle)
      barrier.up = up
      barrier.boards.forEach((board, i) => (board.visible = i < up))
    }
  }

  fits(x: number, z: number, yaw: number) {
    const middle: Point = [x - Math.sin(yaw) * 1.5, z - Math.cos(yaw) * 1.5]
    return !this.field.solid(...middle) && !this.all.some((other) => Math.hypot(other.middle[0] - middle[0], other.middle[1] - middle[1]) < 1.5)
  }

  place(x: number, z: number, yaw: number) {
    if (!this.fits(x, z, yaw)) return false
    this.build(x, z, yaw, ++this.count)
    return true
  }

  private build(x: number, z: number, yaw: number, id: number) {
    const middle: Point = [x - Math.sin(yaw) * 1.5, z - Math.cos(yaw) * 1.5]
    const side: Point = [Math.cos(yaw), -Math.sin(yaw)]
    const [a, b] = [-HALF, HALF].map((far): Point => [middle[0] + side[0] * far, middle[1] + side[1] * far])
    const body = new THREE.Group()
    const [ya, yb] = [this.ground.at(...a), this.ground.at(...b)]
    body.position.set(middle[0], (ya + yb) / 2 + 0.05, middle[1])
    body.rotation.order = 'YXZ'
    body.rotation.y = yaw
    body.rotation.z = Math.atan2(yb - ya, HALF * 2)
    for (const at of [-1.6, 0, 1.6]) {
      for (const lean of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.5, 0.07).rotateX(lean * 0.24).translate(at, 0.7, lean * 0.2), this.frame)
        body.add(post)
      }
    }
    const boards = Array.from({ length: BOARDS }, (_, i) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.17, 0.045), this.wood)
      board.position.set((i % 2 ? 0.06 : -0.05), 0.24 + i * 0.27, 0.3 - i * 0.05)
      board.rotation.z = [0.02, -0.035, 0.05, -0.02, 0.03][i]
      return board
    })
    body.add(...boards)
    body.traverse((node) => {
      node.castShadow = node.receiveShadow = true
    })
    this.scene.add(body)
    this.field.bar(a, b, true)
    const barrier: Barrier = { id, from: [x, z, yaw], a, b, middle, boards, up: BOARDS, since: 9, body, free: this.walls.add(a, b) }
    this.all.push(barrier)
    return barrier
  }

  near(x: number, z: number) {
    return this.all.find(({ middle, up }) => up < BOARDS && Math.hypot(middle[0] - x, middle[1] - z) < TOUCH) ?? null
  }

  mend(barrier: Barrier) {
    barrier.boards[barrier.up++].visible = true
  }

  update(delta: number) {
    for (const barrier of this.all) barrier.since += delta
  }

  strike([x, z]: Point) {
    const hit = this.all.map((barrier) => ({ barrier, away: Math.hypot(barrier.middle[0] - x, barrier.middle[1] - z) })).sort((a, b) => a.away - b.away)[0]
    if (!hit || hit.away > HALF + 1.5 || hit.barrier.since < SPLINTER) return
    const { barrier } = hit
    barrier.since = 0
    barrier.boards[--barrier.up].visible = false
    if (barrier.up <= 0) this.fell(barrier)
  }

  private fell(barrier: Barrier) {
    barrier.free()
    this.scene.remove(barrier.body)
    barrier.body.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose()
    })
    this.all.splice(this.all.indexOf(barrier), 1)
    this.field.bar(barrier.a, barrier.b, false)
    for (const other of this.all) this.field.bar(other.a, other.b, true)
  }
}
