import { taped } from './families.ts'
import { gaited, stepping } from './feeding.ts'
import { FLIP, FRESH } from './flip.ts'
import { gated } from './gate.ts'
import { mannered, type Handled, type Manner } from './handling.ts'
import { isOddFeed, reloading, type OddFeed } from './motions.ts'

export type Feed = 'mag' | 'belt' | 'shell' | 'top' | 'strip' | 'break' | 'cylinder' | 'gate' | 'clip' | 'front' | 'rear' | OddFeed
export type Spot = 'home' | 'mag' | 'pulled' | 'pouch' | 'under' | 'pushed' | 'port' | 'pressed' | 'breech' | 'barrel' | 'pull' | 'back' | 'lid' | 'raised' | 'poised' | 'slap' | 'tapped'
export type Beat = 'lift' | 'out' | 'drop' | 'fresh' | 'in' | 'round' | 'load' | 'open' | 'eject' | 'rack' | 'close' | 'catch' | 'tug' | 'pour' | 'start' | 'stop' | 'turn'
type Track<T> = [at: number, value: T][]

export interface Plan {
  long: number
  left: Track<Spot>
  right: Track<Spot>
  travel: Track<number>
  lid: Track<number>
  turn?: Track<number>
  slide?: Track<number>
  lean?: Track<number>
  handled?: Handled
  manner?: Manner
  beats: Track<Beat>
}

export const FREED = 0.8
export const STRIP = { time: 0.6, holds: 5, next: 1.3 }

export interface Job {
  feed: Feed
  time: number
  count: number
  empty: boolean
  racks: 'L' | 'R' | null
  spent?: number
  live?: number
  flip?: boolean
  each?: number
  way?: string
}

export function planned(job: Job): Plan {
  const plan = timed(job)
  const gait = plan.handled ? undefined : gaited(job.way)
  return gait ? { ...plan, handled: stepping(gait, plan) } : plan
}

