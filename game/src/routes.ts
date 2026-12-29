import type { Lots, Point, Road } from './town'

const [LANE, NARROWEST, WIDE, PARKING] = [3.5, 3.1, 17, 2.4]
const SLIMMEST = 6
const PACES: Record<string, number> = { motorway: 24, trunk: 17, primary: 14, secondary: 13, tertiary: 11, residential: 8.5, living_street: 5, unclassified: 10 }
const RANKS: Record<string, number> = { motorway: 6, trunk: 5, primary: 4, secondary: 3, tertiary: 2, unclassified: 1, residential: 0, living_street: 0 }
const [LIT, TOGETHER] = [30, 38]
const STOP = 3
const TOUCHING = 2.2
const EDGE = 12
const TURNED = 0.5
export const CYCLE = 34
export const [GREEN, YELLOW] = [12, 3]

export interface Gate {
  at: number
  light: { side: number; offset: number } | null
  rank: number
}

export interface Way {
  points: Point[]
  marks: number[]
  long: number
  next: number[]
  pace: number
  rank: number
  turn: 'left' | 'right' | 'ahead' | null
  gate: Gate | null
  junction: number
  exit: boolean
}

export type Shade = 'green' | 'yellow' | 'red'

export function shade(time: number, side: number, offset: number): Shade {
  const t = (((time + offset - (side * CYCLE) / 2) % CYCLE) + CYCLE) % CYCLE
  return t < GREEN ? 'green' : t < GREEN + YELLOW ? 'yellow' : 'red'
}

export const offsetOf = (x: number, z: number) => Math.round((Math.abs(Math.sin(Math.round(x / 9) * 12.9898 + Math.round(z / 9) * 78.233) * 43758.5453) % 1) * CYCLE)

export function laneCenters({ width, oneway, highway }: Pick<Road, 'width' | 'oneway' | 'highway'>, parked: boolean): number[] {
  if (highway) {
    const [from, to] = [oneway ? highway.shoulders[0] - width / 2 : 0, width / 2 - highway.shoulders[1]]
    const count = Math.max(1, Math.round((to - from) / LANE))
    return Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.5)) / count)
  }
  const edge = width / 2 - (parked ? PARKING : 0.45)
  const from = oneway ? -edge : width >= WIDE && !parked ? LANE / 2 : 0.17
  const count = Math.max(1, Math.floor((edge - from) / NARROWEST))
  return Array.from({ length: count }, (_, i) => from + ((edge - from) * (i + 0.5)) / count)
}

const unit = (a: Point, b: Point): Point => {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  return [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
}

export function beside(points: Point[], off: number): Point[] {
  return points.map((point, i) => {
    const before = i ? unit(points[i - 1], point) : unit(point, points[1])
    const after = i < points.length - 1 ? unit(point, points[i + 1]) : before
    const [nx, nz] = [-(before[1] + after[1]) / 2, (before[0] + after[0]) / 2]
    const scale = off / Math.max(0.5, nx * nx + nz * nz)
    return [point[0] + nx * scale, point[1] + nz * scale]
  })
}

export function measure(points: Point[]) {
  const marks = [0]
  for (let i = 1; i < points.length; i++) marks.push(marks[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  return marks
}

export function along({ points, marks }: Pick<Way, 'points' | 'marks'>, far: number) {
  let i = 1
  while (i < points.length - 1 && marks[i] < far) i++
  const [a, b] = [points[i - 1], points[i]]
  const share = Math.min(1, Math.max(0, (far - marks[i - 1]) / (marks[i] - marks[i - 1] || 1)))
  return { x: a[0] + (b[0] - a[0]) * share, z: a[1] + (b[1] - a[1]) * share, angle: Math.atan2(b[0] - a[0], b[1] - a[1]) }
}

function trimmed(points: Point[], start: number, end: number): Point[] {
  const marks = measure(points)
  const long = marks[marks.length - 1]
  const at = (far: number): Point => {
    const { x, z } = along({ points, marks }, far)
    return [x, z]
  }
  return [at(start), ...points.filter((_, i) => marks[i] > start + 0.2 && marks[i] < long - end - 0.2), at(long - end)]
}

function bend(from: Point[], to: Point[]): Point[] {
  const [a, b] = [from[from.length - 1], to[0]]
  const [u, v] = [unit(from[from.length - 2], a), unit(b, to[1])]
  const pull = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.38
  const [p, q]: Point[] = [[a[0] + u[0] * pull, a[1] + u[1] * pull], [b[0] - v[0] * pull, b[1] - v[1] * pull]]
  return Array.from({ length: 9 }, (_, i): Point => {
    const t = i / 8
    const s = 1 - t
    return [0, 1].map((axis) => s ** 3 * a[axis] + 3 * s * s * t * p[axis] + 3 * s * t * t * q[axis] + t ** 3 * b[axis]) as Point
  })
}

interface Arm {
  from: number
  to: number
  points: Point[]
  road: Road
  parked: boolean
}

function cut(streets: { road: Road; parked: boolean }[]) {
  const uses = new Map<string, number>()
  const key = ([x, z]: Point) => `${x},${z}`
  for (const { road: { points } } of streets) {
    for (const spot of new Set(points.map(key))) uses.set(spot, (uses.get(spot) ?? 0) + 1)
    for (const end of [points[0], points[points.length - 1]]) uses.set(key(end), (uses.get(key(end)) ?? 0) + 1)
  }
  const nodes: Point[] = []
  const found = new Map<string, number>()
  const node = (point: Point) => {
    if (!found.has(key(point))) found.set(key(point), nodes.push(point) - 1)
    return found.get(key(point))!
  }
  const arms: Arm[] = []
  for (const { road, parked } of streets) {
    let last = 0
    for (let i = 1; i < road.points.length; i++) {
      if (uses.get(key(road.points[i]))! < 2 && i < road.points.length - 1) continue
      const points = road.points.slice(last, i + 1).filter((point, k, all) => !k || Math.hypot(point[0] - all[k - 1][0], point[1] - all[k - 1][1]) > 0.05)
      last = i
      if (points.length < 2) continue
      arms.push({ from: node(points[0]), to: node(points[points.length - 1]), points, road, parked })
      if (!road.oneway) arms.push({ from: node(points[points.length - 1]), to: node(points[0]), points: [...points].reverse(), road, parked })
    }
  }
  return { nodes, arms }
}

function gather(nodes: Point[], degree: number[], signals: Lots['signals']) {
  const lit = nodes.map((node, i) => degree[i] > 2 && signals.some(([x, z]) => Math.hypot(x - node[0], z - node[1]) < LIT))
  const group = nodes.map((_, i) => i)
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])))
  const shining = nodes.flatMap((_, i) => (lit[i] ? [i] : []))
  for (const i of shining) for (const j of shining) if (i < j && Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1]) < TOGETHER) group[root(j)] = root(i)
  return { lit, root }
}

