import { along, beside, measure } from './routes.ts'
import type { Shape } from './tiles.ts'
import type { Point } from './town'

export const SPAN = 3200
const METERS = 111320
const [STEP, SOFT] = [10, 3]
const [TOUCH, SHARPEST] = [4, 0.7]
const [BESIDE, WIDEST, USUAL] = [9, 110, 20]
const [BEFORE, AFTER, LONGEST, LEAST] = [260, 480, 2700, 1500]
const MAINS: Record<string, number> = { motorway: 0, trunk: 8000, primary: 18000, secondary: 34000 }
const SWERVE = 30000
const SPREAD = 2500

export interface Spot {
  lon: number
  lat: number
}

export function spotsIn(text: string | null): [Spot, Spot] | null {
  const spots = (text ?? '').split(';').map((spot) => spot.split(',').map(Number)).filter((spot) => spot.length === 2 && spot.every(Number.isFinite)).map(([lon, lat]) => ({ lon, lat }))
  return spots.length === 2 ? [spots[0], spots[1]] : null
}

export const written = (from: Spot, to: Spot) => [from, to].map(({ lon, lat }) => `${lon.toFixed(4)},${lat.toFixed(4)}`).join(';')

export interface Line {
  points: Point[]
  kind: string
  oneway: boolean
  ramp: boolean
  bridge: boolean
}

export interface Stretch {
  points: Point[]
  marks: number[]
  from: number
  to: number
  kind: string
  other: Point[] | null
}

export const flat = ({ lon, lat }: Spot) => {
  const across = METERS * Math.cos((lat * Math.PI) / 180)
  return {
    place: ([x, y]: Point): Point => [(x - lon) * across, (lat - y) * METERS],
    back: ([x, z]: Point): Spot => ({ lon: lon + x / across, lat: lat - z / METERS }),
  }
}

export function linesOf(shapes: Shape[], place: (at: Point) => Point): Line[] {
  return shapes.flatMap(({ kind, tags, paths }) => {
    if (kind !== 'line' || tags.brunnel === 'tunnel') return []
    return paths.flatMap((path) => {
      const points = path.map(place).filter((at, i, all) => !i || Math.hypot(at[0] - all[i - 1][0], at[1] - all[i - 1][1]) > 0.05)
      if (points.length < 2) return []
      if (tags.oneway === -1) points.reverse()
      return [{ points, kind: String(tags.class ?? ''), oneway: Boolean(tags.oneway), ramp: Boolean(tags.ramp), bridge: tags.brunnel === 'bridge' }]
    })
  })
}

function onto(x: number, z: number, [ax, az]: Point, [bx, bz]: Point) {
  const length = (bx - ax) ** 2 + (bz - az) ** 2
  const share = length ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / length)) : 0
  const far = Math.sqrt(length) * share
  return { far, distance: Math.hypot(ax + (bx - ax) * share - x, az + (bz - az) * share - z) }
}

const headed = (a: Point, b: Point) => Math.atan2(b[0] - a[0], b[1] - a[1])
const between = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

export function candidates(lines: Line[], heading: number): Point[] {
  const found: { at: Point; cost: number }[] = []
  for (const { points, kind, ramp } of lines) {
    if (ramp || !(kind in MAINS)) continue
    const marks = measure(points)
    for (let far = 0; far <= marks.at(-1)!; far += 1000) {
      const { x, z, angle } = along({ points, marks }, far)
      const off = Math.min(between(angle, heading), between(angle + Math.PI, heading))
      found.push({ at: [x, z], cost: MAINS[kind] + Math.hypot(x, z) + off * SWERVE })
    }
  }
  const kept: Point[] = []
  for (const { at } of found.sort((a, b) => a.cost - b.cost)) if (kept.every((one) => Math.hypot(one[0] - at[0], one[1] - at[1]) > SPREAD)) kept.push(at)
  return kept
}

function onward(lines: Line[], used: Set<Line>, points: Point[], kind: string) {
  const [before, end] = [points[Math.max(0, points.length - 3)], points.at(-1)!]
  const heading = headed(before, end)
  let best: { line: Line; rest: Point[]; cost: number } | null = null
  for (const line of lines) {
    if (used.has(line) || line.ramp || !(line.kind in MAINS)) continue
    for (const path of line.oneway ? [line.points] : [line.points, [...line.points].reverse()]) {
      for (let i = 0; i < path.length - 1; i++) {
        const gap = onto(...end, path[i], path[i + 1]).distance
        const turn = between(headed(path[i], path[i + 1]), heading)
        if (gap > TOUCH || turn > SHARPEST) continue
        const cost = turn + gap * 0.1 + (line.kind === kind ? 0 : 0.5)
        if (!best || cost < best.cost) best = { line, rest: path.slice(i + 1), cost }
      }
    }
  }
  return best
}

const within = ([x, z]: Point) => Math.max(Math.abs(x), Math.abs(z)) < SPAN / 2

function grow(lines: Line[], used: Set<Line>, seed: Point[], kind: string) {
  const points = [...seed]
  while (within(points.at(-1)!)) {
    const next = onward(lines, used, points, kind)
    if (!next) break
    used.add(next.line)
    points.push(...next.rest)
  }
  return points
}

const reversed = (lines: Line[]) => lines.map((line) => ({ ...line, points: [...line.points].reverse() }))

function trace(lines: Line[], seed: Line, points: Point[]) {
  const ahead = grow(lines, new Set([seed]), points, seed.kind)
  const flipped = reversed(lines)
  const behind = grow(flipped, new Set([flipped[lines.indexOf(seed)]]), [...points].reverse(), seed.kind)
  return [...behind.reverse().slice(0, -points.length), ...ahead]
}

