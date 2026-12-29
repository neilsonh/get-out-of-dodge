import * as THREE from 'three'
import { panes, shareFront, styleOf, worship, type Style, type Tenant } from './facades'
import { brickOf, brightened, evened, finishOf } from './cladding'
import { alleyEdges, alleyOpenings, alleyWall, NARROW, sideSkin, streetFronts } from './alleys'
import { blanks, guessFront, usual, type Blank } from './guess'
import { airy } from './roofs'
import { houseStyle, isShop, openings, pick, roll, stories, townColors, type House, type Opening } from './houses'
import { addPorches, buildFront, Frame, SHOP, skinOf, type Layers } from './kit'
import { coatOf, Ledger, shade, Tint, wallOf, WHOLE, type Mark } from './ledger'
import { roomGlass, SURFACES, type Materials, type Surface } from './materials'
import { Blocks, type Block, type Raised } from './blocks'
import { breathe } from './breath'
import { CHUNK, Chunks, type Batch, type Vec } from './mesh'
import { send } from './ship'
import { turn } from './turns'
import { reachOver } from './strip'
import { inside, nearestOnSegment, NearRoads, type Building, type Front, type Ground, type Paint, type PaintSheet, type Place, type Point, type Section, type Shape, type Shell, type TownData, type WallPhoto } from './town'

const HOUSE_WALLS = ['#e4ddcf', '#cfc6b4', '#b9c0bd', '#d8cba9', '#a9b3a4', '#c9b59b', '#efebe2', '#9aa7ae']
const SHOP_WALLS = ['#9c6552', '#b39a7d', '#d9cbb0', '#87594c', '#c7b79a', '#d6d0c2', '#7f8f8a']
const HALL_WALLS = ['#d6d1c5', '#ccc7ba', '#dcd8ce', '#c6c2b8']
const BASE = new THREE.Color('#7b766d')

const edgeKey = (id: string, edge: number) => `${id}:${edge}`
const PANE = new THREE.Color('#27333c')
const ROW_SKINS: Surface[] = ['stucco', 'stucco', 'wood', 'brick']
const NEIGHBORS = 35
const SKINS: Surface[] = ['wood', 'wood', 'wood', 'stucco', 'stucco', 'painted']
const CELL = 30
const DETAILED = 100
const ACCENTS = ['#7d2f28', '#2b3f5c', '#34503f', '#54575a', '#8a7a62', '#3d3a38']
const EXITS = ['#5d6265', '#7a7f80', '#4a3a30', '#8c8778', '#39434a']
const FASCIA = new THREE.Color('#e6e2d8')
const GRAND = 700
const CHROME = new THREE.Color('#a9adb0')

class Yards {
  private cells = new Map<string, Building[]>()

  constructor(buildings: Building[]) {
    for (const building of buildings) {
      const xs = building.points.map((point) => point[0])
      const zs = building.points.map((point) => point[1])
      for (let x = Math.floor(Math.min(...xs) / CELL); x <= Math.floor(Math.max(...xs) / CELL); x++) {
        for (let z = Math.floor(Math.min(...zs) / CELL); z <= Math.floor(Math.max(...zs) / CELL); z++) {
          const key = `${x},${z}`
          if (!this.cells.has(key)) this.cells.set(key, [])
          this.cells.get(key)!.push(building)
        }
      }
    }
  }

  open(building: Building, frame: Frame, u: number) {
    return [0.6, 1.6].every((out) => {
      const [x, , z] = frame.at(u, 0, out)
      const near = this.cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []
      return !near.some((other) => other !== building && inside(other.points, x, z))
    })
  }
}

function addWindow(frame: Frame, trim: Batch, pane: Batch, one: Opening, house: House, color: THREE.Color) {
  const { u, wide, bottom, top } = one
  const [left, right] = [u - wide / 2, u + wide / 2]
  frame.upstairs(pane, left, right, bottom, top, 0.03, PANE)
  frame.box(trim, left - 0.09, right + 0.09, top, top + 0.1, 0, 0.08, color)
  frame.box(trim, left - 0.12, right + 0.12, bottom - 0.08, bottom, 0, 0.11, color)
  for (const at of [left - 0.09, right]) frame.box(trim, at, at + 0.09, bottom, top, 0, 0.07, color)
  const across = (at: number) => frame.face(trim, left, right, at - 0.025, at + 0.025, 0.055, color)
  const down = (at: number) => frame.face(trim, at - 0.022, at + 0.022, bottom, top, 0.055, color)
  if (wide > 1.7) [-wide / 4, wide / 4].forEach((at) => down(u + at))
  else if (house.panes === 'slider') down(u)
  else if (house.panes === 'sash') across((bottom + top) / 2)
  else if (house.panes === 'grille') {
    down(u)
    for (const share of [1 / 3, 2 / 3]) across(bottom + (top - bottom) * share)
  }
  if (!one.shutters || !house.shutters) return
  const shutter = new THREE.Color(house.shutters)
  for (const at of [left - 0.43, right + 0.09]) frame.box(trim, at, at + 0.34, bottom - 0.04, top + 0.06, 0, 0.045, shutter)
}

