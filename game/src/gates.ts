import type { Point, Road } from './town'

export const AWAY = 70
const SPACED = 5
const VERGE = 7
const ONE_LANE = 7.5
const WIDEST = 10
const QUIET = ['service', 'unclassified', 'residential', 'living_street', 'track', 'unknown']
export const PIVOT: Point = [2.15, 1.5]

export const entrances = (roads: Road[]) => roads.filter(({ kind, width }) => QUIET.includes(kind) && width >= 3 && width <= WIDEST)

export function armLength(distance: number, width: number) {
  if (distance - width / 2 > VERGE) return 0
  return distance + (width <= ONE_LANE ? width / 2 : 0) - PIVOT[1]
}

interface Start {
  road: Road
  x: number
  z: number
  distance: number
  dx: number
  dz: number
}

const [LIVELY, BUSY, WANDER] = [60, 5, 220]

export function busiest(start: Start, roads: Road[], doors: Point[], open: (x: number, z: number) => boolean): Start {
  const count = (x: number, z: number) => Math.min(BUSY, doors.filter((door) => Math.hypot(door[0] - x, door[1] - z) < LIVELY).length)
  let best = start
  let most = count(start.x, start.z)
  if (most >= BUSY) return start
  for (const road of roads) {
    for (let i = 1; i < road.points.length; i++) {
      const [a, b] = [road.points[i - 1], road.points[i]]
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / SPACED))
      for (let k = 0; k <= steps; k++) {
        const [x, z] = [a[0] + (dx * k) / steps, a[1] + (dz * k) / steps]
        const away = Math.hypot(x - start.x, z - start.z)
        if (away > WANDER || !open(x, z)) continue
        const score = count(x, z) - away / WANDER
        if (score <= most) continue
        most = score
        best = { road, x, z, distance: 0, dx, dz }
      }
    }
  }
  return best
}

export function standOff(start: Start, gates: Point[], roads: Road[], reached: (at: Point) => boolean): Start {
  const near = (x: number, z: number) => gates.some((gate) => Math.hypot(gate[0] - x, gate[1] - z) < AWAY)
  if (!near(start.x, start.z)) return start
  let best = start
  let least = Infinity
  for (const road of roads) {
    for (let i = 1; i < road.points.length; i++) {
      const [a, b] = [road.points[i - 1], road.points[i]]
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / SPACED))
      for (let k = 0; k <= count; k++) {
        const [x, z] = [a[0] + (dx * k) / count, a[1] + (dz * k) / count]
        const away = Math.hypot(x - start.x, z - start.z)
        if (away >= least || near(x, z) || !reached([x, z])) continue
        least = away
        best = { road, x, z, distance: 0, dx, dz }
      }
    }
  }
  return best
}

const POSTS: Point[] = [[-5, 1], [5.5, 0], [0, -8]]

export function postSpots([x, z]: Point, [ox, oz]: Point, free: (x: number, z: number) => boolean) {
  const spots: Point[] = []
  for (const [across, ahead] of POSTS) {
    const middle: Point = [x + oz * across + ox * ahead, z - ox * across + oz * ahead]
    let found: Point | null = null
    for (let ring = 0; ring <= 8 && !found; ring += 1) {
      for (let i = 0; i < Math.max(1, ring * 6) && !found; i++) {
        const turn = (i / Math.max(1, ring * 6)) * Math.PI * 2
        const spot: Point = [middle[0] + Math.sin(turn) * ring, middle[1] + Math.cos(turn) * ring]
        const clear = Math.hypot(spot[0] - x, spot[1] - z) > 3 && spots.every((other) => Math.hypot(other[0] - spot[0], other[1] - spot[1]) > 2)
        if (clear && free(...spot)) found = spot
      }
    }
    if (found) spots.push(found)
  }
  return spots
}
