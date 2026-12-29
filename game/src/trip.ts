import type { Part } from './fittings'
import type { Gun, Headline, Melee, Perk, Thrown } from './goods'
import type { Sales } from './pantry'
import type { Point } from './town'

export const STAY = 3
export const LOCKED = 0.45
export const BURN = 300
export const LEAVE = 2
const HOTTEST = 5

export const gasIn = (luck: number) => (luck < 0.15 ? 0 : Math.round(4 + ((luck - 0.15) / 0.85) ** 2 * 86))

export const warmed = (heat: number, stayed: number) => (stayed < STAY ? Math.min(HOTTEST, heat + 1) : 0)

export const SEARCH = 110

export function rough([x, z]: Point, size: number, luck: () => number = Math.random): Point {
  const [turn, off] = [luck() * Math.PI * 2, SEARCH * (0.35 + luck() * 0.45)]
  const keep = (value: number) => Math.min(size / 2, Math.max(-size / 2, value))
  return [keep(x + Math.sin(turn) * off), keep(z + Math.cos(turn) * off)]
}

export interface Pack {
  round: number
  downed: number
  money: number
  melee: Melee
  guns: { gun: Gun; loaded: number; spare: number; tuned: boolean; parts?: Part[] }[]
  held: Gun | null
  thrown: Record<Thrown, number>
  boards: number
  bag: string[]
  sales?: Sales
  revive: boolean
  perks: Perk[]
  gas: number
  car: { design: number; color: string; health?: number } | null
  can: number | null
  room: number
  stayed: number
  heat: number
  towns: number
  first: boolean
  night: boolean
  from?: Spot | null
  start?: Spot
  driven?: number
  crossed?: string
  leaving?: boolean
  seed?: number
  promise?: Headline | null
  ahead?: Headline[]
}

export interface Spot {
  label: string
  lon: number
  lat: number
}

export class Roads {
  readonly side: number
  private open: Uint8Array

  private size: number

  constructor(size: number, solid: (x: number, z: number) => boolean, starts: Point[]) {
    this.size = size
    this.side = Math.ceil(size)
    const { side } = this
    const blocked = new Uint8Array(side * side)
    for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) blocked[r * side + c] = Number(solid(c + 0.5 - size / 2, r + 0.5 - size / 2))
    const wide = (c: number, r: number) => {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const [nc, nr] = [c + dc, r + dr]
        if (nc >= 0 && nr >= 0 && nc < side && nr < side && blocked[nr * side + nc]) return false
      }
      return true
    }
    this.open = new Uint8Array(side * side)
    const queue: number[] = []
    const visit = (c: number, r: number) => {
      if (c < 0 || r < 0 || c >= side || r >= side || this.open[r * side + c] || !wide(c, r)) return
      this.open[r * side + c] = 1
      queue.push(r * side + c)
    }
    for (const at of starts) visit(...this.cell(at))
    for (let i = 0; i < queue.length; i++) {
      const [c, r] = [queue[i] % side, Math.floor(queue[i] / side)]
      visit(c + 1, r)
      visit(c - 1, r)
      visit(c, r + 1)
      visit(c, r - 1)
    }
  }

  private cell([x, z]: Point): Point {
    return [Math.floor(x + this.size / 2), Math.floor(z + this.size / 2)]
  }

  leads([x, z]: Point) {
    const [c, r] = this.cell([x, z])
    return c >= 0 && r >= 0 && c < this.side && r < this.side && this.open[r * this.side + c] === 1
  }
}

export function exits(roads: { points: Point[] }[], size: number): Point[] {
  const limit = size / 2 - 10
  const found: Point[] = []
  for (const { points } of roads) {
    points.slice(1).forEach((b, i) => {
      const a = points[i]
      const long = Math.hypot(b[0] - a[0], b[1] - a[1])
      for (let along = 0; along <= long; along += 2) {
        const at: Point = [a[0] + ((b[0] - a[0]) * along) / (long || 1), a[1] + ((b[1] - a[1]) * along) / (long || 1)]
        const edge = Math.max(Math.abs(at[0]), Math.abs(at[1]))
        if (edge < limit || edge > size / 2 - 3) continue
        if (found.every(([x, z]) => Math.hypot(x - at[0], z - at[1]) > 18)) found.push(at)
      }
    })
  }
  return found
}
