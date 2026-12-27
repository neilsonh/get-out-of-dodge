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

const STICKS = 0.8
const TRIES = 13

export function opening(mine: number, taken: number[], wide: number, free: (bearing: number) => boolean) {
  const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))
  for (let i = 0; i <= TRIES; i++) {
    for (const side of i ? [1, -1] : [1]) {
      const off = (side * i * Math.PI) / TRIES
      if (taken.every((other) => apart(mine + off, other) >= wide) && free(mine + off)) return off
    }
  }
  return null
}

export function longest(waits: number[], leaving: number, patience: number) {
  const most = Math.max(...waits)
  return most > patience && leaving < Math.ceil(waits.filter((waited) => waited > patience).length / 2) ? waits.indexOf(most) : -1
}

export function parted([x, z]: Point, others: { x: number; z: number; room: number; share: number }[], most: number): Point {
  let [px, pz] = [0, 0]
  for (const { x: ox, z: oz, room, share } of others) {
    const [dx, dz] = [x - ox, z - oz]
    const gap = Math.hypot(dx, dz)
    if (gap >= room || gap < 0.001) continue
    px += (dx / gap) * (room - gap) * share
    pz += (dz / gap) * (room - gap) * share
  }
  const long = Math.hypot(px, pz)
  const part = long > most ? most / long : 1
  return [px * part, pz * part]
}

const [LEFT, FLEEING] = [24, 0.8]

export function outrun(drift: Point, look: Point, cop: Point) {
  const [fled, away] = [Math.hypot(...drift), Math.hypot(...cop)]
  const along = (way: Point) => way[0] * cop[0] + way[1] * cop[1]
  return fled > FLEEING && away > LEFT && along(drift) < -0.6 * fled * away && along(look) < 0
}

export function edge([x, z]: Point, angle: number, ahead: number, across: number, [px, pz]: Point): Point {
  const [fx, fz] = [Math.sin(angle), Math.cos(angle)]
  const inside = (value: number, most: number) => Math.min(most, Math.max(-most, value))
  const along = inside((px - x) * fx + (pz - z) * fz, ahead)
  const over = inside((px - x) * fz - (pz - z) * fx, across)
  return [x + fx * along + fz * over, z + fz * along - fx * over]
}

export class Side {
  private sign = 1
  private left = 0

  pick(sign: number, delta: number) {
    this.left -= delta
    if (this.left > 0 || !sign || sign === this.sign) return this.sign
    this.left = STICKS
    return (this.sign = sign)
  }
}
