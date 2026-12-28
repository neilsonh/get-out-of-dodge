import * as THREE from 'three'
import { breathe } from './breath.ts'
import { RELIEF } from './grain.ts'

interface Vertex {
  at: THREE.Vector3
  bones: Map<number, number>
  shade: number
  cut?: Point
}
type Point = [along: number, across: number, around: number]
type Triangle = [Vertex, Vertex, Vertex]

const EASE = 1.2
const WAIST = 110
const HEM = 81.5
const CROPPED = 85.5
const BAND = 86.5
const TURN = 132
const ARMHOLE = 0.42
const CUFF = 1.9
const ROUND = 56
const LONG = 84

const name = (bone: THREE.Bone) => bone.name.replace(/[^A-Za-z0-9]/g, '').replace('Bip01', '')
const key = ({ x, y, z }: THREE.Vector3) => `${Math.round(x * 200)},${Math.round(y * 200)},${Math.round(z * 200)}`
const smoothstep = (from: number, to: number, value: number) => {
  const part = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return part * part * (3 - 2 * part)
}

export function open(height: number) {
  return 3.2 + 4.2 * smoothstep(100, 146, height)
}

const bared = (height: number) => 1.6 + 3 * smoothstep(92, 100, height)
const fronted = (height: number) => 10.5 * smoothstep(108, 124, height)

export function crease(a: number, b: number) {
  const bend = Math.sin(a * 0.31 + Math.sin(b * 0.23) * 1.7) + Math.sin(a * 0.53 - b * 0.19 + 2.1) * 0.7 + Math.sin(a * 0.17 + b * 0.41 + 0.6) * 0.5
  return 1 - Math.abs(bend) / 1.1
}

function blend(a: Vertex, b: Vertex, part: number): Vertex {
  const bones = new Map<number, number>()
  for (const [bone, weight] of a.bones) bones.set(bone, weight * (1 - part))
  for (const [bone, weight] of b.bones) bones.set(bone, (bones.get(bone) ?? 0) + weight * part)
  return { at: a.at.clone().lerp(b.at, part), bones, shade: a.shade + (b.shade - a.shade) * part, cut: a.cut }
}

export function clip(triangles: Triangle[], side: (at: THREE.Vector3, middle: THREE.Vector3) => number) {
  const kept: Triangle[] = []
  const middle = new THREE.Vector3()
  for (const triangle of triangles) {
    middle.copy(triangle[0].at).add(triangle[1].at).add(triangle[2].at).divideScalar(3)
    const far = triangle.map(({ at }) => side(at, middle))
    if (far.every((value) => value >= 0)) {
      kept.push(triangle)
      continue
    }
    if (far.every((value) => value < 0)) continue
    const ring: Vertex[] = []
    for (let i = 0; i < 3; i++) {
      const next = (i + 1) % 3
      if (far[i] >= 0) ring.push(triangle[i])
      if (far[i] >= 0 !== far[next] >= 0) ring.push(blend(triangle[i], triangle[next], far[i] / (far[i] - far[next])))
    }
    for (let i = 2; i < ring.length; i++) kept.push([ring[0], ring[i - 1], ring[i]])
  }
  return kept
}

function normals(triangles: Triangle[]) {
  const sums = new Map<string, THREE.Vector3>()
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()]
  for (const [p, q, r] of triangles) {
    a.subVectors(q.at, p.at)
    b.subVectors(r.at, p.at)
    a.cross(b)
    for (const { at } of [p, q, r]) {
      const sum = sums.get(key(at))
      if (sum) sum.add(a)
      else sums.set(key(at), a.clone())
    }
  }
  for (const sum of sums.values()) sum.normalize()
  return sums
}

function relax(triangles: Triangle[], rounds: number) {
  const spots = new Map<string, { at: THREE.Vector3; near: Set<string>; edge: boolean }>()
  const edges = new Map<string, number>()
  const names = triangles.map((triangle) => triangle.map(({ at }) => key(at)))
  triangles.forEach((triangle, i) => {
    triangle.forEach(({ at }, k) => {
      const own = names[i][k]
      const spot = spots.get(own) ?? { at: at.clone(), near: new Set<string>(), edge: false }
      spots.set(own, spot)
      const next = names[i][(k + 1) % 3]
      spot.near.add(next).add(names[i][(k + 2) % 3])
      const edge = own < next ? `${own}|${next}` : `${next}|${own}`
      edges.set(edge, (edges.get(edge) ?? 0) + 1)
    })
  })
  for (const [edge, count] of edges) if (count === 1) for (const end of edge.split('|')) spots.get(end)!.edge = true
  for (let round = 0; round < rounds; round++) {
    const moved = new Map<string, THREE.Vector3>()
    for (const [own, { near, edge }] of spots) {
      const sum = new THREE.Vector3()
      let count = 0
      for (const other of near) {
        const spot = spots.get(other)!
        if (edge && !spot.edge) continue
        sum.add(spot.at)
        count++
      }
      if (count) moved.set(own, sum.divideScalar(count))
    }
    for (const [own, at] of moved) spots.get(own)!.at.lerp(at, 0.5)
  }
  triangles.forEach((triangle, i) => triangle.forEach((vertex, k) => vertex.at.copy(spots.get(names[i][k])!.at)))
}

function borders(triangles: Triangle[]) {
  const edges = new Map<string, [Vertex, Vertex] | null>()
  for (const triangle of triangles) {
    for (let k = 0; k < 3; k++) {
      const [from, to] = [triangle[k], triangle[(k + 1) % 3]]
      const [a, b] = [key(from.at), key(to.at)]
      const edge = a < b ? `${a}|${b}` : `${b}|${a}`
      edges.set(edge, edges.has(edge) ? null : [from, to])
    }
  }
  return [...edges.values()].filter((edge) => edge !== null)
}

