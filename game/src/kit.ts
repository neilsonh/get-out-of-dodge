import * as THREE from 'three'
import { lowest } from './guess'
import { roll } from './houses'
import { Chunks, type Batch, type Vec } from './mesh'
import type { Surface } from './materials'
import type { Bay, Building, Front, Paint, Shape } from './town'

export const SHOP = 3.05
const REVEAL = 0.18
const GLASS = new THREE.Color('#2b3a44')
const WHITE = new THREE.Color('#ffffff')
const STORY = 3.1

export type Layers = Record<Surface | 'glass' | 'pane', Chunks>

export function skinOf(finish: string, color: THREE.Color): Surface {
  if (finish !== 'brick') return finish as Surface
  const { s, l } = color.getHSL({ h: 0, s: 0, l: 0 })
  return s < 0.16 || l > 0.62 ? 'painted' : 'brick'
}

function shade(color: THREE.Color, amount: number) {
  return color.clone().multiplyScalar(amount)
}

function curtain(x: number, y: number, z: number) {
  return 1.01 + Math.floor(roll(Math.round(x * 10) * 7919 + Math.round(z * 10), Math.round(y * 10)) * 64)
}

export class Frame {
  readonly length: number
  readonly angle: number
  private along: [number, number]
  private out: [number, number]
  private a: [number, number]
  private floor: number
  private paint: Paint | null
  private sheet: [number, number]

  constructor(building: Building, edge: number, floor: number, paint: Paint | null = null, sheet: [number, number] = [1, 1]) {
    this.paint = paint
    this.sheet = sheet
    this.a = building.points[edge]
    const b = building.points[(edge + 1) % building.points.length]
    this.length = Math.hypot(b[0] - this.a[0], b[1] - this.a[1])
    this.along = [(b[0] - this.a[0]) / this.length, (b[1] - this.a[1]) / this.length]
    this.out = [-this.along[1], this.along[0]]
    this.angle = Math.atan2(this.out[0], this.out[1])
    this.floor = floor
  }

  at(u: number, v: number, d: number): Vec {
    return [
      this.a[0] + this.along[0] * u + this.out[0] * d,
      this.floor + v,
      this.a[1] + this.along[1] * u + this.out[1] * d,
    ]
  }

  get painted() {
    return this.paint !== null
  }

  tile(u: number, v: number) {
    if (!this.paint) return [0, 0]
    const [x, y, wide, tall] = this.paint.at
    const across = Math.min(1, Math.max(0, u / this.length))
    const up = Math.min(1, Math.max(0, (this.floor + v - this.paint.bottom) / this.paint.tall))
    return [(x + 0.5 + across * (wide - 1)) / this.sheet[0], (y + 0.5 + (1 - up) * (tall - 1)) / this.sheet[1]]
  }

  wall(batch: Batch, u0: number, u1: number, v0: number, v1: number, d: number, color: THREE.Color) {
    if (u1 - u0 < 0.01 || v1 - v0 < 0.01) return
    const tiles = [...this.tile(u0, v0), ...this.tile(u1, v0), ...this.tile(u1, v1), ...this.tile(u0, v1)]
    batch.quad(this.at(u0, v0, d), this.at(u1, v0, d), this.at(u1, v1, d), this.at(u0, v1, d), this.way(0, 0, 1), this.paint ? WHITE : color, 0, 0, 0, tiles)
  }

  way(u: number, v: number, d: number): Vec {
    return [this.along[0] * u + this.out[0] * d, v, this.along[1] * u + this.out[1] * d]
  }

  face(batch: Batch, u0: number, u1: number, v0: number, v1: number, d: number, color: THREE.Color, paints?: number[]) {
    if (u1 - u0 < 0.01 || v1 - v0 < 0.01) return
    batch.quad(this.at(u0, v0, d), this.at(u1, v0, d), this.at(u1, v1, d), this.at(u0, v1, d), this.way(0, 0, 1), color, u1 - u0, v0, v1, paints)
  }

  pane(batch: Batch, u0: number, u1: number, v0: number, v1: number, d: number, color: THREE.Color, share: number) {
    const [x, y, z] = this.at(u0, v0, 0)
    const lit = Math.abs(Math.sin(x * 12.9898 + y * 37.719 + z * 78.233) * 43758.5453) % 1 < share ? 1 : 0
    this.face(batch, u0, u1, v0, v1, d, color, Array(8).fill(lit))
  }

