import type { Good, Gun } from './goods'
import type { Point } from './town'

const REACH = 70
const KEPT = 45
const LATE = 21
const SELDOM = 4
const [RESTING, PLAYING] = [30, 1]

export function around(shops: { door: Point; goods: Pick<Good, 'gun'>[] }[], [x, z]: Point) {
  return shops
    .map(({ door, goods }) => ({ away: Math.hypot(door[0] - x, door[1] - z), goods }))
    .filter(({ away }) => away < REACH)
    .sort((a, b) => a.away - b.away)
    .flatMap(({ goods }) => goods.flatMap(({ gun }) => gun ?? []))
}

export interface Makes {
  made: () => Gun[]
  advance: (gun: Gun) => boolean
  free: (gun: Gun) => void
}

export class Supply {
  private wanted = new Set<Gun>()
  private left: Gun[] = []
  private idle = new Map<Gun, number>()
  private turn = 0
  private makes: Makes

  constructor(makes: Makes) {
    this.makes = makes
  }

  want(guns: Gun[], seconds: number) {
    this.wanted = new Set(guns)
    const made = this.makes.made()
    this.left = [...this.wanted].filter((gun) => !made.includes(gun))
    for (const gun of made) {
      const idle = this.wanted.has(gun) ? 0 : (this.idle.get(gun) ?? 0) + seconds
      this.idle.set(gun, idle)
      if (idle < KEPT) continue
      this.idle.delete(gun)
      this.makes.free(gun)
    }
  }

  spend(gap: number, resting: boolean, now = () => performance.now()) {
    if (!this.left.length || (!resting && gap > LATE && this.turn++ % SELDOM)) return
    const from = now()
    do if (this.makes.advance(this.left[0])) this.left.shift()
    while (this.left.length && now() - from < (resting ? RESTING : PLAYING))
  }
}
