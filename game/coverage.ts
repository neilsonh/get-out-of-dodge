type Line = [number, number][]

function* fields(bytes: Uint8Array): Generator<[number, number | Uint8Array]> {
  let i = 0
  const varint = () => {
    let [value, scale] = [0, 1]
    for (;;) {
      const next = bytes[i++]
      value += (next & 127) * scale
      if (next < 128) return value
      scale *= 128
    }
  }
  while (i < bytes.length) {
    const key = varint()
    const [field, wire] = [Math.floor(key / 8), key % 8]
    if (wire === 0) yield [field, varint()]
    else {
      const long = wire === 2 ? varint() : wire === 5 ? 4 : 8
      yield [field, bytes.subarray(i, (i += long))]
    }
  }
}

function numbers(bytes: Uint8Array) {
  const all: number[] = []
  let [value, scale] = [0, 1]
  for (const next of bytes) {
    value += (next & 127) * scale
    scale *= 128
    if (next < 128) {
      all.push(value)
      ;[value, scale] = [0, 1]
    }
  }
  return all
}

const signed = (value: number) => (value % 2 ? -(value + 1) / 2 : value / 2)

export function photoLines(tile: Uint8Array): Line[] {
  const lines: Line[] = []
  for (const [part, layer] of fields(tile)) {
    if (part !== 3 || typeof layer === 'number') continue
    const inner = [...fields(layer)]
    const name = inner.find(([field]) => field === 1)?.[1]
    if (typeof name === 'number' || new TextDecoder().decode(name) !== 'sequence') continue
    const wide = (inner.find(([field]) => field === 5)?.[1] as number | undefined) ?? 4096
    for (const [field, feature] of inner) {
      if (field !== 2 || typeof feature === 'number') continue
      const shape = [...fields(feature)].find(([key]) => key === 4)?.[1]
      if (!shape || typeof shape === 'number') continue
      const steps = numbers(shape)
      let [x, y] = [0, 0]
      for (let i = 0; i < steps.length; ) {
        const [order, count] = [steps[i] % 8, Math.floor(steps[i] / 8)]
        i++
        if (order === 7) continue
        for (let k = 0; k < count; k++, i += 2) {
          x += signed(steps[i])
          y += signed(steps[i + 1])
          if (order === 1) lines.push([])
          lines.at(-1)!.push([x / wide, y / wide])
        }
      }
    }
  }
  return lines
}

export const ZOOM = 14
const AROUND = 40075016

export function tileOf({ lon, lat }: { lon: number; lat: number }) {
  const [side, tilt] = [2 ** ZOOM, (lat * Math.PI) / 180]
  const [x, y] = [((lon + 180) / 360) * side, ((1 - Math.asinh(Math.tan(tilt)) / Math.PI) / 2) * side]
  return { x: Math.floor(x), y: Math.floor(y), at: [x % 1, y % 1] as [number, number], meters: (AROUND * Math.cos(tilt)) / side }
}

export function closest([x, y]: [number, number], lines: Line[]) {
  let best = Infinity
  for (const line of lines) {
    line.forEach((a, i) => {
      const b = line[i + 1] ?? a
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
      const long = dx * dx + dy * dy
      const t = long ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / long)) : 0
      best = Math.min(best, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t))
    })
  }
  return best
}
