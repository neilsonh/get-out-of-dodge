import { tradeOf, type Trade } from './goods.ts'
import type { Place, Point } from './town'

type Free = (x: number, z: number) => boolean
type Distance = (x: number, z: number) => number

function openSpots(places: Place[], trade: Trade, free: Free, toRoad: Distance, { search, apart, half, pull }: { search: number; apart: number; half: number; pull: number }) {
  const found: { name: string; spot: Point }[] = []
  for (const { at, kind, what, name } of places) {
    if (tradeOf(kind, what, name) !== trade || found.some(({ spot: [x, z] }) => Math.hypot(x - at[0], z - at[1]) < apart)) continue
    let best: { spot: Point; score: number } | null = null
    for (let ring = 0; ring <= search && (!best || ring < best.score); ring += 2) {
      const count = Math.max(1, Math.round(ring * 1.5))
      for (let i = 0; i < count; i++) {
        const turn = (i / count) * Math.PI * 2
        const spot: Point = [at[0] + Math.sin(turn) * ring, at[1] + Math.cos(turn) * ring]
        const score = ring + toRoad(...spot) * pull
        if (best && score >= best.score) continue
        const open = [-2, -1, 0, 1, 2].every((dx) => [-2, -1, 0, 1, 2].every((dz) => free(spot[0] + dx * half, spot[1] + dz * half)))
        if (open) best = { spot, score }
      }
    }
    if (best) found.push({ name, spot: best.spot })
  }
  return found
}

export const pumpSpots = (places: Place[], free: Free, toRoad: Distance) => openSpots(places, 'gas', free, toRoad, { search: 32, apart: 45, half: 1.3, pull: 0.6 }).map(({ spot }) => spot)

export const gateSpots = (places: Place[], free: Free, toRoad: Distance) => openSpots(places, 'army', free, toRoad, { search: 120, apart: 160, half: 1.5, pull: 2 })
