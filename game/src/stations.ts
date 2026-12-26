import { tradeOf } from './goods.ts'
import type { Place, Point } from './town'

const SEARCH = 32
const APART = 45
const HALF = 1.3

export function pumpSpots(places: Place[], free: (x: number, z: number) => boolean, toRoad: (x: number, z: number) => number): Point[] {
  const found: Point[] = []
  for (const { at, kind, what, name } of places) {
    if (tradeOf(kind, what, name) !== 'gas' || found.some(([x, z]) => Math.hypot(x - at[0], z - at[1]) < APART)) continue
    let best: { spot: Point; score: number } | null = null
    for (let ring = 0; ring <= SEARCH; ring += 2) {
      const count = Math.max(1, Math.round(ring * 1.5))
      for (let i = 0; i < count; i++) {
        const turn = (i / count) * Math.PI * 2
        const spot: Point = [at[0] + Math.sin(turn) * ring, at[1] + Math.cos(turn) * ring]
        const score = ring + toRoad(...spot) * 0.6
        if (best && score >= best.score) continue
        const open = [-2, -1, 0, 1, 2].every((dx) => [-2, -1, 0, 1, 2].every((dz) => free(spot[0] + dx * HALF, spot[1] + dz * HALF)))
        if (open) best = { spot, score }
      }
    }
    if (best) found.push(best.spot)
  }
  return found
}
