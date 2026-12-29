import type { Field } from './field'
import type { Point } from './town'
import { Ways } from './ways.ts'

export const MIDDLE = 5
const [SETTLED, STRAYED] = [3, 7]
const THINK = 0.25
const [TURNS, MORE, MOST] = [0.35, 0.07, 0.75]
const [FARTHER, ROUND] = [200, 90]
const CLOSE = 9
const BEHIND = 6
const [TRAILING, PATIENCE, SURGE] = [24, 5, 4]
const [STALE, AGAIN] = [6, 1.5]
const WITNESS = 30
const [CURB, WALK, NEARER] = [14, 160, 8]
const KNOWN = 12

export interface Order {
  way: number
  turned: boolean
  lead: boolean
  hold: boolean
  held: number
  least: number
  stale: number
  next: (x: number, z: number) => Point | null
}

export interface Trooper {
  standing: boolean
  post: Point | null
  plated: boolean
  order: Order | null
  tail?: object | null
  position: { x: number; z: number }
}

export const lopsided = (few: number, many: number) => few * 2 < many
export const turning = (level: number) => (level < MIDDLE ? 0 : Math.min(MOST, TURNS + (level - MIDDLE) * MORE))

export function choose(costs: number[], taken: number[], luck: number, level: number) {
  const plain = costs.indexOf(Math.min(...costs))
  if (luck >= turning(level)) return plain
  const other = costs.map((_, way) => way).filter((way) => way !== plain && costs[way] < costs[plain] + FARTHER && lopsided(taken[way], taken[plain])).sort((a, b) => taken[a] - taken[b] || costs[a] - costs[b])[0]
  return other ?? plain
}

export class Tactics {
  ways: Ways | null = null
  due = false
  private spot: Point = [Infinity, Infinity]
  private since = 0
  private think = 0
  private surge = 0
  private built = -1
  private sent = -1
  private barred: number[] = []
  private learned: Point[] = []
  private work: { ways: Ways; steps: Generator<void> } | null = null
  private field: Field

  constructor(field: Field) {
    this.field = field
  }

  heard(at: Point, cops: Trooper[], level: number) {
    if (level < MIDDLE || !cops.some(({ standing, post, position }) => standing && !post && Math.hypot(position.x - at[0], position.z - at[1]) < WITNESS)) return
    this.learned = [at, ...this.learned].slice(0, KNOWN)
    this.due = true
    this.surge = SURGE
    for (const cop of cops) if (cop.plated) cop.order = null
  }

  from<Spot extends { spot: Point }>(spots: Spot[], cops: Trooper[], level: number, luck = Math.random()): Spot[] {
    const { ways } = this
    if (!ways || ways.entries.length < 2 || luck >= turning(level)) return spots
    const taken = ways.entries.map((_, way) => cops.filter(({ standing, order }) => standing && order?.way === way).length)
    const quiet = taken.indexOf(Math.min(...taken))
    if (!lopsided(taken[quiet], Math.max(...taken))) return spots
    const other = spots.filter(({ spot }) => {
      const costs = ways.entries.map((_, way) => ways.distance(way, ...spot))
      return costs[quiet] < Infinity && costs[quiet] === Math.min(...costs)
    })
    return other.length ? other : spots
  }

  doorway(spots: Point[], cops: Trooper[], level: number, luck = Math.random()): Point | null {
    const { ways } = this
    if (!ways || ways.entries.length < 2 || luck >= turning(level)) return null
    const taken = ways.entries.map((_, way) => cops.filter(({ standing, order }) => standing && order?.way === way).length + (way === this.sent ? 1 : 0))
    const quiet = taken.indexOf(Math.min(...taken))
    const [best] = spots
      .map((spot) => ({ spot, costs: ways.entries.map((_, way) => ways.distance(way, ...spot)) }))
      .filter(({ costs }) => costs[quiet] > CURB && costs[quiet] < WALK && costs.every((cost, way) => way === quiet || cost > costs[quiet] + NEARER))
      .sort((a, b) => a.costs[quiet] - b.costs[quiet])
    if (best) this.sent = quiet
    return best?.spot ?? null
  }

