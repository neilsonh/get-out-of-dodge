import { overlaps } from './crowd.ts'
import { along, crossing, shade, type Network, type Way } from './routes.ts'

export const MOST = 22
const [NEAR, FAR, GONE] = [55, 165, 200]
const [SPARSE, APART] = [12, 16]
const [SPEEDING, EASY, HARD] = [2.8, 3.6, 8]
const GAP = 2.4
const WAIT = 3.4
const PATIENCE = 5
const STUCK = 14
const SHOVE = 11
const PANIC = 1.7
const LOOK = 1
const TURNING = 26

export interface Mover {
  id: number
  design: number
  color: string
  x: number
  z: number
  angle: number
  long: number
  half: number
  speed: number
  braking: boolean
  route: number[]
  along: number
  hurry: number
  still: number
  honked: number
  bold: number
  far: number
}

export interface Bystander {
  x: number
  z: number
  wide: number
}

export interface Scene {
  x: number
  z: number
  walkers: Bystander[]
  driven: { x: number; z: number; angle: number; long: number; half: number } | null
  blocked: (x: number, z: number) => boolean
  hidden: (x: number, z: number) => boolean
}

type Box = Pick<Mover, 'x' | 'z' | 'angle' | 'long' | 'half'>

export function apart({ x, z, angle, long, half }: Box, px: number, pz: number) {
  const [dx, dz] = [px - x, pz - z]
  const [fx, fz] = [Math.sin(angle), Math.cos(angle)]
  return Math.hypot(Math.max(0, Math.abs(dx * fx + dz * fz) - long / 2), Math.max(0, Math.abs(dx * fz - dz * fx) - half))
}

export class Traffic {
  movers: Mover[] = []
  time = 0
  calm = true
  onHonk: (mover: Mover) => void = () => undefined
  private net: Network
  private designs: { long: number; half: number }[]
  private paints: string[]
  private chance: () => number
  private spots: { way: number; along: number; x: number; z: number; rank: number }[] = []
  private near: { way: number; along: number; x: number; z: number; rank: number }[] = []
  private count = 0
  private wait = 0
  private crossed = new Map<string, boolean>()

  constructor(net: Network, designs: { long: number; half: number }[], paints: string[], chance: () => number = Math.random) {
    this.net = net
    this.designs = designs
    this.paints = paints
    this.chance = chance
    net.ways.forEach((way, i) => {
      if (way.turn || (!way.next.length && !way.exit)) return
      for (let far = 4; far < way.long - 6; far += SPARSE) this.spots.push({ way: i, along: far, ...along(way, far), rank: way.rank })
    })
  }

  private look(x: number, z: number) {
    this.near = this.spots.filter((spot) => Math.hypot(spot.x - x, spot.z - z) < FAR)
  }

  get wanted() {
    return this.calm ? Math.min(MOST, Math.round(this.near.length / 6)) : 0
  }

  fill(scene: Scene) {
    this.look(scene.x, scene.z)
    for (let i = 0; i < 400 && this.movers.length < this.wanted; i++) this.add(scene, 14, () => true)
  }

