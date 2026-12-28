export type Kind = 'color' | 'normal' | 'surface'

export interface Level {
  data: Uint8Array
  width: number
  height: number
}

const WEIGHTS = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64]
const RAMP = [1, 7, 6, 5, 4, 3, 2, 0]

export function halved({ data, width, height }: Level, bent = false): Level {
  const [wide, tall] = [Math.max(1, width >> 1), Math.max(1, height >> 1)]
  const small = new Uint8Array(wide * tall * 4)
  const [right, below] = [width > 1 ? 4 : 0, height > 1 ? width * 4 : 0]
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < wide; x++) {
      const from = (y * 2 * width + x * 2) * 4
      const to = (y * wide + x) * 4
      for (let k = 0; k < 3; k++) small[to + k] = (data[from + k] + data[from + right + k] + data[from + below + k] + data[from + right + below + k] + 2) >> 2
      small[to + 3] = 255
      if (!bent) continue
      const [a, b, c] = [small[to] - 127.5, small[to + 1] - 127.5, small[to + 2] - 127.5]
      const grow = 127.5 / Math.max(1, Math.hypot(a, b, c))
      small[to] = Math.round(a * grow + 127.5)
      small[to + 1] = Math.round(b * grow + 127.5)
      small[to + 2] = Math.round(c * grow + 127.5)
    }
  }
  return { data: small, width: wide, height: tall }
}

export function levels(first: Level, bent = false) {
  const all = [first]
  while (all.at(-1)!.width > 1 || all.at(-1)!.height > 1) all.push(halved(all.at(-1)!, bent))
  return all
}

const block = new Uint8Array(64)

function read({ data, width, height }: Level, left: number, top: number) {
  for (let y = 0; y < 4; y++) {
    const row = Math.min(height - 1, top + y) * width
    for (let x = 0; x < 4; x++) {
      const from = (row + Math.min(width - 1, left + x)) * 4
      const to = (y * 4 + x) * 4
      block[to] = data[from]
      block[to + 1] = data[from + 1]
      block[to + 2] = data[from + 2]
    }
  }
}

const picks = new Uint8Array(16)
const low = new Float64Array(3)
const high = new Float64Array(3)
const [first, last] = [new Uint8Array(3), new Uint8Array(3)]

function snapped(end: Float64Array, kept: Uint8Array) {
  let [best, lowest] = [0, Infinity]
  for (let odd = 0; odd < 2; odd++) {
    let off = 0
    for (let k = 0; k < 3; k++) {
      const near = Math.min(127, Math.max(0, Math.round((end[k] - odd) / 2)))
      off += (near * 2 + odd - end[k]) ** 2
    }
    if (off < lowest) [best, lowest] = [odd, off]
  }
  for (let k = 0; k < 3; k++) kept[k] = Math.min(127, Math.max(0, Math.round((end[k] - best) / 2)))
  return best
}

function put(out: Uint8Array, at: number, bit: number, value: number, long: number) {
  for (let i = 0; i < long; i++) if ((value >> i) & 1) out[at + ((bit + i) >> 3)] |= 1 << ((bit + i) & 7)
}

