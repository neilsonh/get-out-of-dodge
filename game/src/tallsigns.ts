import type { Point, Road } from './town'

const WIDEST_GAP = 130
const BACK = 24
const BUSY = 14
const APART = 42

export interface TallSign {
  x: number
  z: number
  angle: number
  names: string[]
}

export interface Shopfront {
  middle: Point
  names: string[]
}

function nearestSpot([x, z]: Point, roads: Pick<Road, 'points' | 'width'>[]) {
  let best = { distance: Infinity, x: 0, z: 0, dx: 0, dz: 0, width: 0 }
  for (const { points, width } of roads) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      const [ex, ez] = [b[0] - a[0], b[1] - a[1]]
      const length = Math.hypot(ex, ez)
      if (length < 0.01) continue
      const t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (z - a[1]) * ez) / length ** 2))
      const [px, pz] = [a[0] + ex * t, a[1] + ez * t]
      const distance = Math.hypot(x - px, z - pz) - width / 2
      if (distance < best.distance) best = { distance, x: px, z: pz, dx: ex / length, dz: ez / length, width }
    }
  }
  return best
}

export function tallSigns(shops: Shopfront[], roads: Pick<Road, 'points' | 'width' | 'name'>[], clear: (x: number, z: number) => boolean): TallSign[] {
  const busy = roads.filter((road) => road.name && road.width >= BUSY)
  const placed: TallSign[] = []
  for (const { middle, names } of [...shops].sort((a, b) => b.names.length - a.names.length)) {
    if (!names.length) continue
    const road = nearestSpot(middle, busy)
    if (road.distance < BACK || road.distance > WIDEST_GAP) continue
    const away = Math.hypot(middle[0] - road.x, middle[1] - road.z)
    const out = road.width / 2 + 4.5
    const [x, z] = [road.x + ((middle[0] - road.x) / away) * out, road.z + ((middle[1] - road.z) / away) * out]
    if (!clear(x, z) || placed.some((sign) => Math.hypot(sign.x - x, sign.z - z) < APART)) continue
    placed.push({ x, z, angle: Math.atan2(road.dx, road.dz), names: [...new Set(names)].slice(0, 4) })
  }
  return placed
}