const move = (vertex: Vertex, by: THREE.Vector3, shade = vertex.shade, cut = vertex.cut): Vertex => ({ at: vertex.at.clone().add(by), bones: vertex.bones, shade, cut })

function strip(from: Vertex, to: Vertex, path: (vertex: Vertex) => Vertex[]) {
  const [a, b] = [path(from), path(to)]
  return a.slice(1).flatMap((_, i): Triangle[] => [[b[i], a[i], a[i + 1]], [b[i], a[i + 1], b[i + 1]]])
}

function bake(pieces: Triangle[][]) {
  const count = pieces.reduce((sum, piece) => sum + piece.length * 3, 0)
  const [position, normal, color, uv, cuts] = [3, 3, 3, 2, 3].map((size) => new Float32Array(count * size))
  const [index, weight] = [new Uint16Array(count * 4), new Float32Array(count * 4)]
  let next = 0
  for (const piece of pieces) {
    const facing = normals(piece)
    for (const triangle of piece) {
      const [a, b, c] = triangle.map(({ at }) => at)
      const flat = b.clone().sub(a).cross(c.clone().sub(a))
      const axis = Math.abs(flat.x) > Math.abs(flat.z) ? 'z' : 'x'
      for (const { at, bones, shade, cut } of triangle) {
        cuts.set(cut ?? [0, 0, 0], next * 3)
        position.set([at.x, at.y, at.z], next * 3)
        const out = facing.get(key(at))!
        normal.set([out.x, out.y, out.z], next * 3)
        color.set([shade, shade, shade], next * 3)
        const turn = cut && cut[0] > 0.1 ? Math.atan2(cut[2], cut[1]) / (Math.PI * 2) : 0
        if (cut && cut[0] > 0.1) uv.set([cut[0] * 1.35, (turn - Math.round(turn - Math.atan2(triangle[0].cut![2], triangle[0].cut![1]) / (Math.PI * 2))) * 2], next * 2)
        else uv.set([at[axis] / 30, at.y / 30], next * 2)
        const top = [...bones].sort((x, y) => y[1] - x[1]).slice(0, 4)
        const total = top.reduce((sum, [, amount]) => sum + amount, 0)
        top.forEach(([bone, amount], k) => {
          index[next * 4 + k] = bone
          weight[next * 4 + k] = amount / total
        })
        next++
      }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
  geometry.setAttribute('cut', new THREE.BufferAttribute(cuts, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4))
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
  return geometry
}

export async function tailor(mesh: THREE.SkinnedMesh, cloth: THREE.Material, armless = false, bodiless = false) {
  const { geometry, skeleton } = mesh
  const [position, uv, skinIndex, skinWeight] = ['position', 'uv', 'skinIndex', 'skinWeight'].map((item) => geometry.getAttribute(item) as THREE.BufferAttribute)
  const names = skeleton.bones.map(name)
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  const vertex = (i: number): Vertex => {
    const bones = new Map<number, number>()
    for (let k = 0; k < 4; k++) {
      const amount = skinWeight.getComponent(i, k)
      if (amount > 0) bones.set(skinIndex.getComponent(i, k), amount)
    }
    return { at: new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix), bones, shade: 1 }
  }
  const inverse = (bone: string) => skeleton.boneInverses[names.indexOf(bone)]
  const span = (bone: string) => skeleton.bones[names.indexOf(bone)].position.x
  const local = new THREE.Vector3()
  const along = (at: THREE.Vector3, side = at.x > 0 ? 'L' : 'R') => {
    const upper = local.copy(at).applyMatrix4(inverse(`${side}UpperArm`)).x / span(`${side}Forearm`)
    return upper <= 1 ? upper : 1 + Math.max(0, local.copy(at).applyMatrix4(inverse(`${side}Forearm`)).x / span(`${side}Hand`))
  }

  const shirt: Triangle[] = []
  const arms: Record<string, { vertex: Vertex; along: number }[]> = { L: [], R: [] }
  const covered = new Set<number>()
  const gap = (height: number) => (bodiless ? fronted(height) : open(height) + bared(height))
  const hem = bodiless ? CROPPED : HEM
  const lowest = bodiless ? hem + 4 : -Infinity
  const hips: Vertex[] = []
  for (const { start, count, materialIndex = 0 } of geometry.groups) {
    if (materials[materialIndex] !== cloth) continue
    for (let i = start; i < start + count; i += 3) {
      const corners = [vertex(i), vertex(i + 1), vertex(i + 2)] as Triangle
      const [u, v] = [(uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3, 1 - (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3]
      const middle = corners[0].at.clone().add(corners[1].at).add(corners[2].at).divideScalar(3)
      if (middle.y > HEM - 5 && middle.y < WAIST + 6 && Math.abs(middle.x) < 23) for (const corner of corners) hips.push({ ...corner, at: corner.at.clone() })
      if (middle.y > hem - 1.4 && middle.y < WAIST && Math.abs(middle.x) < 23 && Math.min(...corners.map(({ at }) => at.y)) > lowest && !(middle.z > 0 && Math.abs(middle.x) < gap(middle.y))) covered.add(i)
      const outer = u < 0.31 || u > 0.69
      const torso = !outer && v > 0.0895 && v < 0.832
      const sleeve = outer && v > 0.42 && v < 0.585
      const bare = outer && v >= 0.57 && Math.abs(middle.x) > 17 && middle.y > 60
      if (torso || sleeve) {
        shirt.push(corners)
        if (sleeve || !(middle.z > 0 && Math.abs(middle.x) < gap(middle.y))) if (bodiless ? Math.min(...corners.map(({ at }) => at.y)) > lowest : middle.y > HEM + 2) covered.add(i)
      }
      if (sleeve || bare) {
        const side = middle.x > 0 ? 'L' : 'R'
        const depth = along(middle, side)
        for (const corner of corners) arms[side].push({ vertex: corner, along: along(corner.at, side) })
        if (bare && depth < CUFF - 0.06) covered.add(i)
      }
    }
  }

  if (bodiless) return { geometry: null, covered }
  await breathe()
  relax(shirt, 4)
  const outward = normals(shirt)
  for (const triangle of shirt) {
    for (const corner of triangle) {
      const out = outward.get(key(corner.at))!
      corner.at = corner.at.clone().addScaledVector(out, EASE + 0.5 * (1 - smoothstep(95, 125, corner.at.y)) + 0.7 * smoothstep(0, 7, corner.at.z) * (1 - smoothstep(14, 19, Math.abs(corner.at.x))))
    }
  }
  await breathe()
  relax(shirt, 5)
  let shell = clip(shirt, (at) => at.y - WAIST)
  shell = clip(shell, (at, middle) => (middle.z > 1 ? Math.abs(at.x) * (Math.sign(at.x) === Math.sign(middle.x) ? 1 : -1) - open(at.y) : 1))
  shell = clip(shell, (at, middle) => (Math.abs(middle.x) > 18 && middle.y > 105 ? ARMHOLE - along(at) : 1))

  await breathe()
  const pressed = normals(shell)
  const creased = new Map<Vertex, THREE.Vector3>()
  for (const triangle of shell) {
    for (const corner of triangle) {
      if (creased.has(corner)) continue
      const { x, y, z } = corner.at
      const strength = 0.12 + 0.38 * (1 - smoothstep(90, 112, y)) + 0.2 * smoothstep(8, 18, Math.abs(x)) * smoothstep(110, 130, y)
      creased.set(corner, corner.at.clone().addScaledVector(pressed.get(key(corner.at))!, strength * crease(y * 1.1, Math.atan2(x, z) * 14)))
    }
  }
  for (const [corner, at] of creased) corner.at = at

  await breathe()
  const lower = skirt(hips, borders(shell).flat().filter(({ at }) => Math.abs(at.y - WAIST) < 0.6), names)
  await breathe()
  const rims: Triangle[] = []
  const collar: Triangle[] = []
  const zip: Triangle[] = []
  const inside = (at: THREE.Vector3) => new THREE.Vector3(-at.x, 0, -1 - at.z).normalize()
  for (const [from, to] of [...borders(shell), ...borders(lower)]) {
    const middle = from.at.clone().add(to.at).multiplyScalar(0.5)
    if (Math.abs(middle.y - WAIST) < 0.7 && Math.abs(from.at.y - to.at.y) < 0.6) continue
    if (Math.abs(middle.x) > 18 && middle.y > 105) continue
    const front = middle.z > 1 && Math.abs(Math.abs(middle.x) - open(middle.y)) < 0.45
    if (front) {
      zip.push(...strip(from, to, (corner) => {
        const inward = new THREE.Vector3(-Math.sign(corner.at.x), 0, 0)
        const row = (across: number, ahead: number, shade: number, place: number) => move(corner, inward.clone().multiplyScalar(across).setZ(ahead), shade, [-1, place, corner.at.y])
        return [row(0, 0, 0.8, 0), row(0.25, 0.12, 0.8, 0.25), row(0.55, 0.02, 0.8, 0.55), row(1, 0, 0.8, 1), row(1, -0.35, 0.5, 1), row(0.6, -0.7, 0.4, 0.4)]
      }))
    } else if (middle.y > 130) {
      collar.push(...strip(from, to, (corner) => {
        const inward = inside(corner.at)
        const tall = 1 - 0.62 * smoothstep(1, 7, corner.at.z)
        const raise = (up: number, inner: number, shade: number) => move(corner, inward.clone().multiplyScalar(inner).setY(up * tall), shade, [-2, Math.atan2(corner.at.x, corner.at.z + 1), up])
        return [raise(0, 0, 0.62), raise(0.8, -0.1, 0.62), raise(1.8, 0, 0.62), raise(2.9, 0, 0.62), raise(3.7, -0.15, 0.62), raise(4, 0, 0.62), raise(4, 0.35, 0.55), raise(3.5, 0.45, 0.5), raise(0.5, 0.7, 0.45)]
      }))
    } else {
      rims.push(...strip(from, to, (corner) => {
        const inward = inside(corner.at)
        return [move(corner, new THREE.Vector3()), move(corner, inward.clone().multiplyScalar(0.35).setY(-0.25)), move(corner, inward.clone().multiplyScalar(0.8).setY(0.2), 0.45), move(corner, inward.clone().multiplyScalar(0.9).setY(4), 0.35)]
      }))
    }
  }

  const sleeves: Triangle[][] = []
  for (const side of armless ? [] : ['L', 'R']) {
    await breathe()
    sleeves.push(sleeve(arms[side], (at) => at.applyMatrix4(inverse(`${side}UpperArm`)), (at) => at.applyMatrix4(inverse(`${side}UpperArm`).clone().invert()), inverse(`${side}UpperArm`).clone().multiply(inverse(`${side}Forearm`).clone().invert()), span(`${side}Forearm`), span(`${side}Hand`)))
  }
  await breathe()
  return { geometry: bake([shell, lower, rims, collar, zip, ...sleeves]), covered }
}

export function closest<T extends { at: THREE.Vector3 }>(spots: T[], at: THREE.Vector3, count: number) {
  const best: { spot: T; gap: number }[] = []
  for (const spot of spots) {
    const gap = spot.at.distanceToSquared(at)
    if (best.length === count && gap >= best[count - 1].gap) continue
    if (best.length === count) best.pop()
    let place = best.length
    while (place && best[place - 1].gap > gap) place--
    best.splice(place, 0, { spot, gap })
  }
  return best.map(({ spot }) => spot)
}

function skirt(hips: Vertex[], top: Vertex[], names: string[]): Triangle[] {
  const middle = -1
  const polar = ({ x, z }: THREE.Vector3) => ({ angle: (Math.atan2(x, z - middle) + Math.PI * 2) % (Math.PI * 2), far: Math.hypot(x, z - middle) })
  const rim = top.map(({ at }) => polar(at)).sort((a, b) => a.angle - b.angle)
  const above = (angle: number) => {
    const after = rim.findIndex((spot) => spot.angle >= angle)
    if (after <= 0) return (after ? rim[rim.length - 1] : rim[0]).far
    const [a, b] = [rim[after - 1], rim[after]]
    return a.far + ((b.far - a.far) * (angle - a.angle)) / (b.angle - a.angle || 1)
  }
  const rows = Math.round((WAIST - HEM) / 0.65)
  const heights = Array.from({ length: rows + 1 }, (_, i) => WAIST + (i ? 0 : 0.3) - ((WAIST - HEM) * i) / rows)
  const reach = heights.map((height) => {
    const ring = new Array<number>(TURN).fill(0)
    for (const { at } of hips) {
      if (Math.abs(at.y - height) > 1.8) continue
      const { angle, far } = polar(at)
      const spoke = Math.round((angle / (Math.PI * 2)) * TURN)
      for (let k = -4; k <= 4; k++) ring[(spoke + k + TURN) % TURN] = Math.max(ring[(spoke + k + TURN) % TURN], far)
    }
    return ring
  })
  for (let round = 0; round < 14; round++) {
    const before = reach.map((ring) => [...ring])
    reach.forEach((ring, i) => {
      for (let k = 0; k < TURN; k++) ring[k] = (before[i][k] * 2 + before[Math.max(0, i - 1)][k] + before[Math.min(rows, i + 1)][k] + before[i][(k + 1) % TURN] + before[i][(k + TURN - 1) % TURN]) / 6
    })
  }
  const pelvis = names.indexOf('Pelvis')
  const edge = open(HEM)
  const grid = heights.map((height, i) => {
    const part = smoothstep(0, 7, i)
    const banded = height < BAND
    const far = (angle: number) => {
      const spoke = (angle / (Math.PI * 2)) * TURN
      const [a, b] = [reach[i][Math.floor(spoke) % TURN], reach[i][(Math.floor(spoke) + 1) % TURN]]
      const body = a + (b - a) * (spoke % 1) + 1.15 + 0.6 * smoothstep(0, 1, (BAND + 6 - height) / 5) + 0.5 * smoothstep(0, 6, middle + Math.cos(angle) * 12) * smoothstep(0, 1, (BAND + 4 - height) / 5) - (banded ? 0.2 : 0)
      const fold = banded ? Math.sin(angle * 64) * 0.035 : (0.15 + 0.4 * smoothstep(0, 1, (WAIST - height) / 16)) * crease(height * 1.1, angle * 14)
      return above(angle) * (1 - part) + (body + fold) * part
    }
    let first = 0.2
    for (let k = 0; k < 6; k++) first = Math.asin(Math.min(0.9, edge / far(first)))
    return Array.from({ length: TURN + 1 }, (_, k): Vertex => {
      const angle = first + ((Math.PI * 2 - first * 2) * k) / TURN
      const at = new THREE.Vector3(Math.sin(angle) * far(angle), height, middle + Math.cos(angle) * far(angle))
      const bones = new Map<number, number>()
      for (const vertex of closest(hips, at, 8)) {
        for (const [bone, weight] of vertex.bones) {
          const leg = /Thigh|Calf|Knee/.test(names[bone]) ? 0.6 : 0
          bones.set(bone, (bones.get(bone) ?? 0) + weight * (1 - leg))
          if (leg) bones.set(pelvis, (bones.get(pelvis) ?? 0) + weight * leg)
        }
      }
      return { at, bones, shade: banded ? 0.62 : 1, cut: banded ? [-3, angle, height] : undefined }
    })
  })
  return grid.slice(1).flatMap((row, i) => row.slice(1).flatMap((_, k): Triangle[] => {
    const [a, b, c, d] = [grid[i][k], grid[i][k + 1], row[k + 1], row[k]]
    return [[a, c, b], [a, d, c]]
  }))
}

function sleeve(points: { vertex: Vertex; along: number }[], into: (at: THREE.Vector3) => THREE.Vector3, out: (at: THREE.Vector3) => THREE.Vector3, elbow: THREE.Matrix4, upper: number, fore: number): Triangle[] {
  const joint = new THREE.Vector3().setFromMatrixPosition(elbow)
  const wrist = new THREE.Vector3(fore, 0, 0).applyMatrix4(elbow)
  const start = new THREE.Vector3()
  const axis = (t: number) => {
    const line = (value: number) => (value <= 1 ? start.clone().lerp(joint, value) : joint.clone().lerp(wrist, value - 1))
    return line(t - 0.06).add(line(t)).add(line(t + 0.06)).divideScalar(3)
  }
  const local = points.map(({ vertex, along }) => ({ at: into(vertex.at.clone()), along, vertex }))
  const rows = Array.from({ length: LONG + 1 }, (_, i) => ARMHOLE - 0.05 + ((CUFF - ARMHOLE + 0.05) * i) / LONG)
  const shifts = rows.map((t) => {
    const near = local.filter(({ along }) => Math.abs(along - t) < 0.07)
    if (!near.length) return new THREE.Vector3()
    const ahead = axis(t + 0.05).sub(axis(t - 0.05)).normalize()
    const shift = near.reduce((sum, { at }) => sum.add(at), new THREE.Vector3()).divideScalar(near.length).sub(axis(t))
    return shift.addScaledVector(ahead, -shift.dot(ahead)).multiplyScalar(0.8)
  })
  for (let round = 0; round < 24; round++) {
    const before = shifts.map((shift) => shift.clone())
    shifts.forEach((shift, i) => shift.multiplyScalar(2).add(before[Math.max(0, i - 1)]).add(before[Math.min(LONG, i + 1)]).divideScalar(4))
  }
  const spots = rows.map((t, i) => {
    const near = local.filter(({ along }) => Math.abs(along - t) < 0.07)
    const ahead = axis(t + 0.05).sub(axis(t - 0.05)).normalize()
    const center = axis(t).add(shifts[i])
    const y = new THREE.Vector3(0, 1, 0).addScaledVector(ahead, -ahead.y).normalize()
    const z = ahead.clone().cross(y)
    const reach = new Array<number>(ROUND).fill(0)
    for (const { at } of near) {
      const [p, q] = [at.clone().sub(center).dot(y), at.clone().sub(center).dot(z)]
      const spoke = Math.round(((Math.atan2(q, p) / (Math.PI * 2) + 1) % 1) * ROUND)
      for (let k = -3; k <= 3; k++) reach[(spoke + k + ROUND) % ROUND] = Math.max(reach[(spoke + k + ROUND) % ROUND], Math.hypot(p, q))
    }
    const usual = reach.reduce((sum, value) => sum + value, 0) / (reach.filter(Boolean).length || 1)
    return { t, center, y, z, reach: reach.map((value) => value || usual) }
  })
  for (let round = 0; round < 10; round++) {
    const before = spots.map(({ reach }) => [...reach])
    spots.forEach(({ reach }, i) => {
      for (let k = 0; k < ROUND; k++) {
        const [up, down] = [before[Math.max(0, i - 1)][k], before[Math.min(LONG, i + 1)][k]]
        reach[k] = (before[i][k] * 2 + up + down + before[i][(k + 1) % ROUND] + before[i][(k + ROUND - 1) % ROUND]) / 6
      }
    })
  }
  const grid = spots.map(({ t, center, y, z, reach }) => {
    const ease = 0.1 + 1.5 * smoothstep(0.42, 0.85, t) - 0.75 * smoothstep(1.72, 1.8, t)
    const cuff = t > 1.79
    const bunch = 0.2 + 0.5 * Math.exp(-(((t - 1) / 0.2) ** 2)) + 0.62 * smoothstep(1.35, 1.68, t) * (1 - smoothstep(1.72, 1.79, t))
    return reach.map((radius, k): Vertex => {
      const angle = (k / ROUND) * Math.PI * 2
      const fold = cuff ? Math.sin(angle * 28) * 0.03 : bunch * crease(t * 62, angle * 5 + Math.sin(angle) * 3)
      const far = radius + ease + fold
      const at = center.clone().addScaledVector(y, Math.cos(angle) * far).addScaledVector(z, Math.sin(angle) * far)
      const close: { gap: number; vertex: Vertex }[] = []
      for (const { at: spot, along, vertex } of local) {
        if (Math.abs(along - t) > 0.12) continue
        const gap = spot.distanceToSquared(at)
        if (close.length < 5 || gap < close[close.length - 1].gap) {
          close.push({ gap, vertex })
          close.sort((a, b) => a.gap - b.gap)
          if (close.length > 5) close.pop()
        }
      }
      const bones = new Map<number, number>()
      for (const { vertex } of close) for (const [bone, weight] of vertex.bones) bones.set(bone, (bones.get(bone) ?? 0) + weight / close.length)
      return { at: out(at), bones, shade: cuff ? 0.62 : 1, cut: [t, Math.cos(angle), Math.sin(angle)] }
    })
  })
  for (let round = 0; round < 8; round++) {
    const mixed = grid.map((ring, i) => ring.map(({ bones }, k) => {
      const sum = new Map<number, number>()
      const near: [Vertex, number][] = [[ring[(k + 1) % ROUND], 0.15], [ring[(k + ROUND - 1) % ROUND], 0.15], [grid[Math.max(0, i - 1)][k], 0.2], [grid[Math.min(LONG, i + 1)][k], 0.2]]
      for (const [bone, weight] of bones) sum.set(bone, weight * 0.3)
      for (const [vertex, share] of near) for (const [bone, weight] of vertex.bones) sum.set(bone, (sum.get(bone) ?? 0) + weight * share)
      return sum
    }))
    grid.forEach((ring, i) => ring.forEach((vertex, k) => (vertex.bones = mixed[i][k])))
  }
  const last = grid[LONG]
  const core = out(spots[LONG].center.clone())
  grid.push(last.map(({ at, bones }) => ({ at: at.clone().lerp(core, 0.16), bones, shade: 0.5 })))
  const triangles: Triangle[] = []
  for (let i = 0; i + 1 < grid.length; i++) {
    for (let k = 0; k < ROUND; k++) {
      const next = (k + 1) % ROUND
      const [a, b, c, d] = [grid[i][k], grid[i][next], grid[i + 1][next], grid[i + 1][k]]
      triangles.push([a, b, c], [a, c, d])
    }
  }
  const [a, b, c] = triangles[0].map(({ at }) => at)
  const facing = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().sub(out(spots[0].center.clone())))
  return facing > 0 ? triangles : triangles.map(([p, q, r]): Triangle => [p, r, q])
}

export function without(geometry: THREE.BufferGeometry, gone: Set<number>) {
  const slim = new THREE.BufferGeometry()
  const kept: number[] = []
  const { index } = geometry
  const own = (i: number) => (index ? index.getX(i) : i)
  for (const { start, count, materialIndex } of geometry.groups) {
    const from = kept.length
    for (let i = start; i < start + count; i += 3) if (!gone.has(i)) kept.push(own(i), own(i + 1), own(i + 2))
    if (kept.length > from) slim.addGroup(from, kept.length - from, materialIndex)
  }
  for (const [item, attribute] of Object.entries(geometry.attributes)) slim.setAttribute(item, attribute)
  slim.setIndex(kept)
  return slim
}

export async function fabric(size = 1024) {
  const rough = (grid: number) => {
    const values = Float32Array.from({ length: grid * grid }, () => Math.random())
    return (x: number, y: number) => {
      const [px, py] = [(x / size) * grid, (y / size) * grid]
      const [ix, iy] = [Math.floor(px), Math.floor(py)]
      const [fx, fy] = [px - ix, py - iy].map((part) => part * part * (3 - 2 * part))
      const pick = (a: number, b: number) => values[(b % grid) * grid + (a % grid)]
      return (pick(ix, iy) * (1 - fx) + pick(ix + 1, iy) * fx) * (1 - fy) + (pick(ix, iy + 1) * (1 - fx) + pick(ix + 1, iy + 1) * fx) * fy
    }
  }
  const [broad, middle, small, grain] = [5, 13, 37, 256].map(rough)
  const height = new Float32Array(size * size)
  const tone = new Float32Array(size * size)
  for (let y = 0; y < size; y++) {
    await breathe()
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const thread = ((x + y) % 4 < 2 ? 1 : 0) * 0.5 + grain(x, y) * 0.5
      height[i] = broad(x, y) * 4 + middle(x, y) * 1.6 + small(x, y) * 0.35 + thread * 0.7
      tone[i] = 0.84 + (broad(x, y) - 0.5) * 0.1 + (small(x, y) - 0.5) * 0.04 + (thread - 0.5) * 0.16
    }
  }
  const sheet = (pixel: (i: number, x: number, y: number) => [number, number, number], color: boolean) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const pen = canvas.getContext('2d')!
    const image = pen.createImageData(size, size)
    for (let i = 0; i < size * size; i++) image.data.set([...pixel(i, i % size, Math.floor(i / size)), 255], i * 4)
    pen.putImageData(image, 0, 0)
    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.anisotropy = 8
    if (color) texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]
  const color = sheet((i) => { const value = Math.min(255, tone[i] * 255); return [value, value, value] }, true)
  await breathe()
  const normal = sheet((_, x, y) => {
      const facing = new THREE.Vector3(at(x - 1, y) - at(x + 1, y), at(x, y + 1) - at(x, y - 1), 2.4).normalize()
      return [facing.x * 127 + 128, facing.y * 127 + 128, facing.z * 127 + 128]
    }, false)
  await breathe()
  const detail = sheet((i) => [205 + (1 - tone[i]) * 90, 0, 0], false)
  return { color, normal, detail }
}

