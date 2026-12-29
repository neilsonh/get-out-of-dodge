const [WINDOW, LATE, IDLE] = [30, 21, 250]
const [SLOWEST, FEWEST, AWAY] = [2000, 5, 900]
const [OFTEN, SELDOM] = [0.15, 0.05]
const [STEP, LEAST] = [0.1, 0.6]
const [HEAVY, WORSE, STUCK, TRIAL] = [0.7, 1.1, 6, 2]
const [PATIENCE, LONGEST, SETTLED] = [6000, 90000, 45000]

const [SHARPEST, PIXELS] = [1.5, 1920 * 992 * 1.5 ** 2]

export const sharpness = (wide: number, tall: number, ratio: number) => Math.min(ratio, SHARPEST, Math.sqrt(PIXELS / (wide * tall)))

export class Pace {
  scale = 1
  easy = false
  lean: 0 | 1 | 2 = 0
  private gaps: number[] = []
  private steady = 0
  private patience = PATIENCE
  private raised = Infinity
  private stuck: number[] = []
  private trial: number[] | null = null
  private usual = 0
  private resting = 0
  private idle = false

  update(gap: number) {
    const first = gap > AWAY || (gap > IDLE && !this.idle)
    this.idle = gap > IDLE
    if (first) {
      this.gaps = []
      return
    }
    this.gaps.push(gap)
    const long = this.gaps.reduce((sum, one) => sum + one, 0)
    if (this.gaps.length < WINDOW && (long < SLOWEST || this.gaps.length < FEWEST)) return
    const late = this.gaps.filter((one) => one > LATE).length / this.gaps.length
    const usual = long / this.gaps.length
    this.gaps = []
    this.raised += long
    this.resting = Math.max(0, this.resting - long)
    if (this.trial) {
      this.trial.push(usual)
      if (this.trial.length < TRIAL) return
      if (usual > this.usual * WORSE) this.scale = LEAST
      this.trial = null
      this.resting = SETTLED
      return
    }
    if (late > OFTEN) {
      if (this.scale === 1 && this.resting) return
      if (this.scale === LEAST && this.lean < 2) {
        this.lean = 2
        return
      }
      if (this.scale === LEAST && !this.resting) this.stuck.push(usual)
      if (this.stuck.length === STUCK) {
        this.usual = this.stuck.reduce((sum, one) => sum + one, 0) / STUCK
        this.stuck = []
        this.trial = []
        this.scale = 1
        return
      }
      if (this.raised < PATIENCE) this.patience = Math.min(LONGEST, this.patience * 2)
      this.steady = 0
      this.raised = Infinity
      if (this.easy || late > HEAVY) this.scale = Math.max(LEAST, Number((this.scale - STEP * (late > HEAVY ? 2 : 1)).toFixed(2)))
      if (this.easy) this.lean = this.lean || 1
      this.easy = true
      return
    }
    this.stuck = []
    this.steady = late < SELDOM ? this.steady + long : 0
    if (!this.easy || this.steady < this.patience) return
    if (this.scale === 1 && this.lean) {
      this.lean = this.lean === 2 ? 1 : 0
      this.steady = this.raised = 0
      return
    }
    if (this.scale === 1) this.easy = false
    this.scale = Math.min(1, Number((this.scale + STEP).toFixed(2)))
    this.steady = this.raised = 0
  }
}
