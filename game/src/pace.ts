const [WINDOW, LATE, IDLE] = [45, 21, 250]
const [STEP, LEAST] = [0.1, 0.6]
const [PATIENCE, LONGEST] = [6000, 90000]

export class Pace {
  scale = 1
  private gaps: number[] = []
  private steady = 0
  private patience = PATIENCE
  private raised = Infinity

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
    if (late > 0.25) {
      if (this.raised < PATIENCE) this.patience = Math.min(LONGEST, this.patience * 2)
      this.steady = 0
      this.raised = Infinity
      this.scale = Math.max(LEAST, Number((this.scale - STEP).toFixed(2)))
      return
    }
    this.steady = late < 0.05 ? this.steady + long : 0
    if (this.scale === 1 || this.steady < this.patience) return
    this.scale = Math.min(1, Number((this.scale + STEP).toFixed(2)))
    this.steady = this.raised = 0
  }
}