function addDoor(frame: Frame, trim: Batch, pane: Batch, solid: Batch, one: Opening, house: House, color: THREE.Color) {
  const [left, right] = [one.u - one.wide / 2, one.u + one.wide / 2]
  frame.box(trim, left - 0.1, right + 0.1, 0, one.top + 0.12, 0, 0.07, color)
  frame.face(trim, left, right, 0, one.top, 0.075, new THREE.Color(house.door))
  if (!house.shed) frame.upstairs(pane, left + 0.18, right - 0.18, 1.35, 1.9, 0.08, PANE)
  frame.box(solid, one.u - 0.8, one.u + 0.8, -1.2, -0.02, 0, 1.0, BASE)
  frame.box(solid, one.u - 0.8, one.u + 0.8, -1.2, -0.2, 1.0, 1.3, BASE)
}

function addGarage(frame: Frame, trim: Batch, solid: Batch, one: Opening, color: THREE.Color) {
  const [left, right] = [one.u - one.wide / 2, one.u + one.wide / 2]
  const line = shade(color, 0.6)
  frame.box(trim, left - 0.12, right + 0.12, one.top, one.top + 0.14, 0, 0.09, color)
  for (const at of [left - 0.12, right]) frame.box(trim, at, at + 0.12, 0, one.top, 0, 0.09, color)
  frame.face(trim, left, right, 0, one.top, 0.02, shade(color, 0.92))
  for (const share of [0.25, 0.5, 0.75]) frame.face(trim, left, right, one.top * share - 0.015, one.top * share + 0.015, 0.03, line)
  frame.box(solid, left - 0.1, right + 0.1, -1.2, -0.02, 0, 0.8, BASE)
}

function shopWindows(length: number, height: number): Opening[] {
  const count = Math.max(1, Math.round(length / 2.7))
  const rows = Math.max(1, stories(height - SHOP))
  return Array.from({ length: rows }, (_, row) => SHOP + 1.2 + row * 3.1).flatMap((bottom) => {
    const top = Math.min(bottom + 1.75, height - 0.6)
    if (top - bottom < 0.8) return []
    return Array.from({ length: count }, (_, k): Opening => ({ kind: 'window', u: ((k + 0.5) / count) * length, wide: 1.05, bottom, top, shutters: false }))
  })
}

const SHEER = new THREE.Color('#31424f')
const STORE_GLASS = 2.9
const BOX = 3200
const FAR = 120

interface Plan {
  style: Style
  tenants: Tenant[]
}

function addStore(layers: Layers, building: Building, frame: Frame, plan: Plan, tint: THREE.Color, area: number) {
  const spot = building.points[0]
  const [wall, trim, glass] = [layers.stucco.at(...spot), layers.trim.at(...spot), layers.glass.at(...spot)]
  const { length } = frame
  const { height } = building
  const white = new THREE.Color('#ddd8cc')
  const dark = new THREE.Color('#2a2d2f')
  const glaze = (from: number, to: number, high: number, out: number) => {
    const count = Math.max(1, Math.round((to - from) / 1.9))
    frame.face(glass, from, to, 0.12, high, out + 0.03, white)
    for (let i = 0; i <= count; i++) frame.box(trim, from + ((to - from) * i) / count - 0.035, from + ((to - from) * i) / count + 0.035, 0, high, out, out + 0.09, dark)
    for (const at of [0, high - 0.08]) frame.box(trim, from, to, at, at + 0.12, out, out + 0.1, dark)
  }
  const big = area > BOX && plan.tenants.length < 4
  if (big) {
    const wide = Math.min(16, length * 0.4)
    const middle = length / 2
    const top = Math.max(height + 1.1, 6.2)
    const [from, to] = [middle - wide / 2, middle + wide / 2]
    for (const [a, b] of [[from, from + 1.3], [to - 1.3, to]]) frame.box(wall, a, b, -1, top, 0, 1.6, shade(tint, 0.86))
    frame.box(wall, from, to, 3.5, top, 0, 1.6, shade(tint, 0.86))
    frame.box(trim, from - 0.1, to + 0.1, top, top + 0.2, 0, 1.7, white)
    glaze(from + 1.3, to - 1.3, 3.3, 0.1)
    return
  }
  const high = Math.min(STORE_GLASS, height - 0.7)
  const count = Math.max(1, plan.tenants.length || Math.round(length / 9))
  const each = length / count
  for (let i = 0; i < count; i++) {
    const [from, to] = [i * each, (i + 1) * each]
    for (const at of [from, to - 0.45]) frame.box(wall, at, at + 0.45, -1, high + 0.5, 0, 0.22, shade(tint, 0.88))
    if (each > 2.2) glaze(from + 0.5, to - 0.5, high, 0)
  }
  frame.box(trim, 0, length, high + 0.02, high + 0.2, 0, 1.3, shade(tint, 0.7))
}

