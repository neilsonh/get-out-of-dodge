import * as THREE from 'three'

export interface Part {
  near?: THREE.BufferGeometry
  far?: THREE.BufferGeometry
  distant?: THREE.BufferGeometry
  material: THREE.Material
  depth?: THREE.Material
  matrices: Float32Array
  colors?: Float32Array
  matte?: boolean
}

const STEP = 4
const CAST = 150

export function rings(places: ArrayLike<number>, x: number, z: number, close: number, cast: number) {
  const near: number[] = []
  const middle: number[] = []
  for (let i = 0; i < places.length / 2; i++) {
    const away = Math.hypot(places[i * 2] - x, places[i * 2 + 1] - z)
    if (away < close) near.push(i)
    else if (away < cast) middle.push(i)
  }
  return { near, middle }
}

export function sectors(places: ArrayLike<number>, size: number) {
  const found = new Map<string, number[]>()
  for (let i = 0; i < places.length / 2; i++) {
    const key = `${Math.floor(places[i * 2] / size)},${Math.floor(places[i * 2 + 1] / size)}`
    if (!found.has(key)) found.set(key, [])
    found.get(key)!.push(i)
  }
  return [...found.values()]
}

class Rank {
  readonly mesh: THREE.InstancedMesh
  private part: Part

  constructor(scene: THREE.Object3D, geometry: THREE.BufferGeometry, part: Part, room: number, cast: boolean, receive: boolean) {
    this.part = part
    this.mesh = new THREE.InstancedMesh(geometry, part.material, room)
    if (part.colors) this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3)
    if (part.depth) this.mesh.customDepthMaterial = part.depth
    this.mesh.castShadow = cast
    this.mesh.receiveShadow = receive
    scene.add(this.mesh)
  }

  private grow(room: number) {
    const { mesh } = this
    if (mesh.instanceMatrix.count >= room) return
    const larger = Math.ceil(room * 1.5)
    mesh.dispose()
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(larger * 16), 16)
    if (mesh.instanceColor) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(larger * 3), 3)
  }

  fill(chosen: number[]) {
    this.grow(chosen.length)
    const { mesh, part } = this
    const { instanceMatrix, instanceColor } = mesh
    chosen.forEach((from, to) => {
      for (let k = 0; k < 16; k++) instanceMatrix.array[to * 16 + k] = part.matrices[from * 16 + k]
      if (instanceColor && part.colors) for (let k = 0; k < 3; k++) instanceColor.array[to * 3 + k] = part.colors[from * 3 + k]
    })
    mesh.count = chosen.length
    mesh.visible = chosen.length > 0
    instanceMatrix.needsUpdate = true
    if (instanceColor) instanceColor.needsUpdate = true
  }
}

export class Herd {
  private near: Rank[]
  private middle: Rank[]
  private far: { all: number[]; ranks: Rank[]; box: [number, number, number, number]; full: boolean }[]
  private at: [number, number] | null = null
  private places: Float32Array
  private close: number
  private cast: number

  constructor(scene: THREE.Object3D, places: Float32Array, parts: Part[], close: number, size: number, cast = CAST) {
    this.places = places
    this.cast = cast
    this.close = close
    const distant = parts.filter((part) => part.far)
    this.near = parts.filter((part) => part.near).map((part) => new Rank(scene, part.near!, part, 16, true, true))
    this.middle = distant.map((part) => new Rank(scene, part.far!, part, 16, true, !part.matte))
    for (const { mesh } of [...this.near, ...this.middle]) mesh.frustumCulled = false
    this.far = sectors(places, size).map((all) => {
      const ranks = distant.map((part) => new Rank(scene, part.distant ?? part.far!, part, all.length, false, false))
      for (const rank of ranks) {
        rank.fill(all)
        rank.mesh.computeBoundingSphere()
      }
      const xs = all.map((i) => places[i * 2])
      const zs = all.map((i) => places[i * 2 + 1])
      return { all, ranks, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], full: true }
    })
  }

  hide(i: number) {
    this.places[i * 2] = Infinity
    for (const sector of this.far) {
      if (!sector.all.includes(i)) continue
      sector.all = sector.all.filter((other) => other !== i)
      sector.full = false
    }
    const last = this.at
    this.at = null
    if (last) this.update(...last)
  }

  update(x: number, z: number) {
    if (this.at && Math.hypot(this.at[0] - x, this.at[1] - z) < STEP) return
    this.at = [x, z]
    const { near, middle } = rings(this.places, x, z, this.close, this.cast)
    for (const rank of this.near) rank.fill(near)
    for (const rank of this.middle) rank.fill(middle)
    const taken = new Set([...near, ...middle])
    for (const sector of this.far) {
      const [x0, z0, x1, z1] = sector.box
      const touched = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < this.cast
      if (!touched && sector.full) continue
      const left = sector.all.filter((i) => !taken.has(i))
      for (const rank of sector.ranks) rank.fill(left)
      sector.full = left.length === sector.all.length
    }
  }
}
