export interface Chart {
  x: number
  z: number
  scale: number
}

export interface Room {
  town: number
  wide: number
  tall: number
}

export const CLOSEST = 14
const OPENING = 1.8

export const farthest = ({ town, wide, tall }: Room) => Math.min(wide, tall) / town

export const opening = (room: Room) => Math.max(farthest(room), Math.min(CLOSEST, OPENING))

const held = (value: number, span: number, town: number) => {
  const free = town / 2 - span / 2
  return free <= 0 ? 0 : Math.max(-free, Math.min(free, value))
}

export function kept({ x, z, scale }: Chart, room: Room): Chart {
  const now = Math.max(farthest(room), Math.min(CLOSEST, scale))
  return { x: held(x, room.wide / now, room.town), z: held(z, room.tall / now, room.town), scale: now }
}

export const seenAt = (chart: Chart, { wide, tall }: Room, x: number, z: number): [number, number] => [(x - chart.x) * chart.scale + wide / 2, (z - chart.z) * chart.scale + tall / 2]

export const spotAt = (chart: Chart, { wide, tall }: Room, px: number, py: number): [number, number] => [(px - wide / 2) / chart.scale + chart.x, (py - tall / 2) / chart.scale + chart.z]

export const panned = (chart: Chart, room: Room, right: number, down: number) => kept({ ...chart, x: chart.x + right / chart.scale, z: chart.z + down / chart.scale }, room)

export function zoomed(chart: Chart, room: Room, levels: number, px = room.wide / 2, py = room.tall / 2) {
  const { scale } = kept({ ...chart, scale: chart.scale * 2 ** levels }, room)
  const [x, z] = spotAt(chart, room, px, py)
  return kept({ x: x - (px - room.wide / 2) / scale, z: z - (py - room.tall / 2) / scale, scale }, room)
}

const [WINDOW, REST, SLOWEST, FASTEST, FADE] = [80, 60, 60, 4000, 0.3]

export class Flick {
  private marks: { x: number; y: number; at: number }[] = []

  mark(x: number, y: number, at: number) {
    this.marks = [...this.marks.filter((mark) => at - mark.at <= WINDOW), { x, y, at }]
  }

  thrown(at: number): [number, number] {
    const [first, last] = [this.marks[0], this.marks[this.marks.length - 1]]
    this.marks = []
    if (!first || last.at <= first.at || at - last.at > REST) return [0, 0]
    const [x, y] = [last.x - first.x, last.y - first.y].map((far) => (far * 1000) / (at - first.at))
    const speed = Math.hypot(x, y)
    if (speed < SLOWEST) return [0, 0]
    const most = Math.min(1, FASTEST / speed)
    return [x * most, y * most]
  }
}

export function coasted([x, y]: [number, number], delta: number): { moved: [number, number]; speed: [number, number] } {
  const left = Math.exp(-delta / FADE)
  const speed: [number, number] = Math.hypot(x, y) * left < SLOWEST / 4 ? [0, 0] : [x * left, y * left]
  return { moved: [x * FADE * (1 - left), y * FADE * (1 - left)], speed }
}
