const [WINDOW, LATE, IDLE] = [30, 21, 250]
const [OFTEN, SELDOM] = [0.15, 0.05]
const [STEP, LEAST] = [0.1, 0.6]
const [HEAVY, WORTH, STUCK] = [0.7, 0.9, 6]
const [PATIENCE, LONGEST] = [6000, 90000]

const [SHARPEST, PIXELS] = [1.5, 1920 * 992 * 1.5 ** 2]

export const sharpness = (wide: number, tall: number, ratio: number) => Math.min(ratio, SHARPEST, Math.sqrt(PIXELS / (wide * tall)))

export class Pace {
  scale = 1
  easy = false
  private gaps: number[] = []
  private steady = 0
  private patience = PATIENCE
  private raised = Infinity
  private slow = 0
  private stuck: number[] = []
  private resting = 0

  update(gap: number) {
    if (gap > IDLE) {
      this.gaps = []
      return
    }
    this.gaps.push(gap)
    if (this.gaps.length < WINDOW) return
    const late = this.gaps.filter((one) => one > LATE).length / WINDOW
    const long = this.gaps.reduce((sum, one) => sum + one, 0)
    this.gaps = []
    this.raised += long
    this.resting = Math.max(0, this.resting - long)
    if (late > OFTEN) {
      if (this.resting) return
      if (this.scale === 1) this.slow = long
      if (this.scale === LEAST) this.stuck.push(long)
      if (this.stuck.length === STUCK) {
        const usual = this.stuck.reduce((sum, one) => sum + one, 0) / STUCK
        this.stuck = []
        if (usual > this.slow * WORTH) {
          this.scale = 1
          this.resting = LONGEST
          return
        }
      }
      if (this.raised < PATIENCE) this.patience = Math.min(LONGEST, this.patience * 2)
      this.steady = 0
      this.raised = Infinity
      if (this.easy || late > HEAVY) this.scale = Math.max(LEAST, Number((this.scale - STEP * (late > HEAVY ? 2 : 1)).toFixed(2)))
      this.easy = true
      return
    }
    this.stuck = []
    this.steady = late < SELDOM ? this.steady + long : 0
    if (!this.easy || this.steady < this.patience) return
    if (this.scale === 1) this.easy = false
    this.scale = Math.min(1, Number((this.scale + STEP).toFixed(2)))
    this.steady = this.raised = 0
  }
}