  upstairs(batch: Batch, u0: number, u1: number, v0: number, v1: number, d: number, color: THREE.Color) {
    const [x, y, z] = this.at(u0, v0, 0)
    const kind = curtain(x, y, z)
    this.face(batch, u0, u1, v0, v1, d, color, [kind, 0, kind + 0.98, 0, kind + 0.98, 1, kind, 1])
  }

  box(batch: Batch, u0: number, u1: number, v0: number, v1: number, d0: number, d1: number, color: THREE.Color) {
    const depth = d1 - d0
    this.face(batch, u0, u1, v0, v1, d1, color)
    for (const [u, side] of [[u0, -1], [u1, 1]]) {
      batch.quad(this.at(u, v0, d0), this.at(u, v0, d1), this.at(u, v1, d1), this.at(u, v1, d0), this.way(side, 0, 0), color, depth, v0, v1)
    }
    for (const [v, side] of [[v0, -1], [v1, 1]]) {
      batch.quad(this.at(u0, v, d0), this.at(u1, v, d0), this.at(u1, v, d1), this.at(u0, v, d1), this.way(0, side, 0), color, u1 - u0, 0, depth)
    }
  }
}

interface Hole {
  rows: number
  u: number
  width: number
  bottom: number
  top: number
  arch: boolean
}

class Facade {
  private frame: Frame
  private front: Front
  private height: number
  private plain: Batch
  private glass: Batch
  private layers: Layers
  private spot: [number, number]
  private trim: THREE.Color

  private shape: Shape | null
  private floor: number

  constructor(layers: Layers, building: Building, front: Front, floor: number, shape: Shape | null, paint: Paint | null, sheet: [number, number]) {
    this.shape = shape
    this.floor = floor
    this.frame = new Frame(building, front.edge, floor, paint, sheet)
    this.front = front
    this.layers = layers
    const skyline = shape?.outline.map(([, up]) => up - floor)
    this.height = Math.max(3.6, skyline ? Math.min(...skyline) - 0.05 : building.floor + building.height - floor)
    this.spot = building.points[front.edge]
    this.plain = layers.trim.at(...this.spot)
    this.glass = layers.glass.at(...this.spot)
    this.trim = new THREE.Color(front.trim)
  }

  private skin(finish: string, color: THREE.Color) {
    return this.layers[skinOf(finish, color)].at(...this.spot)
  }

  build() {
    let start = 0
    const total = this.front.bays.reduce((sum, bay) => sum + bay.share, 0)
    this.front.bays.forEach((bay, i) => {
      const end = start + (bay.share / total) * this.frame.length
      const wall = new THREE.Color(bay.wall ?? this.front.wall)
      const height = this.height + (this.shape ? 0 : (bay.extra ?? 0))
      this.shop(start, end, bay)
      this.upper(start, end, height, wall, bay.finish ?? this.front.material, i === 0 || !bay.wall ? this.windows(start, end, height, i) : [])
      if (this.shape) this.skyline(this.shape, start, end, wall, bay.finish ?? this.front.material)
      else {
        this.crown(start, end, height, wall, bay.finish ?? this.front.material)
        this.cover(start, end, height, bay)
      }
      start = end
    })
    if (!this.shape) return
    this.raised(this.shape)
    this.covers(this.shape)
  }

  private raised(shape: Shape) {
    const { frame, plain, glass, trim } = this
    const { upper, bays } = this.front
    if (bays.some((bay) => bay.wall)) return
    const cut = this.windows(0, frame.length, this.height, 0)[0]?.rows ?? 0
    upper.forEach((style, i) => {
      if (style === 'bay') return
      const half = Math.min(1.15, (frame.length / upper.length) * 0.55) / 2
      const u = ((i + 0.5) / upper.length) * frame.length
      const roof = lowest(shape.outline, u - half - 0.15, u + half + 0.15) - this.floor
      for (let row = cut; row < 30; row++) {
        const bottom = SHOP + 1.15 + row * STORY
        const top = Math.min(bottom + 1.75, roof - 0.65)
        if (top - bottom < 1.1) return
        const [left, right] = [u - half, u + half]
        frame.upstairs(glass, left, right, bottom, top, 0.02, GLASS)
        for (const at of [left - 0.08, right]) frame.box(plain, at, at + 0.08, bottom, top, 0, 0.09, trim)
        frame.box(plain, left - 0.1, right + 0.1, top, top + 0.16, 0, 0.12, trim)
        frame.box(plain, left - 0.12, right + 0.12, bottom - 0.12, bottom, 0, 0.15, trim)
        const middle = (bottom + top) / 2
        frame.box(plain, left, right, middle - 0.03, middle + 0.03, 0, 0.06, trim)
        frame.box(plain, u - 0.025, u + 0.025, bottom, top, 0, 0.05, trim)
      }
    })
  }

