import { Spring } from './feel'

const NEAR = 0.035
const LOOSE = 0.24
const APART = 0.08
const TURNED = 0.5
const STEP = 0.24
const LEAN = 0.026
const MOST = 0.17
const BENT = 0.09

const smooth = (from: number, to: number, value: number) => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return share * share * (3 - 2 * share)
}
export const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

const HIPS: [number, number][] = [[0, 0], [0.8, 0.7], [1.57, 0.6], [1.95, 0], [2.36, -0.5], [Math.PI, 0]]

export function hips(off: number) {
  const far = Math.abs(off)
  const next = Math.max(1, HIPS.findIndex(([at]) => at >= far - 1e-6))
  const [[a, from], [b, to]] = [HIPS[next - 1], HIPS[next]]
  return Math.sign(off) * (from + ((to - from) * (far - a)) / (b - a))
}

const UNDER = 0.47
const SPAN = 0.62

export const cycle = (speed: number) => 0.62 - 0.036 * Math.min(6, speed)

export function pace(phase: number, speed: number) {
  const span = Math.min(SPAN, speed * cycle(speed) * 0.6)
  const down = span / Math.max(0.01, speed * cycle(speed))
  const at = phase - UNDER - Math.floor(phase - UNDER + 0.5)
  if (Math.abs(at) <= down / 2) return { along: (-at / down) * span, high: 0, early: 0.5 - at / down }
  const swing = ((at > 0 ? at : at + 1) - down / 2) / (1 - down)
  const ease = smooth(0, 1, swing) - swing * (1 - swing) * (1 - 2 * swing)
  return { along: (ease - 0.5) * span, high: Math.sin(Math.PI * swing), early: swing }
}

export function glance(off: number) {
  const far = Math.abs(off)
  return Math.sign(off) * Math.min(0.95, Math.max(0, far - 0.12)) * (1 - smooth(2, 2.75, far))
}

export class Settle {
  private spring: Spring
  private last = 0
  private kind: boolean | null = null

  constructor(rate: number) {
    this.spring = new Spring(rate, 1)
  }

  step(value: number, kind: boolean, delta: number) {
    if (this.kind !== null && this.kind !== kind) this.spring.value = wrap(this.spring.value + this.last - value)
    this.kind = kind
    this.last = value
    return value + this.spring.step(delta)
  }
}

export interface Tread {
  x: number
  y: number
  z: number
  turn: number
  high: number
}

interface Foot {
  off: { x: number; y: number; z: number; turn: number }
  from: { x: number; y: number; z: number; turn: number }
  last: Tread | null
  held: { x: number; z: number; turn: number } | null
  spent: boolean
  clock: number
}

const foot = (): Foot => ({ off: { x: 0, y: 0, z: 0, turn: 0 }, from: { x: 0, y: 0, z: 0, turn: 0 }, last: null, held: null, spent: false, clock: -1 })

export class Footing {
  private feet = [foot(), foot()]

  clear() {
    this.feet = [foot(), foot()]
  }

  step(goals: Tread[], delta: number, { speed, grounded }: { speed: number; grounded: boolean }) {
    if (goals.some((goal, i) => this.feet[i].last && Math.hypot(goal.x - this.feet[i].last!.x, goal.z - this.feet[i].last!.z) > 1.2)) this.clear()
    goals.forEach((goal, i) => (!grounded ? this.fly(this.feet[i], delta) : speed > 0.6 ? this.roll(this.feet[i], goal, delta, speed) : this.stand(this.feet[i], goal, delta)))
    if (grounded && speed <= 0.6) this.shuffle()
    return goals.map((goal, i) => {
      const { off } = this.feet[i]
      this.feet[i].last = { ...goal }
      return { ...off }
    })
  }

  private fade({ off }: Foot, delta: number, rate: number) {
    const share = Math.exp(-delta * rate)
    off.x *= share
    off.y *= share
    off.z *= share
    off.turn *= share
  }

  private fly(it: Foot, delta: number) {
    it.held = null
    it.clock = -1
    this.fade(it, delta, 9)
  }

  private pin(it: Foot, goal: Tread, delta: number) {
    it.held ??= { x: goal.x + it.off.x, z: goal.z + it.off.z, turn: goal.turn + it.off.turn }
    it.off.x = it.held.x - goal.x
    it.off.z = it.held.z - goal.z
    it.off.turn = wrap(it.held.turn - goal.turn)
    it.off.y += (-Math.max(0, goal.high) - it.off.y) * (1 - Math.exp(-delta * 14))
  }

