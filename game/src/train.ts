import type { Field } from './field'
import type { Point } from './town'

const PACE = 1
const JUMP = 6
const KEPT = 95
const [JOIN, LATEST] = [5, 60]
const [LOOK, REACHED, WIDE] = [3.2, 1.1, 1.7]
const [SLOW, AGAIN] = [6, 8]
const HOT = 45
const [START, STOP, SPAN] = [7, 3, 2.5]
const TICK = 0.25
const [FROM, UPTO, EVERY] = [12, 72, 3]
const OFF = 7
export const FORMED = 3

export interface Link {
  gap: () => number
  next: (x: number, z: number, lane?: number) => Point | null
}

export interface Follower {
  standing: boolean
  post: Point | null
  tail: Link | null
  order: { turned: boolean; lead: boolean } | null
  position: { x: number; z: number }
}

export class Train {
  moving = false
  hot = false
  size = 0
  private held = new Map<Follower, { at: Point; ticks: number }>()
  private path: Point[] = []
  private first = 0
  private end = 0
  private think = 0
  private past: Point[] = []
  private field: Field

  constructor(field: Field) {
    this.field = field
  }

  private get last() {
    return this.first + this.path.length - 1
  }

  private at(index: number) {
    return this.path[index - this.first]
  }

  private step([x, z]: Point) {
    const back = this.path.at(-1)
    const long = back ? Math.hypot(x - back[0], z - back[1]) : Infinity
    if (long > JUMP) {
      this.first = this.last + JUMP
      this.path = [[x, z]]
      this.end = this.first
      return
    }
    for (let far = PACE; far <= long; far += PACE) this.path.push([back![0] + ((x - back![0]) * far) / long, back![1] + ((z - back![1]) * far) / long])
    const over = this.path.length - KEPT
    if (over <= 0) return
    this.path.splice(0, over)
    this.first += over
  }

  private judge([x, z]: Point) {
    this.past.push([x, z])
    if (this.past.length > SPAN / TICK) this.past.shift()
    const [ox, oz] = this.past[0]
    this.moving = Math.hypot(x - ox, z - oz) > (this.moving ? STOP : START)
  }

  private nearest(x: number, z: number) {
    let [best, least] = [-1, JOIN]
    for (let i = Math.max(this.first, this.last - LATEST); i <= this.end - 2; i++) {
      const long = Math.hypot(this.at(i)[0] - x, this.at(i)[1] - z)
      if (long < least) [best, least] = [i, long]
    }
    return best >= 0 && this.field.clear(x, z, ...this.at(best), undefined, 0) ? best : -1
  }

  private link(from: number): Link {
    let on = from
    return {
      gap: () => this.last - on,
      next: (x, z, lane = 0) => {
        if (on < this.first) return null
        const off = (i: number) => Math.hypot(this.at(i)[0] - x, this.at(i)[1] - z)
        for (let i = Math.min(this.end, on + OFF); i > on; i--) {
          if (off(i) > LOOK || (off(i) > REACHED && !this.field.clear(x, z, ...this.at(i), 3))) continue
          on = i
          break
        }
        if (on >= this.end - 1 || off(on) > OFF) return null
        const [[a, b], [c, d]] = [this.at(on), this.at(Math.min(this.end, on + 2))]
        const long = Math.hypot(c - a, d - b) || 1
        const wide: Point = [c + ((d - b) / long) * lane * WIDE, d - ((c - a) / long) * lane * WIDE]
        return !this.field.solid(...wide) && this.field.clear(x, z, ...wide, 3) ? wide : this.field.clear(x, z, c, d, 3) ? [c, d] : this.at(on + 1)
      },
    }
  }

  seeds(): { spot: Point; cost: number }[] {
    if (!this.moving || this.end - this.first < FROM + EVERY) return []
    const found: { spot: Point; cost: number }[] = []
    for (let back = FROM; back <= UPTO && this.end - back >= this.first; back += EVERY) found.push({ spot: this.at(this.end - back), cost: back })
    return found
  }

  behind(far: number): Point | null {
    return this.moving && this.end - far >= this.first ? this.at(this.end - far) : null
  }

  ahead([x, z]: Point) {
    const [here, back] = [this.path.at(-1), this.path.at(-9)]
    if (!here || !back) return false
    const [dx, dz, ox, oz] = [here[0] - back[0], here[1] - back[1], x - here[0], z - here[1]]
    return (dx * ox + dz * oz) / ((Math.hypot(dx, dz) || 1) * (Math.hypot(ox, oz) || 1)) > -0.2
  }

  halt(cops: Follower[]) {
    for (const cop of cops) cop.tail = null
    this.moving = this.hot = false
    this.size = 0
    this.past = []
  }

  update(delta: number, player: Point, seen: boolean, cops: Follower[]) {
    this.step(player)
    if (seen) this.end = this.last
    this.end = Math.max(this.end, this.first)
    if ((this.think -= delta) > 0) return
    this.think = TICK
    this.judge(player)
    this.size = 0
    this.hot = false
    for (const cop of cops) {
      if (!cop.standing || cop.post) {
        cop.tail = null
        this.held.delete(cop)
        continue
      }
      const { x, z } = cop.position
      const held = this.held.get(cop) ?? { at: [x, z] as Point, ticks: 0 }
      this.held.set(cop, held)
      const free = Math.hypot(x - held.at[0], z - held.at[1]) > 1
      if (held.ticks < 0) held.ticks++
      else if (free || !cop.tail) Object.assign(held, { at: [x, z], ticks: 0 })
      else if (++held.ticks > SLOW) held.ticks = -AGAIN
      if (cop.tail && (held.ticks < 0 || !cop.tail.next(x, z))) cop.tail = null
      if (!cop.tail && held.ticks >= 0 && this.moving && !cop.order?.turned && !cop.order?.lead) {
        const on = this.nearest(x, z)
        if (on >= 0) cop.tail = this.link(on)
      }
      this.size += Number(cop.tail !== null)
      this.hot ||= this.moving && cop.tail !== null && cop.tail.gap() < HOT
    }
  }
}