  private windows(start: number, end: number, height: number, index: number): Hole[] {
    const { upper, bays } = this.front
    if (!upper.length) return []
    const whole = bays.some((bay) => bay.wall)
    if (whole && index > 0) return []
    const from = whole ? start : 0
    const span = whole ? end - start : this.frame.length
    const bottom = SHOP + 1.15
    const rows = Math.max(1, Math.floor((height - SHOP + 0.4) / STORY))
    const top = Math.min(height - 0.65, bottom + (rows > 1 ? 1.75 : 1.9))
    if (top - bottom < 0.8) return []
    return upper.flatMap((style, i) => {
      const width = Math.min(1.15, (span / upper.length) * 0.55)
      const u = from + ((i + 0.5) / upper.length) * span
      if (u < start || u >= end) return []
      if (style === 'bay') {
        for (let row = 0; row < rows; row++) this.bayWindow(u, bottom - 0.4 + row * STORY, top + 0.25 + row * STORY)
        return []
      }
      return [{ rows, u, width, bottom, top: style === 'arch' ? top - width / 2 : top, arch: style === 'arch' }]
    })
  }

  private bayWindow(u: number, bottom: number, top: number) {
    const { frame, plain, glass, trim } = this
    const half = Math.min(1.25, frame.length * 0.14)
    frame.box(plain, u - half, u + half, bottom, bottom + 0.55, 0, 0.75, trim)
    frame.box(plain, u - half - 0.1, u + half + 0.1, top - 0.2, top + 0.1, 0, 0.9, trim)
    frame.box(glass, u - half + 0.08, u + half - 0.08, bottom + 0.55, top - 0.2, 0, 0.66, GLASS)
    for (const at of [-half, -half * 0.4, half * 0.4 - 0.14, half - 0.14]) {
      frame.box(plain, u + at, u + at + 0.14, bottom + 0.55, top - 0.2, 0.55, 0.75, trim)
    }
    frame.box(plain, u - half, u + half, (bottom + top) / 2 + 0.2, (bottom + top) / 2 + 0.28, 0.6, 0.72, trim)
  }

  private upper(start: number, end: number, height: number, wall: THREE.Color, finish: string, holes: Hole[]) {
    const { frame, plain, glass, trim } = this
    const skin = this.skin(finish, wall)
    let from = start
    for (const { rows, ...lowest } of holes) {
      const left = lowest.u - lowest.width / 2
      const right = lowest.u + lowest.width / 2
      frame.wall(skin, from, left, SHOP, height, 0, wall)
      let filled = SHOP
      for (let row = 0; row < rows; row++) {
        const hole = { ...lowest, rows, bottom: lowest.bottom + row * STORY, top: lowest.top + row * STORY }
        frame.wall(skin, left, right, filled, hole.bottom, 0, wall)
        filled = hole.top
        for (const [u, side] of [[left, 1], [right, -1]]) {
          plain.quad(frame.at(u, hole.bottom, -REVEAL), frame.at(u, hole.bottom, 0), frame.at(u, hole.top, 0), frame.at(u, hole.top, -REVEAL), frame.way(side, 0, 0), shade(wall, 0.8))
        }
        plain.quad(frame.at(left, hole.top, -REVEAL), frame.at(right, hole.top, -REVEAL), frame.at(right, hole.top, 0), frame.at(left, hole.top, 0), [0, -1, 0], shade(wall, 0.7))
        frame.upstairs(glass, left, right, hole.bottom, hole.top, -REVEAL + 0.02, GLASS)
        const middle = (hole.bottom + hole.top) / 2
        frame.box(plain, left, right, middle - 0.03, middle + 0.03, -REVEAL, -REVEAL + 0.07, trim)
        for (const u of [left, hole.u - 0.03, right - 0.06]) frame.box(plain, u, u + 0.06, hole.bottom, hole.top, -REVEAL, -REVEAL + 0.08, trim)
        frame.box(plain, left - 0.12, right + 0.12, hole.bottom - 0.12, hole.bottom, -REVEAL, 0.12, trim)
        if (hole.arch) this.arch(hole)
        else frame.box(plain, left - 0.1, right + 0.1, hole.top, hole.top + 0.16, 0, 0.08, trim)
      }
      frame.wall(skin, left, right, filled, height, 0, wall)
      from = right
    }
    frame.wall(skin, from, end, SHOP, height, 0, wall)
  }

