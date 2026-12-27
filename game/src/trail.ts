export const QUIET = 1.5
export const LEVEL = 0.18
const RAMP = 1.5
const PULL = 2.6
const TURN = 2
const MOVING = 5

type Aim = [yaw: number, pitch: number]

export class Trail {
  private idle = QUIET
  private pull = 1
  private set: Aim | null = null

  begin() {
    this.idle = QUIET
    this.pull = 1
    this.set = null
  }

  follow([yaw, pitch]: Aim, behind: number, speed: number, delta: number): Aim {
    const looked = this.set !== null && (yaw !== this.set[0] || pitch !== this.set[1])
    this.idle = looked ? 0 : this.idle + delta
    this.pull = this.idle >= QUIET && speed > MOVING ? Math.min(1, this.pull + delta / RAMP) : 0
    const share = Math.min(1, delta * PULL * this.pull)
    const off = Math.atan2(Math.sin(behind - yaw), Math.cos(behind - yaw)) * share
    const most = TURN * delta
    this.set = [yaw + Math.min(most, Math.max(-most, off)), pitch + (LEVEL - pitch) * share]
    return this.set
  }
}