function dressWall(layers: Layers, building: Building, frame: Frame, count: number, tint: THREE.Color, warehouse: boolean, entry: boolean, yards: Pick<Yards, 'open'>) {
  const spot = building.points[0]
  const [trim, glass] = [layers.trim.at(...spot), layers.glass.at(...spot)]
  const { length } = frame
  const { height, seed } = building
  const bay = length / count
  const dark = shade(tint, 0.62)
  const metal = shade(tint, 0.8)
  const accent = pick(ACCENTS, seed, 70)
  const banded = roll(seed, 71) < 0.55 && height > 4
  const lit = warehouse && height > 5 && roll(seed, 72) < 0.6
  const base = lit ? height - 2.1 : 0
  if (banded) frame.box(trim, 0, length, height - 0.75, height - 0.3, 0, 0.05, new THREE.Color(accent))
  for (let up = 3; up < height - 1; up += 3) frame.face(trim, 0, length, up - 0.015, up + 0.015, 0.012, dark)
  for (let i = 0; i < count; i++) {
    const [from, middle] = [i * bay, (i + 0.5) * bay]
    if (!yards.open(building, frame, middle)) continue
    if (i % 2) {
      frame.box(trim, from + 0.42, from + 0.54, 0.15, height - 0.1, 0, 0.12, metal)
      frame.box(trim, from + 0.36, from + 0.6, height - 0.35, height - 0.05, 0, 0.18, metal)
    }
    if (lit) {
      const [left, right] = [middle - bay * 0.3, middle + bay * 0.3]
      frame.upstairs(glass, left, right, base, base + 1.1, 0.02, PANE)
      frame.box(trim, left - 0.07, right + 0.07, base - 0.1, base, 0, 0.1, metal)
      frame.box(trim, left - 0.07, right + 0.07, base + 1.1, base + 1.18, 0, 0.08, metal)
      for (let k = 0; k <= 4; k++) frame.box(trim, left + ((right - left) * k) / 4 - 0.03, left + ((right - left) * k) / 4 + 0.03, base, base + 1.1, 0, 0.06, metal)
    }
    if (entry || i % 3 !== seed % 3) continue
    const at = middle + (roll(seed, 73 + i) - 0.5) * bay * 0.4
    frame.box(trim, at - 0.58, at + 0.58, 0, 2.24, 0, 0.09, dark)
    frame.face(trim, at - 0.48, at + 0.48, 0.02, 2.14, 0.1, new THREE.Color(pick(EXITS, seed, 74)))
    frame.box(trim, at + 0.32, at + 0.42, 0.98, 1.04, 0.1, 0.16, CHROME)
    frame.box(trim, at - 0.17, at + 0.17, 2.55, 2.75, 0, 0.2, new THREE.Color('#3a3c3e'))
  }
}

type Cover = (from: number, to: number, work: () => void, low?: number) => void
type Dress = (edge: number, part: Mark['part'], from: number, to: number, work: () => void, low?: number) => void

const TOWERS = new Set<Style>(['grid', 'hall', 'ribbon', 'glass'])

const above = (cover: Cover, photo: WallPhoto, floor: number): Cover => (from, to, work, low = 0) => {
  const middle = (from + to) / 2
  if (low + floor - photo.bottom >= reachOver(photo, from, to) && middle > photo.span[0] && middle < photo.span[1]) cover(from, to, work, low)
}

function lancet(frame: Frame, glass: Batch, trim: Batch, left: number, right: number, bottom: number, top: number, color: THREE.Color) {
  const middle = (left + right) / 2
  const spring = Math.max(bottom + (top - bottom) * 0.5, top - (right - left) * 0.9)
  const head = (batch: Batch, out: number, wide: number, tint: THREE.Color) => batch.triangle(frame.at(left - wide, spring, out), frame.at(right + wide, spring, out), frame.at(middle, top + wide * 1.8, out), frame.way(0, 0, 1), tint)
  frame.face(trim, left - 0.14, right + 0.14, bottom - 0.12, spring, 0.03, color)
  head(trim, 0.03, 0.14, color)
  frame.upstairs(glass, left, right, bottom, spring, 0.05, PANE)
  head(glass, 0.05, 0, PANE)
}

function addPlain(layers: Layers, building: Building, frame: Frame, plan: Plan, tint: THREE.Color, entry: boolean, area: number, yards: Pick<Yards, 'open'>, from: number, cover: Cover) {
  const spot = building.points[0]
  const [wall, trim, pane] = [layers.stucco.at(...spot), layers.trim.at(...spot), layers.pane.at(...spot)]
  const { length } = frame
  const { height } = building
  if (plan.style === 'store' && entry) return addStore(layers, building, frame, plan, tint, area)
  if (plan.style === 'store' || plan.style === 'warehouse') {
    const count = Math.round(length / 7.5)
    for (let i = 0; i <= count && count; i++) {
      const at = Math.min(length - 0.35, (i * length) / count)
      if (yards.open(building, frame, at + 0.17)) frame.box(wall, at, at + 0.35, -1, height, 0, 0.13, shade(tint, 0.9))
    }
    frame.box(wall, 0, length, 0, 0.75, 0, 0.06, shade(tint, 0.72))
    if (count) dressWall(layers, building, frame, count, tint, plan.style === 'warehouse', entry, yards)
    if (plan.style === 'warehouse' && entry && height > 3.6) {
      for (let i = 0; i < Math.min(count, 5); i++) addGarage(frame, trim, layers.concrete.at(...spot), { kind: 'garage', u: ((i + 0.5) * length) / count, wide: 3.4, bottom: 0, top: 3.1, shutters: false }, new THREE.Color('#cfccc4'))
    }
    return
  }
  const cells = panes(plan.style, length, height, from)
  const open = new Map<number, boolean>()
  for (const { from: left, to: right, bottom, top } of cells) {
    const middle = (left + right) / 2
    if (!open.has(left)) open.set(left, yards.open(building, frame, middle))
    if (!open.get(left)) continue
    if (plan.style !== 'grid' && plan.style !== 'hall') {
      cover(left, right, () => frame.pane(pane, left, right, bottom, top, 0.04, SHEER, 0.22), bottom)
      continue
    }
    cover(left, right, () => {
      if (worship(building.use)) return lancet(frame, layers.glass.at(...spot), trim, left, right, bottom, top, shade(tint, 1.15))
      frame.upstairs(layers.glass.at(...spot), left, right, bottom, top, 0.04, PANE)
      frame.box(trim, left - 0.08, right + 0.08, bottom - 0.12, bottom, 0, 0.12, shade(tint, 1.15))
      frame.face(trim, middle - 0.03, middle + 0.03, bottom, top, 0.06, shade(tint, 0.55))
    }, bottom)
  }
  if (plan.style === 'grid' || plan.style === 'hall') return
  const rows = new Set(cells.map(({ top }) => top))
  for (const top of rows) cover(0, length, () => frame.box(wall, 0, length, top, top + 0.16, 0, 0.1, shade(tint, 1.1)), top)
}

