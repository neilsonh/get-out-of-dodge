import * as THREE from 'three'

export interface Mark {
  wall: number
  part: 'dressing' | 'spare'
  from: number
  to: number
  low?: number
}

export interface Span {
  from: number
  to: number
}

export interface Stain extends Span {
  key: number
  amount: number
}

const EDGES = 4096
const COATS = 64
const JOINT = 0.5
export const WHOLE = EDGES - 1

export const wallOf = (building: number, edge: number) => building * EDGES + edge
export const coatOf = (wall: number, part = 0) => wall * COATS + part

export class Tint extends THREE.Color {
  readonly key: number
  readonly amount: number

  constructor(color: THREE.ColorRepresentation, key: number, amount = 1) {
    super(color)
    this.key = key
    this.amount = amount
  }

  clone() {
    return new THREE.Color().copy(this) as this
  }
}

export function shade(color: THREE.Color, amount: number): THREE.Color {
  const darker = color.clone().multiplyScalar(amount)
  return color instanceof Tint ? new Tint(darker, color.key, color.amount * amount) : darker
}

function file<T>(shelf: Map<number, T[]>, key: number, one: T) {
  const known = shelf.get(key)
  if (known) known.push(one)
  else shelf.set(key, [one])
}

export const COLOR = 6

export class Ledger {
  mark: Mark | null = null
  private runs = new Map<number, (Span & { mark: Mark; order: THREE.BufferAttribute; kept: ArrayLike<number> | null })[]>()
  private coats = new Map<number, (Span & { amount: number; buffer: THREE.InterleavedBuffer })[]>()

  during(mark: Mark, work: () => void) {
    const before = this.mark
    this.mark = mark
    work()
    this.mark = before
  }

  keep(order: THREE.BufferAttribute, runs: (Span & { mark: Mark })[], buffer: THREE.InterleavedBuffer, stains: Stain[]) {
    for (const { mark, from, to } of runs) {
      const kept = mark.part === 'spare' ? order.array.slice(from, to) : null
      if (kept) order.array.fill(0, from, to)
      file(this.runs, mark.wall, { mark, order, from, to, kept })
    }
    for (const { key, amount, from, to } of stains) file(this.coats, key, { amount, buffer, from, to })
  }

  swap(wall: number, [from, to]: readonly [number, number], reach: (from: number, to: number) => number = () => Infinity) {
    const runs = this.runs.get(wall) ?? []
    const left = runs.filter(({ mark, order, from: first, to: last, kept }) => {
      if (!kept && (mark.from >= to + JOINT || mark.to <= from - JOINT || (mark.low ?? 0) >= reach(mark.from, mark.to))) return true
      if (kept) order.array.set(kept, first)
      else order.array.fill(0, first, last)
      order.addUpdateRange(first, last - first)
      order.needsUpdate = true
      return false
    })
    if (left.length) this.runs.set(wall, left)
    else this.runs.delete(wall)
  }

  paint(key: number, color: THREE.ColorRepresentation) {
    const { r, g, b } = new THREE.Color(color)
    for (const { amount, buffer, from, to } of this.coats.get(key) ?? []) {
      const { array, stride } = buffer
      for (let at = from; at < to; at++) {
        const spot = at * stride + COLOR
        array[spot] = r * amount
        array[spot + 1] = g * amount
        array[spot + 2] = b * amount
      }
      buffer.addUpdateRange(from * stride, (to - from) * stride)
      buffer.needsUpdate = true
    }
  }
}
