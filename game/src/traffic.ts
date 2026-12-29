import { overlaps } from './crowd.ts'
import { Track } from './pose.ts'
import { goalNear, remaining, type Goal } from './pursuit.ts'
import { along, crossing, shade, type Network, type Way } from './routes.ts'

export const MOST = 22
export interface Reach {
  near: number
  far: number
  gone: number
  sparse: number
  apart: number
  share: number
  seen: number
  first: number
  rolling: number
}
const TOWN: Reach = { near: 55, far: 165, gone: 200, sparse: 12, apart: 16, share: 1 / 6, seen: Infinity, first: 14, rolling: 0.7 }
export const ROAD: Reach = { near: 110, far: 470, gone: 520, sparse: 30, apart: 34, share: 1 / 3, seen: 330, first: 40, rolling: 0.95 }
const [SPEEDING, EASY, HARD] = [2.8, 3.6, 8]
const GAP = 2.4
const WAIT = 3.4
const PATIENCE = 5
const STUCK = 14
const SHOVE = 11
const PANIC = 1.7
const LOOK = 1
const TURNING = 26
const [CHASE, PUSHING, SKID] = [22, 2, 9]
const [CLOSE, FROM, UPTO] = [15, 80, 330]
const [BESIDE, LEFT] = [3, 20]
const [SLOW, REPLAN, AGE, ROLLED] = [5, 1, 45, 1.2]
const SLEW = 0.55
const OFFROAD = 45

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
  harm?: number
  loose?: boolean
  chase?: { crew: number; age: number; slew: number; stopping: boolean; hits: number; aim: { goal: Goal; from: { x: number; z: number } } | null }
}

export interface Bystander {
  x: number
  z: number
  wide: number
}

export type Sight = [id: number, design: number, color: string, x: number, z: number, angle: number, speed: number, braking: boolean, harm: number, crew: number]

const neat = (value: number) => Math.round(value * 100) / 100
const APART = 0.4

export interface Scene {
  x: number
  z: number
  others?: [number, number][]
  rivals?: Box[]
  prey?: Pick<Scene, 'x' | 'z' | 'driven'>
  walkers: Bystander[]
  driven: { x: number; z: number; angle: number; long: number; half: number; speed?: number } | null
  blocked: (x: number, z: number) => boolean
  hidden: (x: number, z: number) => boolean
}

type Box = Pick<Mover, 'x' | 'z' | 'angle' | 'long' | 'half'>

const BUTTED = 62

export const battered = ({ harm = 0, chase }: Pick<Mover, 'harm' | 'chase'>) => harm + (chase?.hits ?? 0) * BUTTED

export function apart({ x, z, angle, long, half }: Box, px: number, pz: number) {
  const [dx, dz] = [px - x, pz - z]
  const [fx, fz] = [Math.sin(angle), Math.cos(angle)]
  return Math.hypot(Math.max(0, Math.abs(dx * fx + dz * fz) - long / 2), Math.max(0, Math.abs(dx * fz - dz * fx) - half))
}

const away = ({ x, z, others }: Pick<Scene, 'x' | 'z' | 'others'>, spot: { x: number; z: number }) => (others ?? []).reduce((least, [ox, oz]) => Math.min(least, Math.hypot(spot.x - ox, spot.z - oz)), Math.hypot(spot.x - x, spot.z - z))

export class Traffic {
  movers: Mover[] = []
  time = 0
  calm = true
  onHonk: (mover: Mover) => void = () => undefined
  onStop: (mover: Mover) => void = () => undefined
  onArrive: (mover: Mover) => void = () => undefined
  heel: () => [number, number] | null = () => null
  onLost: (crew: number) => void = () => undefined
  private goal: Goal | null = null
  private replan = 0
  private net: Network
  private designs: { long: number; half: number }[]
  private paints: string[]
  private chance: () => number
  private reach: Reach
  private spots: { way: number; along: number; x: number; z: number; rank: number }[] = []
  private near: { way: number; along: number; x: number; z: number; rank: number }[] = []
  private count = 0
  private wait = 0
  private crossed = new Map<string, boolean>()
  private tracks = new Map<number, Track>()