  private roll(it: Foot, goal: Tread, delta: number, speed: number) {
    it.clock = -1
    const moved = it.last ? Math.hypot(goal.x - it.last.x, goal.z - it.last.z) / Math.max(delta, 1e-4) : Infinity
    const down = goal.high < NEAR && moved < speed * 0.6 + 0.4
    if (!down) it.spent = false
    if (down && !it.spent) {
      this.pin(it, goal, delta)
      if (Math.hypot(it.off.x, it.off.z) < LOOSE) return
      it.spent = true
    }
    it.held = null
    this.fade(it, delta, 8 + speed)
  }

  private stand(it: Foot, goal: Tread, delta: number) {
    if (it.clock < 0 && !it.held && goal.high > NEAR) return this.fade(it, delta, 10)
    if (it.clock < 0) {
      this.pin(it, goal, delta)
      return
    }
    it.clock += delta / STEP
    const share = smooth(0, 1, it.clock)
    const far = Math.hypot(it.from.x, it.from.z)
    for (const name of ['x', 'y', 'z', 'turn'] as const) it.off[name] = it.from[name] * (1 - share)
    it.off.y += Math.sin(Math.PI * Math.min(1, it.clock)) * Math.min(0.1, 0.035 + far * 0.12)
    if (it.clock < 1) return
    it.clock = -1
    it.held = { x: goal.x, z: goal.z, turn: goal.turn }
    it.off = { x: 0, y: 0, z: 0, turn: 0 }
  }

  private shuffle() {
    const wants = this.feet.map(({ off, clock }) => (clock >= 0 ? 0 : Math.max(Math.hypot(off.x, off.z) / APART, Math.abs(off.turn) / TURNED)))
    const next = wants[0] >= wants[1] ? 0 : 1
    if (wants[next] < 1 || (this.feet[1 - next].clock >= 0 && this.feet[1 - next].clock < 0.7)) return
    const it = this.feet[next]
    it.from = { ...it.off }
    it.held = null
    it.clock = 0
  }
}

export interface Going {
  x: number
  z: number
  facing: number
  grounded: boolean
  fall: number
  squat: number
  aim: number
  pitch: number
  locked: boolean
  calm: number
  eyes: number
  y: number
  going: boolean
}

export class Gait {
  readonly footing = new Footing()
  private slow = { x: 0, z: 0 }
  private springs = { x: new Spring(10, 0.8), z: new Spring(10, 0.8), sink: new Spring(14, 0.62), squat: new Spring(26, 1), hips: new Spring(28, 1), chest: new Spring(24, 1), hit: new Spring(13, 0.5), air: new Spring(16, 1), loose: new Spring(15, 0.9), aside: new Spring(20, 1), tx: new Spring(18, 1), tz: new Spring(18, 1), rise: new Spring(13, 1), low: new Spring(16, 1), glance: new Spring(9, 0.9) }
  private stood: number | null = null
  private under = [0, 0]
  floor: ((x: number, z: number) => number) | null = null
  phase = 0
  private wasGrounded = true
  private fell = 0
  private clock = 0
  private fresh = true
  private chest = new Settle(15)
  private gaze = new Settle(15)
  private level: number | null = null
  toward = { x: 0, z: 1 }
  delta = 0
  speed = 0
  grounded = true
  fall = 0
  lag = 0
  aim = 0
  pitch = 0
  calm = 1
  own = 1
  private low = 0
  private brisk = 0

  get lean() {
    const [x, z] = [this.springs.x.value, this.springs.z.value]
    const far = Math.hypot(x, z)
    const most = (far > MOST ? MOST / far : 1) * this.own
    return { x: x * most, z: z * most }
  }
  get sink() { return Math.min(0.24, Math.max(-0.04, this.springs.sink.value)) }
  get squat() { return this.low + (this.springs.squat.value - this.low) * this.own }
  get air() { return Math.min(1, Math.max(0, this.springs.air.value)) }
  get loose() { return Math.max(0, this.springs.loose.value) * this.own }
  get bent() { return this.air * BENT }
  get hit() { return Math.min(1, Math.max(-0.4, this.springs.hit.value)) * this.own }
  get aside() { return Math.min(1, Math.max(0, this.springs.aside.value)) * (1 - this.air) }
  get travel() { return { x: this.springs.tx.value, z: this.springs.tz.value } }
  get rise() { return (this.springs.rise.value - this.springs.low.value) * this.own }

  ground(side: number, x: number, z: number, y: number) {
    const off = this.grounded && this.floor ? this.floor(x, z) - y : 0
    this.under[side] += ((Math.abs(off) < 0.3 ? off : 0) - this.under[side]) * (1 - Math.exp(-this.delta * 22))
    return this.under[side]
  }

  settle() {
    this.springs.low.step(this.delta, Math.max(0, -Math.min(...this.under)) * 0.85)
  }

