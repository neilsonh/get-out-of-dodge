const EVERY = { charge: 2.2, effort: 0.9, pain: 0.6, down: 0.2, scream: 1.8 }
export type Cry = keyof typeof EVERY

export class Mouths {
  private busy: Record<Cry, number> = { charge: 0, effort: 0, pain: 0, down: 0, scream: 0 }

  update(delta: number) {
    for (const cry of Object.keys(this.busy) as Cry[]) this.busy[cry] = Math.max(0, this.busy[cry] - delta)
  }

  speak(cry: Cry) {
    if (this.busy[cry] > 0) return false
    this.busy[cry] = EVERY[cry] * (0.8 + Math.random() * 0.6)
    return true
  }
}
