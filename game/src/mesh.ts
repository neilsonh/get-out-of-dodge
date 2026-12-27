import * as THREE from 'three'
import { COLOR, Tint, type Ledger, type Mark, type Span, type Stain } from './ledger.ts'

export type Vec = [number, number, number]

const CHUNK = 200
const CLOSE = 110
const STRIDE = 13
const ZERO: number[] = [0, 0, 0, 0, 0, 0, 0, 0]
const PARTS: [name: string, size: number, from: number][] = [['position', 3, 0], ['normal', 3, 3], ['color', 3, COLOR], ['uv', 2, 9], ['paint', 2, 11]]

function normalOf(a: Vec, b: Vec, c: Vec, facing: Vec): [Vec, boolean] | null {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  const length = Math.sqrt(nx * nx + ny * ny + nz * nz)
  if (length < 1e-8) return null
  const flip = nx * facing[0] + ny * facing[1] + nz * facing[2] < 0
  const sign = (flip ? -1 : 1) / length
  return [[nx * sign, ny * sign, nz * sign], flip]
}

const gap = ({ min, max }: THREE.Box3, x: number, z: number) => Math.hypot(Math.max(min.x - x, 0, x - max.x), Math.max(min.z - z, 0, z - max.z))

export class Batch {
  private data = new Float32Array(STRIDE * 256)
  private order = [new Uint32Array(512), new Uint32Array(512)]
  private count = 0
  private corners = [0, 0]
  private marks: (Span & { mark: Mark; kind: number })[] = []
  private stains: Stain[] = []
  private ledger: Ledger | null
  fine = false

  constructor(ledger: Ledger | null = null) {
    this.ledger = ledger
  }

  private vertex(at: Vec, normal: Vec, color: THREE.Color, u: number, v: number, s: number, t: number) {
    let i = this.count * STRIDE
    if (i + STRIDE > this.data.length) {
      const larger = new Float32Array(this.data.length * 2)
      larger.set(this.data)
      this.data = larger
    }
    const { data } = this
    data[i++] = at[0]
    data[i++] = at[1]
    data[i++] = at[2]
    data[i++] = normal[0]
    data[i++] = normal[1]
    data[i++] = normal[2]
    data[i++] = color.r
    data[i++] = color.g
    data[i++] = color.b
    data[i++] = u
    data[i++] = v
    data[i++] = s
    data[i] = t
    if (this.ledger && color instanceof Tint) this.stain(color)
    return this.count++
  }

  private stain({ key, amount }: Tint) {
    const last = this.stains.at(-1)
    if (last?.key === key && last.amount === amount && last.to === this.count) last.to++
    else this.stains.push({ key, amount, from: this.count, to: this.count + 1 })
  }

  private note(kind: number, from: number) {
    const mark = this.ledger?.mark
    if (!mark) return
    const last = this.marks.at(-1)
    if (last?.mark === mark && last.kind === kind && last.to === from) last.to += 3
    else this.marks.push({ mark, kind, from, to: from + 3 })
  }

  private link(a: number, b: number, c: number, flip: boolean) {
    const kind = Number(this.fine)
    const from = this.corners[kind]
    if (from + 3 > this.order[kind].length) {
      const larger = new Uint32Array(this.order[kind].length * 2)
      larger.set(this.order[kind])
      this.order[kind] = larger
    }
    this.order[kind].set(flip ? [a, c, b] : [a, b, c], from)
    this.note(kind, from)
    this.corners[kind] += 3
  }

  triangle(a: Vec, b: Vec, c: Vec, facing: Vec, color: THREE.Color, uvs: number[] = ZERO, paints: number[] = ZERO) {
    const found = normalOf(a, b, c, facing)
    if (!found) return
    const [normal, flip] = found
    const first = this.vertex(a, normal, color, uvs[0], uvs[1], paints[0], paints[1])
    this.vertex(b, normal, color, uvs[2], uvs[3], paints[2], paints[3])
    this.vertex(c, normal, color, uvs[4], uvs[5], paints[4], paints[5])
    this.link(first, first + 1, first + 2, flip)
  }

  quad(a: Vec, b: Vec, c: Vec, d: Vec, facing: Vec, color: THREE.Color, u = 0, v0 = 0, v1 = 0, paints: number[] = ZERO) {
    const one = normalOf(a, b, c, facing)
    const two = normalOf(a, c, d, facing)
    const flat = one && two && one[1] === two[1] && one[0][0] * two[0][0] + one[0][1] * two[0][1] + one[0][2] * two[0][2] > 0.99999
    if (!flat) {
      const [p, q, r, s, t, w, x, y] = paints
      this.triangle(a, b, c, facing, color, [0, v0, u, v0, u, v1], [p, q, r, s, t, w])
      this.triangle(a, c, d, facing, color, [0, v0, u, v1, 0, v1], [p, q, t, w, x, y])
      return
    }
    const [normal, flip] = one
    const first = this.vertex(a, normal, color, 0, v0, paints[0], paints[1])
    this.vertex(b, normal, color, u, v0, paints[2], paints[3])
    this.vertex(c, normal, color, u, v1, paints[4], paints[5])
    this.vertex(d, normal, color, 0, v1, paints[6], paints[7])
    this.link(first, first + 1, first + 2, flip)
    this.link(first, first + 2, first + 3, flip)
  }

  mesh(material: THREE.Material) {
    const geometry = new THREE.BufferGeometry()
    const buffer = new THREE.InterleavedBuffer(this.data.slice(0, this.count * STRIDE), STRIDE)
    for (const [name, size, from] of PARTS) geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, size, from))
    const [plain, fine] = this.corners
    const order = new Uint32Array(plain + fine)
    order.set(this.order[0].subarray(0, plain))
    order.set(this.order[1].subarray(0, fine), plain)
    const index = new THREE.BufferAttribute(order, 1)
    geometry.setIndex(index)
    this.ledger?.keep(index, this.marks.map(({ mark, kind, from, to }) => ({ mark, from: from + kind * plain, to: to + kind * plain })), buffer, this.stains)
    return { mesh: new THREE.Mesh(geometry, material), plain }
  }
}

export class Chunks {
  private batches = new Map<string, Batch>()

  private size: number
  private ledger: Ledger | null

  constructor(size = CHUNK, ledger: Ledger | null = null) {
    this.size = size
    this.ledger = ledger
  }

  at(x: number, z: number) {
    const key = `${Math.floor(x / this.size)},${Math.floor(z / this.size)}`
    let batch = this.batches.get(key)
    if (!batch) this.batches.set(key, (batch = new Batch(this.ledger)))
    return batch
  }

  addTo(scene: THREE.Object3D, material: THREE.Material, castShadow: boolean) {
    const placed = [...this.batches.values()].map((batch) => {
      const { mesh, plain } = batch.mesh(material)
      mesh.castShadow = castShadow
      mesh.receiveShadow = true
      scene.add(mesh)
      return { geometry: mesh.geometry, plain }
    })
    this.batches.clear()
    const detailed = placed.filter(({ geometry, plain }) => plain < geometry.index!.count)
    for (const { geometry } of detailed) geometry.computeBoundingBox()
    return (x: number, z: number) => {
      for (const { geometry, plain } of detailed) geometry.setDrawRange(0, gap(geometry.boundingBox!, x, z) < CLOSE ? Infinity : plain)
    }
  }
}
