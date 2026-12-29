import type { Point } from './town'

export const WALL = 1
export const CAR = 2
export const BARRIER = 4
const DETOUR = 30
const THICK = 0.55
const REACH = 140
const WIDE = REACH * 2 + 1
const FAR = 65535
const AHEAD = 10
const POCKET = 600
const SLIP = 8
const OVER = 5

export class Field {
  readonly cells: Uint8Array
  readonly side: number
  readonly half: number
  changes = 0
  private steps = new Uint16Array(WIDE * WIDE).fill(FAR)
  private queue = new Int32Array(WIDE * WIDE)
  private corner: Point = [0, 0]
  private ready = false
  private led = false
  private mapped = 0
  private parked: Uint8Array

  constructor(size: number, walls: Point[][], cars: Point[][]) {
    this.side = Math.ceil(size)
    this.half = size / 2
    this.cells = new Uint8Array(this.side * this.side)
    this.parked = new Uint8Array(this.side * this.side)
    for (const points of walls) this.trace(points, WALL)
    for (const points of cars) this.trace(points, CAR)
  }

  twin(): Field {
    const twin: Field = Object.create(this)
    twin.steps = new Uint16Array(WIDE * WIDE).fill(FAR)
    twin.corner = [0, 0]
    twin.ready = twin.led = false
    twin.mapped = -1
    return twin
  }

  block(points: Point[]) {
    this.trace(points, CAR)
    this.ready = false
  }

  unblock(points: Point[]) {
    this.trace(points, CAR, true)
    this.ready = false
  }

  bar(a: Point, b: Point, up: boolean) {
    if (up) this.trace([a, b], BARRIER)
    else this.trace([a, b], BARRIER, true)
    this.ready = false
  }

