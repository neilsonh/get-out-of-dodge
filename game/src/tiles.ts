import type { Point } from './town'

export type Tags = Record<string, string | number | boolean>

export interface Shape {
  kind: 'spot' | 'line' | 'area'
  tags: Tags
  paths: Point[][]
}

export interface Tile {
  z: number
  x: number
  y: number
}

const KINDS = [null, 'spot', 'line', 'area'] as const
const [VARINT, LONG, BYTES, SHORT] = [0, 1, 2, 5]

class Reader {
  private at: number
  private bytes: Uint8Array
  private end: number

  constructor(bytes: Uint8Array, at = 0, end = bytes.length) {
    this.bytes = bytes
    this.at = at
    this.end = end
  }

  get more() {
    return this.at < this.end
  }

  varint() {
    let [value, scale] = [0, 1]
    for (;;) {
      const byte = this.bytes[this.at++]
      value += (byte & 127) * scale
      if (byte < 128 || this.at >= this.end) return value
      scale *= 128
    }
  }

  part() {
    const long = this.varint()
    const from = this.at
    this.at += long
    return new Reader(this.bytes, from, from + long)
  }

  text() {
    const text = new TextDecoder().decode(this.bytes.subarray(this.at, this.end))
    this.at = this.end
    return text
  }

  number(size: 4 | 8) {
    const view = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.at, size)
    this.at += size
    return size === 4 ? view.getFloat32(0, true) : view.getFloat64(0, true)
  }

  all() {
    const list: number[] = []
    while (this.more) list.push(this.varint())
    return list
  }

  *fields(): Generator<[field: number, wire: number]> {
    while (this.more) {
      const key = this.varint()
      yield [Math.floor(key / 8), key % 8]
    }
  }

  skip(wire: number) {
    if (wire === VARINT) this.varint()
    else if (wire === BYTES) this.part()
    else if (wire === LONG) this.at += 8
    else if (wire === SHORT) this.at += 4
    else throw new Error('Unreadable map tile')
  }
}

const signed = (value: number) => (value % 2 ? -(value + 1) / 2 : value / 2)

function valueOf(reader: Reader) {
  let value: string | number | boolean = ''
  for (const [field, wire] of reader.fields()) {
    if (field === 1) value = reader.part().text()
    else if (field === 2) value = reader.number(4)
    else if (field === 3) value = reader.number(8)
    else if (field === 4 || field === 5) value = reader.varint()
    else if (field === 6) value = signed(reader.varint())
    else if (field === 7) value = reader.varint() === 1
    else reader.skip(wire)
  }
  return value
}

function pathsOf(steps: number[], place: (x: number, y: number) => Point) {
  const paths: Point[][] = []
  let [x, y] = [0, 0]
  for (let i = 0; i < steps.length; ) {
    const [act, count] = [steps[i] % 8, Math.floor(steps[i] / 8)]
    i++
    if (act === 7) {
      const path = paths.at(-1)
      if (path) path.push(path[0])
      continue
    }
    for (let k = 0; k < count; k++) {
      x += signed(steps[i++])
      y += signed(steps[i++])
      if (act === 1) paths.push([])
      paths.at(-1)?.push(place(x, y))
    }
  }
  return paths
}

export function placer({ z, x, y }: Tile, extent: number) {
  const across = 2 ** z
  return (px: number, py: number): Point => {
    const down = Math.PI * (1 - (2 * (y + py / extent)) / across)
    return [((x + px / extent) / across) * 360 - 180, (Math.atan(Math.sinh(down)) * 180) / Math.PI]
  }
}

export function tileAt(lon: number, lat: number, z: number): Tile {
  const [across, turn] = [2 ** z, (lat * Math.PI) / 180]
  return { z, x: Math.floor(((lon + 180) / 360) * across), y: Math.floor(((1 - Math.asinh(Math.tan(turn)) / Math.PI) / 2) * across) }
}

export function readTile(bytes: Uint8Array, tile: Tile, wanted: string[]) {
  const layers: Record<string, Shape[]> = Object.fromEntries(wanted.map((name) => [name, []]))
  const file = new Reader(bytes)
  for (const [field, wire] of file.fields()) {
    if (field !== 3 || wire !== BYTES) {
      file.skip(wire)
      continue
    }
    const layer = file.part()
    let [name, extent] = ['', 4096]
    const [keys, values, features]: [string[], (string | number | boolean)[], Reader[]] = [[], [], []]
    for (const [part, kind] of layer.fields()) {
      if (part === 1) name = layer.part().text()
      else if (part === 2) features.push(layer.part())
      else if (part === 3) keys.push(layer.part().text())
      else if (part === 4) values.push(valueOf(layer.part()))
      else if (part === 5) extent = layer.varint()
      else layer.skip(kind)
    }
    if (!wanted.includes(name)) continue
    const place = placer(tile, extent)
    for (const feature of features) {
      const tags: Tags = {}
      let kind: Shape['kind'] | null = null
      let paths: Point[][] = []
      for (const [part, type] of feature.fields()) {
        if (part === 2) feature.part().all().forEach((value, i, all) => i % 2 && (tags[keys[all[i - 1]]] = values[value]))
        else if (part === 3) kind = KINDS[feature.varint()] ?? null
        else if (part === 4) paths = pathsOf(feature.part().all(), place)
        else feature.skip(type)
      }
      if (kind) layers[name].push({ kind, tags, paths })
    }
  }
  return layers
}
