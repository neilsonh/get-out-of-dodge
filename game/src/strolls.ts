import { beside, along, measure } from './routes.ts'
import type { Flat, Point, Road } from './town'

const KINDS = new Set(['primary', 'secondary', 'tertiary', 'residential', 'trunk', 'unclassified', 'living_street', 'pedestrian'])
const [STEP, REACH, CELL] = [3, 17, 18]
const OUT = [1.6, 2.4, 1.1, 3.2]
const EDGE = 8

export interface Stop {
  x: number
  z: number
  next: number[]
}

function painted(flats: (Flat | undefined)[], size: number, fine: number) {
  const side = Math.ceil(size * fine)
  const cells = new Uint8Array(side * side)
  for (const flat of flats) {
    if (!flat) continue
    const { points, corners } = flat
    for (let i = 0; i < corners.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k): Point => [(points[corners[i + k] * 2] + size / 2) * fine, (points[corners[i + k] * 2 + 1] + size / 2) * fine])
      const [x0, x1] = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0])].map(Math.floor)
      const [z0, z1] = [Math.min(a[1], b[1], c[1]), Math.max(a[1], b[1], c[1])].map(Math.floor)
      const cross = (p: Point, q: Point, x: number, z: number) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0])
      for (let z = Math.max(0, z0); z <= Math.min(side - 1, z1); z++) {
        for (let x = Math.max(0, x0); x <= Math.min(side - 1, x1); x++) {
          const turns = [cross(a, b, x + 0.5, z + 0.5), cross(b, c, x + 0.5, z + 0.5), cross(c, a, x + 0.5, z + 0.5)]
          if (turns.every((turn) => turn >= -0.4) || turns.every((turn) => turn <= 0.4)) cells[z * side + x] = 1
        }
      }
    }
  }
  return { cells, side }
}

export function pavement(flats: (Flat | undefined)[], size: number) {
  const { cells, side } = painted(flats, size, 1)
  return (x: number, z: number) => cells[Math.floor(z + size / 2) * side + Math.floor(x + size / 2)] === 1
}

export function raised(flats: (Flat | undefined)[], size: number) {
  const fine = 2
  const { cells, side } = painted(flats, size, fine)
  return (x: number, z: number) => {
    const [column, row] = [(x + size / 2) * fine - 0.5, (z + size / 2) * fine - 0.5].map((at) => Math.min(side - 1.001, Math.max(0, at)))
    const at = Math.floor(row) * side + Math.floor(column)
    const [u, v] = [column % 1, row % 1]
    return (cells[at] * (1 - u) + cells[at + 1] * u) * (1 - v) + (cells[at + side] * (1 - u) + cells[at + side + 1] * u) * v
  }
}