  get glance() { return this.springs.glance.value * this.own }
  get jog() { return smooth(1, 3.5, this.brisk) * (1 - smooth(6.2, 8, this.brisk)) * (1 - this.air) * this.own }
  get swinging() { return smooth(1, 3.5, this.brisk) * (1 - this.air) * this.own }
  get still() { return 1 - smooth(1, 5, this.brisk) }
  get tuck() { return this.air * (0.25 + 0.75 * this.still) * (1 - Math.min(1, Math.abs(this.fall) / 9)) }
  get shift() {
    const still = (1 - smooth(0.2, 1.5, this.brisk)) * this.calm * (1 - this.air) * this.own
    return { side: (Math.sin(this.clock * 0.55) * 0.75 + Math.sin(this.clock * 1.31 + 1) * 0.25) * still, ahead: Math.sin(this.clock * 0.41 + 2) * still }
  }

  struck(x: number, z: number, amount: number) {
    const far = Math.hypot(x, z)
    if (far > 0.01) this.toward = { x: x / far, z: z / far }
    this.springs.hit.push(Math.min(0.9, amount) * 0.95)
    this.springs.sink.push(Math.min(0.9, amount) * 0.08)
  }

  update(delta: number, now: Going) {
    const { springs, slow } = this
    this.delta = delta
    this.clock += delta
    this.speed = Math.hypot(now.x, now.z)
    this.brisk += (this.speed - this.brisk) * (1 - Math.exp(-delta * 9))
    this.grounded = now.grounded
    this.fall = now.fall
    this.calm = now.calm
    this.own = 1 - now.eyes
    this.low = now.squat
    const climbed = this.stood === null ? 0 : now.y - this.stood
    this.stood = now.grounded ? now.y : null
    if (Math.abs(climbed) > 0.025 && Math.abs(climbed) < 0.4) springs.rise.value -= climbed
    springs.rise.step(delta)
    const way = Math.atan2(now.x, now.z)
    const off = this.speed > 0.3 ? wrap(way - now.aim) : 0
    const across = now.locked && now.going ? smooth(0.95, 1.4, Math.abs(off)) : 0
    const heading = { x: this.speed > 0.3 ? now.x / this.speed : 0, z: this.speed > 0.3 ? now.z / this.speed : 0 }
    if (this.brisk < 0.4) {
      springs.tx.value = heading.x
      springs.tz.value = heading.z
    }
    springs.aside.step(delta, across)
    springs.tx.step(delta, heading.x)
    springs.tz.step(delta, heading.z)
    const legs = now.facing + wrap(now.aim + hips(off) - now.facing) * across
    const share = 1 - Math.exp(-delta * 4.5)
    slow.x += (now.x - slow.x) * share
    slow.z += (now.z - slow.z) * share
    const steady = 0.004 * smooth(4, 9, this.speed) * (1 - this.aside)
    springs.x.step(delta, (now.x - slow.x) * LEAN + now.x * steady)
    springs.z.step(delta, (now.z - slow.z) * LEAN + now.z * steady)
    if (now.grounded && !this.wasGrounded) {
      springs.sink.value += this.bent
      springs.sink.push(Math.min(0.13, Math.max(0, -this.fell) * 0.013))
      springs.air.value = springs.air.speed = 0
    }
    this.wasGrounded = now.grounded
    this.fell = now.fall
    springs.sink.step(delta)
    springs.squat.step(delta, now.squat)
    springs.air.step(delta, Number(!now.grounded))
    springs.hit.step(delta)
    springs.glance.step(delta, now.locked ? 0 : glance(wrap(now.aim - now.facing)))
    springs.loose.step(delta, this.air * 0.4 + Math.max(0, this.sink))
    springs.hips.value = this.fresh ? legs : legs + wrap(springs.hips.value - legs)
    springs.chest.value = this.fresh ? now.facing : now.facing + wrap(springs.chest.value - now.facing)
    this.fresh = false
    this.lag = springs.hips.step(delta, legs) - now.facing
    const chest = springs.chest.step(delta, now.facing)
    this.aim = this.chest.step(now.locked ? now.aim : chest, now.locked, delta)
    this.pitch = this.gaze.step(now.pitch, now.locked, delta)
  }

  counter(chest: number, hips: number, armed: number) {
    const moving = smooth(0.5, 3, this.brisk) * (1 - this.air) * this.own
    this.level ??= chest
    this.level += wrap(chest - this.level) * (1 - Math.exp(-this.delta * (this.speed > 0.5 ? 1.6 : 12)))
    const own = wrap(chest - this.level)
    const fast = smooth(5.5, 8, this.brisk)
    const goal = own * (1 - 0.5 * armed) * (1 - fast) - hips * 0.75 * fast
    return (goal - own) * moving
  }
}