function fillBlank(frame: Frame, trim: Batch, pane: Batch, { from, to }: Blank, building: Building, house: House, color: THREE.Color, yards: Pick<Yards, 'open'>) {
  const count = Math.max(1, Math.round((to - from) / 2.7))
  for (let row = 0; row < stories(building.height); row++) {
    const bottom = 0.95 + row * 3.1
    const top = Math.min(bottom + 1.75, building.height - 0.6)
    if (top - bottom < 0.9) return
    for (let i = 0; i < count; i++) {
      const u = from + ((i + 0.5) / count) * (to - from)
      if (yards.open(building, frame, u)) addWindow(frame, trim, pane, { kind: 'window', u, wide: 1.05, bottom, top, shutters: false }, house, color)
    }
  }
}

interface Face {
  skin: Surface
  tint: Tint
  alley: boolean
}

type Hung = Map<string, WallPhoto>

function addWalls(layers: Layers, building: Building, faces: Face[], siding: boolean, fronts: Set<number>, yards: Pick<Yards, 'open'>, door: number, storefront: boolean, painted: Map<string, Paint>, sheet: [number, number], hung: Hung, plan: Plan, dress: Dress) {
  const { points, floor, low, height } = building
  const spot = points[0]
  const solid = layers.concrete.at(...spot)
  const trim = layers.trim.at(...spot)
  const pane = layers.glass.at(...spot)
  const flat = !sloped(building)
  const area = Math.abs(THREE.ShapeUtils.area(points.map(([x, z]) => new THREE.Vector2(x, z))))
  const house = houseStyle({ seed: building.seed, height, area, slope: floor - low })
  const color = new THREE.Color(house.frame)
  const boards = house.boards && !storefront && siding
  points.forEach((a, i) => {
    const { skin, tint, alley } = faces[i]
    const wall = layers[skin].at(...spot)
    const b = points[(i + 1) % points.length]
    const frame = new Frame(building, i, floor, painted.get(edgeKey(building.id, i)) ?? null, sheet)
    const { length } = frame
    if (length < 0.01) return
    const out: Vec = [-(b[1] - a[1]), 0, b[0] - a[0]]
    const cover: Cover = (from, to, work, low) => dress(i, 'dressing', from, to, work, low)
    const open = (one: Opening, frames: THREE.Color) =>
      cover(one.u - one.wide / 2, one.u + one.wide / 2, () => {
        if (one.kind === 'window') addWindow(frame, trim, pane, one, house, frames)
        else if (one.kind === 'door') addDoor(frame, trim, pane, solid, one, house, color)
        else addGarage(frame, trim, solid, one, color)
      })
    const plain = () => {
      frame.wall(wall, 0, length, 0, height, 0, tint)
      solid.quad([a[0], low - 1, a[1]], [b[0], low - 1, b[1]], [b[0], floor, b[1]], [a[0], floor, a[1]], out, BASE)
      if (!flat) return
      frame.box(wall, 0, length, height, height + 0.45, -0.25, 0, tint)
      frame.box(trim, 0, length, height + 0.45, height + 0.52, -0.29, 0.04, shade(tint, 0.8))
    }
    if (fronts.has(i)) return dress(i, 'spare', 0, length, plain)
    plain()
    const photo = hung.get(edgeKey(building.id, i))
    if (alley) {
      for (const one of alleyOpenings(building.seed + i, length, height)) {
        if (!yards.open(building, frame, one.u) || (photo && one.u > photo.span[0] - 1 && one.u < photo.span[1] + 1)) continue
        open(one, shade(tint, 0.6))
      }
      return
    }
    if (photo) {
      for (const part of blanks(photo.span, length)) fillBlank(frame, trim, pane, part, building, house, tint.clone().lerp(color, 0.4), yards)
      if (TOWERS.has(plan.style) && photo.reach?.some((reach) => reach + photo.bottom - floor < height)) addPlain(layers, building, frame, plan, tint, false, area, yards, 0, above(cover, photo, floor))
      return
    }
    if (boards && length > 1.2) for (const at of [0, length - 0.13]) cover(at, at + 0.13, () => frame.box(trim, at, at + 0.13, 0, height, 0, 0.035, color))
    if (plan.style !== 'home' && !(plan.style === 'store' && fronts.size)) {
      if (length > 1.5) cover(0, length, () => addPlain(layers, building, frame, plan, tint, i === door, area, yards, storefront && height > SHOP + 2.6 ? SHOP + 0.9 : 0, cover))
      return
    }
    if (length < 2.6) return
    const found = storefront ? shopWindows(length, height) : openings(house, i, length, height, i === door)
    for (const one of found) if (yards.open(building, frame, one.u)) open(one, color)
  })
}

