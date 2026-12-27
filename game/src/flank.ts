import type { Point } from './town'

const WIDEST = 9
const SHARE = 0.55
const NEAR = 2.5

export const around = (from: Point, to: Point, lane: number): Point => {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]]
  const away = Math.hypot(dx, dz)
  if (away < NEAR) return to
  const out = lane * Math.min(WIDEST, (away - NEAR) * SHARE)
  return [to[0] + (dz / away) * out, to[1] - (dx / away) * out]
}

const bearing = (from: Point, [x, z]: Point) => Math.atan2(x - from[0], z - from[1])

export function clearance(middle: Point, spot: Point, others: Point[]) {
  const at = bearing(middle, spot)
  return others.reduce((least, other) => {
    const off = bearing(middle, other) - at
    return Math.min(least, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))))
  }, Math.PI)
}
