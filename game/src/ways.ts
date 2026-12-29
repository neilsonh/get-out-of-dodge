import { BARRIER, CAR, WALL, type Field } from './field.ts'
import type { Point } from './town'

const REACH = 90
const WIDE = REACH * 2 + 1
const FAR = 65535
const RINGS = [10, 14, 18, 24]
const LONE = 14
const BAND = 2
const DETOUR = 30
const POCKET = 600
const LOOP = 45
const APART = 1
const MOST = 4
const SLICE = 1500
const AHEAD = 10
const SLIP = 5

interface Entry {
  cells: number[]
  bearing: number
  steps: Uint16Array
}

const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

export class Ways {
  readonly entries: Entry[] = []
  ring = 0
  private near = new Uint16Array(WIDE * WIDE).fill(FAR)
  private inner = new Uint16Array(WIDE * WIDE).fill(FAR)
  private owner = new Uint8Array(WIDE * WIDE)
  private queue = new Int32Array(WIDE * WIDE)
  private corner: Point
  private field: Field
  readonly middle: Point

  constructor(field: Field, middle: Point) {
    this.field = field
    this.middle = middle
    this.corner = [Math.floor(middle[0] + field.half) - REACH, Math.floor(middle[1] + field.half) - REACH]
  }

  private mark(at: number) {
    const [c, r] = [(at % WIDE) + this.corner[0], Math.floor(at / WIDE) + this.corner[1]]
    const { side, cells } = this.field
    return c < 0 || r < 0 || c >= side || r >= side ? WALL : cells[r * side + c]
  }

  private cell(x: number, z: number) {
    const [c, r] = [Math.floor(x + this.field.half) - this.corner[0], Math.floor(z + this.field.half) - this.corner[1]]
    return c < 0 || r < 0 || c >= WIDE || r >= WIDE ? -1 : r * WIDE + c
  }

  private straight(at: number) {
    return Math.hypot((at % WIDE) - REACH, Math.floor(at / WIDE) - REACH)
  }

  private bearing(cells: number[]) {
    const [x, z] = cells.reduce(([sx, sz], at) => [sx + (at % WIDE) - REACH, sz + Math.floor(at / WIDE) - REACH], [0, 0])
    return Math.atan2(x, z)
  }

  private start() {
    let [best, least] = [-1, SLIP + 1]
    for (let dr = -SLIP; dr <= SLIP; dr++) {
      for (let dc = -SLIP; dc <= SLIP; dc++) {
        const at = (REACH + dr) * WIDE + REACH + dc
        const long = Math.hypot(dc, dr)
        if (long >= least || this.mark(at) & (WALL | CAR)) continue
        const [x, z] = this.middle
        if (!this.field.clear(x, z, x + dc, z + dr, WALL, 0.6)) continue
        ;[best, least] = [at, long]
      }
    }
    return best
  }

  private *flood(steps: Uint16Array, seeds: number[], open: (at: number) => boolean, { far = FAR, most = Infinity, detour = 0 } = {}) {
    const { queue } = this
    const late: number[] = []
    let [seed, slow, head, tail, done] = [0, 0, 0, 0, 0]
    while (done < most) {
      const [a, b, c] = [seed < seeds.length ? steps[seeds[seed]] : FAR, slow < late.length ? steps[late[slow]] : FAR, head < tail ? steps[queue[head]] : FAR]
      if (a === FAR && b === FAR && c === FAR) break
      const at = c <= a && c <= b ? queue[head++] : a <= b ? seeds[seed++] : late[slow++]
      if (++done % SLICE === 0) yield
      if (steps[at] >= far) continue
      const [x, y] = [at % WIDE, Math.floor(at / WIDE)]
      const boards = this.mark(at) & BARRIER
      for (const next of [x < WIDE - 1 ? at + 1 : -1, x ? at - 1 : -1, y < WIDE - 1 ? at + WIDE : -1, y ? at - WIDE : -1]) {
        if (next < 0 || steps[next] !== FAR) continue
        const mark = this.mark(next)
        if (mark & (WALL | CAR) || !open(next)) continue
        const barred = detour && mark & BARRIER && !boards
        steps[next] = steps[at] + (barred ? detour : 1)
        if (barred) late.push(next)
        else queue[tail++] = next
      }
    }
    return done
  }

