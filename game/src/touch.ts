import * as THREE from 'three'

const CELL = 0.004
const FINE = 0.0022
const FAR = 1e6
const BURIED = 0.03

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

function sampled(faces: Faces, { min, max }: THREE.Box3) {
  const spots: number[] = []
  const facing: number[] = []
  const at = new THREE.Vector3()
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2, 3, 4, 5, 6, 7, 8]
  const own = new Float64Array(9)
  const side = (from: number, to: number) => Math.hypot(own[to] - own[from], own[to + 1] - own[from + 1], own[to + 2] - own[from + 2])
  for (const [geometry, into] of faces) {
    const position = geometry.getAttribute('position')
    const moved = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) at.fromBufferAttribute(position, i).applyMatrix4(into).toArray(moved, i * 3)
    const { index } = geometry
    for (let i = 0; i < (index ?? position).count; i += 3) {
      let clear = false
      for (let axis = 0; axis < 3; axis++) {
        const [a, b, c] = [0, 1, 2].map((k) => (own[k * 3 + axis] = moved[(index ? index.getX(i + k) : i + k) * 3 + axis]))
        const [low, high] = axis === 0 ? [min.x, max.x] : axis === 1 ? [min.y, max.y] : [min.z, max.z]
        if (Math.max(a, b, c) < low || Math.min(a, b, c) > high) clear = true
      }
      if (clear) continue
      const [ux, uy, uz, vx, vy, vz] = [own[bx] - own[ax], own[by] - own[ay], own[bz] - own[az], own[cx] - own[ax], own[cy] - own[ay], own[cz] - own[az]]
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      const area = Math.hypot(nx, ny, nz)
      if (!area) continue
      const lengths = [side(0, 3), side(3, 6), side(6, 0)]
      const first = lengths.indexOf(Math.max(...lengths))
      const [p, q, r] = [first * 3, ((first + 1) % 3) * 3, ((first + 2) % 3) * 3]
      const rows = Math.max(1, Math.ceil(area / lengths[first] / FINE))
      for (let v = 0; v <= rows; v++) {
        const up = v / rows
        const count = Math.max(1, Math.ceil((lengths[first] * (1 - up)) / FINE))
        for (let u = 0; u <= count; u++) {
          const along = (u / count) * (1 - up)
          const x = own[p] + (own[q] - own[p]) * along + (own[r] - own[p]) * up
          const y = own[p + 1] + (own[q + 1] - own[p + 1]) * along + (own[r + 1] - own[p + 1]) * up
          const z = own[p + 2] + (own[q + 2] - own[p + 2]) * along + (own[r + 2] - own[p + 2]) * up
          if (x < min.x || x > max.x || y < min.y || y > max.y || z < min.z || z > max.z) continue
          spots.push(x, y, z)
          facing.push(nx / area, ny / area, nz / area)
        }
      }
    }
  }
  return [spots, facing].map((list) => Float32Array.from(list))
}

export function solidify(faces: Faces, middle: THREE.Vector3, reach = 0.115): Solid {
  const box = new THREE.Box3().setFromCenterAndSize(middle, new THREE.Vector3(1, 1, 1).multiplyScalar(reach * 2))
  const [spots, facing] = sampled(faces, box)
  const wide = Math.ceil((reach * 2) / CELL) + 1
  const total = wide ** 3
  const near = new Int32Array(total).fill(-1)
  const least = new Float32Array(total).fill(FAR)
  const { min: low } = box
  for (let s = 0; s < spots.length; s++) spots[s] = (spots[s] - (s % 3 === 0 ? low.x : s % 3 === 1 ? low.y : low.z)) / CELL
  for (let s = 0; s < spots.length; s += 3) {
    const [i, j, k] = [Math.round(spots[s]), Math.round(spots[s + 1]), Math.round(spots[s + 2])]
    const cell = i + wide * (j + wide * k)
    const far = (spots[s] - i) ** 2 + (spots[s + 1] - j) ** 2 + (spots[s + 2] - k) ** 2
    if (far < least[cell]) {
      least[cell] = far
      near[cell] = s
    }
  }
  const wall = Uint8Array.from(near, (spot) => (spot >= 0 ? 1 : 0))
  const jumps = [1, wide, wide * wide]
  for (let pass = 0; pass < 4; pass++) {
    const way = pass % 2 ? -1 : 1
    for (let step = 0, cell = way > 0 ? 0 : total - 1; step < total; step++, cell += way) {
      const i = cell % wide
      const j = ((cell - i) / wide) % wide
      const k = (cell - i - j * wide) / jumps[2]
      for (let axis = 0; axis < 3; axis++) {
        const from = (axis === 0 ? i : axis === 1 ? j : k) - way
        if (from < 0 || from >= wide) continue
        const spot = near[cell - way * jumps[axis]]
        if (spot < 0 || spot === near[cell]) continue
        const far = (spots[spot] - i) ** 2 + (spots[spot + 1] - j) ** 2 + (spots[spot + 2] - k) ** 2
        if (far < least[cell]) {
          least[cell] = far
          near[cell] = spot
        }
      }
    }
  }
  const inside = new Uint8Array(total).fill(1)
  const stack: number[] = []
  const visit = (cell: number) => {
    if (inside[cell] !== 1 || wall[cell]) return
    inside[cell] = 0
    stack.push(cell)
  }
  const around = (cell: number, meet: (next: number) => void) => {
    const i = cell % wide
    const j = ((cell - i) / wide) % wide
    const k = (cell - i - j * wide) / jumps[2]
    if (i > 0) meet(cell - 1)
    if (i < wide - 1) meet(cell + 1)
    if (j > 0) meet(cell - wide)
    if (j < wide - 1) meet(cell + wide)
    if (k > 0) meet(cell - jumps[2])
    if (k < wide - 1) meet(cell + jumps[2])
  }
  for (let k = 0; k < wide; k++) for (let i = 0; i < wide; i++) {
    for (const cell of [i + wide * wide * k, i + wide * (wide - 1 + wide * k), wide * (i + wide * k), wide - 1 + wide * (i + wide * k)]) visit(cell)
  }
  while (stack.length) around(stack.pop()!, visit)
  for (let cell = 0; cell < total; cell++) {
    if (!wall[cell]) continue
    around(cell, (next) => {
      if (!wall[next] && inside[next] === 0) inside[cell] = 2
    })
  }
  for (let s = 0; s < spots.length; s++) spots[s] = spots[s] * CELL + (s % 3 === 0 ? low.x : s % 3 === 1 ? low.y : low.z)
  return { low: low.clone(), size: [wide, wide, wide], spots, facing, near, inside }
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
