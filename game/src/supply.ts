import type { Good, Gun } from './goods'
import type { Point } from './town'

const REACH = 70
const KEPT = 45
const LATE = 21
const SELDOM = 4
const [RESTING, PLAYING] = [30, 1]
export const MOST = 24

export function around(shops: { door: Point; goods: Pick<Good, 'gun'>[] }[], [x, z]: Point) {
  const near: Gun[] = []
  const far: Gun[] = []
  shops
    .map(({ door, goods }) => ({ away: Math.hypot(door[0] - x, door[1] - z), goods }))
    .sort((a, b) => a.away - b.away)
    .forEach(({ away, goods }) => (away < REACH ? near : far).push(...goods.flatMap(({ gun }) => gun ?? [])))
  return { near, far }
}

export interface Makes {
  made: () => Gun[]
  advance: (gun: Gun) => boolean
  free: (gun: Gun) => void
}

export class Supply {
  private left: Gun[] = []
  private later: Gun[] = []
  private idle = new Map<Gun, number>()
  private turn = 0
  private makes: Makes

  constructor(makes: Makes) {
    this.makes = makes
  }

  want({ near, far }: { near: Gun[]; far: Gun[] }, seconds: number) {
    const made = this.makes.made()
    const missing = (guns: Gun[]) => [...new Set(guns)].filter((gun) => !made.includes(gun))
    this.left = missing(near)
    this.later = missing(far).filter((gun) => !this.left.includes(gun)).slice(0, Math.max(0, MOST - made.length - this.left.length))
    for (const gun of made) this.idle.set(gun, near.includes(gun) ? 0 : (this.idle.get(gun) ?? 0) + seconds)
    const spare = made.filter((gun) => this.idle.get(gun)! >= KEPT).sort((a, b) => this.idle.get(b)! - this.idle.get(a)!)
    for (const gun of spare.slice(0, Math.max(0, made.length - MOST))) {
      this.idle.delete(gun)
      this.makes.free(gun)
    }
  }

  spend(gap: number, resting: boolean, now = () => performance.now()) {
    if (!resting && (!this.left.length || (gap > LATE && this.turn++ % SELDOM))) return
    const from = now()
    do {
      const list = this.left.length || !resting ? this.left : this.later
      if (!list.length) return
      if (this.makes.advance(list[0])) list.shift()
    } while (now() - from < (resting ? RESTING : PLAYING))
  }
}