const SEWN = `
float woolly(vec2 at) { return fract(sin(dot(floor(at), vec2(127.1, 311.7))) * 43758.5453); }
float drift(vec2 at) {
  vec2 part = fract(at);
  part = part * part * (3.0 - 2.0 * part);
  return mix(mix(woolly(at), woolly(at + vec2(1, 0)), part.x), mix(woolly(at + vec2(0, 1)), woolly(at + vec2(1, 1)), part.x), part.y);
}
void seam(float off, float run, inout float raised, inout float dark) {
  float far = abs(off);
  float pucker = drift(vec2(run * 0.9, floor(sign(off))));
  raised -= exp(-far * far * 60.0) * 0.09;
  raised += exp(-far * far * 1.6) * (pucker - 0.35) * 0.09;
  dark += exp(-far * far * 90.0) * 0.6;
  float stitch = exp(-pow((off - 0.55) / 0.055, 2.0)) * smoothstep(0.12, 0.3, abs(fract(run * 2.6) - 0.5) * 1.6);
  raised += stitch * 0.022 - exp(-pow((off - 0.55) / 0.13, 2.0)) * 0.03;
  dark -= stitch * 0.35;
}
float ribbed(float run) { return 0.5 + 0.5 * sin(run); }
`

const PANELS = `
void panel(vec3 cut, vec3 rest, out float raised, out float dark, out float metal) {
raised = dark = metal = 0.0;
float side = abs(rest.x), high = rest.y;
bool front = rest.z > -1.0;
if (cut.x < -2.5) {
  float rib = ribbed(cut.y * 88.0);
  raised += rib * 0.12;
  dark += (1.0 - rib) * 0.55;
  seam(high - 86.5, cut.y * 17.0, raised, dark);
} else if (cut.x < -1.5) {
  float rib = ribbed(cut.y * 48.0);
  raised += rib * 0.1;
  dark += (1.0 - rib) * 0.5;
} else if (cut.x < -0.5) {
  float tooth = smoothstep(0.25, 0.5, abs(fract(cut.z * 3.4) - 0.5) * 2.0);
  metal = smoothstep(0.5, 0.6, cut.y);
  raised += metal * tooth * 0.12;
  dark += mix(0.15, (1.0 - tooth) * 0.9, metal);
} else if (cut.x > 0.1) {
  float turn = atan(cut.z, cut.y);
  if (cut.x > 1.79) {
    float rib = ribbed(turn * 30.0);
    raised += rib * 0.11 + rib * abs(fract(cut.x * 130.0 + abs(fract(turn * 9.549) - 0.5) * 1.2) - 0.5) * 0.05;
    dark += (1.0 - rib) * 0.55;
  } else {
    float run = cut.x * 27.0;
    seam((cut.x - 0.47) * 27.0, turn * 8.0, raised, dark);
    seam((1.785 - cut.x) * 24.0, turn * 5.0, raised, dark);
    seam(sin(turn - 2.4) * 6.0 + step(cos(turn - 2.4), 0.0) * 40.0, run, raised, dark);
  }
} else {
  if (front) {
    seam(high - 133.0 - (side - 9.0) * 0.12, rest.x, raised, dark);
    vec2 slit = vec2(side - 12.6, high - 98.5);
    slit = mat2(0.94, -0.34, 0.34, 0.94) * slit;
    vec2 off = abs(slit) - vec2(0.75, 7.2);
    float welt = max(off.x, off.y);
    raised += smoothstep(0.12, -0.12, welt) * 0.16 - exp(-welt * welt * 60.0) * 0.1;
    dark += exp(-welt * welt * 70.0) * 0.55;
    float mouth = exp(-pow((slit.x + 0.1) / 0.1, 2.0)) * smoothstep(0.0, -0.5, welt);
    raised -= mouth * 0.22;
    dark += mouth * 0.9;
    float line = exp(-pow((welt - 0.35) / 0.05, 2.0)) * smoothstep(0.12, 0.3, abs(fract((slit.y + slit.x) * 2.6) - 0.5) * 1.6);
    raised += line * 0.02;
    dark -= line * 0.3;
    seam(side - open3(high) - 2.1, high, raised, dark);
  } else {
    seam(high - 135.0, rest.x, raised, dark);
  }
  seam((rest.z + 1.0) * 1.0 + step(side, 9.0) * 60.0, high, raised, dark);
}
vec2 cloth = cut.x > 0.1 ? vec2(cut.x * 27.0, atan(cut.z, cut.y) * 5.0) : vec2(rest.x + rest.z, high);
float gather = cut.x > 0.1 && cut.x < 1.79 ? 1.0 + smoothstep(1.3, 1.7, cut.x) : 1.0;
raised += abs(drift(cloth * vec2(0.42, 0.75) + drift(cloth * 0.2) * 3.0) - 0.5) * 0.2 * gather + abs(drift(cloth * vec2(1.3, 0.55) + drift(cloth * 0.45) * 2.2 + 11.0) - 0.5) * 0.09 * gather;
}
`