export function strolls(roads: Road[], size: number, solid: (x: number, z: number) => boolean, paved: (x: number, z: number) => boolean): Stop[] {
  const streets = roads.filter(({ kind, width }) => KINDS.has(kind) && width >= 5)
  const tiles = new Map<string, { a: Point; b: Point; half: number }[]>()
  const tile = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`
  for (const { points, width } of streets) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      const wide = width / 2 + 1
      for (let x = Math.floor((Math.min(a[0], b[0]) - wide) / CELL); x <= Math.floor((Math.max(a[0], b[0]) + wide) / CELL); x++) {
        for (let z = Math.floor((Math.min(a[1], b[1]) - wide) / CELL); z <= Math.floor((Math.max(a[1], b[1]) + wide) / CELL); z++) {
          const key = `${x},${z}`
          tiles.set(key, [...(tiles.get(key) ?? []), { a, b, half: width / 2 }])
        }
      }
    }
  }
  const inRoad = (x: number, z: number) =>
    (tiles.get(tile(x, z)) ?? []).some(({ a, b, half }) => {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)))
      return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < half + 0.3
    })
  const stops: Stop[] = []
  const link = (one: number, other: number) => {
    if (one === other || stops[one].next.includes(other)) return
    stops[one].next.push(other)
    stops[other].next.push(one)
  }
  const open = (a: Stop, b: Stop) => {
    const long = Math.hypot(b.x - a.x, b.z - a.z)
    for (let far = 0.5; far < long; far += 0.5) if (solid(a.x + ((b.x - a.x) * far) / long, a.z + ((b.z - a.z) * far) / long)) return false
    return true
  }
  for (const { points, width } of streets) {
    for (const side of [1, -1]) {
      const lines = OUT.map((out) => {
        const line = beside(points, side * (width / 2 + out))
        return { points: line, marks: measure(line) }
      })
      let last = -1
      const long = lines[0].marks[lines[0].marks.length - 1]
      for (let far = 0; far <= long; far += STEP) {
        const spots = lines.map((line) => along(line, (far / long) * line.marks[line.marks.length - 1])).filter(({ x, z }) => Math.max(Math.abs(x), Math.abs(z)) < size / 2 - EDGE && !solid(x, z) && !inRoad(x, z))
        const spot = spots.find(({ x, z }) => paved(x, z)) ?? spots[0]
        if (!spot) {
          last = -1
          continue
        }
        const made = stops.push({ x: spot.x, z: spot.z, next: [] }) - 1
        if (last >= 0 && open(stops[last], stops[made])) link(last, made)
        last = made
      }
    }
  }
  const ends = stops.flatMap(({ next }, i) => (next.length < 2 ? [i] : []))
  const cells = new Map<string, number[]>()
  for (const i of ends) {
    const key = tile(stops[i].x, stops[i].z)
    cells.set(key, [...(cells.get(key) ?? []), i])
  }
  for (const i of ends) {
    const { x, z } = stops[i]
    const close: { other: number; away: number }[] = []
    for (const dx of [-CELL, 0, CELL]) {
      for (const dz of [-CELL, 0, CELL]) {
        for (const other of cells.get(tile(x + dx, z + dz)) ?? []) {
          const away = Math.hypot(stops[other].x - x, stops[other].z - z)
          if (other !== i && away < REACH && open(stops[i], stops[other])) close.push({ other, away })
        }
      }
    }
    for (const { other } of close.sort((a, b) => a.away - b.away).slice(0, 3)) link(i, other)
  }
  return stops
}

const [SEARCHED, SHY] = [220, 5]

function escape(stops: Stop[], at: number, threat: Point) {
  const away = (i: number) => Math.hypot(stops[i].x - threat[0], stops[i].z - threat[1])
  const first = new Map([[at, at]])
  const queue = [at]
  let best = at
  for (let k = 0; k < queue.length && k < SEARCHED; k++) {
    const here = queue[k]
    if (away(here) > away(best)) best = here
    for (const next of stops[here].next) {
      if (first.has(next) || away(next) < Math.min(SHY, away(at))) continue
      first.set(next, here === at ? next : first.get(here)!)
      queue.push(next)
    }
  }
  return first.get(best)!
}

export function onward(stops: Stop[], at: number, from: number, chance: number, threat: Point | null = null) {
  const { x, z, next } = stops[at]
  if (!next.length) return at
  if (threat) return escape(stops, at, threat)
  const fresh = next.filter((i) => i !== from)
  if (!fresh.length) return next[0]
  const before = stops[from] ?? { x, z }
  const ahead = (i: number) => {
    const [ax, az, bx, bz] = [x - before.x, z - before.z, stops[i].x - x, stops[i].z - z]
    return (ax * bx + az * bz) / ((Math.hypot(ax, az) || 1) * (Math.hypot(bx, bz) || 1))
  }
  const sorted = [...fresh].sort((a, b) => ahead(b) - ahead(a))
  return sorted[chance < 0.7 ? 0 : Math.min(sorted.length - 1, Math.floor(((chance - 0.7) / 0.3) * sorted.length))]
}