  private arch(hole: Hole) {
    const { frame, plain, glass, trim } = this
    const radius = hole.width / 2
    const steps = 8
    for (let i = 0; i < steps; i++) {
      const [a, b] = [(i / steps) * Math.PI, ((i + 1) / steps) * Math.PI]
      const at = (angle: number, r: number, d: number) => frame.at(hole.u + Math.cos(angle) * r, hole.top + Math.sin(angle) * r, d)
      glass.triangle(at(a, 0, 0.015), at(a, radius, 0.015), at(b, radius, 0.015), frame.way(0, 0, 1), GLASS, undefined, [1.01, 0, 1.01, 0, 1.01, 0])
      plain.quad(at(a, radius, 0.07), at(a, radius + 0.16, 0.07), at(b, radius + 0.16, 0.07), at(b, radius, 0.07), frame.way(0, 0, 1), trim)
      plain.quad(at(a, radius + 0.16, 0), at(a, radius + 0.16, 0.07), at(b, radius + 0.16, 0.07), at(b, radius + 0.16, 0), frame.way(0, 1, 0), trim)
    }
  }

  private shop(start: number, end: number, bay: Bay) {
    const { frame, plain, glass } = this
    const color = new THREE.Color(bay.front)
    const base = bay.base ? new THREE.Color(bay.base) : shade(color, 0.72)
    const sill = bay.sill ?? 0.55
    const fascia = new THREE.Color(bay.fascia ?? bay.front)
    const pier = Math.min(0.32, (end - start) * 0.08)
    const wall = new THREE.Color(bay.wall ?? this.front.wall)
    const skin = this.skin(bay.finish ?? this.front.material, wall)
    frame.box(skin, start, start + pier, -1.2, SHOP, -0.3, 0.04, wall)
    frame.box(skin, end - pier, end, -1.2, SHOP, -0.3, 0.04, wall)
    const [left, right] = [start + pier, end - pier]
    const width = right - left
    frame.box(plain, left, right, SHOP - 0.38, SHOP, -0.3, 0.07, fascia)
    const door = Math.min(1.15, width * 0.35)
    const middle = left + Math.min(Math.max(width * (bay.door ?? (width > 5 ? 0.5 : 0.62)), door / 2 + 0.05), width - door / 2 - 0.05)
    const [a, b] = [middle - door / 2, middle + door / 2]
    for (const [u0, u1] of [[left, a], [b, right]]) {
      if (u1 - u0 < 0.2) continue
      frame.box(plain, u0, u1, -1.2, sill, -0.3, 0, base)
      frame.face(glass, u0, u1, sill, SHOP - 0.38, -0.12, GLASS)
      frame.box(plain, u0, u1, sill, sill + 0.08, -0.16, 0.03, color)
      if (bay.transom ?? true) frame.box(plain, u0, u1, 2.12, 2.19, -0.14, -0.04, color)
      const panes = Math.max(1, Math.round((u1 - u0) / (bay.pane ?? 1.5)))
      for (let i = 0; i <= panes; i++) {
        const u = u0 + ((u1 - u0 - 0.08) * i) / panes
        frame.box(plain, u, u + 0.08, sill, SHOP - 0.38, -0.14, -0.02, color)
      }
      if (sill > 0.45 && !bay.base) {
        const wide = (u1 - u0) / panes
        for (let i = 0; i < panes && wide > 0.5; i++) frame.box(plain, u0 + i * wide + 0.14, u0 + (i + 1) * wide - 0.14, 0.12, sill - 0.1, 0, 0.035, shade(color, 0.9))
      }
    }
    frame.box(plain, a, b, -1.2, 0.02, -0.7, 0, base)
    for (const [u, side] of [[a, 1], [b, -1]]) {
      plain.quad(frame.at(u, 0, -0.7), frame.at(u, 0, 0), frame.at(u, SHOP - 0.38, 0), frame.at(u, SHOP - 0.38, -0.7), frame.way(side, 0, 0), color)
    }
    frame.face(plain, a, b, 0, SHOP - 0.38, -0.7, color)
    frame.face(glass, a + 0.16, b - 0.16, 0.35, 2.05, -0.68, GLASS)
    frame.face(glass, a + 0.1, b - 0.1, 2.2, SHOP - 0.45, -0.68, GLASS)
  }