  constructor(net: Network, designs: { long: number; half: number }[], paints: string[], chance: () => number = Math.random, reach: Reach = TOWN) {
    this.net = net
    this.reach = reach
    this.designs = designs
    this.paints = paints
    this.chance = chance
    net.ways.forEach((way, i) => {
      if (way.turn || (!way.next.length && !way.exit)) return
      for (let far = 4; far < way.long - 6; far += reach.sparse) this.spots.push({ way: i, along: far, ...along(way, far), rank: way.rank })
    })
  }

  private look(scene: Scene) {
    this.near = this.spots.filter((spot) => away(scene, spot) < this.reach.far)
  }

  told(): Sight[] {
    return this.movers.map((mover) => [mover.id, mover.design, mover.color, neat(mover.x), neat(mover.z), neat(mover.angle), neat(mover.speed), mover.braking, neat(battered(mover)), mover.chase?.crew ?? -1])
  }

  mirror(seen: Sight[], time: number, sent: number, now: number) {
    if (Math.abs(this.time - time) > APART) this.time = time
    const known = new Map(this.movers.map((mover) => [mover.id, mover]))
    this.movers = seen.map(([id, design, color, x, z, angle, speed, braking, harm, crew]) => {
      const mover: Mover = known.get(id) ?? { id, design, color, x, z, angle, ...this.sizes(design), speed, braking, route: [], along: 0, hurry: 1, still: 0, honked: 0, bold: 0, far: 0 }
      Object.assign(mover, { braking, harm })
      if (crew >= 0) mover.chase ??= { crew, age: 0, slew: 0, stopping: false, hits: 0, aim: null }
      if (!known.has(id) || !this.tracks.has(id)) this.tracks.set(id, new Track())
      this.tracks.get(id)!.add(sent, { x, y: 0, z, facing: angle, speed }, now)
      return mover
    })
    const here = new Set(this.movers.map(({ id }) => id))
    for (const id of this.tracks.keys()) if (!here.has(id)) this.tracks.delete(id)
  }

  shadow(delta: number, now: number) {
    this.time += delta
    for (const mover of this.movers) {
      const pose = this.tracks.get(mover.id)?.at(now)
      if (!pose) continue
      Object.assign(mover, { x: pose.x, z: pose.z, angle: pose.facing, speed: pose.speed })
      mover.far += pose.speed * delta
    }
  }

  clear() {
    this.movers = []
    this.tracks.clear()
  }

  sizes: (design: number) => { long: number; half: number } = (design) => this.designs[design] ?? this.designs[0]

  get wanted() {
    return this.calm ? Math.min(MOST, Math.round(this.near.length * this.reach.share)) : 0
  }

  fill(scene: Scene) {
    this.look(scene)
    for (let i = 0; i < 400 && this.movers.length < this.wanted; i++) this.add(scene, this.reach.first, () => true)
  }

