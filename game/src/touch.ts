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

function sampled(faces: Faces, box: THREE.Box3) {
  const spots: number[] = []
  const facing: number[] = []
  const out = new THREE.Vector3()
  const corners = [0, 1, 2].map(() => new THREE.Vector3())
  const around = new THREE.Box3()
  const [ab, ac] = [new THREE.Vector3(), new THREE.Vector3()]
  for (const [geometry, into] of faces) {
    const position = geometry.getAttribute('position')
    const { index } = geometry
    for (let i = 0; i < (index ?? position).count; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(into))
      if (!around.setFromPoints(corners).intersectsBox(box)) continue
      ab.subVectors(corners[1], corners[0])
      ac.subVectors(corners[2], corners[0])
      out.crossVectors(ab, ac).normalize()
      const steps = Math.max(1, Math.ceil(Math.max(ab.length(), ac.length(), corners[1].distanceTo(corners[2])) / FINE))
      for (let u = 0; u <= steps; u++) for (let v = 0; v <= steps - u; v++) {
        const [x, y, z] = (['x', 'y', 'z'] as const).map((axis) => corners[0][axis] + (ab[axis] * u + ac[axis] * v) / steps)
        if (x >= box.min.x && x <= box.max.x && y >= box.min.y && y <= box.max.y && z >= box.min.z && z <= box.max.z) {
          spots.push(x, y, z)
          facing.push(out.x, out.y, out.z)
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
  const [sx, sy, sz] = [wide, wide, wide]
  const total = sx * sy * sz
  const near = new Int32Array(total).fill(-1)
  const least = new Float32Array(total).fill(FAR)
  const { min: low } = box
  for (let s = 0; s < spots.length; s += 3) {
    const [x, y, z] = [(spots[s] - low.x) / CELL, (spots[s + 1] - low.y) / CELL, (spots[s + 2] - low.z) / CELL]
    const [i, j, k] = [Math.round(x), Math.round(y), Math.round(z)]
    const cell = i + sx * (j + sy * k)
    const far = (x - i) ** 2 + (y - j) ** 2 + (z - k) ** 2
    if (far < least[cell]) [least[cell], near[cell]] = [far, s]
  }
  const wall = Uint8Array.from(near, (spot) => (spot >= 0 ? 1 : 0))
  const jumps = [1, sx, sx * sy]
  for (let round = 0; round < 2; round++) {
    for (const way of [1, -1]) {
      for (let step = 0; step < total; step++) {
        const cell = way > 0 ? step : total - 1 - step
        const at = [cell % sx, Math.floor(cell / sx) % sy, Math.floor(cell / (sx * sy))]
        for (let axis = 0; axis < 3; axis++) {
          const from = at[axis] - way
          if (from < 0 || from >= [sx, sy, sz][axis]) continue
          const spot = near[cell - way * jumps[axis]]
          if (spot < 0 || spot === near[cell]) continue
          const far = ((spots[spot] - low.x) / CELL - at[0]) ** 2 + ((spots[spot + 1] - low.y) / CELL - at[1]) ** 2 + ((spots[spot + 2] - low.z) / CELL - at[2]) ** 2
          if (far < least[cell]) [least[cell], near[cell]] = [far, spot]
        }
      }
    }
  }
  const inside = new Uint8Array(total).fill(1)
  const stack: number[] = []
  const visit = (cell: number) => {
    if (!inside[cell] || wall[cell]) return
    inside[cell] = 0
    stack.push(cell)
  }
  for (let k = 0; k < sz; k++) for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
    if (i === 0 || j === 0 || i === sx - 1 || j === sy - 1) visit(i + sx * (j + sy * k))
  }
  while (stack.length) {
    const cell = stack.pop()!
    const at = [cell % sx, Math.floor(cell / sx) % sy, Math.floor(cell / (sx * sy))]
    for (let axis = 0; axis < 3; axis++) for (const way of [-1, 1]) {
      const to = at[axis] + way
      if (to >= 0 && to < [sx, sy, sz][axis]) visit(cell + way * jumps[axis])
    }
  }
  for (let cell = 0; cell < total; cell++) {
    if (!wall[cell]) continue
    const at = [cell % sx, Math.floor(cell / sx) % sy, Math.floor(cell / (sx * sy))]
    let open = false
    for (let axis = 0; axis < 3; axis++) for (const way of [-1, 1]) {
      const to = at[axis] + way
      if (to >= 0 && to < [sx, sy, sz][axis] && !wall[cell + way * jumps[axis]] && !inside[cell + way * jumps[axis]]) open = true
    }
    if (open) inside[cell] = 2
  }
  return { low: low.clone(), size: [sx, sy, sz], spots, facing, near, inside }
}

export function depth({ low, size: [sx, sy, sz], spots, facing, near, inside }: Solid, x: number, y: number, z: number) {
  const [px, py, pz] = [(x - low.x) / CELL, (y - low.y) / CELL, (z - low.z) / CELL]
  const [i, j, k] = [Math.floor(px), Math.floor(py), Math.floor(pz)]
  if (i < 0 || j < 0 || k < 0 || i >= sx - 1 || j >= sy - 1 || k >= sz - 1) return CELL * 8
  let [least, deep, all, nearest] = [FAR, 0, 0, -1]
  for (let c = 0; c < 8; c++) {
    const [a, b, d] = [c & 1, (c >> 1) & 1, c >> 2]
    const cell = i + a + sx * (j + b + sy * (k + d))
    const spot = near[cell]
    const share = Math.abs(1 - a - (px - i)) * Math.abs(1 - b - (py - j)) * Math.abs(1 - d - (pz - k))
    if (inside[cell] !== 2) {
      all += share
      if (inside[cell]) deep += share
    }
    if (spot < 0) continue
    const far = (spots[spot] - x) ** 2 + (spots[spot + 1] - y) ** 2 + (spots[spot + 2] - z) ** 2
    if (far < least) [least, nearest] = [far, spot]
  }
  const far = Math.sqrt(least)
  if (all > 0 && deep > all * 0.5) return -far
  if (nearest < 0 || far > BURIED) return far
  const behind = (x - spots[nearest]) * facing[nearest] + (y - spots[nearest + 1]) * facing[nearest + 1] + (z - spots[nearest + 2]) * facing[nearest + 2]
  return behind < -far * 0.5 ? -far : far
}
