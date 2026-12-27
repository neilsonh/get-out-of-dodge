import { inside } from './inside.ts'
import type { Building, Point, Road } from './town'

const OPEN = new Set(['roof', 'carport', 'carports', 'shelter', 'canopy'])
const TALLEST = 8
const APART = 4
const [LONGEST, INSET] = [10, 1]
export const PILLAR = 0.16

const RAILS = new Set(['standard_gauge', 'narrow_gauge', 'broad_gauge', 'tram', 'light_rail', 'subway', 'funicular', 'monorail'])

export const drivable = ({ width, kind }: Pick<Road, 'width' | 'kind'>) => width >= 5 && !RAILS.has(kind)

export const airy = ({ use, height }: Pick<Building, 'use' | 'height'>) => OPEN.has(use ?? '') && height <= TALLEST

export function pillars({ points }: Pick<Building, 'points'>, others: Pick<Building, 'points'>[]): Point[] {
  const middle: Point = [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, z]) => sum + z, 0) / points.length]
  const rim = points.flatMap((a, i): Point[] => {
    const b = points[(i + 1) % points.length]
    const parts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / LONGEST))
    return Array.from({ length: parts }, (_, k): Point => [a[0] + ((b[0] - a[0]) * k) / parts, a[1] + ((b[1] - a[1]) * k) / parts])
  })
  const found: Point[] = []
  for (const [x, z] of rim) {
    const away = Math.hypot(middle[0] - x, middle[1] - z) || 1
    const pull = Math.min(INSET, away * 0.3) / away
    const at: Point = [x + (middle[0] - x) * pull, z + (middle[1] - z) * pull]
    if (found.some((other) => Math.hypot(other[0] - at[0], other[1] - at[1]) < Math.min(APART, away * 0.7))) continue
    if (others.some((other) => inside(other.points, ...at))) continue
    found.push(at)
  }
  return found
}

export const pillarBox = ([x, z]: Point): { points: Point[] } => ({ points: [[x - PILLAR, z - PILLAR], [x + PILLAR, z - PILLAR], [x + PILLAR, z + PILLAR], [x - PILLAR, z + PILLAR]] })
