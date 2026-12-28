import * as THREE from 'three'

const LASTS = 0.16

export class Passing {
  private last: THREE.Vector3 | null = null
  private from: THREE.Vector3 | null = null
  private mode: string | null = null
  past: string | null = null
  private left = 0

  mix(mode: string, wanted: THREE.Vector3, delta: number, drop = 0) {
    if (this.mode !== null && mode !== this.mode && this.last) {
      this.from = this.last.clone()
      this.from.y -= drop
      this.left = LASTS
      this.past = this.mode
    }
    this.mode = mode
    this.left = Math.max(0, this.left - delta)
    const part = 1 - this.left / LASTS
    this.last = this.left > 0 && this.from ? this.from.clone().lerp(wanted, part * part * (3 - 2 * part)) : wanted.clone()
    return this.left > 0 ? this.last.clone() : null
  }
}