  private gaps(ring: number) {
    const { near } = this
    const seen = new Uint8Array(WIDE * WIDE)
    const inside = (at: number) => (near[at] === FAR ? (this.mark(at) & (WALL | CAR)) === CAR && this.straight(at) <= ring + BAND : Math.abs(near[at] - ring) <= BAND)
    const groups: number[][] = []
    const span = ring + BAND
    for (let r = REACH - span; r <= REACH + span; r++) {
      for (let c = REACH - span; c <= REACH + span; c++) {
        const from = r * WIDE + c
        if (seen[from] || near[from] !== ring) continue
        const [group, stack]: number[][] = [[], [from]]
        seen[from] = 1
        while (stack.length) {
          const at = stack.pop()!
          if (near[at] === ring) group.push(at)
          for (const step of [1, -1, WIDE, -WIDE, WIDE + 1, WIDE - 1, -WIDE + 1, -WIDE - 1]) {
            if (seen[at + step] || !inside(at + step)) continue
            seen[at + step] = 1
            stack.push(at + step)
          }
        }
        if (group.length > 1) groups.push(group)
      }
    }
    const kept: number[][] = []
    for (const group of groups.sort((a, b) => b.length - a.length)) {
      const same = kept.find((other) => apart(this.bearing(other), this.bearing(group)) < APART)
      if (same) same.push(...group)
      else if (kept.length < MOST) kept.push(group)
    }
    return kept
  }

  private *joined(groups: number[][], ring: number) {
    const { near } = this
    const kept: number[][] = []
    for (const cells of groups) {
      const steps = new Uint16Array(WIDE * WIDE).fill(FAR)
      for (const at of cells) steps[at] = 0
      yield* this.flood(steps, cells, (at) => near[at] >= ring, { far: LOOP })
      const same = kept.find((other) => other.some((at) => steps[at] !== FAR))
      if (same) same.push(...cells)
      else kept.push(cells)
      yield
    }
    return kept
  }

  *survey() {
    const { near, inner, owner } = this
    const from = this.start()
    if (from < 0) return
    near[from] = 0
    yield* this.flood(near, [from], () => true, { far: RINGS.at(-1)! + BAND })
    let found: number[][] = []
    for (const ring of [...RINGS, LONE]) {
      this.ring = ring
      found = []
      for (const cells of this.gaps(ring)) {
        const probe = new Uint16Array(WIDE * WIDE).fill(FAR)
        for (const at of cells) probe[at] = 0
        if ((yield* this.flood(probe, cells, (at) => near[at] > ring, { most: POCKET })) >= POCKET) found.push(cells)
        yield
      }
      found = yield* this.joined(found, ring)
      if (found.length > 1) break
    }
    const { ring } = this
    inner[from] = 0
    yield* this.flood(inner, [from], (at) => near[at] <= ring, { detour: DETOUR })
    for (const cells of found) {
      const steps = new Uint16Array(WIDE * WIDE).fill(FAR)
      const seeds = cells.filter((at) => inner[at] !== FAR).sort((a, b) => inner[a] - inner[b])
      for (const at of seeds) steps[at] = inner[at]
      for (const at of cells) owner[at] = this.entries.length + 1
      yield* this.flood(steps, seeds, (at) => near[at] > ring, { detour: DETOUR })
      this.entries.push({ cells, bearing: this.bearing(cells), steps })
      yield
    }
  }

  private left(way: number, at: number) {
    if (at < 0 || at >= this.near.length) return Infinity
    const steps = this.near[at] <= this.ring ? this.inner[at] : this.entries[way].steps[at]
    return steps === FAR ? Infinity : steps
  }

  inside(x: number, z: number) {
    const at = this.cell(x, z)
    return at >= 0 && this.near[at] <= this.ring
  }

  distance(way: number, x: number, z: number) {
    const at = this.cell(x, z)
    const here = this.left(way, at)
    return here < Infinity || at < 0 ? here : Math.min(...[1, -1, WIDE, -WIDE].map((step) => this.left(way, at + step)))
  }

  toward(x: number, z: number, reach = this.ring + 8) {
    const [dx, dz] = [x - this.middle[0], z - this.middle[1]]
    if (!this.entries.length || Math.hypot(dx, dz) > reach) return -1
    return this.nearest(Math.atan2(dx, dz))
  }

  nearest(bearing: number) {
    return this.entries.reduce((best, entry, i) => (best < 0 || apart(entry.bearing, bearing) < apart(this.entries[best].bearing, bearing) ? i : best), -1)
  }

  next(way: number, x: number, z: number): Point | null {
    const { near, owner, ring, corner, field } = this
    let at = this.cell(x, z)
    let here = this.left(way, at)
    let goal: Point | null = null
    if (at < 0) return null
    for (let i = 0; i < AHEAD; i++) {
      let best = -1
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const next = at + dc + dr * WIDE
        if (next < 0 || next >= near.length || this.mark(next) & (WALL | CAR) || (dc && dr && (this.mark(at + dc) | this.mark(at + dr * WIDE)) & (WALL | CAR))) continue
        if (near[at] > ring && near[next] <= ring && owner[next] !== way + 1) continue
        const away = this.left(way, next)
        if (away >= here) continue
        ;[best, here] = [next, away]
      }
      if (best < 0) break
      const spot: Point = [(best % WIDE) + corner[0] + 0.5 - field.half, Math.floor(best / WIDE) + corner[1] + 0.5 - field.half]
      if (goal && !field.clear(x, z, ...spot, WALL | CAR)) break
      goal = spot
      at = best
    }
    return goal
  }
}