  private skyline(shape: Shape, start: number, end: number, wall: THREE.Color, finish: string) {
    const { frame, plain, trim } = this
    const skin = this.skin(finish, wall)
    const back = shade(wall, 0.85)
    const line = shape.outline.map(([u, up]) => [u, Math.max(up - this.floor, this.height + 0.05)])
    for (let i = 1; i < line.length; i++) {
      const [[a, high], [b, next]] = [line[i - 1], line[i]]
      const [u0, u1] = [Math.max(a, start), Math.min(b, end)]
      if (u1 - u0 < 0.02) continue
      const rise = (u: number) => high + ((next - high) * (u - a)) / (b - a)
      const [v0, v1] = [rise(u0), rise(u1)]
      const flat = Math.abs(v1 - v0) < (u1 - u0) * 0.9
      const tiles = [...frame.tile(u0, this.height), ...frame.tile(u1, this.height), ...frame.tile(u1, v1), ...frame.tile(u0, v0)]
      skin.quad(frame.at(u0, this.height, 0), frame.at(u1, this.height, 0), frame.at(u1, v1, 0), frame.at(u0, v0, 0), frame.way(0, 0, 1), frame.painted ? WHITE : wall, 0, 0, 0, tiles)
      skin.quad(frame.at(u0, this.height - 1, -0.3), frame.at(u1, this.height - 1, -0.3), frame.at(u1, v1, -0.3), frame.at(u0, v0, -0.3), frame.way(0, 0, -1), back)
      const lip = flat ? 0.09 : 0.02
      plain.quad(frame.at(u0, v0 + 0.02, -0.34), frame.at(u1, v1 + 0.02, -0.34), frame.at(u1, v1 + 0.02, lip), frame.at(u0, v0 + 0.02, lip), [0, 1, 0], trim)
      plain.quad(frame.at(u0, v0 - 0.12, lip), frame.at(u1, v1 - 0.12, lip), frame.at(u1, v1 + 0.02, lip), frame.at(u0, v0 + 0.02, lip), frame.way(0, 0, 1), trim)
      if (!flat || !this.front.cornice || u1 - u0 < 1.5) continue
      const teeth = Math.floor((u1 - u0) / 0.42)
      for (let k = 0; k < teeth; k++) {
        const u = u0 + ((k + 0.3) / teeth) * (u1 - u0)
        const v = rise(u)
        frame.box(plain, u, u + 0.16, v - 0.36, v - 0.12, 0, 0.13, trim)
      }
    }
  }

  private covers(shape: Shape) {
    const { frame, layers } = this
    const { bays } = this.front
    const total = bays.reduce((sum, bay) => sum + bay.share, 0)
    for (const cover of shape.covers) {
      const top = cover.top - this.floor
      const low = cover.low - this.floor
      if (cover.bay !== undefined) {
        this.measuredBay(cover.from, cover.to, Math.max(SHOP, cover.bay - this.floor), top, cover.reach)
        continue
      }
      if (low < 1.9 || cover.to - cover.from < 1.2) continue
      const slope = (top - low) / cover.reach
      const over = shape.covers.some((other) => other.low > cover.top + 1.8 && other.from < cover.to && other.to > cover.from && other.reach > 1.2)
      let edge = 0
      for (const bay of bays) {
        const from = Math.max(cover.from, edge)
        edge += (bay.share / total) * frame.length
        const to = Math.min(cover.to, edge)
        if (to - from < 0.4) continue
        const street = top < SHOP + 2.4
        const cloth = street && slope > 0.42 && (bay.stripe || bay.cover === 'awning')
        const color = new THREE.Color((street && bay.color) || (slope > 0.42 ? '#5f5a52' : this.front.trim))
        const batch = layers[cloth || slope < 0.12 ? 'trim' : 'metal'].at(...this.spot)
        this.slope(batch, from, to, top, low, cover.reach, color, cloth && bay.stripe ? new THREE.Color(bay.stripe) : null, cloth ? (bay.stripe ? 0.28 : 1.4) : 3, cloth ? 0.24 : 0.13)
        if (over && slope < 0.25) this.railing(from, to, low + 0.05, cover.reach, new THREE.Color(this.front.trim))
      }
      if (cover.reach > 1.65 && slope < 0.62) this.posts(cover.from + 0.1, cover.to - 0.1, cover.reach - 0.08, low - 0.05, shade(this.trim, 0.8))
    }
  }