function addFlatRoof(plain: Chunks, building: Building, color: THREE.Color) {
  const top = building.floor + building.height + 0.03
  const batch = plain.at(...building.points[0])
  const flat = building.points.map(([x, z]) => new THREE.Vector2(x, z))
  for (const face of THREE.ShapeUtils.triangulateShape(flat, [])) {
    const [a, b, c] = face.map((i): Vec => [flat[i].x, top, flat[i].y])
    batch.triangle(a, b, c, [0, 1, 0], color)
  }
}

function addGable(plain: Chunks, ends: Chunks, building: Building, corners: Point[], roof: THREE.Color, tint: Tint) {
  const batch = plain.at(...building.points[0])
  const wall = ends.at(...building.points[0])
  const side = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])
  const [a, b, c, d] =
    side(corners[0], corners[1]) >= side(corners[1], corners[2])
      ? corners
      : [corners[1], corners[2], corners[3], corners[0]]
  const eave = building.floor + building.height
  const width = side(b, c)
  const rise = (building.ridge ?? building.height + 1.6) - building.height
  const middle = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
  const start = middle(a, d)
  const end = middle(b, c)
  const length = side(a, b) || 1
  const along: Point = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
  const across: Point = [(a[0] - d[0]) / (width || 1), (a[1] - d[1]) / (width || 1)]
  const over = 0.45
  const drop = (over * rise * 2) / (width || 1)
  const corner = (p: Point, s: number, t: number): Vec => [
    p[0] + along[0] * s * over + across[0] * t * over,
    eave - drop,
    p[1] + along[1] * s * over + across[1] * t * over,
  ]
  const ridge = (p: Point, s: number): Vec => [p[0] + along[0] * s * over, eave + rise, p[1] + along[1] * s * over]
  const up: Vec = [0, 1, 0]
  batch.quad(corner(a, -1, 1), corner(b, 1, 1), ridge(end, 1), ridge(start, -1), up, roof)
  batch.quad(corner(d, -1, -1), corner(c, 1, -1), ridge(end, 1), ridge(start, -1), up, roof)
  const at = (p: Point, y: number): Vec => [p[0], y, p[1]]
  wall.triangle(at(a, eave), at(d, eave), at(start, eave + rise), [-along[0], 0, -along[1]], tint)
  wall.triangle(at(b, eave), at(c, eave), at(end, eave + rise), [along[0], 0, along[1]], tint)
  for (const [p, q, side] of [[a, b, 1], [d, c, -1]] as const) {
    const [from, to] = [corner(p, -1, side), corner(q, 1, side)]
    wall.quad([from[0], from[1] - 0.16, from[2]], [to[0], to[1] - 0.16, to[2]], to, from, [across[0] * side, 0, across[1] * side], FASCIA)
  }
}

function addShell(layers: Layers, building: Building, shell: Shell, roof: THREE.Color, faces: Face[]) {
  const { points } = building
  const spot = points[0]
  const batch = layers.shingle.at(...spot)
  const faceAt = (x: number, z: number) => faces.find((_, edge) => nearestOnSegment(x, z, points[edge], points[(edge + 1) % points.length]).distance < 0.6) ?? faces[0]
  const at = (i: number): Vec => [shell.points[i][0], building.floor + shell.heights[i], shell.points[i][1]]
  for (let i = 0; i < shell.faces.length; i += 3) {
    batch.triangle(at(shell.faces[i]), at(shell.faces[i + 1]), at(shell.faces[i + 2]), [0, 1, 0], roof)
  }
  const wall = building.floor + building.height
  shell.rim.forEach((_, i) => {
    const a = at(i)
    const b = at((i + 1) % shell.rim.length)
    const out: Vec = [-(b[2] - a[2]), 0, b[0] - a[0]]
    const { skin, tint } = faceAt((a[0] + b[0]) / 2, (a[2] + b[2]) / 2)
    layers[skin].at(...spot).quad([a[0], wall - 0.05, a[2]], [b[0], wall - 0.05, b[2]], b, a, out, tint)
  })
}

const EAVE = 0.4

function addEaves(layers: Layers, building: Building, ring: Point[], shell: Shell, base: number, { slope, down, middle }: Section, roof: THREE.Color) {
  const batch = layers.shingle.at(...ring[0])
  const trim = layers.trim.at(...ring[0])
  const { points } = building
  const fall = (x: number, z: number) => -slope * Math.abs(x * down[0] + z * down[1] - middle)
  const turn = Math.sign(THREE.ShapeUtils.area(ring.map(([x, z]) => new THREE.Vector2(x, z)))) || 1
  ring.forEach((a, i) => {
    const next = (i + 1) % ring.length
    const b = ring[next]
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const outer = points.some((p, edge) => nearestOnSegment(x, z, p, points[(edge + 1) % points.length]).distance < 0.3)
    if (long < 0.3 || !outer) return
    const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
    const out: Point = [uz * turn, -ux * turn]
    const at = ([px, pz]: Point, corner: number): Vec => {
      const spot: Point = [px + out[0] * EAVE, pz + out[1] * EAVE]
      return [spot[0], base + shell.heights[corner] + fall(...spot) - fall(px, pz), spot[1]]
    }
    const [from, to] = [at(a, i), at(b, next)]
    batch.quad([a[0], base + shell.heights[i], a[1]], [b[0], base + shell.heights[next], b[1]], to, from, [0, 1, 0], roof)
    const under = ([px, py, pz]: Vec): Vec => [px, py - 0.16, pz]
    trim.quad(under(from), under(to), to, from, [out[0], 0, out[1]], FASCIA)
  })
}

