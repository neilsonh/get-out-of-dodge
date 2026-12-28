import * as THREE from 'three'

const CELL = 0.004
const FINE = 0.0022
const FAR = 1e6
const BURIED = 0.03
const BATCH = 3000

export interface Solid {
  low: THREE.Vector3
  size: [number, number, number]
  spots: Float32Array
  facing: Float32Array
  near: Int32Array
  inside: Uint8Array
}

type Faces = [geometry: THREE.BufferGeometry, into: THREE.Matrix4][]

export function shell(body: THREE.Object3D): Faces {
  body.updateMatrixWorld(true)
  const back = body.matrixWorld.clone().invert()
  const faces: Faces = []
  body.traverse((node) => {
    if (node instanceof THREE.Mesh && node.castShadow) faces.push([node.geometry, back.clone().multiply(node.matrixWorld)])
  })
  return faces
}

class Pile {
  private kept = new Float32Array(1 << 16)
  size = 0

  add(x: number, y: number, z: number) {
    if (this.size + 3 > this.kept.length) {
      const wider = new Float32Array(this.kept.length * 2)
      wider.set(this.kept)
      this.kept = wider
    }
    this.kept[this.size++] = x
    this.kept[this.size++] = y
    this.kept[this.size++] = z
  }

  done() {
    return this.kept.slice(0, this.size)
  }
}

function* sampled(faces: Faces, { min, max }: THREE.Box3) {
  const spots = new Pile()
  const facing = new Pile()
  const at = new THREE.Vector3()
  const own = new Float64Array(9)
  const side = (from: number, to: number) => Math.hypot(own[to] - own[from], own[to + 1] - own[from + 1], own[to + 2] - own[from + 2])
  for (const [geometry, into] of faces) {
    const position = geometry.getAttribute('position')
    const moved = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) at.fromBufferAttribute(position, i).applyMatrix4(into).toArray(moved, i * 3)
    const order = geometry.index?.array
    const total = order ? order.length : position.count
    for (let i = 0; i < total; i += 3) {
      if (i % BATCH === 0) yield
      const a = (order ? order[i] : i) * 3
      const b = (order ? order[i + 1] : i + 1) * 3
      const c = (order ? order[i + 2] : i + 2) * 3
      if (moved[a] < min.x && moved[b] < min.x && moved[c] < min.x) continue
      if (moved[a] > max.x && moved[b] > max.x && moved[c] > max.x) continue
      if (moved[a + 1] < min.y && moved[b + 1] < min.y && moved[c + 1] < min.y) continue
      if (moved[a + 1] > max.y && moved[b + 1] > max.y && moved[c + 1] > max.y) continue
      if (moved[a + 2] < min.z && moved[b + 2] < min.z && moved[c + 2] < min.z) continue
      if (moved[a + 2] > max.z && moved[b + 2] > max.z && moved[c + 2] > max.z) continue
      for (let axis = 0; axis < 3; axis++) {
        own[axis] = moved[a + axis]
        own[axis + 3] = moved[b + axis]
        own[axis + 6] = moved[c + axis]
      }
      const ux = own[3] - own[0], uy = own[4] - own[1], uz = own[5] - own[2]
      const vx = own[6] - own[0], vy = own[7] - own[1], vz = own[8] - own[2]
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      const area = Math.hypot(nx, ny, nz)
      if (!area) continue
      const ab = side(0, 3), bc = side(3, 6), ca = side(6, 0)
      const long = Math.max(ab, bc, ca)
      const p = ab === long ? 0 : bc === long ? 3 : 6
      const q = (p + 3) % 9
      const r = (p + 6) % 9
      const rows = Math.max(1, Math.ceil(area / long / FINE))
      for (let v = 0; v <= rows; v++) {
        const up = v / rows
        const count = Math.max(1, Math.ceil((long * (1 - up)) / FINE))
        for (let u = 0; u <= count; u++) {
          const along = (u / count) * (1 - up)
          const x = own[p] + (own[q] - own[p]) * along + (own[r] - own[p]) * up
          const y = own[p + 1] + (own[q + 1] - own[p + 1]) * along + (own[r + 1] - own[p + 1]) * up
          const z = own[p + 2] + (own[q + 2] - own[p + 2]) * along + (own[r + 2] - own[p + 2]) * up
          if (x < min.x || x > max.x || y < min.y || y > max.y || z < min.z || z > max.z) continue
          spots.add(x, y, z)
          facing.add(nx / area, ny / area, nz / area)
        }
      }
    }
  }
  return [spots.done(), facing.done()] as const
}

