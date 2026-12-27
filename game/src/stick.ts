export const BUTTONS = ['cross', 'circle', 'square', 'triangle', 'l1', 'r1', 'l2', 'r2', 'share', 'options', 'l3', 'r3', 'up', 'down', 'left', 'right', 'home', 'touchpad'] as const
export type Button = (typeof BUTTONS)[number]

const DEAD = 0.14
const FULL = 0.96
const PULLED = 0.3
const CONE = 0.13
const SNAP = 0.24

export function tilt(x: number, y: number, curve = 1): [number, number] {
  const far = Math.hypot(x, y)
  if (far < DEAD) return [0, 0]
  const reach = Math.min(1, (far - DEAD) / (FULL - DEAD)) ** curve
  return [(x / far) * reach, (y / far) * reach]
}

export class Presses {
  private down = new Set<Button>()
  private since = new Map<Button, number>()
  fresh = new Set<Button>()
  freed = new Map<Button, number>()

  read(values: readonly number[], now: number) {
    this.fresh.clear()
    this.freed.clear()
    BUTTONS.forEach((button, i) => {
      const pressed = (values[i] ?? 0) > PULLED
      if (pressed && !this.down.has(button)) {
        this.down.add(button)
        this.since.set(button, now)
        this.fresh.add(button)
      }
      if (!pressed && this.down.delete(button)) this.freed.set(button, now - this.since.get(button)!)
    })
  }

  has(button: Button) {
    return this.down.has(button)
  }

  length(button: Button, now: number) {
    return this.down.has(button) ? now - this.since.get(button)! : 0
  }
}

export interface Target {
  yaw: number
  pitch: number
}

export function nearestTarget(targets: Target[], cone: number) {
  return targets.map((target) => ({ target, off: Math.hypot(target.yaw, target.pitch) })).filter(({ off }) => off < cone).sort((a, b) => a.off - b.off)[0]?.target ?? null
}

export function assist(targets: Target[], delta: number, busy: boolean, raising: boolean) {
  const target = nearestTarget(targets, raising ? SNAP : CONE)
  if (!target) return { slow: 1, yaw: 0, pitch: 0 }
  const pull = raising ? 1 - Math.exp(-delta * 16) : busy ? 1 - Math.exp(-delta * 2.2) : 0
  return { slow: 0.55, yaw: target.yaw * pull, pitch: target.pitch * pull }
}

const SONY: Record<string, string> = { E: '✕', R: '□', Q: '△', V: 'R3', G: 'R1', Tab: 'L1', F: 'D-pad ↓', H: 'D-pad →', Enter: 'D-pad ↑', Choose: 'D-pad ↑↓', Kind: 'D-pad →', Buy: '✕', Close: '○' }
const OTHER: Record<string, string> = { ...SONY, E: 'A', Buy: 'A', Close: 'B', R: 'X', Q: 'Y', G: 'RB', Tab: 'LB' }
const TYPED: Record<string, string> = { Choose: 'W S', Kind: 'Tab', Buy: 'E', Close: 'Q' }

export type Kind = 'sony' | 'other' | null

export function keyName(key: string, kind: Kind) {
  return (kind === 'sony' ? SONY : kind === 'other' ? OTHER : TYPED)[key] ?? key
}

export function kindOf(id: string): Kind {
  return /dualsense|dualshock|playstation|\b0?54c\b/i.test(id) ? 'sony' : 'other'
}
