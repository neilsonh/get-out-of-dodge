import type { Point } from './town.ts'

export interface Pose {
  x: number
  y: number
  z: number
  facing: number
  speed: number
}

const [DELAY, SNAP, KEPT, RECENT, SHIFT] = [100, 6, 20, 40, 2]
const WRONG = 60
const [FAR, TOP] = [1e5, 80]

const within = (value: unknown, most: number): value is number => typeof value === 'number' && Math.abs(value) <= most

export function readPose(given: unknown): Pose | null {
  if (typeof given !== 'object' || given === null) return null
  const { x, y, z, facing, speed } = given as Record<string, unknown>
  return within(x, FAR) && within(y, FAR) && within(z, FAR) && within(facing, FAR) && within(speed, TOP) ? { x, y, z, facing, speed } : null
}

const mix = (from: number, to: number, share: number) => from + (to - from) * share
const turned = (from: number, to: number, share: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * share

function between(a: Pose, b: Pose, share: number): Pose {
  return { x: mix(a.x, b.x, share), y: mix(a.y, b.y, share), z: mix(a.z, b.z, share), facing: turned(a.facing, b.facing, share), speed: mix(a.speed, b.speed, share) }
}

const eased = (off: number) => (Math.abs(off) > WRONG ? off * 0.2 : Math.min(SHIFT, Math.max(-SHIFT, off)))

export class Track {
  private kept: { sent: number; pose: Pose }[] = []
  private late: number | null = null
  private lates: number[] = []

  add(sent: number, pose: Pose, now: number) {
    const last = this.kept.at(-1)
    if (last && sent <= last.sent) return
    if (last && Math.hypot(pose.x - last.pose.x, pose.z - last.pose.z) > SNAP) this.kept = []
    this.kept.push({ sent, pose })
    if (this.kept.length > KEPT) this.kept.shift()
    this.lates.push(now - sent)
    if (this.lates.length > RECENT) this.lates.shift()
    const least = Math.min(...this.lates)
    this.late = this.late === null ? least : this.late + eased(least - this.late)
  }

  at(now: number): Pose | null {
    if (this.late === null) return null
    const time = now - this.late - DELAY
    const next = this.kept.findIndex(({ sent }) => sent > time)
    if (next < 0) return this.kept.at(-1)!.pose
    if (next === 0) return this.kept[0].pose
    const [a, b] = [this.kept[next - 1], this.kept[next]]
    return between(a.pose, b.pose, (time - a.sent) / (b.sent - a.sent))
  }
}

export function besides([x, z]: Point, [dx, dz]: Point, seat: number): Point {
  const side = (Math.ceil(seat / 2) * 1.4 * (seat % 2 ? 1 : -1)) / (Math.hypot(dx, dz) || 1)
  return [x - dz * side, z + dx * side]
}
