const [PAUSE, SURE, COAST] = [80, 3, 5]

export class Slide {
  private at = -Infinity
  private wide = 0
  private tall = 0
  private last = 0
  private fading = 0
  turning = false

  read(x: number, y: number, now: number): [number, number] {
    if (now - this.at > PAUSE) {
      this.wide = this.tall = this.last = this.fading = 0
      this.turning = false
    }
    this.at = now
    this.wide += Math.abs(x)
    this.tall += Math.abs(y)
    if (this.wide > SURE && this.wide > this.tall) this.turning = true
    const size = Math.hypot(x, y)
    this.fading = size <= this.last && size > 0 ? this.fading + 1 : size > this.last ? 0 : this.fading
    this.last = size
    return this.turning && this.fading < COAST ? [x, y] : [0, 0]
  }
}

type Moved = Pick<MouseEvent, 'movementX' | 'movementY'> & { getCoalescedEvents?: () => Moved[] }

export function travel(event: Moved): [number, number] {
  const parts = event.getCoalescedEvents?.() ?? []
  const x = parts.reduce((sum, part) => sum + part.movementX, 0)
  const y = parts.reduce((sum, part) => sum + part.movementY, 0)
  return x || y ? [x, y] : [event.movementX, event.movementY]
}
