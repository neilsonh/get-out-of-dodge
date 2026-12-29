import type { Gun } from './goods'
import type { Heavy } from './oddments'

const KEPT = 20

export type Arm = Gun | Heavy

export interface Store {
  has: (arm: Arm) => boolean
  bring: (arm: Arm) => Promise<boolean>
  fit: (arm: Arm) => void
  shed: (arm: Arm) => void
}

type State = 'coming' | 'ready' | 'fitted' | 'failed'

export class Armory {
  private states = new Map<Arm, State>()
  private idle = new Map<Arm, number>()
  private coming = new Map<Arm, Promise<void>>()
  private store: Store

  constructor(store: Store) {
    this.store = store
  }

  knows(arm: Arm) {
    return this.states.has(arm)
  }

  get fitted() {
    return [...this.states].filter(([, state]) => state === 'fitted').map(([gun]) => gun)
  }

  update(wanted: Set<Arm>, busy: Arm | null, seconds: number) {
    for (const gun of wanted) {
      this.idle.set(gun, 0)
      if (!this.states.has(gun) && this.store.has(gun)) this.fetch(gun)
      if (this.states.get(gun) !== 'ready' || gun === busy) continue
      this.states.set(gun, 'fitted')
      this.store.fit(gun)
      return
    }
    for (const [gun, state] of this.states) {
      if (wanted.has(gun) || state === 'coming' || state === 'failed') continue
      const idle = (this.idle.get(gun) ?? 0) + seconds
      this.idle.set(gun, idle)
      if (idle < KEPT) continue
      this.states.delete(gun)
      this.store.shed(gun)
      return
    }
  }

  async settled() {
    await Promise.all(this.coming.values())
  }

  private fetch(gun: Arm) {
    this.states.set(gun, 'coming')
    const task = this.store.bring(gun).then((here) => {
      this.states.set(gun, here ? 'ready' : 'failed')
      this.coming.delete(gun)
    })
    this.coming.set(gun, task)
  }
}