export function sewn(material: THREE.MeshStandardMaterial) {
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec3 cut;\nvarying vec3 vCut;\nvarying vec3 vRest;\nvoid main() {\nvCut = cut;\nvRest = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec3 vCut;\nvarying vec3 vRest;\nfloat open3(float high) { return 3.2 + 4.2 * smoothstep(100.0, 146.0, high); }\n${SEWN}\n${PANELS}\n${RELIEF}\nvoid main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat raised, dark, metal;\npanel(vCut, vRest, raised, dark, metal);\nfloat rubbed = drift((vCut.x > 0.1 ? vec2(vCut.x * 27.0, atan(vCut.z, vCut.y) * 5.0) : vec2(vRest.x + vRest.z, vRest.y)) * 0.35 + 7.0);\nbool knit = vCut.x > 1.79 || vCut.x < -1.5;\ndiffuseColor.rgb *= clamp(1.0 - dark * 0.62, 0.12, 1.35) * mix(0.88, 1.1, rubbed);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.31, 0.25), metal * clamp(1.0 - dark, 0.0, 1.0));`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.9, metal);\nroughnessFactor = mix(roughnessFactor * mix(1.05, 0.8, rubbed), 0.35, metal);\nwoven *= 1.0 - metal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (knit) normal = nonPerturbedNormal;
      if (vViewPosition.z < 9.0) {
        float rightward, upward, spare, other;
        panel(vCut + dFdx(vCut), vRest + dFdx(vRest), rightward, spare, other);
        panel(vCut + dFdy(vCut), vRest + dFdy(vRest), upward, spare, other);
        normal = lifted(normal, -vViewPosition, clamp(vec2(rightward, upward) - raised, -0.3, 0.3) * 0.01 * smoothstep(9.0, 3.0, vViewPosition.z));
      }`)
  }
  const named = material.customProgramCacheKey
  material.customProgramCacheKey = () => `${named.call(material)}-sewn`
  return material
}