  private add(scene: Scene, least: number, fits: (x: number, z: number) => boolean) {
    const spot = this.near[Math.floor(this.chance() * this.near.length)]
    if (!spot || this.chance() > 0.25 + spot.rank * 0.25) return
    const far = away(scene, spot)
    if (far < least || (far < this.reach.seen && !fits(spot.x, spot.z)) || scene.blocked(spot.x, spot.z)) return
    if (this.movers.some(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) < this.reach.apart)) return
    const design = this.pick(this.designs)
    const way = this.net.ways[spot.way]
    const { x, z, angle } = along(way, spot.along)
    this.movers.push({ id: this.count++, design, color: this.paints[this.pick(this.paints)], x, z, angle, ...this.designs[design], speed: way.pace * this.reach.rolling, braking: false, route: [spot.way], along: spot.along, hurry: 0.85 + this.chance() * 0.25, still: 0, honked: 0, bold: 0, far: 0 })
  }

  private target({ prey, x, z, driven }: Scene): [number, number] {
    if (prey) return [prey.x, prey.z]
    return (!driven && this.heel()) || [x, z]
  }

  get chasing() {
    return this.movers.filter(({ chase }) => chase)
  }

  dispatch(design: number, color: string, size: { long: number; half: number }, crew: number, scene: Scene, toward: [number, number] | null = null): Mover | null {
    const { ways } = this.net
    this.goal = goalNear(ways, ...this.target(scene))
    const goal = toward ? goalNear(ways, ...toward) : this.goal
    if (!goal || goal.off > OFFROAD) return toward && this.dispatch(design, color, size, crew, scene)
    const fair = (least: number) => this.spots.filter((spot) => {
      const away = Math.hypot(spot.x - scene.x, spot.z - scene.z)
      const left = remaining(ways, goal, spot.way, spot.along)
      return away > least && left > FROM && left < UPTO && scene.hidden(spot.x, spot.z) && !scene.blocked(spot.x, spot.z) && this.movers.every(({ x, z }) => Math.hypot(x - spot.x, z - spot.z) > this.reach.apart)
    })
    const spot = this.any(fair(FROM)) ?? this.any(fair(CLOSE * 3))
    if (!spot) return toward && this.dispatch(design, color, size, crew, scene)
    const mover: Mover = { id: this.count++, design, color, ...along(ways[spot.way], spot.along), ...size, speed: ways[spot.way].pace, braking: false, route: [spot.way], along: spot.along, hurry: 1, still: 0, honked: 0, bold: 0, far: 0, chase: { crew, age: 0, slew: 0, stopping: false, hits: 0, aim: toward && { goal, from: { x: scene.x, z: scene.z } } } }
    this.movers.push(mover)
    return mover
  }

  loose(design: number, color: string, size: { long: number; half: number }, at: { x: number; z: number; angle: number }, speed: number) {
    const mover: Mover = { id: this.count++, design, color, ...at, ...size, speed, braking: false, route: [0], along: 0, hurry: 1, still: 0, honked: 0, bold: 0, far: 0, loose: true, chase: { crew: 0, age: 0, slew: 0, stopping: false, hits: 0, aim: null } }
    this.movers.push(mover)
    return mover
  }

  private any<T>(list: T[]): T | null {
    return list[Math.floor(this.chance() * list.length)] ?? null
  }

  private pursue(mover: Mover, delta: number, scene: Scene) {
    const { ways } = this.net
    const chase = mover.chase!
    chase.age += delta
    if (chase.aim && (scene.driven || Math.hypot(chase.aim.from.x - scene.x, chase.aim.from.z - scene.z) > LEFT)) {
      chase.aim = null
      this.replan = 0
    }
    const goal = chase.aim?.goal ?? this.goal
    const { x, z } = goal ?? scene
    const away = Math.hypot(x - mover.x, z - mover.z)
    const left = goal ? remaining(ways, goal, mover.route[0], mover.along) : Infinity
    const needs = (mover.speed * mover.speed) / (2 * SKID)
    const fleeing = scene.driven !== null && Math.abs(scene.driven.speed ?? 0) > SLOW
    if (!chase.stopping && !fleeing && (away < (chase.aim ? BESIDE : CLOSE) + needs || left < needs + 1)) {
      chase.stopping = true
      const turn = this.chance() < 0.5 ? SLEW : -SLEW
      chase.slew = [turn, -turn, 0].find((slew) => this.fits(mover, slew, needs, scene)) ?? 0
      if (mover.speed > 6) this.onStop(mover)
    }
    if (chase.stopping && fleeing && mover.speed > 4) Object.assign(chase, { stopping: false, slew: 0 })
    if (mover.speed < 0.6 && (chase.stopping || mover.still > ROLLED) && away < UPTO / 3) return 'arrived'
    return mover.still > STUCK || (chase.age > AGE && scene.hidden(mover.x, mover.z)) ? 'lost' : null
  }

  private fits(mover: Mover, slew: number, far: number, scene: Scene) {
    const spot = this.ahead(mover, far)
    if (!spot) return false
    const angle = (spot.angle ?? mover.angle) + slew
    const [fx, fz] = [Math.sin(angle), Math.cos(angle)]
    return [-1, 0, 1].every((s) => [-1, 0, 1].every((t) => !scene.blocked(spot.x + (fx * s * mover.long) / 2 + fz * t * mover.half, spot.z + (fz * s * mover.long) / 2 - fx * t * mover.half)))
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
      const goal = mover.chase?.aim?.goal ?? this.goal
      if (mover.chase && goal) {
        const { toll } = goal
        const best = next.reduce((a, b) => (toll[b] < toll[a] ? b : a))
        if (toll[best] === Infinity && far > 0) return
        mover.route.push(best)
        far += ways[best].long
        continue
      }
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
    if (mover.chase) return true
    if (light && this.calm && shade(this.time, light.side, light.offset) !== 'green') return false
    if (mover.still > SHOVE) return true
    const mine = this.standing(way, ways[turn].turn)
    return !this.movers.some((other) => {
      if (other === mover || !other.route.length) return false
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
    if (scene.driven && !mover.chase) others.push(scene.driven)
    if (scene.rivals && !mover.chase) others.push(...scene.rivals)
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
    const easy = mover.chase ? SKID : EASY
    const top = (way: Way) => (mover.chase ? Math.min(CHASE, way.pace * PUSHING) : way.pace * rush)
    let most = top(ways[mover.route[0]])
    let gap = this.clearance(mover, scene, (mover.speed * mover.speed) / (2 * easy) + 7)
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
      most = Math.min(most, Math.sqrt(2 * easy * Math.max(0, start) + top(next) ** 2))
      start += next.long
    }
    return { most, gap }
  }

  update(delta: number, scene: Scene) {
    this.time += delta
    this.wait -= delta
    this.replan -= delta
    const chasing = this.chasing.filter(({ loose }) => !loose)
    if (this.replan <= 0 && chasing.length) {
      this.replan = REPLAN
      const [x, z] = this.target(scene)
      if (!this.goal || Math.hypot(this.goal.x - x, this.goal.z - z) > CLOSE / 3) this.goal = goalNear(this.net.ways, x, z)
      for (const mover of chasing) mover.route = mover.route.slice(0, this.net.ways[mover.route[0]].turn || mover.along > this.net.ways[mover.route[0]].long - 8 ? 2 : 1)
    }
    if (this.wait <= 0) {
      this.wait = 0.5
      this.look(scene)
      for (let i = 0; i < 12 && this.movers.length < this.wanted; i++) this.add(scene, this.reach.near, scene.hidden)
      this.movers = this.movers.filter((mover) => {
        if (mover.chase) return true
        const far = away(scene, mover)
        return far < this.reach.gone && !((far > this.reach.far - 20 || mover.still > STUCK || (!this.calm && far > 35)) && scene.hidden(mover.x, mover.z))
      })
    }
    for (const mover of this.movers) if (!mover.loose) this.move(mover, delta, scene)
    for (const mover of chasing) {
      const end = mover.route.length ? this.pursue(mover, delta, scene.prey ? { ...scene, ...scene.prey } : scene) : 'lost'
      if (!end) continue
      this.remove(mover)
      if (end === 'arrived') this.onArrive(mover)
      else this.onLost(mover.chase!.crew)
    }
    this.movers = this.movers.filter(({ route }) => route.length)
  }

  private move(mover: Mover, delta: number, scene: Scene) {
    const { ways } = this.net
    this.plan(mover)
    const { most, gap } = this.limit(mover, scene)
    const { chase } = mover
    const goal = chase?.stopping ? 0 : Math.min(most, gap <= 0.2 ? 0 : Math.sqrt(2 * (chase ? SKID : EASY) * gap))
    const before = mover.speed
    const slowing = goal < mover.speed
    mover.speed = slowing ? Math.max(goal, mover.speed - (chase?.stopping ? SKID : gap < 4 ? HARD * 1.4 : HARD) * delta) : Math.min(goal, mover.speed + SPEEDING * (chase ? 2.6 : this.calm ? 1 : 2) * delta)
    mover.braking = mover.speed < 0.3 || before - mover.speed > 1.2 * delta
    mover.still = mover.speed < 0.3 ? mover.still + delta : 0
    mover.bold = Math.max(0, mover.bold - delta)
    mover.honked -= delta
    const close = Math.hypot(scene.x - mover.x, scene.z - mover.z) < 9
    if (!chase && mover.still > 1.5 && close && gap < 1 && mover.honked <= 0) {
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
    const want = turn + (chase?.stopping ? chase.slew : 0)
    const off = Math.atan2(Math.sin(want - mover.angle), Math.cos(want - mover.angle))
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