  private add(scene: Scene, least: number, fits: (x: number, z: number) => boolean) {
    const spot = this.near[Math.floor(this.chance() * this.near.length)]
    if (!spot || this.chance() > 0.25 + spot.rank * 0.25) return
    const away = Math.hypot(spot.x - scene.x, spot.z - scene.z)
    if (away < least || !fits(spot.x, spot.z) || scene.blocked(spot.x, spot.z)) return
    if (this.movers.some(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) < APART)) return
    const design = this.pick(this.designs)
    const way = this.net.ways[spot.way]
    const { x, z, angle } = along(way, spot.along)
    this.movers.push({ id: this.count++, design, color: this.paints[this.pick(this.paints)], x, z, angle, ...this.designs[design], speed: way.pace * 0.7, braking: false, route: [spot.way], along: spot.along, hurry: 0.85 + this.chance() * 0.25, still: 0, honked: 0, bold: 0, far: 0 })
  }

  private pick(list: unknown[]) {
    return Math.floor(this.chance() * list.length)
  }

  private plan(mover: Mover) {
    const { ways } = this.net
    let far = -mover.along + mover.route.reduce((sum, way) => sum + ways[way].long, 0)
    while (far < 60) {
      const { next } = ways[mover.route[mover.route.length - 1]]
      if (!next.length) return
      const best = next.map((way) => ({ way, luck: this.chance() * (ways[way].turn === 'ahead' ? 2.2 : 1) * (1 + (ways[ways[way].next[0]]?.rank ?? 0) * 0.3) })).sort((a, b) => b.luck - a.luck)[0].way
      mover.route.push(best)
      far += ways[best].long
    }
  }

  private conflicts(one: number, other: number) {
    const key = one < other ? `${one}:${other}` : `${other}:${one}`
    if (!this.crossed.has(key)) this.crossed.set(key, crossing(this.net.ways[one], this.net.ways[other]))
    return this.crossed.get(key)!
  }

  private standing(way: Way, turn: Way['turn']) {
    return (way.gate?.rank ?? 2) + (turn === 'left' ? 0 : 0.5)
  }

  private may(mover: Mover, way: Way, turn: number) {
    const { ways } = this.net
    const { light } = way.gate!
    if (light && this.calm && shade(this.time, light.side, light.offset) !== 'green') return false
    if (mover.still > SHOVE) return true
    const mine = this.standing(way, ways[turn].turn)
    return !this.movers.some((other) => {
      if (other === mover) return false
      const [on, then] = other.route
      if (ways[on].junction === way.junction && ways[on].turn) return on !== turn && this.conflicts(on, turn)
      if (on === ways[turn].next[0] && other.along < other.long / 2 + mover.long + GAP && other.speed < 4) return true
      if (mover.bold > 0 || then === undefined || !ways[then].turn || ways[then].junction !== way.junction || !this.conflicts(then, turn)) return false
      const coming = ways[on]
      const theirs = this.standing(coming, ways[then].turn)
      if (theirs < mine || on === mover.route[0]) return false
      const there = coming.gate?.light
      if (there && shade(this.time, there.side, there.offset) !== 'green') return false
      const [soon, arriving] = [other, mover].map((each) => (ways[each.route[0]].long - each.along) / Math.max(3, each.speed))
      return soon < WAIT && (theirs > mine || soon < arriving || (soon === arriving && other.id < mover.id))
    })
  }

  private ahead(mover: Mover, far: number) {
    const { ways } = this.net
    let left = mover.along + far
    for (const way of mover.route) {
      if (left <= ways[way].long) return along(ways[way], left)
      left -= ways[way].long
    }
    return null
  }

  private clearance(mover: Mover, scene: Scene, reach: number) {
    const nose = mover.long / 2
    const others: Box[] = []
    for (const other of this.movers) {
      const away = Math.hypot(other.x - mover.x, other.z - mover.z)
      if (other === mover || away > reach + nose + 8 || (mover.still > SHOVE && other.still > 1)) continue
      if (away > nose * 2 + 1 || !overlaps(mover, other)) others.push(other)
      else if (other.id < mover.id) return 0
    }
    if (scene.driven) others.push(scene.driven)
    const people = scene.walkers.filter(({ x, z }) => Math.hypot(x - mover.x, z - mover.z) < reach + nose + 3)
    for (let far = nose + 0.4; far < nose + reach; far += LOOK) {
      const spot = this.ahead(mover, far)
      if (!spot) return Infinity
      if (others.some((other) => apart(other, spot.x, spot.z) < mover.half + 0.25)) return far - nose - GAP
      if (people.some(({ x, z, wide }) => Math.hypot(x - spot.x, z - spot.z) < mover.half + wide)) return far - nose - GAP
      if (scene.blocked(spot.x, spot.z)) return far - nose - GAP
    }
    return Infinity
  }

  private limit(mover: Mover, scene: Scene) {
    const { ways } = this.net
    const rush = this.calm ? mover.hurry : PANIC
    const top = (way: Way) => way.pace * rush
    let most = top(ways[mover.route[0]])
    let gap = this.clearance(mover, scene, (mover.speed * mover.speed) / (2 * EASY) + 7)
    let start = ways[mover.route[0]].long - mover.along
    for (let i = 0; i < mover.route.length - 1 && start < 70; i++) {
      const [way, next] = [ways[mover.route[i]], ways[mover.route[i + 1]]]
      if (way.gate) {
        const stop = start - mover.long / 2
        const late = stop < (mover.speed * mover.speed) / (2 * HARD)
        const slow = this.calm && !way.gate.light && way.gate.rank === 0
        if (slow) most = Math.min(most, Math.sqrt(2 * EASY * Math.max(0, stop) + 6))
        if (stop > -0.5 && !late && stop < 45 && !this.may(mover, way, mover.route[i + 1])) gap = Math.min(gap, stop - 0.3)
      }
      most = Math.min(most, Math.sqrt(2 * EASY * Math.max(0, start) + top(next) ** 2))
      start += next.long
    }
    return { most, gap }
  }

  update(delta: number, scene: Scene) {
    this.time += delta
    this.wait -= delta
    if (this.wait <= 0) {
      this.wait = 0.5
      this.look(scene.x, scene.z)
      for (let i = 0; i < 12 && this.movers.length < this.wanted; i++) this.add(scene, NEAR, scene.hidden)
      this.movers = this.movers.filter((mover) => {
        const away = Math.hypot(mover.x - scene.x, mover.z - scene.z)
        return away < GONE && !((away > FAR - 20 || mover.still > STUCK || (!this.calm && away > 35)) && scene.hidden(mover.x, mover.z))
      })
    }
    for (const mover of this.movers) this.move(mover, delta, scene)
    this.movers = this.movers.filter(({ route }) => route.length)
  }

  private move(mover: Mover, delta: number, scene: Scene) {
    const { ways } = this.net
    this.plan(mover)
    const { most, gap } = this.limit(mover, scene)
    const goal = Math.min(most, gap <= 0.2 ? 0 : Math.sqrt(2 * EASY * gap))
    const before = mover.speed
    const slowing = goal < mover.speed
    mover.speed = slowing ? Math.max(goal, mover.speed - (gap < 4 ? HARD * 1.4 : HARD) * delta) : Math.min(goal, mover.speed + SPEEDING * (this.calm ? 1 : 2) * delta)
    mover.braking = mover.speed < 0.3 || before - mover.speed > 1.2 * delta
    mover.still = mover.speed < 0.3 ? mover.still + delta : 0
    mover.bold = Math.max(0, mover.bold - delta)
    mover.honked -= delta
    const close = Math.hypot(scene.x - mover.x, scene.z - mover.z) < 9
    if (mover.still > 1.5 && close && gap < 1 && mover.honked <= 0) {
      mover.honked = 4 + this.chance() * 5
      this.onHonk(mover)
    }
    if (mover.still > PATIENCE + (mover.id % 5) && !this.waiting(mover)) mover.bold = 2.5
    mover.along += mover.speed * delta
    mover.far += mover.speed * delta
    while (mover.route.length && mover.along > ways[mover.route[0]].long) {
      mover.along -= ways[mover.route[0]].long
      mover.route.shift()
    }
    if (!mover.route.length) return
    const [front, back] = [this.ahead(mover, 1.3), this.behind(mover, 1.3)]
    const at = along(ways[mover.route[0]], mover.along)
    const turn = front && Math.hypot(front.x - back.x, front.z - back.z) > 0.2 ? Math.atan2(front.x - back.x, front.z - back.z) : at.angle
    const off = Math.atan2(Math.sin(turn - mover.angle), Math.cos(turn - mover.angle))
    mover.angle += off * Math.min(1, (mover.speed * delta * TURNING) / 30)
    mover.x = at.x
    mover.z = at.z
  }

  private waiting(mover: Mover) {
    const way = this.net.ways[mover.route[0]]
    return way.gate?.light && shade(this.time, way.gate.light.side, way.gate.light.offset) !== 'green'
  }

  private behind(mover: Mover, far: number) {
    const way = this.net.ways[mover.route[0]]
    return mover.along >= far ? along(way, mover.along - far) : { x: mover.x, z: mover.z }
  }

  nearest(x: number, z: number, reach: number) {
    let best: Mover | null = null
    let least = reach
    for (const mover of this.movers) {
      const gap = apart(mover, x, z)
      if (gap < least) [best, least] = [mover, gap]
    }
    return best
  }

  remove(mover: Mover) {
    this.movers = this.movers.filter((other) => other !== mover)
  }
}