  private trace(points: Point[], mark: number, clear = false) {
    this.changes++
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const length = dx * dx + dz * dz
      const [x0, x1] = [Math.min(a[0], b[0]) - THICK, Math.max(a[0], b[0]) + THICK].map((x) => Math.floor(x + this.half))
      const [z0, z1] = [Math.min(a[1], b[1]) - THICK, Math.max(a[1], b[1]) + THICK].map((z) => Math.floor(z + this.half))
      for (let r = Math.max(0, z0); r <= Math.min(this.side - 1, z1); r++) {
        for (let c = Math.max(0, x0); c <= Math.min(this.side - 1, x1); c++) {
          const [x, z] = [c + 0.5 - this.half, r + 0.5 - this.half]
          const t = length ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / length)) : 0
          if (Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) >= THICK) continue
          const cell = r * this.side + c
          if (mark === CAR) this.parked[cell] += clear ? -1 : 1
          if (!clear) this.cells[cell] |= mark
          else if (mark !== CAR || !this.parked[cell]) this.cells[cell] &= ~mark
        }
      }
    })
  }

  solid(x: number, z: number, mark = WALL | CAR) {
    const [c, r] = [Math.floor(x + this.half), Math.floor(z + this.half)]
    if (c < 0 || r < 0 || c >= this.side || r >= this.side) return true
    return (this.cells[r * this.side + c] & mark) !== 0
  }

  clear(ax: number, az: number, bx: number, bz: number, mark = WALL, skip = 0.5) {
    const long = Math.hypot(bx - ax, bz - az)
    for (let step = skip; step < long - skip; step += 0.5) {
      const t = step / long
      if (this.solid(ax + (bx - ax) * t, az + (bz - az) * t, mark)) return false
    }
    return true
  }

  toward(x: number, z: number, seeds: { spot: Point; cost: number }[] = []) {
    const { steps } = this
    const [c0, r0] = [Math.floor(x + this.half) - REACH, Math.floor(z + this.half) - REACH]
    if (this.ready && this.mapped === this.changes && this.led === seeds.length > 0 && this.corner[0] === c0 && this.corner[1] === r0) return
    this.led = seeds.length > 0
    this.ready = true
    this.mapped = this.changes
    this.corner = [c0, r0]
    steps.fill(FAR)
    const from = seeds.flatMap(({ spot, cost }) => {
      const [c, r] = [Math.floor(spot[0] + this.half) - c0, Math.floor(spot[1] + this.half) - r0]
      if (c < 0 || r < 0 || c >= WIDE || r >= WIDE || this.solid(...spot)) return []
      steps[r * WIDE + c] = cost
      return [r * WIDE + c]
    })
    if (from.length && this.spread(from) >= POCKET) return
    steps.fill(FAR)
    const middle = REACH * WIDE + REACH
    steps[middle] = 0
    let reached = this.spread([middle])
    if (reached >= POCKET) return
    const around: [number, number][] = []
    for (let dr = -SLIP; dr <= SLIP; dr++) for (let dc = -SLIP; dc <= SLIP; dc++) if (Math.hypot(dc, dr) <= SLIP) around.push([dc, dr])
    for (const [dc, dr] of around.sort((a, b) => Math.hypot(...a) - Math.hypot(...b))) {
      const at = (REACH + dr) * WIDE + REACH + dc
      const [c, r] = [REACH + dc + c0, REACH + dr + r0]
      if (steps[at] !== FAR || c < 0 || r < 0 || c >= this.side || r >= this.side || this.cells[r * this.side + c] & (WALL | CAR)) continue
      steps[at] = Math.ceil(Math.hypot(dc, dr))
      reached += this.spread([at])
      if (reached >= POCKET) return
    }
  }

  private spread(late: number[]) {
    const { steps, queue } = this
    const c0 = this.corner[0]
    const r0 = this.corner[1]
    let head = 0
    let tail = 0
    let slow = 0
    while (head < tail || slow < late.length) {
      const at = slow < late.length && (head >= tail || steps[late[slow]] <= steps[queue[head]]) ? late[slow++] : queue[head++]
      const c = at % WIDE
      const r = Math.floor(at / WIDE)
      for (let way = 0; way < 4; way++) {
        const nc = c + (way === 0 ? 1 : way === 1 ? -1 : 0)
        const nr = r + (way === 2 ? 1 : way === 3 ? -1 : 0)
        if (nc < 0 || nr < 0 || nc >= WIDE || nr >= WIDE) continue
        const next = nr * WIDE + nc
        if (steps[next] !== FAR) continue
        const gc = nc + c0
        const gr = nr + r0
        if (gc < 0 || gr < 0 || gc >= this.side || gr >= this.side || this.cells[gr * this.side + gc] & (WALL | CAR)) continue
        const barred = this.cells[gr * this.side + gc] & BARRIER && !(this.cells[(r + r0) * this.side + c + c0] & BARRIER)
        steps[next] = steps[at] + (barred ? DETOUR : 1)
        if (barred) late.push(next)
        else queue[tail++] = next
      }
    }
    return tail + late.length
  }

  reachable(x: number, z: number) {
    const { side, half, cells } = this
    const cell = (px: number, pz: number) => Math.floor(pz + half) * side + Math.floor(px + half)
    const seen = new Uint8Array(cells.length)
    const queue = new Int32Array(cells.length)
    let [head, tail] = [0, 1]
    queue[0] = cell(x, z)
    seen[queue[0]] = 1
    while (head < tail) {
      const at = queue[head++]
      const c = at % side
      for (const next of [c ? at - 1 : -1, c < side - 1 ? at + 1 : -1, at - side, at + side]) {
        if (next < 0 || next >= cells.length || seen[next] || cells[next] & (WALL | CAR)) continue
        seen[next] = 1
        queue[tail++] = next
      }
    }
    return ([px, pz]: Point) => seen[cell(px, pz)] === 1
  }

  distance(x: number, z: number) {
    const [c, r] = [Math.floor(x + this.half) - this.corner[0], Math.floor(z + this.half) - this.corner[1]]
    if (c < 0 || r < 0 || c >= WIDE || r >= WIDE) return Infinity
    const steps = this.steps[r * WIDE + c]
    return steps === FAR ? Infinity : steps
  }

  escape(x: number, z: number): Point | null {
    if (this.distance(x, z) !== Infinity) return null
    let [best, least]: [Point | null, number] = [null, OVER]
    for (let dr = -OVER; dr <= OVER; dr++) {
      for (let dc = -OVER; dc <= OVER; dc++) {
        const spot: Point = [Math.floor(x + this.half) + dc + 0.5 - this.half, Math.floor(z + this.half) + dr + 0.5 - this.half]
        const long = Math.hypot(spot[0] - x, spot[1] - z)
        if (long >= least || this.distance(...spot) === Infinity || !this.clear(x, z, ...spot, WALL | BARRIER, 0)) continue
        ;[best, least] = [spot, long]
      }
    }
    return best
  }

  next(x: number, z: number): Point | null {
    let [cx, cz] = [Math.floor(x + this.half) + 0.5 - this.half, Math.floor(z + this.half) + 0.5 - this.half]
    let here = this.distance(cx, cz)
    let goal: Point | null = null
    for (let i = 0; i < AHEAD; i++) {
      let best: Point | null = null
      for (let dc = -1; dc <= 1; dc++) {
        for (let dr = -1; dr <= 1; dr++) {
          const away = this.distance(cx + dc, cz + dr)
          if (away >= here) continue
          if (dc && dr && (this.solid(cx + dc, cz) || this.solid(cx, cz + dr))) continue
          best = [cx + dc, cz + dr]
          here = away
        }
      }
      if (!best || (goal && !this.clear(x, z, best[0], best[1], WALL | CAR))) break
      goal = best
      ;[cx, cz] = best
    }
    return goal
  }
}