function full(out: Uint8Array, at: number) {
  const mean = [0, 0, 0]
  for (let i = 0; i < 64; i += 4) for (let k = 0; k < 3; k++) mean[k] += block[i + k] / 16
  let [rr, rg, rb, gg, gb, bb] = [0, 0, 0, 0, 0, 0]
  for (let i = 0; i < 64; i += 4) {
    const [r, g, b] = [block[i] - mean[0], block[i + 1] - mean[1], block[i + 2] - mean[2]]
    rr += r * r
    rg += r * g
    rb += r * b
    gg += g * g
    gb += g * b
    bb += b * b
  }
  let [x, y, z] = rr >= gg && rr >= bb ? [rr, rg, rb] : gg >= bb ? [rg, gg, gb] : [rb, gb, bb]
  for (let i = 0; i < 4; i++) {
    const long = Math.hypot(x, y, z) || 1
    const [a, b, c] = [x / long, y / long, z / long]
    x = rr * a + rg * b + rb * c
    y = rg * a + gg * b + gb * c
    z = rb * a + gb * b + bb * c
  }
  const long = Math.hypot(x, y, z) || 1
  x /= long
  y /= long
  z /= long
  let [least, most] = [Infinity, -Infinity]
  for (let i = 0; i < 64; i += 4) {
    const along = (block[i] - mean[0]) * x + (block[i + 1] - mean[1]) * y + (block[i + 2] - mean[2]) * z
    least = Math.min(least, along)
    most = Math.max(most, along)
  }
  for (const [k, way] of [x, y, z].entries()) {
    low[k] = Math.min(255, Math.max(0, mean[k] + way * least))
    high[k] = Math.min(255, Math.max(0, mean[k] + way * most))
  }
  let [odd, even] = [snapped(low, first), snapped(high, last)]
  const from = [first[0] * 2 + odd, first[1] * 2 + odd, first[2] * 2 + odd]
  const way = [last[0] * 2 + even - from[0], last[1] * 2 + even - from[1], last[2] * 2 + even - from[2]]
  const reach = way[0] ** 2 + way[1] ** 2 + way[2] ** 2 || 1
  for (let i = 0; i < 16; i++) {
    const share = ((block[i * 4] - from[0]) * way[0] + (block[i * 4 + 1] - from[1]) * way[1] + (block[i * 4 + 2] - from[2]) * way[2]) / reach
    picks[i] = Math.min(15, Math.max(0, Math.round(share * 15)))
  }
  const turned = picks[0] > 7
  if (turned) for (let i = 0; i < 16; i++) picks[i] = 15 - picks[i]
  const [one, two] = turned ? [last, first] : [first, last]
  if (turned) [odd, even] = [even, odd]
  put(out, at, 6, 1, 1)
  for (let k = 0; k < 3; k++) {
    put(out, at, 7 + k * 14, one[k], 7)
    put(out, at, 14 + k * 14, two[k], 7)
  }
  put(out, at, 49, 127, 7)
  put(out, at, 56, 127, 7)
  put(out, at, 63, odd, 1)
  put(out, at, 64, even, 1)
  put(out, at, 65, picks[0], 3)
  for (let i = 1; i < 16; i++) put(out, at, 64 + i * 4, picks[i], 4)
}

function single(out: Uint8Array, at: number, channel: number) {
  let [least, most] = [255, 0]
  for (let i = channel; i < 64; i += 4) {
    if (block[i] < least) least = block[i]
    if (block[i] > most) most = block[i]
  }
  out[at] = most
  out[at + 1] = least
  if (most === least) return
  for (let i = 0; i < 16; i++) put(out, at, 16 + i * 3, RAMP[Math.round(((block[i * 4 + channel] - least) * 7) / (most - least))], 3)
}

export function squeeze(level: Level, kind: Kind): Level {
  const { width, height } = level
  const [wide, tall] = [Math.ceil(width / 4), Math.ceil(height / 4)]
  const data = new Uint8Array(wide * tall * 16)
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < wide; x++) {
      const at = (y * wide + x) * 16
      read(level, x * 4, y * 4)
      if (kind === 'normal') {
        single(data, at, 0)
        single(data, at + 8, 1)
      } else full(data, at)
    }
  }
  return { data, width, height }
}

const bits = (data: Uint8Array, at: number, bit: number, long: number) => {
  let value = 0
  for (let i = 0; i < long; i++) value |= ((data[at + ((bit + i) >> 3)] >> ((bit + i) & 7)) & 1) << i
  return value
}

export function opened(data: Uint8Array, at: number, kind: Kind) {
  return Array.from({ length: 16 }, (_, i) => {
    if (kind === 'normal') {
      return [0, 8].map((side) => {
        const [most, least] = [data[at + side], data[at + side + 1]]
        const pick = bits(data, at + side, 16 + i * 3, 3)
        return pick === 0 ? most : pick === 1 ? least : (most * (8 - pick) + least * (pick - 1)) / 7
      })
    }
    const weight = WEIGHTS[i ? bits(data, at, 64 + i * 4, 4) : bits(data, at, 65, 3)]
    const [odd, even] = [bits(data, at, 63, 1), bits(data, at, 64, 1)]
    return [0, 1, 2].map((k) => ((64 - weight) * (bits(data, at, 7 + k * 14, 7) * 2 + odd) + weight * (bits(data, at, 14 + k * 14, 7) * 2 + even) + 32) >> 6)
  })
}
