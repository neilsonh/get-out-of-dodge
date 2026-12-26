import * as THREE from 'three'

export type Vec = [number, number, number]

const CHUNK = 200
const STRIDE = 13
const ZERO: number[] = [0, 0, 0, 0, 0, 0, 0, 0]
const PARTS: [name: string, size: number, from: number][] = [['position', 3, 0], ['normal', 3, 3], ['color', 3, 6], ['uv', 2, 9], ['paint', 2, 11]]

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

export class Batch {
  private data = new Float32Array(STRIDE * 256)
  private order = new Uint32Array(512)
  private count = 0
  private corners = 0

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
    return this.count++
  }

  private link(a: number, b: number, c: number, flip: boolean) {
    if (this.corners + 3 > this.order.length) {
      const larger = new Uint32Array(this.order.length * 2)
      larger.set(this.order)
      this.order = larger
    }
    this.order[this.corners++] = a
    this.order[this.corners++] = flip ? c : b
    this.order[this.corners++] = flip ? b : c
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
    geometry.setIndex(new THREE.BufferAttribute(this.order.slice(0, this.corners), 1))
    return new THREE.Mesh(geometry, material)
  }
}

export class Chunks {
  private batches = new Map<string, Batch>()

  at(x: number, z: number) {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`
    let batch = this.batches.get(key)
    if (!batch) this.batches.set(key, (batch = new Batch()))
    return batch
  }

  addTo(scene: THREE.Scene, material: THREE.Material, castShadow: boolean) {
    for (const batch of this.batches.values()) {
      const mesh = batch.mesh(material)
      mesh.castShadow = castShadow
      mesh.receiveShadow = true
      scene.add(mesh)
    }
  }
}
