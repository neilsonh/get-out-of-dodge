const PANS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const ZOOMS: Record<string, number> = { Equal: 1, NumpadAdd: 1, Minus: -1, NumpadSubtract: -1 }

export const [PAN_SPEED, ZOOM_SPEED, TAP] = [900, 4, 0.12]

export class Arrows {
  private keys = new Map<string, { owed: number; up: boolean }>()

  press(code: string) {
    if (!(code in PANS) && !(code in ZOOMS)) return false
    const key = this.keys.get(code)
    if (key) key.up = false
    else this.keys.set(code, { owed: TAP, up: false })
    return true
  }

  lift(code: string) {
    const key = this.keys.get(code)
    if (key) key.up = true
  }

  drop() {
    this.keys.clear()
  }

  get busy() {
    return this.keys.size > 0
  }

  read(delta: number) {
    let [x, y, zoom] = [0, 0, 0]
    for (const [code, key] of this.keys) {
      const step = key.up ? Math.min(delta, Math.max(0, key.owed)) : delta
      const [right, down] = PANS[code] ?? [0, 0]
      x += right * step * PAN_SPEED
      y += down * step * PAN_SPEED
      zoom += (ZOOMS[code] ?? 0) * step * ZOOM_SPEED
      key.owed -= step
      if (key.up && key.owed <= 0) this.keys.delete(code)
    }
    return { x, y, zoom }
  }
}
