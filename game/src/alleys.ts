import { inside } from './inside.ts'
import { pick, roll, stories, type Opening } from './houses.ts'
import type { Building } from './town'

const TIGHT = 9
const STEP = 0.5
const WIDE = 4.5
export const NARROW = 3

type Block = Pick<Building, 'points'>

const boxes = new WeakMap<Block['points'], [number, number, number, number]>()

function bounds({ points }: Block) {
  let box = boxes.get(points)
  if (!box) {
    const [xs, zs] = [points.map(([x]) => x), points.map(([, z]) => z)]
    box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
    boxes.set(points, box)
  }
  return box
}

export function span({ points }: Block, edge: number) {
  const [a, b] = [points[edge], points[(edge + 1) % points.length]]
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}

export function opposite({ points }: Block, edge: number, others: Block[]) {
  const [a, b] = [points[edge], points[(edge + 1) % points.length]]
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const out = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length]
  const [left, right] = [Math.min(a[0], b[0]) - TIGHT, Math.max(a[0], b[0]) + TIGHT]
  const [back, front] = [Math.min(a[1], b[1]) - TIGHT, Math.max(a[1], b[1]) + TIGHT]
  const close = others.filter((other) => {
    const [x0, z0, x1, z1] = bounds(other)
    return x1 > left && x0 < right && z1 > back && z0 < front
  })
  const gaps = [0.2, 0.5, 0.8].map((along) => {
    const [x, z] = [a[0] + (b[0] - a[0]) * along, a[1] + (b[1] - a[1]) * along]
    for (let far = STEP; far <= TIGHT; far += STEP) {
      if (close.some((other) => inside(other.points, x + out[0] * far, z + out[1] * far))) return far
    }
    return Infinity
  })
  return gaps.sort((one, two) => one - two)[1]
}

export function streetFronts<T extends { edge: number }>(building: Building, fronts: T[], others: Building[], spare: T[] = []) {
  const [x, z] = building.points[0]
  const near = others.filter((other) => other !== building && Math.abs(other.points[0][0] - x) < 120 && Math.abs(other.points[0][1] - z) < 120)
  const wide = fronts.filter(({ edge }) => span(building, edge) >= WIDE)
  const open = (some: T[]) => some.filter(({ edge }) => opposite(building, edge, near) === Infinity)
  return [open(wide), open(fronts), open(spare), wide].find((some) => some.length) ?? []
}

const BRICKS = ['#8a5140', '#7c4a3b', '#96634d', '#8b5d4a']
const STONES = ['#8f8778', '#7f776a', '#9b907d']

export interface SideWall {
  skin: 'brick' | 'stone' | 'stucco'
  color: string
  alley: boolean
}

const COARSE = 0.055
const PALE = 200

export function sideWall(color: string, grain = 0, alley = true): SideWall {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  const rough = grain > COARSE && red < PALE ? 'stone' : 'stucco'
  return { skin: red > green * 1.3 && red > blue * 1.45 ? 'brick' : rough, color, alley }
}

export function plainTone(front: string, side?: string) {
  if (!side) return front
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(front.slice(at, at + 2), 16))
  return Math.max(green, blue) > red * 1.08 ? side : front
}

export function alleyWall(seed: number): SideWall {
  const brick = roll(seed, 80) < 0.6
  return { skin: brick ? 'brick' : 'stone', color: pick(brick ? BRICKS : STONES, seed, 81), alley: true }
}

export function alleyEdges(building: Building, others: Building[]) {
  const [x, z] = building.points[0]
  const near = others.filter((other) => other !== building && Math.abs(other.points[0][0] - x) < 120 && Math.abs(other.points[0][1] - z) < 120)
  return new Set(building.points.flatMap((_, edge) => {
    const gap = opposite(building, edge, near)
    return span(building, edge) >= WIDE && gap > 1.5 && gap <= TIGHT ? [edge] : []
  }))
}

export function alleyOpenings(seed: number, length: number, height: number): Opening[] {
  const count = Math.floor(length / 5.5)
  const back = count > 1 ? Math.floor(roll(seed, 82) * count) : -1
  return Array.from({ length: count }, (_, i) => i).flatMap((i): Opening[] => {
    const u = ((i + 0.5) * length) / count
    return Array.from({ length: stories(height) }, (_, row): Opening | null => {
      if (!row && i === back) return { kind: 'door', u, wide: 1.05, bottom: 0, top: 2.15, shutters: false }
      const bottom = 1.5 + row * 3.1
      if (bottom + 1.25 > height - 0.3 || roll(seed, 90 + i * 7 + row) < (row ? 0.15 : 0.45)) return null
      return { kind: 'window', u, wide: 0.85, bottom, top: bottom + 1.25, shutters: false }
    }).filter((one) => one !== null)
  })
}

export type Leftover = 'dumpster' | 'planter' | 'crates' | 'table'

export const FOOTPRINT: Record<Leftover, [wide: number, deep: number]> = { dumpster: [1.9, 1.1], planter: [1.2, 0.5], crates: [1.1, 0.8], table: [1.5, 1.9] }
const PASSABLE = 5
const EVERY = 7
const APART = 5
const CLEARANCE = 0.12
const LIVED_IN = 0.6

export interface Piece {
  kind: Leftover
  x: number
  z: number
  angle: number
  points: [number, number][]
}

export function leftovers(shops: { building: Building; food: boolean }[], buildings: Building[], blocked: (x: number, z: number) => boolean) {
  const pieces: Piece[] = []
  for (const { building, food } of shops) {
    const [x0, z0] = building.points[0]
    const near = buildings.filter((other) => other !== building && Math.abs(other.points[0][0] - x0) < 120 && Math.abs(other.points[0][1] - z0) < 120)
    for (const edge of alleyEdges(building, buildings)) {
      if (opposite(building, edge, near) < PASSABLE) continue
      const [a, b] = [building.points[edge], building.points[(edge + 1) % building.points.length]]
      const length = span(building, edge)
      const [dx, dz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
      const door = alleyOpenings(building.seed + edge, length, building.height).find(({ kind }) => kind === 'door')
      const count = Math.floor(length / EVERY)
      for (let i = 0; i < count; i++) {
        const luck = roll(building.seed + edge, 120 + i * 3)
        if (luck > LIVED_IN) continue
        const kind = pick<Leftover>(food ? ['table', 'planter', 'table', 'dumpster'] : ['dumpster', 'crates', 'planter'], building.seed + edge, 121 + i * 3)
        const [wide, deep] = FOOTPRINT[kind]
        const along = ((i + 0.5) * length) / count
        if (door && Math.abs(door.u - along) < wide / 2 + door.wide) continue
        const out = deep / 2 + CLEARANCE
        const [x, z] = [a[0] + dx * along - dz * out, a[1] + dz * along + dx * out]
        const corner = (s: number, t: number): [number, number] => [x + (dx * s * wide - dz * t * deep) / 2, z + (dz * s * wide + dx * t * deep) / 2]
        const points = [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)]
        if ([[x, z], ...points].some(([px, pz]) => blocked(px, pz) || near.some((other) => inside(other.points, px, pz)))) continue
        if (pieces.some((other) => Math.hypot(other.x - x, other.z - z) < APART)) continue
        pieces.push({ kind, x, z, angle: Math.atan2(-dz, dx), points })
      }
    }
  }
  return pieces
}