function timed({ feed, time, count, empty, racks, spent = count, live = 0, flip, each = 1, way }: Job): Plan {
  if (isOddFeed(feed)) return reloading(feed, time)
  if (feed === 'gate') return gated(time, count, spent, live)
  const plan: Plan = { long: time, left: [[0, 'home']], right: [[0, 'home']], travel: [[0, 0]], lid: [[0, 0]], beats: [] }
  const { left, right, travel, lid, beats } = plan
  const rack = (from: number) => {
    const hand = racks === 'L' ? left : right
    if (racks === 'R') left.push([from + 0.22, 'home'])
    if (racks === 'R') hand.push([from, 'home'])
    hand.push([from + 0.24, 'pull'], [from + 0.3, 'pull'], [from + 0.42, 'back'], [from + 0.47, 'back'], [from + 0.54, 'pull'], [from + 0.8, 'home'])
    travel.push([from + 0.3, travel[travel.length - 1][1]], [from + 0.42, 1], [from + 0.47, 1], [from + 0.53, 0])
    beats.push([from + 0.4, 'open'], [from + 0.52, 'close'])
    return from + 0.82
  }

  const manner = feed === 'mag' && way ? mannered(way) : undefined
  if (manner) {
    const { seated, end } = flip ? FLIP : FRESH
    plan.long = empty && racks ? time * seated + 0.82 : time * (flip && empty ? FREED : end)
    const usual = empty ? manner.none : manner.some
    const handled = flip ? taped(usual, (time * FLIP.beats[2][0]) / plan.long) : usual
    const spread = <T>(keys: readonly (readonly [number, T])[] = []) => keys.map(([at, value]): [number, T] => [at * plan.long, value])
    left.push(...spread(handled.left))
    right.push(...spread(handled.right))
    beats.push(...spread(handled.beats))
    if (handled.travel) plan.travel = spread(handled.travel)
    return { ...plan, manner, handled, slide: [[0, 0], ...spread(handled.slide)], lean: [[0, 0], ...spread(handled.lean)] }
  }

  if (feed === 'mag') {
    const swap = flip ? FLIP : FRESH
    left.push(...swap.left.map(([at, spot]): [number, Spot] => [time * at, spot]))
    beats.push(...swap.beats.map(([at, beat]): [number, Beat] => [time * at, beat]))
    if (empty && racks) plan.long = rack(time * swap.seated)
    else {
      plan.long = time * swap.end
      left.push([plan.long, 'home'])
      if (empty) beats.push([plan.long - time * 0.07, 'close'])
    }
  }

  if (feed === 'belt') {
    left.push([time * 0.08, 'lid'], [time * 0.16, 'raised'], [time * 0.26, 'mag'], [time * 0.29, 'mag'], [time * 0.37, 'pulled'], [time * 0.48, 'pouch'], [time * 0.52, 'pouch'], [time * 0.64, 'pulled'], [time * 0.72, 'mag'], [time * 0.75, 'mag'], [time * 0.84, 'raised'], [time * 0.9, 'lid'])
    lid.push([time * 0.08, 0], [time * 0.16, 1], [time * 0.84, 1], [time * 0.9, 0])
    beats.push([time * 0.09, 'lift'], [time * 0.29, 'out'], [time * 0.38, 'drop'], [time * 0.5, 'fresh'], [time * 0.715, 'in'], [time * 0.895, 'close'])
    if (empty && racks) plan.long = rack(time * 0.9)
    else left.push([time, 'home'])
  }

  if (feed === 'shell' || feed === 'top') {
    const hand = feed === 'shell' ? left : right
    const [near, deep]: Spot[] = feed === 'shell' ? ['under', 'pushed'] : ['port', 'pressed']
    let at = 0.12
    if (feed === 'top') {
      right.push([0.2, 'pull'], [0.38, 'back'], [0.42, 'back'])
      travel.push([0.22, 0], [0.38, 1])
      beats.push([0.34, 'open'])
      at = 0.42
    }
    for (let i = 0; i < Math.ceil(count / each); i++) {
      hand.push([at + time * 0.37, 'pouch'], [at + time * 0.8, near], [at + time * 0.92, deep])
      beats.push([at + time * 0.38, 'round'], [at + time * 0.9, 'load'])
      at += time
    }
    if (feed === 'top') {
      right.push([at + 0.2, 'back'], [at + 0.36, 'pull'], [at + 0.58, 'home'])
      travel.push([at + 0.2, 1], [at + 0.36, 0])
      beats.push([at + 0.34, 'close'])
      plan.long = at + 0.6
    } else if (empty) {
      left.push([at + 0.26, 'home'])
      if (racks === 'R') right.push([at + 0.1, 'home'], [at + 0.28, 'pull'], [at + 0.54, 'pull'], [at + 0.62, 'home'])
      travel.push([at + 0.28, 0], [at + 0.41, 1], [at + 0.45, 1], [at + 0.57, 0])
      beats.push([at + 0.39, 'open'], [at + 0.55, 'close'])
      plan.long = at + 0.62
    } else {
      left.push([at + 0.26, 'home'])
      plan.long = at + 0.28
    }
  }

  if (feed === 'break') {
    left.push([time * 0.12, 'barrel'], [time * 0.24, 'barrel'], [time * 0.42, 'pouch'], [time * 0.48, 'pouch'], [time * 0.62, 'pulled'], [time * 0.7, 'breech'], [time * 0.73, 'breech'], [time * 0.8, 'barrel'], [time * 0.88, 'barrel'], [time, 'home'])
    travel.push([time * 0.12, 0], [time * 0.24, 1], [time * 0.79, 1], [time * 0.88, 0])
    beats.push([time * 0.14, 'open'], [time * 0.25, 'eject'], [time * 0.45, 'round'], [time * 0.7, 'in'], [time * 0.87, 'close'])
  }

  if (feed === 'cylinder') {
    left.push([time * 0.09, 'barrel'], [time * 0.25, 'barrel'], [time * 0.34, 'pouch'], [time * 0.36, 'pouch'], [time * 0.52, 'breech'], [time * 0.56, 'breech'], [time * 0.65, 'pressed'], [time * 0.7, 'pressed'], [time * 0.79, 'barrel'], [time * 0.86, 'barrel'], [time, 'home'])
    travel.push([time * 0.1, 0], [time * 0.17, 1], [time * 0.79, 1], [time * 0.85, 0])
    beats.push([time * 0.1, 'open'], [time * 0.225, 'eject'], [time * 0.35, 'round'], [time * 0.67, 'in'], [time * 0.84, 'close'])
  }

  if (feed === 'clip') {
    let at = 0
    if (empty) travel[0][1] = 1
    else {
      right.push([0.2, 'pull'], [0.36, 'back'])
      travel.push([0.2, 0], [0.36, 1])
      beats.push([0.34, 'open'], [0.36, 'drop'])
      at = 0.36
    }
    right.push([at + time * 0.26, 'pouch'], [at + time * 0.33, 'pouch'], [at + time * 0.56, 'pulled'], [at + time * 0.68, 'mag'], [at + time * 0.73, 'mag'], [at + time * 0.8, 'pulled'], [at + time, 'home'])
    travel.push([at + time * 0.75, 1], [at + time * 0.8, 0])
    beats.push([at + time * 0.3, 'fresh'], [at + time * 0.68, 'in'], [at + time * 0.76, 'close'])
    plan.long = at + time
  }

  if (feed === 'strip') {
    const pace = time / STRIP.time
    const step = STRIP.next * pace
    const last = (Math.max(1, Math.ceil(count / STRIP.holds)) - 1) * step
    right.push([0.2 * pace, 'pull'], [0.38 * pace, 'back'])
    travel.push([0.22 * pace, 0], [0.38 * pace, 1], [last + 1.88 * pace, 1], [last + 2.04 * pace, 0])
    beats.push([0.34 * pace, 'open'])
    for (let at = 0; at <= last + 1e-6; at += step) {
      right.push([at + 0.42 * pace, at ? 'pressed' : 'back'], [at + 0.7 * pace, 'pouch'], [at + 1.06 * pace, 'port'], [at + 1.2 * pace, 'port'], [at + 1.55 * pace, 'pressed'], [at + 1.64 * pace, 'pressed'])
      beats.push([at + 0.71 * pace, 'round'], [at + 1.54 * pace, 'in'])
    }
    right.push([last + 1.88 * pace, 'back'], [last + 2.04 * pace, 'pull'], [last + 2.26 * pace, 'home'])
    beats.push([last + 2.02 * pace, 'close'])
    plan.long = last + 2.28 * pace
  }

  if (feed === 'front' || feed === 'rear') {
    left.push([time * 0.1, 'home'], [time * 0.26, 'pouch'], [time * 0.31, 'pouch'], [time * 0.5, 'pulled'], [time * 0.55, 'pulled'], [time * 0.76, 'mag'], [time * 0.81, 'mag'], [time, 'home'])
    beats.push([time * 0.28, 'fresh'], [time * 0.75, 'in'], [time * 0.82, 'close'])
  }
  return plan
}

