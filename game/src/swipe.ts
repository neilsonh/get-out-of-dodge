const [PAUSE, FIRST, ROW] = [80, 10, 70]
const [FADED, AGAIN, PUSHED] = [0.6, 2, 12]

export class Swipe {
  private at = -Infinity
  private way = 0
  private far = 0
  private peak = 0
  private low = 0
  private stepped = false

  read(amount: number, now: number, rows: boolean) {
    const way = Math.sign(amount)
    const size = Math.abs(amount)
    const pushed = this.stepped && size > PUSHED && this.low < this.peak * FADED && size > this.low * AGAIN
    if (now - this.at > PAUSE || (way && way !== this.way && size > 1) || pushed) {
      this.way = way
      this.far = 0
      this.peak = 0
      this.stepped = false
    }
    this.at = now
    if (way !== this.way) return 0
    this.far += size
    this.low = size > this.peak ? size : Math.min(this.low, size)
    this.peak = Math.max(this.peak, size)
    if (this.far < (this.stepped ? ROW : FIRST) || (this.stepped && !rows)) return 0
    this.far = 0
    this.stepped = true
    return way
  }
}