export interface Network {
  ways: Way[]
  bends: Map<number, number[]>
  lamps: { side: number; offset: number }[]
}

export function network(roads: Road[], lots: Pick<Lots, 'signals' | 'parked'> | null, size: number, blocked: (x: number, z: number) => boolean = () => false): Network {
  const parked = new Set(lots?.parked ?? [])
  const streets = roads.map((road, i) => ({ road, parked: parked.has(i) })).filter(({ road }) => road.kind in PACES && road.width >= SLIMMEST)
  const { nodes, arms } = cut(streets)
  const degree = nodes.map(() => new Set<string>())
  arms.forEach(({ from, to, points }) => {
    const middle = points.length > 2 ? points[1] : points[0]
    degree[from].add(`${to}:${points.length > 2 ? middle : ''}`)
    degree[to].add(`${from}:${points.length > 2 ? points[points.length - 2] : ''}`)
  })
  const signals = lots?.signals ?? []
  const counts = degree.map(({ size: count }) => count)
  const { lit, root } = gather(nodes, counts, signals)
  const axes = new Map<number, { width: number; way: Point }>()
  for (const { to, points, road } of arms) {
    const cluster = root(to)
    if (!lit[to] || (axes.get(cluster)?.width ?? 0) >= road.width) continue
    axes.set(cluster, { width: road.width, way: unit(points[points.length - 2], points[points.length - 1]) })
  }
  const lightAt = (cluster: number, [dx, dz]: Point) => {
    const { way } = axes.get(cluster)!
    return { side: Math.abs(way[0] * dx + way[1] * dz) > Math.SQRT1_2 ? 0 : 1, offset: offsetOf(...nodes[cluster]) }
  }
  const touching = nodes.map((): Arm[] => [])
  for (const arm of arms) {
    touching[arm.from].push(arm)
    touching[arm.to].push(arm)
  }
  const room = (spot: number, way: Point) =>
    counts[spot] < 3
      ? 0.4
      : STOP +
        Math.max(
          ...touching[spot].map(({ from, points, road }) => {
            const other = from === spot ? unit(points[0], points[1]) : unit(points[points.length - 2], points[points.length - 1])
            const across = Math.abs(way[0] * other[1] - way[1] * other[0])
            return across > TURNED ? road.width / 2 : 0
          }),
        )
  const top = (spot: number) => Math.max(...touching[spot].map(({ road }) => RANKS[road.kind]))
  const level = (spot: number) => touching[spot].every(({ road }) => RANKS[road.kind] === top(spot))
  const ways: Way[] = []
  const groups: { arm: Arm; lanes: number[]; into: Point; out: Point }[] = []
  for (const arm of arms) {
    const { points, road, from, to } = arm
    const long = measure(points).at(-1)!
    const [out, into] = [unit(points[0], points[1]), unit(points[points.length - 2], points[points.length - 1])]
    const [start, end] = [room(from, out), room(to, into)].map((back) => Math.min(back, long * 0.4))
    const lanes: number[] = []
    const rank = RANKS[road.kind]
    for (const off of laneCenters(road, arm.parked)) {
      const line = trimmed(beside(points, off), start, end)
      const marks = measure(line)
      const total = marks[marks.length - 1]
      if (total < 0.5) continue
      const free = Array.from({ length: Math.ceil(total / 1.5) + 1 }, (_, i) => along({ points: line, marks }, i * 1.5)).every(({ x, z }) => !blocked(x, z))
      if (!free) continue
      const cluster = root(to)
      const inner = lit[to] && lit[from] && cluster === root(from)
      const light = lit[to] && !inner ? lightAt(cluster, into) : null
      const gate = counts[to] < 3 || inner ? null : { at: total, light, rank: light ? 2 : level(to) ? 0 : rank === top(to) ? 2 : 0 }
      const [x, z] = nodes[to]
      lanes.push(ways.push({ points: line, marks, long: total, next: [], pace: road.highway?.pace ?? PACES[road.kind], rank, turn: null, gate, junction: cluster, exit: road.highway !== undefined || Math.max(Math.abs(x), Math.abs(z)) > size / 2 - EDGE }) - 1)
    }
    if (lanes.length) groups.push({ arm, lanes, into, out })
  }
  const leaving = new Map<number, typeof groups>()
  for (const group of groups) leaving.set(group.arm.from, [...(leaving.get(group.arm.from) ?? []), group])
  const bends = new Map<number, number[]>()
  const join = (from: number, to: number, turn: Way['turn'], junction: number, tight: boolean) => {
    const points = bend(ways[from].points, ways[to].points)
    const marks = measure(points)
    const made = ways.push({ points, marks, long: marks[marks.length - 1], next: [to], pace: tight ? 6 : Math.min(ways[from].pace, ways[to].pace), rank: ways[from].rank, turn, gate: null, junction, exit: false }) - 1
    ways[from].next.push(made)
    bends.set(junction, [...(bends.get(junction) ?? []), made])
  }
  for (const { arm, lanes, into } of groups) {
    const choices = (leaving.get(arm.to) ?? []).filter((other) => !(other.arm.to === arm.from && other.arm.road === arm.road))
    const turns = choices.map((other) => {
      const [cross, dot] = [into[0] * other.out[1] - into[1] * other.out[0], into[0] * other.out[0] + into[1] * other.out[1]]
      return { other, turn: dot > 0.75 || (choices.length === 1 && dot > 0) ? ('ahead' as const) : cross > 0 ? ('right' as const) : ('left' as const), dot }
    }).filter(({ dot }) => dot > -0.85)
    lanes.forEach((lane, k) => {
      const inner = k === 0
      const outer = k === lanes.length - 1
      const fits = turns.filter(({ turn }) => (turn === 'ahead' ? true : turn === 'left' ? inner : outer))
      for (const { other, turn, dot } of fits.length ? fits : turns) {
        const goal = turn === 'right' ? other.lanes.length - 1 : turn === 'left' ? 0 : Math.min(k, other.lanes.length - 1)
        join(lane, other.lanes[goal], turn, root(arm.to), dot < 0.75)
      }
    })
  }
  const dead = new Set<number>()
  for (let last = -1; last !== dead.size; ) {
    last = dead.size
    ways.forEach((way, i) => {
      if (dead.has(i)) return
      way.next = way.next.filter((next) => !dead.has(next))
      if (!way.next.length && !way.exit) dead.add(i)
    })
  }
  for (const i of dead) ways[i].next = []
  for (const [junction, list] of bends) bends.set(junction, list.filter((i) => !dead.has(i)))
  const lamps = signals.map(([x, z, angle]) => {
    const near = nodes.reduce((best, node, i) => (lit[i] && Math.hypot(node[0] - x, node[1] - z) < Math.hypot((nodes[best] ?? [Infinity, 0])[0] - x, (nodes[best] ?? [0, 0])[1] - z) ? i : best), -1)
    return near < 0 ? { side: 0, offset: 0 } : lightAt(root(near), [Math.sin(angle), Math.cos(angle)])
  })
  return { ways, bends, lamps }
}

export function crossing(one: Way, other: Way) {
  return one.points.some(([x, z]) => other.points.some(([a, b]) => Math.hypot(a - x, b - z) < TOUCHING))
}