  private measuredBay(from: number, to: number, bottom: number, top: number, reach: number) {
    const { frame, plain, glass, trim } = this
    const wall = new THREE.Color(this.front.wall)
    const skin = this.skin(this.front.material, wall)
    frame.box(skin, from, to, bottom, top, 0, reach, wall)
    frame.box(plain, from - 0.08, to + 0.08, top - 0.18, top + 0.06, 0, reach + 0.1, trim)
    frame.box(plain, from - 0.05, to + 0.05, bottom - 0.12, bottom + 0.08, 0, reach + 0.06, trim)
    const sill = bottom + Math.min(0.9, (top - bottom) * 0.3)
    const head = top - 0.45
    if (head - sill < 0.6) return
    const panes = Math.max(1, Math.round((to - from) / 1.3))
    const width = (to - from - 0.3) / panes
    for (let i = 0; i < panes; i++) {
      const left = from + 0.15 + i * width + 0.08
      const right = from + 0.15 + (i + 1) * width - 0.08
      frame.upstairs(glass, left, right, sill, head, reach + 0.02, GLASS)
      frame.box(plain, left - 0.06, right + 0.06, sill - 0.08, sill, reach, reach + 0.07, trim)
      frame.box(plain, left - 0.06, right + 0.06, head, head + 0.08, reach, reach + 0.07, trim)
      frame.box(plain, left, right, (sill + head) / 2 - 0.025, (sill + head) / 2 + 0.025, reach, reach + 0.05, trim)
    }
  }

  private railing(start: number, end: number, base: number, reach: number, color: THREE.Color) {
    const { frame, plain } = this
    frame.box(plain, start, end, base + 0.95, base + 1.03, reach - 0.12, reach - 0.04, color)
    const rails = Math.floor((end - start) / 0.17)
    for (let i = 0; i < rails; i++) {
      const u = start + ((i + 0.5) / rails) * (end - start)
      frame.box(plain, u, u + 0.035, base, base + 0.95, reach - 0.1, reach - 0.06, color)
    }
  }

