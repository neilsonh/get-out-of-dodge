import { along, measure } from './routes.ts'
import { Track, type Line } from './stretch.ts'
import type { Point } from './town'

const [EASED, SHOULDER, BLEND, DIP, DITCH] = [70, 4, 46, 0.8, 9]
const [CLEAR, SLOPE, CLIMB, CROWN] = [6.6, 1.7, 0.055, 7]
const STEP = 10
const REACH = 64

export interface Lane {
  points: Point[]
  half: number
}

export interface Span {
  at: Point
  angle: number
  long: number
  half: number
  high: number
}

type At = (x: number, z: number) => number
const smooth = (share: number) => {
  const t = Math.min(1, Math.max(0, share))
  return t * t * (3 - 2 * t)
}

export function profile(points: Point[], at: At, bridged: (x: number, z: number) => boolean) {
  const marks = measure(points)
  const count = Math.max(2, Math.ceil(marks.at(-1)! / STEP))
  const spots = Array.from({ length: count + 1 }, (_, i) => along({ points, marks }, (marks.at(-1)! * i) / count))
  const raw: number[] = spots.map(({ x, z }) => at(x, z))
  const over = spots.map(({ x, z }) => bridged(x, z))
  const held = over.map((_, i) => over.slice(Math.max(0, i - 3), i + 4).some(Boolean))
  for (let i = 0; i <= count; i++) {
    if (!held[i]) continue
    let end = i
    while (end <= count && held[end]) end++
    const [a, b] = [raw[i - 1] ?? raw[end] ?? raw[i], raw[end] ?? raw[i - 1] ?? raw[i]]
    for (let k = i; k < end; k++) raw[k] = a + ((b - a) * (k - i + 1)) / (end - i + 1)
    i = end
  }
  const wide = Math.round(EASED / STEP)
  const eased = raw.map((_, i) => {
    let [sum, weight] = [0, 0]
    for (let k = -wide * 2; k <= wide * 2; k++) {
      const share = Math.exp(-((k / wide) ** 2) * 1.5)
      sum += raw[Math.min(count, Math.max(0, i + k))] * share
      weight += share
    }
    return sum / weight
  })
  return (far: number) => {
    const spot = Math.min(count - 0.001, Math.max(0, (far / (marks.at(-1)! || 1)) * count))
    const i = Math.floor(spot)
    return eased[i] + (eased[i + 1] - eased[i]) * (spot - i)
  }
}

export class Corridor {
  private lanes: { track: Track; half: number; high: (far: number) => number }[]

  constructor(lanes: Lane[], at: At, bridged: (x: number, z: number) => boolean) {
    this.lanes = lanes.map(({ points, half }) => ({ track: new Track(points, REACH), half, high: profile(points, at, bridged) }))
  }

  near(x: number, z: number) {
    let [least, sum, weight] = [Infinity, 0, 0]
    for (const { track, half, high } of this.lanes) {
      const spot = track.near(x, z)
      if (!spot) continue
      const gap = Math.max(0, Math.abs(spot.off) - half)
      const share = 1 / (Math.max(0, gap - SHOULDER) + 0.3) ** 2
      least = Math.min(least, gap)
      sum += high(spot.far) * share
      weight += share
    }
    return weight ? { gap: least, high: sum / weight } : null
  }

  shape(x: number, z: number, wild: number) {
    const near = this.near(x, z)
    if (!near) return wild
    const share = 1 - smooth((near.gap - SHOULDER) / (BLEND - SHOULDER))
    return wild + (near.high - wild) * share - DIP * Math.exp(-(((near.gap - DITCH) / 3) ** 2))
  }
}

export function clipped(line: Line, corridor: Corridor, margin: number) {
  const marks = measure(line.points)
  const count = Math.max(1, Math.ceil(marks.at(-1)! / 5))
  const spots = Array.from({ length: count + 1 }, (_, i): Point => {
    const { x, z } = along({ points: line.points, marks }, (marks.at(-1)! * i) / count)
    return [x, z]
  })
  const pieces: Point[][] = [[]]
  for (const spot of spots) {
    const near = corridor.near(...spot)
    if (near && near.gap < margin) {
      if (pieces.at(-1)!.length) pieces.push([])
    } else pieces.at(-1)!.push(spot)
  }
  return pieces.filter((piece) => piece.length > 2)
}

export function spans(lines: Line[], corridor: Corridor, halfOf: (line: Line) => number): Span[] {
  const found: Span[] = []
  for (const line of lines) {
    const marks = measure(line.points)
    const long = marks.at(-1)!
    let [from, to] = [Infinity, -Infinity]
    let high = 0
    for (let far = 0; far <= long; far += 2) {
      const { x, z } = along({ points: line.points, marks }, far)
      const near = corridor.near(x, z)
      if (!near || near.gap > 11) continue
      ;[from, to] = [Math.min(from, far), Math.max(to, far)]
      high = Math.max(high, near.high)
    }
    if (from < 3 || to > long - 3 || to - from > 130 || to - from < 14) continue
    const [a, b] = [along({ points: line.points, marks }, from), along({ points: line.points, marks }, to)]
    const at: Point = [(a.x + b.x) / 2, (a.z + b.z) / 2]
    const mine = { at, angle: Math.atan2(b.x - a.x, b.z - a.z), long: Math.hypot(b.x - a.x, b.z - a.z), half: halfOf(line), high: high + CLEAR }
    if (found.every((other) => Math.hypot(other.at[0] - at[0], other.at[1] - at[1]) > other.half + mine.half + 4)) found.push(mine)
  }
  return found
}

export function banked(x: number, z: number, high: number, over: Span[], gap: number) {
  if (gap < 9) return high
  let most = high
  for (const { at, angle, long, half, high: deck } of over) {
    const [dx, dz] = [x - at[0], z - at[1]]
    if (Math.abs(dx) > 260 || Math.abs(dz) > 260) continue
    const [ahead, aside] = [Math.abs(dx * Math.sin(angle) + dz * Math.cos(angle)), Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle))]
    const past = Math.max(0, ahead - long / 2)
    const front = Math.max(0, long / 2 - ahead)
    most = Math.max(most, deck - 0.5 - Math.max(0, past - 10) * CLIMB - Math.max(0, aside - Math.max(CROWN, half + 2)) / SLOPE - front / 1.2)
  }
  return most
}
