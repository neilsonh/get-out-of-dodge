import type { Point } from './town'

export const PLANT = { long: 1.7, touch: 0.94, set: 1.06, let: 1.12 }
export const TRIP = { far: 3, half: 0.62 }
export const BURST = { far: 8, half: 0.85, most: 1500 }
const CROWD = { near: 1.3, far: 4.5, coming: 10, most: 3 }
const AHEAD = [0.68, 0.56]
const WIDE = 0.17
const APART = 0.45
const TALL = 1.6

export interface Mine {
  x: number
  y: number
  z: number
  way: Point
}

export interface Lot {
  solid: (x: number, z: number) => boolean
  walled: (x: number, z: number, radius: number) => boolean
  open: (from: Point, to: Point) => boolean
  street: (x: number, z: number) => boolean
}

const smooth = (share: number) => {
  const part = Math.min(1, Math.max(0, share))
  return part * part * (3 - 2 * part)
}

export const during = (now: number, from: number, to: number) => smooth((now - from) / (to - from))
export const down = (now: number) => during(now, 0.05, 0.6) * (1 - during(now, PLANT.let + 0.02, PLANT.long))
export const reached = (now: number) => during(now, 0, 0.16) * (1 - during(now, PLANT.let + 0.12, PLANT.long - 0.06))

export function faces({ x, z, way }: Omit<Mine, 'y'>, px: number, pz: number, far: number, half: number) {
  const [dx, dz] = [px - x, pz - z]
  const away = Math.hypot(dx, dz)
  return away < far && dx * way[0] + dz * way[1] > away * Math.cos(half)
}

export const tripped = (mine: Mine, { x, y, z }: { x: number; y: number; z: number }, clear: (from: Point, to: Point) => boolean) => Math.abs(y - mine.y) < TALL && faces(mine, x, z, TRIP.far, TRIP.half) && clear([mine.x, mine.z], [x, z])

export function patient(mine: Mine, train: { x: number; z: number }[]) {
  const within = (far: number) => train.filter(({ x, z }) => faces(mine, x, z, far, BURST.half)).length
  return within(CROWD.near) === 0 && within(CROWD.far) < CROWD.most && within(CROWD.coming) > within(CROWD.far)
}

export function spotFor([x, z]: Point, yaw: number, lot: Lot, laid: { x: number; z: number }[]): { x: number; z: number; way: Point } | null {
  const way: Point = [-Math.sin(yaw), -Math.cos(yaw)]
  for (const far of AHEAD) {
    const [mx, mz] = [x + way[0] * far, z + way[1] * far]
    if (lot.solid(mx, mz) || lot.walled(mx, mz, WIDE) || lot.street(mx, mz) || !lot.open([x, z], [mx, mz]) || laid.some((other) => Math.hypot(other.x - mx, other.z - mz) < APART)) continue
    return { x: mx, z: mz, way }
  }
  return null
}

export function lean(at: (x: number, z: number) => number, x: number, z: number, reach = 0.2): [number, number, number] {
  const [dx, dz] = [(at(x + reach, z) - at(x - reach, z)) / (reach * 2), (at(x, z + reach) - at(x, z - reach)) / (reach * 2)]
  const long = Math.hypot(dx, 1, dz)
  return [-dx / long, 1 / long, -dz / long]
}
