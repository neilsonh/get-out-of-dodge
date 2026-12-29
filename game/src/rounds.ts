import { baton, breakFor, CALLED, CALLS, OUTFIT_BREAK, OUTFIT_ROUNDS, payFor, pressure, toughness } from './run.ts'

export type Phase = 'prep' | 'round' | 'over'

const [MOST, HARDER] = [16, 7]
const FRIEND = 0.5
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
  left = breakFor(true, 0)
  waiting = 0
  stage = 1
  arrived = 0
  eased = 0
  players = 1
  private gap = 0
  private calls = 0

  get level() {
    return pressure(this.stage, this.pushed)
  }

  get stayed() {
    return Math.max(0, this.round - this.arrived - Number(this.phase === 'round'))
  }

  get bonus() {
    return payFor(this.stage)
  }

  get wave() {
    const { level, stage, pushed } = this
    const now = wave(level)
    return { ...now, health: wave(toughness(stage, pushed)).health, strike: { ...now.strike, share: now.strike.share * baton(level) } }
  }

  private get pushed() {
    return Math.max(1, this.stayed + 1 - this.eased)
  }

  rest() {
    if (this.phase !== 'prep') return
    this.left += OUTFIT_BREAK
    this.eased = OUTFIT_ROUNDS
  }

  arrive(round: number, stayed: number, eased = 0) {
    this.round = round
    this.arrived = round - stayed
    this.eased = stayed ? eased : 0
    this.left = this.break
  }

  private get break() {
    return breakFor(!this.arrived, this.stayed)
  }

  begin() {
    if (this.phase !== 'prep') return
    this.round++
    this.phase = 'round'
    this.calls = 0
    this.left = 0
    this.waiting = Math.round(this.wave.count * (1 + (this.players - 1) * FRIEND))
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
      this.left = this.break
      return 'survived'
    }
    this.gap -= delta
    if (this.gap > 0 || !this.waiting || standing >= crowd(this.level)) return null
    this.gap = this.wave.gap
    this.waiting--
    return 'send'
  }
}
