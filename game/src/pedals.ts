const [GAS, BRAKE, LEFT, RIGHT] = [['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown'], ['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']]
const HAND = 'Space'
const FLOOR = ['ShiftLeft', 'ShiftRight']
const ALL = [...GAS, ...BRAKE, ...LEFT, ...RIGHT, HAND]

export interface Controls {
  throttle: number
  steer: number
  brake: boolean
  floor: boolean
}

export const HALT: Controls = { throttle: 0, steer: 0, brake: true, floor: false }

export class Pedals {
  private order: string[] = []
  private dropped = new Set<string>()

  press(code: string, repeat = false) {
    if (repeat || !ALL.includes(code)) return
    this.order = [...this.order.filter((other) => other !== code), code]
    this.dropped.delete(code)
    for (const other of GAS.includes(code) ? BRAKE : BRAKE.includes(code) ? GAS : []) this.dropped.add(other)
  }

  lift(code: string) {
    this.dropped.delete(code)
  }

  release() {
    this.dropped = new Set(ALL)
  }

  read(keys: ReadonlySet<string>): Controls {
    const held = (code: string) => keys.has(code) && !this.dropped.has(code)
    const last = (codes: string[]) => Math.max(...codes.map((code) => (held(code) ? this.order.indexOf(code) + 2 : 0)))
    const brake = held(HAND)
    return { throttle: brake ? 0 : Math.sign(last(GAS) - last(BRAKE)), steer: Math.sign(last(LEFT) - last(RIGHT)), brake, floor: FLOOR.some((code) => keys.has(code)) }
  }
}