const LONGER = 2.5
const TUCK = 0.35
const TIGHT = 3.2

export function sleeved(geometry: THREE.BufferGeometry) {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
  const half = uv.count / 2
  const [page, weave] = [new Float32Array(uv.count * 2), new Float32Array(uv.count * 2)]
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = [uv.getX(i), uv.getY(i)]
    page.set([u + (i < half ? 0 : 2), v], i * 2)
    weave.set([(1 - v) * 2.25, u * 2], i * 2)
  }
  geometry.setAttribute('page', new THREE.BufferAttribute(page, 2))
  geometry.setAttribute('uv', new THREE.BufferAttribute(weave, 2))
  return geometry
}

export function fitted(geometry: THREE.BufferGeometry) {
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute
  const weave = new Float32Array(uv.count * 2)
  for (let i = 0; i < uv.count; i++) weave.set([(1 - uv.getY(i)) * 4.9, uv.getX(i) * 7.2], i * 2)
  geometry.setAttribute('page', uv)
  geometry.setAttribute('uv', new THREE.BufferAttribute(weave, 2))
  return geometry
}

export function snug(geometry: THREE.BufferGeometry, bind = new THREE.Matrix4()) {
  const position = (geometry.getAttribute('position') as THREE.BufferAttribute).clone()
  const [back, at] = [bind.clone().invert(), new THREE.Vector3()]
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i).applyMatrix4(bind)
    if (at.y < CROPPED - 1.5 || at.y > WAIST || Math.abs(at.x) > 23) continue
    const far = Math.hypot(at.x, at.z)
    const share = 1 - (TIGHT * smoothstep(CROPPED - 1.5, CROPPED + 1.5, at.y)) / Math.max(far, 1)
    at.x *= share
    at.z *= share
    position.setXYZ(i, ...at.applyMatrix4(back).toArray())
  }
  return geometry.clone().setAttribute('position', position)
}

