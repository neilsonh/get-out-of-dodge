import type { Frame, Side } from './forelimb.ts'

export interface Page {
  head: { parts: Record<string, [kind: string, spot: number, count: number]>; units: Record<string, number>; slim: number; thin: number; relaxed: number[]; slots: Record<Side, string[]>; sleeve: { blocks: [number, number][]; upper: number[]; fore: number } } & Record<Side, Frame>
  part: (name: string) => Int16Array | Uint16Array | Uint8Array | Float32Array
}

const KINDS = { i2: Int16Array, u2: Uint16Array, u1: Uint8Array, f4: Float32Array }

function planed(bytes: Uint8Array) {
  const count = bytes.length / 2
  const run = count / 3
  const out = new Int16Array(count)
  for (let i = 0; i < count; i++) out[(i % run) * 3 + Math.floor(i / run)] = bytes[i] | (bytes[count + i] << 8)
  return out
}

export const unpacked = async (data: ArrayBuffer) => opened(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())

export function posed(arms: Page, own: Page, side: Side, slot: string, kind: 'moved' | 'turned') {
  const [loose, rows] = [arms.part(`${side}${kind}`), own.part(`${side}${slot}${kind}`)]
  return Float32Array.from(rows, (value, i) => value / own.head.units[kind] + loose[i] / arms.head.units[kind])
}

function opened(data: ArrayBuffer): Page {
  const size = new DataView(data).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)))
  return { head, part: (name) => { const [kind, spot, count] = head.parts[name]; return kind === 'p2' ? planed(new Uint8Array(data, 4 + size + spot, count * 2)) : new KINDS[kind as keyof typeof KINDS](data, 4 + size + spot, count) } }
}
