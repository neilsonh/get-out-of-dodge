export class Glide {
  private last: number[] | null = null
  private speed: number[] = []
  private from: number[] = []
  private push: number[] = []
  private mode: unknown = null
  private since = Infinity
  private lasts: number

  constructor(lasts = 0.16) {
    this.lasts = lasts
  }

  forget() {
    this.last = null
    this.since = Infinity
  }

  to(mode: unknown, wanted: number[], delta: number) {
    const { last, lasts } = this
    if (last && mode !== this.mode) {
      this.from = last.map((value, i) => value - wanted[i])
      this.push = this.speed.map((value) => value * lasts)
      this.since = 0
    }
    this.mode = mode
    this.since += delta
    const part = Math.min(1, this.since / lasts)
    const [stay, carry] = [(1 + 2 * part) * (1 - part) ** 2, part * (1 - part) ** 2]
    const now = part < 1 ? wanted.map((value, i) => value + this.from[i] * stay + this.push[i] * carry) : [...wanted]
    if (delta > 0) this.speed = now.map((value, i) => (last ? (value - last[i]) / delta : 0))
    this.last = now
    return now
  }
}
