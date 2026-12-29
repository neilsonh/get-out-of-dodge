import * as THREE from 'three'
import type { Person } from '../person'

export interface Rider {
  geometry: THREE.BufferGeometry
  materials: THREE.Material[]
}

const TURNS = [-1.2, -0.6, 0.6, 1.2]

const HIPS = new THREE.Vector3(0, -0.44, -0.42)
const HELM = new THREE.Vector3()
const RIM = 0.185
const [LOW, SUNK] = [0.37, 0.16]
const HIDDEN = /Calf|Foot|Toe/
const GRIP = /R_?Hand$/

const simple = new Map<string, THREE.MeshStandardMaterial>()

function plainly(material: THREE.Material) {
  const { map, normalMap, color, roughness, vertexColors, alphaTest, side } = material as THREE.MeshStandardMaterial
  const key = `${map?.uuid} ${color?.getHexString()} ${vertexColors}`
  if (!simple.has(key)) simple.set(key, new THREE.MeshStandardMaterial({ map, normalMap: normalMap ?? null, color, roughness: roughness ?? 0.8, vertexColors, alphaTest, side }))
  return simple.get(key)!
}

interface Piece {
  mesh: THREE.Mesh
  material: THREE.Material
  kept: number[]
  corners: number[]
  colored: boolean
  spots: Float32Array
  normals: Float32Array
  bones?: Float32Array
  weights?: Float32Array
}

function cut(mesh: THREE.Mesh, whole: boolean): Piece[] {
  const { geometry } = mesh
  const total = geometry.getAttribute('position').count
  const [bones, weights] = ['skinIndex', 'skinWeight'].map((name) => geometry.getAttribute(name))
  const low = mesh instanceof THREE.SkinnedMesh ? mesh.skeleton.bones.map(({ name }) => !whole && HIDDEN.test(name)) : null
  const hidden = (i: number) => Boolean(low && [0, 1, 2, 3].reduce((sum, k) => sum + (low[bones.getComponent(i, k)] ? weights.getComponent(i, k) : 0), 0) > 0.6)
  const looks = [mesh.material].flat()
  const count = geometry.index?.count ?? total
  const groups = Array.isArray(mesh.material) ? geometry.groups : [{ start: 0, count, materialIndex: 0 }]
  return groups.flatMap(({ start, count: many, materialIndex }) => {
    const material = looks[materialIndex ?? 0]
    if (!material?.visible) return []
    const slots = new Int32Array(total).fill(-1)
    const [kept, corners]: number[][] = [[], []]
    for (let i = start; i + 2 < Math.min(count, start + many); i += 3) {
      const names = [0, 1, 2].map((k) => geometry.index?.getX(i + k) ?? i + k)
      if (names.every(hidden)) continue
      for (const name of names) {
        if (slots[name] < 0) slots[name] = kept.push(name) - 1
        corners.push(slots[name])
      }
    }
    if (!kept.length) return []
    const [spots, normals] = ['position', 'normal'].map((name) => listed(geometry.getAttribute(name), kept, 3))
    const skin = low ? { bones: listed(bones, kept, 4), weights: listed(weights, kept, 4) } : {}
    return [{ mesh, material: plainly(material), kept, corners, colored: material.vertexColors, spots, normals, ...skin }]
  })
}

const held = (node: THREE.Object3D): boolean => Boolean(node.parent && (GRIP.test(node.parent.name) || held(node.parent)))

export function pieced(person: Pick<Person, 'body'>, whole = false) {
  const found: Piece[] = []
  person.body.traverseVisible((node) => {
    if (node instanceof THREE.Mesh && !held(node)) found.push(...cut(node, whole))
  })
  const materials = [...new Set(found.map(({ material }) => material))]
  return { materials, pieces: materials.map((material) => found.filter((piece) => piece.material === material)) }
}

const listed = (attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, kept: number[], size: number) => {
  const all = new Float32Array(kept.length * size)
  for (let i = 0; i < kept.length; i++) for (let k = 0; k < size; k++) all[i * size + k] = attribute.getComponent(kept[i], k)
  return all
}

const still = new Float32Array([1, 0, 0, 0])

function joints(mesh: THREE.Mesh) {
  if (!(mesh instanceof THREE.SkinnedMesh)) return new Float32Array(mesh.matrixWorld.elements)
  const { skeleton, bindMatrix, bindMatrixInverse, matrixWorld } = mesh
  skeleton.update()
  const all = new Float32Array(skeleton.bones.length * 16)
  const whole = new THREE.Matrix4()
  skeleton.bones.forEach((bone, i) => whole.multiplyMatrices(matrixWorld, bindMatrixInverse).multiply(bone.matrixWorld).multiply(skeleton.boneInverses[i]).multiply(bindMatrix).toArray(all, i * 16))
  return all
}