export function* solidifying(faces: Faces, middle: THREE.Vector3, reach = 0.115): Generator<undefined, Solid, undefined> {
  const box = new THREE.Box3().setFromCenterAndSize(middle, new THREE.Vector3(1, 1, 1).multiplyScalar(reach * 2))
  const [spots, facing] = yield* sampled(faces, box)
  const wide = Math.ceil((reach * 2) / CELL) + 1
  const slab = wide * wide
  const total = wide ** 3
  const near = new Int32Array(total).fill(-1)
  const least = new Float32Array(total).fill(FAR)
  const { min: low } = box
  for (let s = 0; s < spots.length; s += 3) {
    spots[s] = (spots[s] - low.x) / CELL
    spots[s + 1] = (spots[s + 1] - low.y) / CELL
    spots[s + 2] = (spots[s + 2] - low.z) / CELL
    const i = Math.round(spots[s]), j = Math.round(spots[s + 1]), k = Math.round(spots[s + 2])
    const cell = i + wide * (j + wide * k)
    const far = (spots[s] - i) ** 2 + (spots[s + 1] - j) ** 2 + (spots[s + 2] - k) ** 2
    if (far < least[cell]) {
      least[cell] = far
      near[cell] = s
    }
  }
  yield
  const wall = new Uint8Array(total)
  for (let cell = 0; cell < total; cell++) if (near[cell] >= 0) wall[cell] = 1
  const nearer = (cell: number, spot: number, i: number, j: number, k: number) => {
    if (spot < 0 || spot === near[cell]) return
    const x = spots[spot] - i, y = spots[spot + 1] - j, z = spots[spot + 2] - k
    const far = x * x + y * y + z * z
    if (far >= least[cell]) return
    least[cell] = far
    near[cell] = spot
  }
  for (let pass = 0; pass < 4; pass++) {
    const way = pass % 2 ? -1 : 1
    const start = way > 0 ? 0 : wide - 1
    let cell = way > 0 ? 0 : total - 1
    for (let k = start; k >= 0 && k < wide; k += way) {
      yield
      for (let j = start; j >= 0 && j < wide; j += way) for (let i = start; i >= 0 && i < wide; i += way) {
        if (i !== start) nearer(cell, near[cell - way], i, j, k)
        if (j !== start) nearer(cell, near[cell - way * wide], i, j, k)
        if (k !== start) nearer(cell, near[cell - way * slab], i, j, k)
        cell += way
      }
    }
  }
  yield
  const inside = new Uint8Array(total).fill(1)
  const stack = new Int32Array(total)
  let waiting = 0
  const visit = (cell: number) => {
    if (inside[cell] !== 1 || wall[cell]) return
    inside[cell] = 0
    stack[waiting++] = cell
  }
  for (let k = 0; k < wide; k++) for (let i = 0; i < wide; i++) {
    visit(i + slab * k)
    visit(i + wide * (wide - 1 + wide * k))
    visit(wide * (i + wide * k))
    visit(wide - 1 + wide * (i + wide * k))
  }
  while (waiting) {
    const cell = stack[--waiting]
    const i = cell % wide, j = Math.floor(cell / wide) % wide
    if (i > 0) visit(cell - 1)
    if (i < wide - 1) visit(cell + 1)
    if (j > 0) visit(cell - wide)
    if (j < wide - 1) visit(cell + wide)
    if (cell >= slab) visit(cell - slab)
    if (cell < total - slab) visit(cell + slab)
  }
  yield
  const open = (cell: number) => !wall[cell] && inside[cell] === 0
  for (let cell = 0; cell < total; cell++) {
    if (!wall[cell]) continue
    const i = cell % wide, j = Math.floor(cell / wide) % wide
    if ((i > 0 && open(cell - 1)) || (i < wide - 1 && open(cell + 1)) || (j > 0 && open(cell - wide)) || (j < wide - 1 && open(cell + wide)) || (cell >= slab && open(cell - slab)) || (cell < total - slab && open(cell + slab))) inside[cell] = 2
  }
  for (let s = 0; s < spots.length; s += 3) {
    spots[s] = spots[s] * CELL + low.x
    spots[s + 1] = spots[s + 1] * CELL + low.y
    spots[s + 2] = spots[s + 2] * CELL + low.z
  }
  return { low: low.clone(), size: [wide, wide, wide], spots, facing, near, inside }
}

export function solidify(faces: Faces, middle: THREE.Vector3, reach?: number) {
  const work = solidifying(faces, middle, reach)
  for (;;) {
    const { done, value } = work.next()
    if (done) return value
  }
}

export function depth({ low, size: [sx, sy, sz], spots, facing, near, inside }: Solid, x: number, y: number, z: number) {
  const px = (x - low.x) / CELL
  const py = (y - low.y) / CELL
  const pz = (z - low.z) / CELL
  const i = Math.floor(px)
  const j = Math.floor(py)
  const k = Math.floor(pz)
  if (i < 0 || j < 0 || k < 0 || i >= sx - 1 || j >= sy - 1 || k >= sz - 1) return CELL * 8
  let least = FAR
  let deep = 0
  let all = 0
  let nearest = -1
  for (let c = 0; c < 8; c++) {
    const a = c & 1
    const b = (c >> 1) & 1
    const d = c >> 2
    const cell = i + a + sx * (j + b + sy * (k + d))
    const spot = near[cell]
    const share = Math.abs(1 - a - (px - i)) * Math.abs(1 - b - (py - j)) * Math.abs(1 - d - (pz - k))
    if (inside[cell] !== 2) {
      all += share
      if (inside[cell]) deep += share
    }
    if (spot < 0) continue
    const far = (spots[spot] - x) ** 2 + (spots[spot + 1] - y) ** 2 + (spots[spot + 2] - z) ** 2
    if (far < least) {
      least = far
      nearest = spot
    }
  }
  const far = Math.sqrt(least)
  if (all > 0 && deep > all * 0.5) return -far
  if (nearest < 0 || far > BURIED) return far
  const behind = (x - spots[nearest]) * facing[nearest] + (y - spots[nearest + 1]) * facing[nearest + 1] + (z - spots[nearest + 2]) * facing[nearest + 2]
  return behind < -far * 0.5 ? -far : far
}
