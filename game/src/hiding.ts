import type { Point } from './town'

export const [CLOSEST, FARTHEST] = [60, 260]
const BACK = 1.7
const WAYS = 16
const TRIES = 6000
const WANTED = 12

export interface Nook {
  at: Point
  turn: number
}

export function nooks(from: Point, wall: (x: number, z: number) => boolean, free: (at: Point) => boolean, exposed: (at: Point) => boolean, luck: () => number = Math.random): Nook[] {
  const found: Nook[] = []
  for (let i = 0; i < TRIES && found.length < WANTED; i++) {
    const [turn, far] = [luck() * Math.PI * 2, CLOSEST + luck() * (FARTHEST - CLOSEST)]
    const at: Point = [from[0] + Math.sin(turn) * far, from[1] + Math.cos(turn) * far]
    if (wall(...at) || !free(at)) continue
    const backs = Array.from({ length: WAYS }, (_, k) => (k / WAYS) * Math.PI * 2).filter((way) => wall(at[0] + Math.sin(way) * BACK, at[1] + Math.cos(way) * BACK))
    if (!backs.length || exposed(at)) continue
    const [x, z] = [backs.reduce((sum, way) => sum + Math.sin(way), 0), backs.reduce((sum, way) => sum + Math.cos(way), 0)]
    if (Math.hypot(x, z) > 0.5) found.push({ at, turn: Math.atan2(-x, -z) })
  }
  return found
}