const CLEAR: Pick<Yards, 'open'> = { open: () => true }
const LOWEST_WALL = 0.5
const BARE: Dress = (_edge, _part, _from, _to, work) => work()
const FIXED = coatOf(wallOf(0, WHOLE - 1))

function addTops(layers: Layers, building: Building, skin: Surface, tint: Tint, roof: THREE.Color, plan: Plan, sheet: [number, number]) {
  const style = plan.style === 'store' || plan.style === 'warehouse' ? 'grid' : plan.style
  building.tops?.forEach((top, i) => {
    const base = building.floor + top.base
    const height = top.height - top.base
    const part: Building = { ...building, id: `${building.id}^${i}`, points: top.points, floor: base, low: base, height, gable: null, tops: undefined, shell: top.shell && { ...top.shell, heights: top.shell.heights.map((high) => high - top.base) } }
    const own = top.wall ? new Tint(top.wall, FIXED) : tint
    const finish = top.material ? skinOf(finishOf(top.material) ?? skin, own) : skin
    const built = top.material === 'glass' ? 'glass' : style === 'glass' && top.material ? 'grid' : style
    const faces = top.points.map((): Face => ({ skin: finish, tint: own, alley: false }))
    if (height > LOWEST_WALL) addWalls(layers, part, faces, finish === 'wood', new Set(top.section ? top.points.keys() : []), CLEAR, -1, false, new Map(), sheet, new Map(), { style: built, tenants: [] }, BARE)
    if (part.shell) addShell(layers, part, part.shell, roof, faces)
    if (part.shell && top.section?.slope) addEaves(layers, building, top.points, part.shell, base, top.section, roof)
    if (!part.shell) addFlatRoof(layers.flat, part, roof)
  })
}

function findShops(data: TownData, matches: Map<Building, Place[]>) {
  const spots = [...matches.keys()].map((building) => middleOf(building))
  return new Set(
    data.buildings.filter((building) => {
      if (worship(building.use)) return false
      if (matches.has(building)) return true
      if (sloped(building)) return false
      const [x, z] = middleOf(building)
      return isShop(false, spots.filter(([sx, sz]) => Math.hypot(sx - x, sz - z) < NEIGHBORS).length)
    }),
  )
}

const sloped = ({ gable, shell, tops }: Building) => !!gable || !!shell || !!tops?.some(({ section }) => section?.slope)

function middleOf({ points }: Building): Point {
  return [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, z]) => sum + z, 0) / points.length]
}

function chooseFronts(data: TownData, shops: Set<Building>, colorOf: (building: Building) => string, colors: Map<string, string>, known: Front[], measured: Map<string, Shape>) {
  const found = new Map<string, Front[]>()
  const read = new Map(known.map((front) => [edgeKey(front.id, front.edge), front]))
  const streets = new NearRoads(data.roads.filter((road) => road.name && road.width >= 7), 45)
  data.buildings.forEach((building) => {
    if (building.gable || (building.eave && sloped(building)) || !shops.has(building)) return
    const { points } = building
    const [fronts, spare]: Front[][] = [[], []]
    points.forEach((a, edge) => {
      const b = points[(edge + 1) % points.length]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (length < NARROW) return
      const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      const road = streets.nearest(x, z)
      if (road.distance > 17 || road.distance < 1) return
      const facing = (-(b[1] - a[1]) * (road.x - x) + (b[0] - a[0]) * (road.z - z)) / (length * road.distance)
      const ahead = () => Array.from({ length: 17 }, (_, far) => streets.nearest(x - ((b[1] - a[1]) / length) * far, z + ((b[0] - a[0]) / length) * far).distance).some((gap) => gap < 1)
      if (facing < 0.85 && !ahead()) return
      const shape = measured.get(edgeKey(building.id, edge))
      const guess = guessFront(building, edge, colorOf(building), shape?.outline.length ? Math.max(building.height, usual(shape.outline) - building.floor) : building.height)
      const seen = read.get(edgeKey(building.id, edge))
      const front = { ...guess, ...seen, wall: colors.get(building.id) ?? seen?.wall ?? guess.wall, upper: seen?.upper.length ? seen.upper : guess.upper }
      const list = facing < 0.85 ? spare : fronts
      list.push(front)
    })
    if (fronts.length) found.set(building.id, streetFronts(building, fronts, data.buildings, spare))
  })
  return found
}

