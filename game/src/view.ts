import type { Point, Road } from './town'

const JOINED = 12
const SIGHT = 80
const SIDE = (38 * Math.PI) / 180
const STEP = 2
const AHEAD = 25
const SAME = 0.3

export type Wall = [Point, Point]

const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const toward = ([x, z]: Point, [tx, tz]: Point) => Math.atan2(x - tx, z - tz)

function along(points: Point[], at: Point) {
  let best = { distance: Infinity, i: 0, spot: points[0] }
  for (let i = 1; i < points.length; i++) {
    const [[ax, az], [bx, bz]] = [points[i - 1], points[i]]
    const length = (bx - ax) ** 2 + (bz - az) ** 2
    const share = length ? Math.min(1, Math.max(0, ((at[0] - ax) * (bx - ax) + (at[1] - az) * (bz - az)) / length)) : 0
    const spot: Point = [ax + (bx - ax) * share, az + (bz - az) * share]
    const distance = Math.hypot(spot[0] - at[0], spot[1] - at[1])
    if (distance < best.distance) best = { distance, i, spot }
  }
  return best
}

function walk(from: Point, rest: Point[]) {
  let left = AHEAD
  let here = from
  for (const next of rest) {
    const far = Math.hypot(next[0] - here[0], next[1] - here[1])
    if (far >= left) return [here[0] + ((next[0] - here[0]) * left) / far, here[1] + ((next[1] - here[1]) * left) / far] as Point
    left -= far
    here = next
  }
  return left < AHEAD / 2 ? here : null
}

export function streets(roads: Pick<Road, 'points'>[], at: Point) {
  const found: number[] = []
  for (const { points } of roads) {
    const { distance, i, spot } = along(points, at)
    if (distance > JOINED) continue
    for (const end of [walk(spot, points.slice(i)), walk(spot, points.slice(0, i).reverse())]) {
      if (!end) continue
      const yaw = toward(spot, end)
      if (!found.some((other) => Math.abs(turn(other, yaw)) < SAME)) found.push(yaw)
    }
  }
  return found
}

export function seen(walls: Wall[], at: Point, blocked: (x: number, z: number) => boolean) {
  return walls.filter(([a, b]) => {
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const far = Math.hypot(x - at[0], z - at[1])
    if (far > SIGHT) return false
    for (let reach = STEP; reach < far - 1; reach += STEP) if (blocked(at[0] + ((x - at[0]) * reach) / far, at[1] + ((z - at[1]) * reach) / far)) return false
    return true
  })
}

export function fills(walls: Wall[], at: Point, yaw: number) {
  let total = 0
  for (const ends of walls) {
    const first = turn(yaw, toward(at, ends[0]))
    const last = first + turn(toward(at, ends[0]), toward(at, ends[1]))
    total += Math.max(0, Math.min(SIDE, Math.max(first, last)) - Math.max(-SIDE, Math.min(first, last)))
  }
  return total
}

export function bestStreet(yaw: number, choices: number[], walls: Wall[], at: Point) {
  return choices.reduce((best, choice) => (fills(walls, at, choice) > fills(walls, at, best) + 0.05 ? choice : best), yaw)
}