export function smooth(points: Point[]) {
  const clean = points.filter((at, i, all) => !i || Math.hypot(at[0] - all[i - 1][0], at[1] - all[i - 1][1]) > 0.5)
  const marks = measure(clean)
  const count = Math.max(1, Math.round(marks.at(-1)! / STEP))
  const even = Array.from({ length: count + 1 }, (_, i): Point => {
    const { x, z } = along({ points: clean, marks }, (marks.at(-1)! * i) / count)
    return [x, z]
  })
  return even.map((at, i): Point => {
    const wide = Math.min(SOFT, i, count - i)
    if (!wide) return at
    const near = even.slice(i - wide, i + wide + 1)
    return [0, 1].map((axis) => near.reduce((sum, one) => sum + one[axis], 0) / near.length) as Point
  })
}

function inner(points: Point[]) {
  const middle = points.reduce((best, [x, z], i) => (Math.hypot(x, z) < Math.hypot(...points[best]) ? i : best), 0)
  let [from, to] = [middle, middle]
  while (from > 0 && within(points[from - 1])) from--
  while (to < points.length - 1 && within(points[to + 1])) to++
  return points.slice(from, to + 1)
}

function nearestLine(lines: Line[], at: Point, fits: (line: Line, angle: number, distance: number) => number | null) {
  let best: { line: Line; reverse: boolean; cost: number } | null = null
  for (const line of lines) {
    if (line.ramp || !(line.kind in MAINS)) continue
    for (let i = 1; i < line.points.length; i++) {
      const [a, b] = [line.points[i - 1], line.points[i]]
      const { distance } = onto(...at, a, b)
      for (const reverse of line.oneway ? [false] : [false, true]) {
        const cost = fits(line, headed(a, b) + (reverse ? Math.PI : 0), distance)
        if (cost !== null && (!best || cost < best.cost)) best = { line, reverse, cost }
      }
    }
  }
  return best
}

const facing = ({ line, reverse }: { line: Line; reverse: boolean }) => (reverse ? [...line.points].reverse() : line.points)

export function stretch(lines: Line[], heading: number): Stretch | null {
  const seed = nearestLine(lines, [0, 0], ({ kind }, angle, distance) => (between(angle, heading) < Math.PI / 2 && distance < 400 ? distance + MAINS[kind] / 100 : null))
  if (!seed) return null
  const points = inner(smooth(trace(lines, seed.line, facing(seed))))
  const marks = measure(points)
  const long = marks.at(-1)!
  if (long < LEAST + BEFORE + AFTER) return null
  const middle = marks[points.reduce((best, [x, z], i) => (Math.hypot(x, z) < Math.hypot(...points[best]) ? i : best), 0)]
  const to = Math.min(long - AFTER, middle + LONGEST / 2)
  const from = Math.max(BEFORE, to - LONGEST)
  return { points, marks, from, to, kind: seed.line.kind, other: seed.line.oneway ? opposite(lines, points, marks) : null }
}

function opposite(lines: Line[], points: Point[], marks: number[]): Point[] {
  for (const share of [0.5, 0.3, 0.7, 0.15, 0.85]) {
    const { x, z, angle } = along({ points, marks }, marks.at(-1)! * share)
    const found = nearestLine(lines, [x, z], (line, turn, distance) => (line.oneway && between(turn, angle + Math.PI) < 0.5 && distance > BESIDE && distance < WIDEST ? distance : null))
    if (!found) continue
    const other = inner(smooth(trace(lines, found.line, found.line.points)))
    if (measure(other).at(-1)! > marks.at(-1)! * 0.75) return other
  }
  return beside(points, -USUAL).reverse()
}

export function bare(heading: number): Stretch {
  const [ax, az] = [Math.sin(heading), Math.cos(heading)]
  const half = SPAN / 2 / Math.max(Math.abs(ax), Math.abs(az)) - 40
  const points = smooth(Array.from({ length: 61 }, (_, i): Point => {
    const far = (i / 60 - 0.5) * 2 * half
    const sway = Math.sin((i / 60) * Math.PI * 3) * 35
    return [ax * far - az * sway, az * far + ax * sway]
  }))
  const marks = measure(points)
  const to = marks.at(-1)! - AFTER
  return { points, marks, from: Math.max(BEFORE, to - LONGEST), to, kind: 'primary', other: null }
}

const cell = (c: number, r: number) => (c + 4096) * 8192 + r + 4096

export class Track {
  private cells = new Map<number, number[]>()
  private points: Point[]
  private marks: number[]
  private reach: number

  constructor(points: Point[], reach: number) {
    this.points = points
    this.marks = measure(points)
    this.reach = reach
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      for (let c = Math.floor((Math.min(a[0], b[0]) - reach) / reach); c <= (Math.max(a[0], b[0]) + reach) / reach; c++) {
        for (let r = Math.floor((Math.min(a[1], b[1]) - reach) / reach); r <= (Math.max(a[1], b[1]) + reach) / reach; r++) {
          const key = cell(c, r)
          this.cells.set(key, [...(this.cells.get(key) ?? []), i])
        }
      }
    }
  }

  near(x: number, z: number) {
    const { points, marks, reach } = this
    let [least, best] = [reach, 0]
    for (const i of this.cells.get(cell(Math.floor(x / reach), Math.floor(z / reach))) ?? []) {
      const gap = onto(x, z, points[i - 1], points[i]).distance
      if (gap < least) [least, best] = [gap, i]
    }
    if (!best) return null
    const [a, b] = [points[best - 1], points[best]]
    const spot = onto(x, z, a, b)
    const side = Math.sign((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) || 1
    return { far: marks[best - 1] + spot.far, off: spot.distance * side, angle: headed(a, b) }
  }
}