function shaped(geometry: THREE.BufferGeometry, skeleton: THREE.Skeleton, move: (spot: THREE.Vector3, way: THREE.Vector3) => THREE.Vector3) {
  const position = (geometry.getAttribute('position') as THREE.BufferAttribute).clone()
  const at = (name: string) => new THREE.Vector3().setFromMatrixPosition(skeleton.boneInverses[skeleton.bones.findIndex((bone) => bone.name.replace(/[^A-Za-z0-9]/g, '') === `Bip01${name}`)].clone().invert())
  const [half, spot] = [position.count / 2, new THREE.Vector3()]
  for (const [start, side] of [[0, 'L'], [half, 'R']] as const) {
    const wrist = at(`${side}Hand`)
    const way = wrist.clone().sub(at(`${side}Forearm`)).normalize()
    for (let i = start; i < start + half; i++) position.setXYZ(i, ...move(spot.fromBufferAttribute(position, i).sub(wrist), way).add(wrist).toArray())
  }
  return geometry.clone().setAttribute('position', position)
}

export const reached = (geometry: THREE.BufferGeometry, skeleton: THREE.Skeleton) =>
  shaped(geometry, skeleton, (spot, way) => spot.addScaledVector(way, THREE.MathUtils.clamp((spot.dot(way) + 22) / 16, 0, 1) * LONGER))