const smooth = (share: number) => share * share * (3 - 2 * share)

export function between<T>(track: Track<T>, at: number): { from: T; to: T; share: number; raw: number } {
  const next = track.findIndex(([time]) => time > at)
  if (next === 0) return { from: track[0][1], to: track[0][1], share: 0, raw: 0 }
  if (next < 0) return { from: track[track.length - 1][1], to: track[track.length - 1][1], share: 1, raw: 1 }
  const [[start, from], [end, to]] = [track[next - 1], track[next]]
  const raw = (at - start) / (end - start)
  return { from, to, share: smooth(raw), raw }
}

export function level(track: Track<number>, at: number) {
  const { from, to, share } = between(track, at)
  return from + (to - from) * share
}

type Seat = { y: number; z: number }

const HANGS = 0.27

export function raised(grip: Seat, well?: Seat | null, opens = 0, drawn = 0) {
  const back = Math.max(0, -grip.z - 0.036)
  const [behind, below] = well ? [Math.max(0, -well.z), Math.max(0, -well.y - 0.1)] : [0, 0]
  const long = Math.max(0, -drawn - HANGS)
  return { out: back * 2.1 + behind * 1.3 + below * 0.6 + opens * 1.1 + long * 0.6, up: back * 0.6 + behind * 0.32 + below * 0.45 - opens * 0.33 + long * 0.7 }
}

export class Reload {
  clock = 0
  carrying: 'mag' | 'round' | 'nothing' | null = null
  plan: Plan
  job: Job
  private heard = 0
  private loaded = 0

  constructor(job: Job) {
    this.job = { ...job, spent: job.spent ?? job.count }
    this.plan = planned(this.job)
  }

  get done() {
    return this.clock >= this.plan.long
  }

  get busy() {
    const [up, down] = this.job.feed === 'rear' ? [0.5, 0.55] : this.job.feed === 'front' ? [0.4, 0.45] : [0.26, 0.28]
    return smooth(Math.min(1, this.clock / up)) * smooth(Math.min(1, Math.max(0, this.plan.long - this.clock) / down))
  }

  get dive() {
    const { feed, time } = this.job
    const fresh = ['front', 'rear', 'belt'].includes(feed) ? this.plan.beats.find(([, beat]) => beat === 'fresh') : undefined
    return fresh ? smooth(Math.max(0, 1 - Math.abs(this.clock - fresh[0]) / (time * (feed === 'belt' ? 0.065 : 0.08)))) : null
  }

  get bare() {
    if (this.plan.manner) return 0
    const when = (beat: Beat) => this.plan.beats.find(([, name]) => name === beat)?.[0]
    const [out, back] = [when('out'), when('in')]
    if (out === undefined || back === undefined) return 0
    return smooth(Math.max(0, Math.min(1, (this.clock - out) / 0.28, (back - this.clock) / 0.1)))
  }

  get side(): 'L' | 'R' {
    return ['top', 'strip', 'clip', 'span', 'quiver', 'cord', 'fuel'].includes(this.job.feed) ? 'R' : 'L'
  }

  get stoppable() {
    return ['shell', 'top', 'gate'].includes(this.job.feed)
  }

  get handful() {
    return this.job.each ?? 1
  }

  finish() {
    if (!this.stoppable) return
    const count = Math.min(this.job.count, (this.loaded + Number(this.carrying === 'round')) * this.handful)
    if (count === this.job.count) return
    const since = this.clock
    this.job = { ...this.job, count }
    this.plan = planned(this.job)
    this.clock = Math.min(since, this.plan.long)
  }

  update(delta: number): Beat[] {
    this.clock += delta
    const passed: Beat[] = []
    while (this.heard < this.plan.beats.length && this.plan.beats[this.heard][0] <= this.clock) {
      const beat = this.plan.beats[this.heard++][1]
      if (beat === 'fresh' || (beat === 'out' && !this.plan.handled?.slide)) this.carrying = 'mag'
      if (beat === 'drop') this.carrying = 'nothing'
      if (beat === 'round') this.carrying = 'round'
      if (beat === 'in' || beat === 'load') this.carrying = null
      if (beat === 'load') this.loaded++
      passed.push(beat)
    }
    return passed
  }
}
