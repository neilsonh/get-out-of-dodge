import { inside } from './inside.ts'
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