  private drop(cops: Trooper[]) {
    this.ways = this.work = null
    this.built = this.sent = -1
    for (const cop of cops) cop.order = null
  }

  private survey(delta: number, known: Point, barriers: Point[], cops: Trooper[]) {
    this.since += delta
    if (Math.hypot(known[0] - this.spot[0], known[1] - this.spot[1]) > STRAYED) {
      this.spot = [...known]
      this.since = 0
      this.drop(cops)
    }
    if (!this.work && this.since > SETTLED && this.field.changes !== this.built) {
      const ways = new Ways(this.field, this.spot)
      this.work = { ways, steps: ways.survey() }
      this.built = this.field.changes
      this.since = SETTLED - AGAIN
    }
    if (!this.work?.steps.next().done) return
    const { ways } = this.work
    for (const cop of cops) if (cop.order) cop.order = ways.entries.length && this.ways ? this.follow(ways, ways.nearest(this.ways.entries[cop.order.way].bearing), cop.order) : null
    this.ways = ways
    this.barred = barriers.map(([x, z]) => ways.toward(x, z))
    this.work = null
  }

  private follow(ways: Ways, way: number, { turned, lead, held }: { turned: boolean; lead: boolean; held: number }): Order {
    const order: Order = { way, turned, lead, held, hold: false, least: Infinity, stale: 0, next: (x, z) => (order.turned || order.lead ? ways.next(way, x, z) : null) }
    return order
  }

  private command(cop: Trooper, wary: Set<number>, taken: number[], level: number) {
    const ways = this.ways!
    const { x, z } = cop.position
    const costs = ways.entries.map((_, way) => ways.distance(way, x, z))
    const least = Math.min(...costs)
    if (least === Infinity || ways.inside(x, z)) return
    const risky = [...wary].filter((way) => costs[way] < least + ROUND).sort((a, b) => taken[b] - taken[a] || costs[a] - costs[b])[0]
    const lead = cop.plated && risky !== undefined && (!cop.tail || costs[risky] === least)
    const way = lead ? risky : cop.tail ? costs.indexOf(least) : choose(costs, taken, Math.random(), level)
    taken[way]++
    cop.order = this.follow(ways, way, { turned: costs[way] !== least, lead, held: 0 })
  }

  private wait(cops: Trooper[], wary: Set<number>, player: Point) {
    const ways = this.ways!
    const left = ({ position, order }: Trooper) => ways.distance(order!.way, position.x, position.z)
    const leaders = cops.filter(({ order, plated }) => order?.lead && plated)
    for (const cop of cops) {
      const { order } = cop
      if (!order) continue
      const way = left(cop)
      const near = way < order.least - 1 || order.hold || !(order.turned || order.lead)
      if (near) order.least = Math.min(order.least, way)
      order.stale = near ? 0 : order.stale + THINK
      if (order.stale > STALE) order.turned = order.lead = false
      order.hold = false
      if (order.lead) continue
      if (this.surge > 0 || !wary.has(order.way) || order.held > PATIENCE || Math.hypot(cop.position.x - player[0], cop.position.z - player[1]) < CLOSE) continue
      const ahead = leaders.filter((leader) => leader.order!.way === order.way).map(left).sort((a, b) => a - b)[0]
      const gap = ahead - way
      order.hold = gap > -BEHIND && gap < TRAILING && ahead > 2
      if (order.hold) order.held += THINK
    }
  }

  update(delta: number, level: number, known: Point, player: Point, cops: Trooper[], barriers: Point[]) {
    if (level < MIDDLE) return
    this.survey(delta, known, barriers, cops)
    if ((this.think -= delta) > 0 || !this.ways?.entries.length) return
    this.think = THINK
    this.surge -= THINK
    const { ways } = this
    const wary = new Set([...this.barred, ...this.learned.map(([x, z]) => ways.toward(x, z))].filter((way) => way >= 0))
    const active = cops.filter((cop) => cop.standing && !cop.post)
    const taken = ways.entries.map((_, way) => active.filter(({ order }) => order?.way === way).length)
    for (const cop of active) if (!cop.order) this.command(cop, wary, taken, level)
    this.wait(active, wary, player)
  }
}