function blocksOf(buildings: Building[]) {
  const blocks = new Map<string, Block>()
  for (const [number, { points }] of buildings.entries()) {
    const key = points[0].map((at) => Math.floor(at / CHUNK)).join()
    const block = blocks.get(key) ?? { home: [Math.floor(points[0][0] / CHUNK) * CHUNK, Math.floor(points[0][1] / CHUNK) * CHUNK], low: [Infinity, Infinity], high: [-Infinity, -Infinity], buildings: [] }
    blocks.set(key, block)
    block.buildings.push(number)
    for (const point of points) for (const axis of [0, 1]) {
      block.low[axis] = Math.min(block.low[axis], point[axis])
      block.high[axis] = Math.max(block.high[axis], point[axis])
    }
  }
  return [...blocks.values()]
}

export async function addBuildings(
  scene: THREE.Object3D,
  data: TownData,
  ground: Ground,
  matches: Map<Building, Place[]>,
  colors: Map<string, string>,
  known: Front[],
  shapes: Shape[],
  materials: Materials,
  paint: PaintSheet | null,
  photos: WallPhoto[],
  start: Point,
) {
  const hung: Hung = new Map(photos.map((view) => [edgeKey(data.buildings[view.building].id, view.edge), view]))
  const plainer = new Map<number, Set<number>>()
  const painted = new Map((paint?.walls ?? []).map((wall) => [edgeKey(wall.id, wall.edge), wall]))
  const sheet = paint?.size ?? [1, 1]
  const surfaces: Surface[] = [...SURFACES, 'trim']
  const shops = findShops(data, matches)
  const measuredFor = (shop: boolean) => data.buildings.filter((building) => shops.has(building) === shop && colors.has(building.id)).map((building) => colors.get(building.id)!)
  const palettes = { shop: townColors(measuredFor(true), SHOP_WALLS), house: townColors(measuredFor(false), HOUSE_WALLS) }
  const colorOf = (building: Building) => colors.get(building.id) ?? pick(shops.has(building) ? palettes.shop : palettes.house, building.seed, 30)
  const measured = new Map(shapes.map((shape) => [edgeKey(shape.id, shape.edge), shape]))
  const fronts = chooseFronts(data, shops, colorOf, colors, known, measured)
  const seen = new Map<string, Front>()
  for (const front of known) if (!seen.has(front.id)) seen.set(front.id, front)
  const yards = new Yards(data.buildings)
  const streets = new NearRoads(data.roads.filter((road) => road.width >= 4), 45)
  const distant = new NearRoads(data.roads.filter((road) => road.name && road.width >= 7), FAR)
  const put = (number: number, layers: Layers, ledger: Ledger) => {
    const building = data.buildings[number]
    if (airy(building)) return
    const own = (fronts.get(building.id) ?? []).filter((front) => !hung.has(edgeKey(building.id, front.edge)))
    const shop = shops.has(building)
    const row = !sloped(building)
    const read = seen.get(building.id)
    const roof = new THREE.Color(building.roof)
    const area = Math.abs(THREE.ShapeUtils.area(building.points.map(([x, z]) => new THREE.Vector2(x, z))))
    const inside = matches.get(building) ?? []
    const crowned = !!building.tops?.length && building.tops.every(({ shell, scanned }) => (shell || scanned) && (!scanned || worship(building.use)))
    const style = styleOf({ height: building.height, area, pitched: !row, use: building.use ?? null, tenants: worship(building.use) ? 0 : inside.length, color: colors.get(building.id) ?? null, material: building.material, roll: roll(building.seed, 40), crowned })
    const hall = style === 'hall'
    const tint = new Tint(colors.get(building.id) ?? own[0]?.wall ?? read?.wall ?? brickOf(building) ?? (hall ? pick(HALL_WALLS, building.seed, 30) : colorOf(building)), coatOf(wallOf(number, WHOLE)))
    const guess = hall ? (area >= GRAND ? 'stone' : 'wood') : shop ? (building.seed % 5 < 2 ? 'brick' : 'stucco') : pick(row ? ROW_SKINS : SKINS, building.seed, 31)
    const skin = skinOf(own[0]?.material ?? finishOf(building.material) ?? read?.material ?? guess, tint)
    const nearby = style === 'home' ? streets : distant
    const limit = style === 'home' ? 45 : FAR
    let door = -1
    if (!own.length) {
      let best = 0
      building.points.forEach((a, edge) => {
        const b = building.points[(edge + 1) % building.points.length]
        const length = Math.hypot(b[0] - a[0], b[1] - a[1])
        const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        const road = nearby.nearest(x, z)
        const facing = (-(b[1] - a[1]) * (road.x - x) + (b[0] - a[0]) * (road.z - z)) / (length * Math.max(road.distance, 0.1))
        const score = facing > 0.6 && road.distance < limit ? facing * Math.min(length, style === 'home' ? 12 : 60) : 0
        if (score > best) [best, door] = [score, edge]
      })
    }
    const plan: Plan = { style, tenants: [] }
    const alleys = shop && row ? alleyEdges(building, data.buildings) : new Set<number>()
    const base = style === 'home' || own.length ? skin : skin === 'wood' ? 'stucco' : skin
    const plains = new Set([tint.key])
    if (!plainer.has(number)) plainer.set(number, plains)
    const faces = building.points.map((_, edge): Face => {
      const coat = coatOf(wallOf(number, edge))
      const seen = hung.get(edgeKey(building.id, edge))?.color
      const color = seen && evened(seen)
      if (alleys.has(edge)) {
        const side = color ? { skin: sideSkin(color), color } : alleyWall(building.seed, `#${tint.getHexString()}`)
        if (side.skin === 'painted') plains.add(coat)
        return { skin: side.skin, tint: new Tint(side.color, coat), alley: true }
      }
      if (!color) plains.add(coat)
      return { skin: base, tint: new Tint(color ?? tint, coat), alley: false }
    })
    const dress: Dress = (edge, part, from, to, work, low) => ledger.during({ wall: wallOf(number, edge), part, from, to, low }, work)
    if (door >= 0 && style === 'store') {
      const [a, b] = [building.points[door], building.points[(door + 1) % building.points.length]]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      plan.tenants = shareFront(inside.map(({ name, at }) => ({ name, at: ((at[0] - a[0]) * (b[0] - a[0]) + (at[1] - a[1]) * (b[1] - a[1])) / length })), length)
    }
    const storefront = own.length > 0 && building.height > SHOP + 2.6
    addWalls(layers, building, faces, base === 'wood', new Set(own.map((front) => front.edge)), yards, door, storefront, painted, sheet, hung, plan, dress)
    if (building.gable) addGable(layers.shingle, layers[skin], building, building.gable, roof, tint)
    else if (building.shell && !own.length) addShell(layers, building, building.shell, roof, faces)
    else addFlatRoof(layers.flat, building, roof)
    addTops(layers, building, own.length && skin === 'wood' ? 'stucco' : skin, tint, roof, plan, sheet)
    const floorAt = (edge: number) => {
      const a = building.points[edge]
      const b = building.points[(edge + 1) % building.points.length]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const x = (a[0] + b[0]) / 2 - ((b[1] - a[1]) / length) * 1.2
      const z = (a[1] + b[1]) / 2 + ((b[0] - a[0]) / length) * 1.2
      return ground.at(x, z) + 0.29
    }
    for (const front of own) {
      const floor = floorAt(front.edge)
      const shape = measured.get(edgeKey(building.id, front.edge)) ?? null
      dress(front.edge, 'dressing', 0, Infinity, () => buildFront(layers, building, front, wallOf(number, front.edge), floor, shape, painted.get(edgeKey(building.id, front.edge)) ?? null, sheet))
    }
    building.points.forEach((_, edge) => {
      const shape = measured.get(edgeKey(building.id, edge))
      const photo = hung.get(edgeKey(building.id, edge))
      if (!shape?.covers.length) return
      const porches = () => addPorches(layers, building, photo || row ? { ...shape, offset: 0 } : shape, wallOf(number, edge), floorAt(edge), roof, photo?.shades.map((shade) => shade && brightened(shade, photo.gain ?? 1)))
      if (photo || !own.length) porches()
      else dress(edge, 'spare', 0, Infinity, porches)
    })
  }
  const { material: glass, lit } = roomGlass()
  const pane = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, metalness: 0.75, emissive: '#ffcf8a', emissiveIntensity: 0 })
  pane.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 paint;\nvarying float vHome;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHome = paint.x;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHome;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vHome;')
  }
  pane.customProgramCacheKey = () => 'window'
  const raise = async ({ buildings, home }: Block, level: number, rest: () => Promise<void>): Promise<Raised> => {
    const [body, ledger] = [new THREE.Group(), new Ledger()]
    const layers = Object.fromEntries([...surfaces, 'glass', 'pane'].map((name) => [name, new Chunks(name === 'trim' ? DETAILED : undefined, ledger, level, home)])) as Layers
    for (const number of buildings) {
      put(number, layers, ledger)
      await rest()
    }
    const sharpen: Raised['sharpen'][] = []
    for (const [name, material, casts] of [...surfaces.map((name) => [name, materials[name], true] as const), ['glass', glass, false], ['pane', pane, false]] as const) {
      sharpen.push(layers[name].addTo(body, material, casts))
      await rest()
    }
    return { body, ledger, sharpen: (x, z) => sharpen.forEach((each) => each(x, z)) }
  }
  const blocks = new Blocks(blocksOf(data.buildings), scene, raise, send, turn)
  await blocks.fill(...start, breathe)
  const glow = (night: boolean) => {
    lit.value = night ? 1 : 0
    pane.emissiveIntensity = night ? 0.35 : 0
  }
  const detail = (x: number, z: number) => blocks.update(x, z)
  const settled = (x: number, z: number) => blocks.fill(x, z, breathe)
  const hang = (photo: WallPhoto) => {
    const { building, edge, span, bottom, color, shades } = photo
    const wall = wallOf(building, edge)
    plainer.get(building)?.delete(coatOf(wall))
    blocks.change(building, `wall ${wall}`, (ledger) => {
      ledger.swap(wall, span, (from, to) => bottom + reachOver(photo, from, to) - data.buildings[building].floor)
      ledger.paint(coatOf(wall), evened(color))
      for (const [i, shade] of shades.entries()) if (shade) ledger.paint(coatOf(wall, i + 1), brightened(shade, photo.gain ?? 1))
    })
  }
  const recolor = (building: number, color: string) => {
    const coats = [...(plainer.get(building) ?? [])]
    blocks.change(building, 'color', (ledger) => {
      for (const coat of coats) ledger.paint(coat, color)
    })
  }
  return { glow, detail, settled, hang, recolor }
}
