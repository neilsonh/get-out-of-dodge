import type { Point } from './town.ts'

export interface Street {
  name: string
  width: number
  points: Point[]
}

export interface Label {
  text: string
  at: Point
  turn: number
}

const CELL = 48
const [AWAY, BEND, LANE, LANES] = [340, 9, 5, 1.1]

export class Taken {
  private cells = new Map<string, [number, number, number][]>()

  private *near(x: number, y: number, size: number) {
    for (let i = Math.floor((x - size - CELL) / CELL); i <= Math.floor((x + size + CELL) / CELL); i++) {
      for (let j = Math.floor((y - size - CELL) / CELL); j <= Math.floor((y + size + CELL) / CELL); j++) yield* this.cells.get(`${i},${j}`) ?? []
    }
  }

  free(x: number, y: number, size: number) {
    for (const [ox, oy, other] of this.near(x, y, size)) if (Math.hypot(ox - x, oy - y) < size + other) return false
    return true
  }

  add(x: number, y: number, size: number) {
    const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`
    const cell = this.cells.get(key)
    if (cell) cell.push([x, y, size])
    else this.cells.set(key, [[x, y, size]])
  }

  row(x: number, y: number, turn: number, long: number, tall: number, keep = true) {
    const half = tall / 2
    const count = Math.max(1, Math.ceil(long / tall))
    const spots = Array.from({ length: count }, (_, i) => {
      const along = count === 1 ? 0 : -long / 2 + half + (i * (long - tall)) / (count - 1)
      return [x + Math.cos(turn) * along, y + Math.sin(turn) * along] as const
    })
    if (!spots.every(([sx, sy]) => this.free(sx, sy, half))) return false
    if (keep) for (const [sx, sy] of spots) this.add(sx, sy, half)
    return true
  }
}

const JOINED = 1.5
const met = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < JOINED

export function joined(streets: Street[]): Street[] {
  const named = new Map<string, Street[]>()
  for (const street of streets) if (street.points.length > 1) named.set(street.name, [...(named.get(street.name) ?? []), street])
  return [...named.values()].flatMap((parts) => {
    const left = [...parts].sort((a, b) => b.width - a.width)
    const whole: Street[] = []
    for (let next = left.shift(); next; next = left.shift()) {
      let { points } = next
      for (let grew = true; grew; ) {
        grew = false
        for (const [i, { points: more }] of left.entries()) {
          const [head, tail, start, end] = [points[0], points[points.length - 1], more[0], more[more.length - 1]]
          if (met(tail, start)) points = [...points, ...more.slice(1)]
          else if (met(tail, end)) points = [...points, ...[...more].reverse().slice(1)]
          else if (met(head, end)) points = [...more, ...points.slice(1)]
          else if (met(head, start)) points = [...[...more].reverse(), ...points.slice(1)]
          else continue
          left.splice(i, 1)
          grew = true
          break
        }
      }
      whole.push({ ...next, points })
    }
    return whole
  })
}

function walk(points: Point[]) {
  const ends = [0]
  for (let i = 1; i < points.length; i++) ends.push(ends[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const at = (far: number): Point => {
    const i = Math.max(1, ends.findIndex((end) => end >= far))
    const share = ends[i] > ends[i - 1] ? Math.min(1, Math.max(0, (far - ends[i - 1]) / (ends[i] - ends[i - 1]))) : 0
    return [points[i - 1][0] + (points[i][0] - points[i - 1][0]) * share, points[i - 1][1] + (points[i][1] - points[i - 1][1]) * share]
  }
  return { long: ends[ends.length - 1], at }
}

export function nameStreets(streets: Street[], scale: number, measure: (text: string) => number, tall: number, taken: Taken): Label[] {
  const placed: Label[] = []
  const spots = new Map<string, Point[]>()
  const whole = new Map<string, number>()
  const roads = streets.filter(({ width, points }) => points.length > 1 && (width > LANE || scale >= LANES)).map((street) => ({ ...street, ...walk(street.points) }))
  for (const { name, long } of roads) whole.set(name, (whole.get(name) ?? 0) + long)
  for (const { name, long, at } of roads.sort((a, b) => b.width - a.width || b.long - a.long)) {
    const text = measure(name)
    if (whole.get(name)! * scale < text * 0.8 || long * scale < text * 0.45) continue
    const used = spots.get(name) ?? []
    spots.set(name, used)
    const pieces = Math.max(1, Math.floor((long * scale) / AWAY))
    for (let i = 0; i < pieces; i++) {
      for (const nudge of [0, -0.22, 0.22]) {
        const far = ((i + 0.5 + nudge) / pieces) * long
        const reach = Math.min(text / 2 / scale, far, long - far)
        const [from, middle, to] = [at(far - reach), at(far), at(far + reach)]
        const chord: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
        if (Math.hypot(chord[0] - middle[0], chord[1] - middle[1]) * scale > BEND) continue
        if (used.some(([x, z]) => Math.hypot(x - middle[0], z - middle[1]) * scale < AWAY * 0.8)) continue
        let turn = Math.atan2(to[1] - from[1], to[0] - from[0])
        if (turn > Math.PI / 2) turn -= Math.PI
        if (turn <= -Math.PI / 2) turn += Math.PI
        if (!taken.row(chord[0] * scale, chord[1] * scale, turn, text, tall)) continue
        used.push(middle)
        placed.push({ text: name, at: chord, turn })
        break
      }
    }
  }
  return placed
}