  private crown(start: number, end: number, height: number, wall: THREE.Color, finish: string) {
    const { frame, plain, trim } = this
    const skin = this.skin(finish, wall)
    const width = end - start
    const lip = height + 0.55
    frame.box(skin, start, end, height, lip, -0.3, 0, wall)
    if (this.front.top === 'step') frame.box(skin, start + width * 0.28, end - width * 0.28, lip, lip + 0.6, -0.3, 0, wall)
    if (this.front.top === 'step') frame.box(plain, start + width * 0.26, end - width * 0.26, lip + 0.6, lip + 0.72, -0.34, 0.1, trim)
    if (this.front.top === 'arch' || this.front.top === 'gable') {
      const steps = this.front.top === 'gable' ? 2 : 12
      const rise = (t: number) => (steps === 2 ? 1 - Math.abs(2 * t - 1) : Math.sin(t * Math.PI)) * 0.85
      for (let i = 0; i < steps; i++) {
        const [s, t] = [i / steps, (i + 1) / steps]
        const point = (k: number, d: number, up = 0) => frame.at(start + width * k, lip + rise(k) + up, d)
        skin.quad(frame.at(start + width * s, lip, 0), frame.at(start + width * t, lip, 0), point(t, 0), point(s, 0), frame.way(0, 0, 1), wall, (t - s) * width, 0, 0.8)
        plain.quad(point(s, 0.1), point(t, 0.1), point(t, 0.1, 0.14), point(s, 0.1, 0.14), frame.way(0, 0, 1), trim)
        plain.quad(point(s, -0.3, 0.14), point(t, -0.3, 0.14), point(t, 0.1, 0.14), point(s, 0.1, 0.14), [0, 1, 0], trim)
      }
      return
    }
    if (this.front.top === 'tile') {
      const tile = new THREE.Color('#b5653f')
      const count = Math.ceil(width / 0.3)
      for (let i = 0; i < count; i++) {
        const u = start + (i / count) * width
        frame.box(plain, u, u + (width / count) * 0.72, lip - 0.08, lip + 0.14, -0.3, 0.28, shade(tile, 0.85 + (i % 3) * 0.1))
      }
      return
    }
    frame.box(plain, start, end, lip, lip + 0.13, -0.34, 0.12, trim)
    if (!this.front.cornice) return
    frame.box(plain, start, end, lip - 0.14, lip, -0.1, 0.24, trim)
    frame.box(plain, start, end, height - 0.02, height + 0.08, 0, 0.12, trim)
    const teeth = Math.floor(width / 0.42)
    for (let i = 0; i < teeth; i++) {
      const u = start + ((i + 0.3) / teeth) * width
      frame.box(plain, u, u + 0.17, lip - 0.36, lip - 0.14, 0, 0.17, trim)
    }
  }

  private slope(plain: Batch, start: number, end: number, top: number, bottom: number, reach: number, color: THREE.Color, stripe: THREE.Color | null, band: number, valance: number) {
    const { frame } = this
    const count = Math.max(1, Math.round((end - start) / band))
    for (let i = 0; i < count; i++) {
      const [u0, u1] = [start + ((end - start) * i) / count, start + ((end - start) * (i + 1)) / count]
      const tone = stripe && i % 2 ? stripe : color
      plain.quad(frame.at(u0, bottom, reach), frame.at(u1, bottom, reach), frame.at(u1, top, 0), frame.at(u0, top, 0), frame.way(0, 1, 0.5), tone)
      plain.quad(frame.at(u0, bottom - 0.02, reach), frame.at(u1, bottom - 0.02, reach), frame.at(u1, top - 0.02, 0), frame.at(u0, top - 0.02, 0), frame.way(0, -1, -0.5), shade(tone, 0.6))
      if (valance) frame.box(plain, u0, u1, bottom - valance, bottom, reach - 0.03, reach, tone)
    }
    for (const [u, side] of [[start, -1], [end, 1]]) {
      plain.triangle(frame.at(u, top, 0), frame.at(u, bottom, 0), frame.at(u, bottom, reach), frame.way(side, 0, 0), shade(color, 0.9))
    }
  }

  private posts(start: number, end: number, reach: number, top: number, color: THREE.Color) {
    const count = Math.max(1, Math.round((end - start) / 3.4))
    for (let i = 0; i <= count; i++) {
      const u = start + 0.08 + ((end - start - 0.28) * i) / count
      this.frame.box(this.plain, u, u + 0.12, -1, top, reach - 0.12, reach, color)
    }
  }

  private cover(start: number, end: number, height: number, bay: Bay) {
    if (!bay.cover) return
    const { frame, plain } = this
    const color = new THREE.Color(bay.color ?? '#6b665e')
    const stripe = bay.stripe ? new THREE.Color(bay.stripe) : null
    const [u0, u1] = [start + 0.12, end - 0.12]
    if (bay.cover === 'awning') this.slope(plain, u0, u1, SHOP + 0.75, SHOP - 0.4, 1.35, color, stripe, stripe ? 0.28 : 1.2, 0.24)
    if (bay.cover === 'metal') {
      this.slope(plain, u0, u1, SHOP + 0.95, SHOP - 0.02, 2.1, color, shade(color, 0.9), 0.45, 0.14)
      this.posts(u0, u1, 2.05, SHOP - 0.1, shade(color, 0.7))
    }
    if (bay.cover === 'mansard') this.slope(plain, u0, u1, height + 0.6, SHOP - 0.3, 1.1, color, shade(color, 0.86), 0.35, 0.1)
    if (bay.cover === 'flat') {
      frame.box(plain, u0, u1, SHOP + 0.02, SHOP + 0.24, 0, 1.9, color)
      this.posts(u0, u1, 1.85, SHOP + 0.02, shade(color, 0.75))
    }
    if (bay.cover === 'balcony') {
      const top = Math.max(height - 0.1, SHOP + 2.6)
      frame.box(plain, u0, u1, SHOP, SHOP + 0.22, 0, 1.9, color)
      frame.box(plain, u0, u1, top, top + 0.16, 0, 2.05, shade(color, 0.85))
      this.posts(u0, u1, 1.88, top, color)
      frame.box(plain, u0, u1, SHOP + 1.12, SHOP + 1.2, 1.78, 1.88, color)
      const rails = Math.floor((u1 - u0) / 0.16)
      for (let i = 0; i < rails; i++) {
        const u = u0 + ((i + 0.5) / rails) * (u1 - u0)
        frame.box(plain, u, u + 0.035, SHOP + 0.22, SHOP + 1.12, 1.81, 1.85, color)
      }
    }
  }
}

