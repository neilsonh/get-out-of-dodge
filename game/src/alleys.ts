import { inside } from './inside.ts'
import { pick, roll, stories, type Opening } from './houses.ts'
import type { Building } from './town'

const TIGHT = 9
const STEP = 0.5
const WIDE = 4.5
export const NARROW = 3

type Block = Pick<Building, 'points'>

export function span({ points }: Block, edge: number) {
  const [a, b] = [points[edge], points[(edge + 1) % points.length]]
  return Math.hypot(b[0] - a[0], b[1] - a[1])
}

export function opposite({ points }: Block, edge: number, others: Block[]) {
  const [a, b] = [points[edge], points[(edge + 1) % points.length]]
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const out = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length]
  const gaps = [0.2, 0.5, 0.8].map((along) => {
    const [x, z] = [a[0] + (b[0] - a[0]) * along, a[1] + (b[1] - a[1]) * along]
    for (let far = STEP; far <= TIGHT; far += STEP) {
      if (others.some((other) => inside(other.points, x + out[0] * far, z + out[1] * far))) return far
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
