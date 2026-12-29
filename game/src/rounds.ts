import { CALLED, CALLS } from './run.ts'

export type Phase = 'prep' | 'round' | 'over'

const FIRST_PREP = 45
const PREP = 45
const [MOST, HARDER] = [16, 7]
const RICHEST = 3
const COUNTS = [6, 8, 13, 18, 24]

export const crowd = (round: number) => MOST + (round > HARDER ? 6 : 0)

export function wave(round: number) {
  const late = Math.max(0, round - HARDER)
  return {
    count: COUNTS[round - 1] ?? 24 + (round - 5) * 3 + (late && 6 + late * 2),
    gap: Math.max(0.3, 2 * 0.93 ** (round - 1) * (late ? 0.6 : 1) * 0.95 ** late),
    health: Math.round(round < 10 ? 50 + round * 100 : 950 * 1.1 ** (round - 9)),
    runners: Math.min(0.75, Math.max(0, (round - 3) * 0.1)),
    walk: Math.min(4.8, 2.5 + (round - 1) * 0.18),
    run: Math.min(6.2, 4.6 + (round - 1) * 0.18),
    tight: Math.max(0.45, 1 - Math.max(0, round - 4) * 0.07),
    shield: round < 5 ? 0 : Math.min(0.25, 0.1 + (round - 5) * 0.03),
    strike: {
      share: Math.min(1, 0.5 + (round - 1) * 0.1),
      wind: Math.max(0.28, 0.5 - (round - 1) * 0.04),
      rest: Math.max(1, 1.5 - (round - 1) * 0.08),
      grace: Math.max(0.6, 0.95 - (round - 1) * 0.06),
    },
    swat: round < 7 ? 0 : Math.min(0.2, 0.08 + (round - 7) * 0.03),
  }
}

export class Rounds {
  phase: Phase = 'prep'
  round = 0
  left = FIRST_PREP
  waiting = 0
  heat = 0
  arrived = 0
  private gap = 0
  private calls = 0

  get level() {
    return this.round + this.heat + Math.floor(this.stayed / 2)
  }

  get stayed() {
    return Math.max(0, this.round - this.arrived - Number(this.phase === 'round'))
  }

  get bonus() {
    return Math.min(RICHEST, 1 + this.stayed * 0.25)
  }

  begin() {
    if (this.phase !== 'prep') return
    this.round++
    this.phase = 'round'
    this.calls = 0
    this.left = 0
    this.waiting = wave(this.level).count
    this.gap = 0
  }

  call() {
    if (this.phase !== 'round' || this.calls >= CALLS) return false
    this.calls++
    this.waiting += CALLED
    return true
  }

  end() {
    this.phase = 'over'
  }

  update(delta: number, standing: number): 'began' | 'survived' | 'send' | null {
    if (this.phase === 'over') return null
    if (this.phase === 'prep') {
      this.left = Math.max(0, this.left - delta)
      if (this.left > 0) return null
      this.begin()
      return 'began'
    }
    if (!this.waiting && !standing) {
      this.phase = 'prep'
      this.left = PREP
      return 'survived'
    }
    this.gap -= delta
    if (this.gap > 0 || !this.waiting || standing >= crowd(this.level)) return null
    this.gap = wave(this.level).gap
    this.waiting--
    return 'send'
  }
}