export function buildFront(layers: Layers, building: Building, front: Front, floor: number, shape: Shape | null, paint: Paint | null, sheet: [number, number]) {
  new Facade(layers, building, front, floor, shape, paint, sheet).build()
}

export function addPorches(layers: Layers, building: Building, shape: Shape, floor: number, roof: THREE.Color) {
  const frame = new Frame(building, shape.edge, floor)
  const batch = layers.shingle.at(...building.points[0])
  const plain = layers.trim.at(...building.points[0])
  const white = new THREE.Color('#d9d4c8')
  for (const cover of shape.covers) {
    const [top, low] = [cover.top - floor, cover.low - floor]
    if (low < 1.9 || low > 4.2 || cover.to - cover.from < 1.5) continue
    const reach = cover.reach + shape.offset
    const own = cover.color ? new THREE.Color(cover.color) : null
    const edge = own ? shade(own, 0.85) : white
    const deep = own && reach > 1.6 ? 0.42 : 0.2
    batch.quad(frame.at(cover.from, low, reach), frame.at(cover.to, low, reach), frame.at(cover.to, top, 0), frame.at(cover.from, top, 0), frame.way(0, 1, 0.3), own ?? roof)
    frame.box(plain, cover.from, cover.to, low - deep, low - 0.01, reach - 0.12, reach, edge)
    if (reach < 1.3) continue
    const count = Math.max(1, Math.round((cover.to - cover.from) / 2.8))
    for (let i = 0; i <= count; i++) {
      const u = cover.from + 0.05 + ((cover.to - cover.from - 0.22) * i) / count
      frame.box(plain, u, u + 0.12, -1, low - deep, reach - 0.14, reach - 0.02, own ? shade(own, 0.6) : white)
    }
  }
}

export function signSpot(building: Building, front: Front, floor: number, sign: Front['signs'][number], shape: Shape | null) {
  const frame = new Frame(building, front.edge, floor)
  const height = Math.max(3.9, building.floor + building.height - floor)
  const width = Math.min(6, frame.length * sign.width)
  const middle = frame.length * sign.at
  const street = shape?.covers.find((cover) => cover.from < middle && cover.to > middle && cover.top - floor < SHOP + 2.4)
  const covered = shape ? Boolean(street) : front.bays.some((bay) => bay.cover)
  const above = street ? street.top - floor + 0.45 : SHOP + (covered ? 1.15 : 0.42)
  const crest = shape ? Math.min(...shape.outline.map(([, up]) => up - floor)) : height
  let { v, d } = {
    wall: { v: above, d: 0.1 },
    low: { v: SHOP - 0.18, d: 0.12 },
    cover: { v: street ? street.low - floor - 0.1 : SHOP - 0.5, d: street ? street.reach + 0.05 : 1.39 },
  }[sign.place]
  let tall = sign.place === 'cover' ? 0.34 : sign.place === 'low' ? 0.42 : Math.min(0.62, width * 0.2)
  if (sign.place === 'wall' && v + tall / 2 > crest - 0.1) {
    v = street ? street.low - floor + 0.22 : SHOP - 0.19
    d = street ? street.reach + 0.08 : 0.12
    tall = Math.min(tall, 0.42)
  }
  return { position: frame.at(frame.length * sign.at, v, d), angle: frame.angle, width, tall }
}
