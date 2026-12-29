const [FASTEST, GAINS, BRAKES] = [42, 7, 11]
const [BEHIND, KEEP] = [22, 0.7]
const [DRIFT, SLAM, SLIDE] = [2.6, 7.5, 9]
const [READY, SWING] = [0.9, 1.1]
const [REST, MORE] = [1.7, 1.6]
const [AHEAD, ROOMY] = [34, 2.3]
const SLOWEST = 7

export interface Placed {
  far: number
  off: number
  speed: number
}

export type Mood = 'chase' | 'slam' | 'rest'

export interface Hunt {
  delta: number
  prey: Placed & { half: number; long: number }
  others: Placed[]
  room: [left: number, right: number]
}

export class Hunter {
  far: number
  off: number
  speed: number
  slide = 0
  mood: Mood = 'chase'
  side = 1
  private wait = 0
  private half: number
  private long: number
  private chance: () => number
  private rest: number

  constructor({ far, off, speed }: Placed, { half, long }: { half: number; long: number }, rest = 1, chance: () => number = Math.random) {
    this.far = far
    this.off = off
    this.speed = speed
    this.half = half
    this.long = long
    this.chance = chance
    this.rest = rest
  }

  get turn() {
    return Math.atan2(this.slide, Math.max(8, this.speed))
  }

  private choose({ prey, room }: Hunt) {
    const wide = prey.half + this.half + 0.9
    const [left, right] = [prey.off - wide - room[0], room[1] - prey.off - wide]
    this.side = Math.min(left, right) < 0 ? (left > right ? -1 : 1) : Math.abs(this.off - prey.off) > 1 ? Math.sign(this.off - prey.off) : this.chance() < 0.5 ? -1 : 1
  }

  private dodge(aim: number, { others, room }: Hunt) {
    const blocking = others.filter(({ far, off }) => far > this.far && far - this.far < AHEAD && Math.abs(off - this.off) < ROOMY).sort((a, b) => a.far - b.far)[0]
    if (!blocking) return { aim, most: Infinity }
    const past = [blocking.off - ROOMY - 1.1, blocking.off + ROOMY + 1.1].filter((off) => off > room[0] && off < room[1])
    const spot = past.sort((a, b) => Math.abs(a - aim) - Math.abs(b - aim))[0] ?? this.off
    return { aim: spot, most: blocking.far - this.far < 11 ? Math.max(0, blocking.speed - 1) : Infinity }
  }

  update(hunt: Hunt) {
    const { delta, prey, room } = hunt
    const wide = prey.half + this.half
    const gap = prey.far - this.far
    this.wait -= delta
    if (gap > BEHIND) this.choose(hunt)
    const level = Math.abs(gap) < 2.2 && prey.speed > SLOWEST
    if (this.mood === 'rest' && this.wait <= 0) [this.mood, this.wait] = ['chase', READY]
    if (this.mood === 'chase' && !level) this.wait = READY
    if (this.mood === 'chase' && level && this.wait <= 0) [this.mood, this.wait] = ['slam', SWING]
    if (this.mood === 'slam' && (this.wait <= 0 || !level)) this.settle()
    const apart = this.mood === 'rest' ? wide + 2 : wide + 0.9
    const wanted = gap > BEHIND ? prey.off + this.side * (wide + 0.9) : prey.off + this.side * apart
    const { aim, most } = this.mood === 'slam' ? { aim: prey.off, most: Infinity } : this.dodge(Math.min(room[1], Math.max(room[0], wanted)), hunt)
    const left = gap - (this.mood === 'rest' ? 2.5 : 0)
    const closing = left > 0 ? Math.min(left * KEEP, Math.sqrt(BRAKES * left)) : left * KEEP
    const target = Math.min(most, FASTEST, Math.max(0, prey.speed + closing))
    this.speed += Math.min(GAINS * delta, Math.max(-BRAKES * delta, target - this.speed))
    const push = Math.min(1, this.speed / SLOWEST)
    const glide = this.mood === 'slam' ? Math.sign(aim - this.off) * SLAM : Math.min(DRIFT, Math.max(-DRIFT, (aim - this.off) * 1.6))
    this.slide += Math.min(SLIDE * 2 * delta, Math.max(-SLIDE * 2 * delta, glide * push - this.slide))
    this.far += this.speed * delta
    this.off += this.slide * delta
    const over = prey.far - this.far
    if (Math.abs(over) < (prey.long + this.long) / 2 - 0.3 && Math.abs(prey.off - this.off) < wide) this.off = prey.off + (Math.sign(this.off - prey.off) || this.side) * wide
    this.off = Math.min(room[1], Math.max(room[0], this.off))
  }

  settle() {
    this.mood = 'rest'
    this.wait = (REST + this.chance() * MORE) * this.rest
    this.slide = 0
  }
}