export const tucked = (geometry: THREE.BufferGeometry, skeleton: THREE.Skeleton) =>
  shaped(geometry, skeleton, (spot, way) => {
    const along = spot.dot(way)
    return spot.addScaledVector(way, -along).multiplyScalar(1 - TUCK * THREE.MathUtils.clamp((-0.8 - along) / 1.6, 0, 1)).addScaledVector(way, along)
  })

const SWELL = 1
const SPARE = 1024 / 724

export function folded(material: THREE.MeshStandardMaterial, sheets: THREE.Texture[], bends: number[] | THREE.Vector3, zipped = false, moving = false) {
  for (const sheet of sheets) {
    sheet.colorSpace = THREE.NoColorSpace
    sheet.anisotropy = 8
  }
  const before = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, { straightSheet: { value: sheets[0] }, bentSheet: { value: sheets[1] }, bends: { value: bends } })
    shader.vertexShader = shader.vertexShader.replace('void main() {', `attribute vec2 page;\n${moving ? 'attribute vec4 trait;\nuniform vec3 bends;' : 'uniform float bends[2];'}\nvarying vec2 vPage;\nvarying float vBend;\nvoid main() {\nvPage = page;\nvBend = clamp(${moving ? 'dot(trait.yzw, bends)' : 'page.x > 1.5 ? bends[1] : bends[0]'}, 0.0, 1.0);`)
    if (moving) shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normal * (trait.x * 2.0 - 1.0) * vBend * ${SWELL.toFixed(2)};`)
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform sampler2D straightSheet, bentSheet;\nvarying vec2 vPage;\nvarying float vBend;\nvoid main() {')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 sewn = mix(texture2D(straightSheet, vPage).rgb, ${moving ? `texture2D(bentSheet, vec2(vPage.x, 1.0 - (1.0 - vPage.y) * ${SPARE.toFixed(5)})).rgb` : 'texture2D(bentSheet, vPage).rgb'}, vBend);
        float knitted = smoothstep(0.205, 0.195, vPage.y);
        float metal = ${zipped ? 'step(0.2246, vPage.y) * step(vPage.y, 0.2436)' : '0.0'};
        ${zipped ? '' : 'sewn.b = mix(0.66, sewn.b, smoothstep(0.92, 0.78, vPage.y));'}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.31, 0.25), metal) * sewn.b * 1.4;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + 0.06 - sewn.b * 0.12 + knitted * 0.1, 0.4, 1.0);\nroughnessFactor = mix(roughnessFactor, 0.38, metal);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.85, metal);')
      .replace('#include <normal_fragment_maps>', `
        vec3 crumpled = vec3(sewn.r * 2.0 - 1.0, 1.0 - sewn.g * 2.0, 0.0)${zipped ? '' : ' * smoothstep(0.92, 0.74, vPage.y)'};
        crumpled.z = sqrt(max(0.05, 1.0 - dot(crumpled.xy, crumpled.xy)));
        mat3 paged = getTangentFrame(-vViewPosition, normal, vPage);
        vec3 threads = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
        threads.xy *= normalScale * (1.0 - knitted) * (1.0 - metal);
        normal = normalize(paged * crumpled);
        normal = normalize(tbn[0] * threads.x + tbn[1] * threads.y + normal * threads.z);`)
  }
  const named = material.customProgramCacheKey
  material.customProgramCacheKey = () => `${named.call(material)}-folded${zipped ? '-zipped' : ''}${moving ? '-moving' : ''}`
  return material
}
