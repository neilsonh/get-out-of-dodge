export const PIECE = 48 * 1024
const [ABREAST, AGAIN, HEAVIEST] = [8, 2500, 2 ** 28]

export type Ask = { kind: 'want'; town: string; part: number }
export type Piece = { kind: 'piece'; town: string; mark: string; part: number; size: number; bytes: Uint8Array }

export const parts = (size: number) => Math.ceil(size / PIECE)

export function cut(town: string, mark: string, parcel: Uint8Array, part: number): Piece | null {
  if (!Number.isInteger(part) || part < 0 || part >= parts(parcel.length)) return null
  return { kind: 'piece', town, mark, part, size: parcel.length, bytes: parcel.slice(part * PIECE, (part + 1) * PIECE) }
}

export class Courier {
  readonly town: string
  private ask: (part: number) => void
  private mark: string | null = null
  private size = 0
  private got = new Set<number>()
  private asked = new Map<number, number>()
  private parcel = new Uint8Array(0)

  constructor(town: string, ask: (part: number) => void) {
    this.town = town
    this.ask = ask
  }

  get share() {
    return this.mark ? this.got.size / parts(this.size) : 0
  }

  get whole() {
    return this.mark !== null && this.got.size === parts(this.size) ? { parcel: this.parcel, mark: this.mark } : null
  }

  want(now: number) {
    const all = this.mark ? parts(this.size) : 1
    for (const [part, at] of this.asked) if (now - at > AGAIN) this.asked.delete(part)
    for (let part = 0; part < all && this.asked.size < ABREAST; part++) {
      if (this.got.has(part) || this.asked.has(part)) continue
      this.asked.set(part, now)
      this.ask(part)
    }
  }

  take({ town, mark, part, size, bytes }: Piece, now: number) {
    if (town !== this.town || typeof mark !== 'string' || !Number.isSafeInteger(size) || size <= 0 || size > HEAVIEST || !(bytes instanceof Uint8Array)) return
    if (!Number.isInteger(part) || part < 0 || part >= parts(size) || bytes.length !== Math.min(PIECE, size - part * PIECE)) return
    if (mark !== this.mark || size !== this.size) {
      this.mark = mark
      this.size = size
      this.got.clear()
      this.asked.clear()
      this.parcel = new Uint8Array(size)
    }
    this.asked.delete(part)
    if (!this.got.has(part)) {
      this.got.add(part)
      this.parcel.set(bytes, part * PIECE)
    }
    this.want(now)
  }
}
