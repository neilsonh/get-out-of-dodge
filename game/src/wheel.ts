export const SLOTS = ['one', 'frag', 'strike', 'food', 'boards', 'two', 'claymore', 'can', 'aid', 'nuke', 'flash'] as const
export type Slot = (typeof SLOTS)[number]

const DEAD = 24
const REACH = 70

export function slotAt(x: number, y: number): Slot | null {
  if (Math.hypot(x, y) < DEAD) return null
  const turn = Math.atan2(x, -y) / (Math.PI * 2)
  return SLOTS[Math.round(turn * SLOTS.length + SLOTS.length) % SLOTS.length]
}

export function steer([x, y]: [number, number], dx: number, dy: number): [number, number] {
  const [nx, ny] = [x + dx, y + dy]
  const far = Math.hypot(nx, ny)
  return far > REACH ? [(nx / far) * REACH, (ny / far) * REACH] : [nx, ny]
}