export function placed(person: Pick<Person, 'body'>, pieces: Piece[]) {
  person.body.updateMatrixWorld(true)
  const total = pieces.reduce((sum, { kept }) => sum + kept.length, 0)
  const [points, ways] = [new Float32Array(total * 3), new Float32Array(total * 3)]
  const mix = new Float64Array(12)
  let slot = 0
  for (const { mesh, spots, normals, bones, weights } of pieces) {
    const all = joints(mesh)
    for (let i = 0; i < spots.length; i += 3, slot += 3) {
      const at = bones ? (i / 3) * 4 : 0
      mix.fill(0)
      for (let k = 0; k < 4; k++) {
        const share = (weights ?? still)[at + k]
        if (!share) continue
        const from = bones ? bones[at + k] * 16 : 0
        for (let column = 0; column < 4; column++) for (let row = 0; row < 3; row++) mix[column * 3 + row] += all[from + column * 4 + row] * share
      }
      const [x, y, z, nx, ny, nz] = [spots[i], spots[i + 1], spots[i + 2], normals[i], normals[i + 1], normals[i + 2]]
      let long = 0
      for (let row = 0; row < 3; row++) {
        points[slot + row] = mix[row] * x + mix[3 + row] * y + mix[6 + row] * z + mix[9 + row]
        ways[slot + row] = mix[row] * nx + mix[3 + row] * ny + mix[6 + row] * nz
        long += ways[slot + row] ** 2
      }
      long = Math.sqrt(long) || 1
      for (let row = 0; row < 3; row++) ways[slot + row] /= long
    }
  }
  return { points, ways }
}

export function merged(pieces: Piece[][], { points, ways }: { points: Float32Array; ways: Float32Array }) {
  const flat = pieces.flat()
  const geometry = new THREE.BufferGeometry()
  const read = (name: string, size: number, spare: number) => flat.flatMap(({ mesh, kept, colored }) => {
    const from = name !== 'color' || colored ? mesh.geometry.getAttribute(name) : undefined
    return kept.flatMap((i) => Array.from({ length: size }, (_, k) => from?.getComponent(i, k) ?? spare))
  })
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3))
  geometry.setAttribute('normal', new THREE.BufferAttribute(ways, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(read('uv', 2, 0), 2))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(read('color', 3, 1), 3))
  const index: number[] = []
  let base = 0
  pieces.forEach((own, i) => {
    const start = index.length
    for (const { kept, corners } of own) {
      for (const corner of corners) index.push(base + corner)
      base += kept.length
    }
    geometry.addGroup(start, index.length - start, i)
  })
  geometry.setIndex(index)
  return geometry
}

export function riding(person: Person, room = LOW, steers = false): Rider {
  const { body } = person
  const { parent, visible } = body
  const [place, turn] = [body.position.clone(), body.rotation.clone()]
  const pose = (hips: THREE.Vector3, steer = 0) => {
    body.position.set(0, 0, 0)
    person.sit(hips, HELM, RIM, steer)
  }
  parent?.remove(body)
  body.visible = true
  body.rotation.set(0, 0, 0)
  pose(HIPS)
  const { materials, pieces } = pieced(person)
  const flat = pieces.flat()
  const first = placed(person, flat)
  const over = Math.min(SUNK, first.points.reduce((top, value, i) => (i % 3 === 1 && value > top ? value : top), -Infinity) - room)
  const hips = over > 0 ? HIPS.clone().setY(HIPS.y - over) : HIPS
  if (over > 0) pose(hips)
  const { points, ways } = over > 0 ? placed(person, flat) : first
  const turned = (steers ? TURNS : []).map((steer) => {
    pose(hips, steer)
    return placed(person, flat)
  })
  person.update(0, 'idle')
  body.position.copy(place)
  body.rotation.copy(turn)
  body.visible = visible
  parent?.add(body)
  const geometry = merged(pieces, { points, ways })
  if (steers) {
    geometry.morphAttributes.position = turned.map((one) => new THREE.BufferAttribute(one.points, 3))
    geometry.morphAttributes.normal = turned.map((one) => new THREE.BufferAttribute(one.ways, 3))
  }
  return { geometry, materials }
}

export function leaning(steer: number) {
  const stops = [TURNS[0], TURNS[1], 0, TURNS[2], TURNS[3]]
  const at = Math.min(stops[4], Math.max(stops[0], steer))
  const next = Math.max(1, stops.findIndex((stop) => stop >= at))
  const share = (at - stops[next - 1]) / (stops[next] - stops[next - 1])
  return stops.map((_, i) => (i === next ? share : i === next - 1 ? 1 - share : 0)).filter((_, i) => i !== 2)
}
