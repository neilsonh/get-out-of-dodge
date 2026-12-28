import * as THREE from 'three'

export interface Part {
  prime?: THREE.BufferGeometry
  near?: THREE.BufferGeometry
  far?: THREE.BufferGeometry
  distant?: THREE.BufferGeometry
  dot?: THREE.BufferGeometry
  material: THREE.Material
  depth?: THREE.Material
  matrices: Float32Array
  colors?: Float32Array
  marks?: Float32Array
  matte?: boolean
  flat?: boolean
}

const STEP = 4
const STRIDE = 16
const CAST = 150

export function marked(from: THREE.BufferGeometry, room: number, name = 'mark') {
  const geometry = new THREE.BufferGeometry()
  for (const [key, attribute] of Object.entries(from.attributes)) geometry.setAttribute(key, attribute)
  geometry.setIndex(from.index)
  geometry.boundingBox = from.boundingBox
  geometry.boundingSphere = from.boundingSphere
  const own = new THREE.InstancedBufferAttribute(new Float32Array(room * 2), 2)
  geometry.setAttribute(name, own)
  return geometry
}

export function shaded(geometry: THREE.BufferGeometry, room: number) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), room)
  mesh.castShadow = true
  mesh.frustumCulled = false
  mesh.count = 0
  let held = 0
  mesh.onBeforeShadow = () => {
    mesh.count = held
  }
  mesh.onAfterShadow = () => {
    mesh.count = 0
  }
  return {
    mesh,
    hold(count: number) {
      held = count
      mesh.visible = count > 0
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

export function within(places: ArrayLike<number>, x: number, z: number, reach: number) {
  const found: number[] = []
  for (let i = 0; i < places.length / 2; i++) if (Math.hypot(places[i * 2] - x, places[i * 2 + 1] - z) < reach) found.push(i)
  return found
}

export function rings(places: ArrayLike<number>, among: number[], x: number, z: number, close: number, cast: number) {
  const near: number[] = []
  const middle: number[] = []
  const outer: number[] = []
  for (const i of among) {
    const away = Math.hypot(places[i * 2] - x, places[i * 2 + 1] - z)
    ;(away < close ? near : away < cast ? middle : outer).push(i)
  }
  return { near, middle, outer }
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
    this.mesh = new THREE.InstancedMesh(part.marks ? marked(geometry, room) : geometry, part.material, room)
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
    if (!this.part.marks) return
    const old = mesh.geometry
    mesh.geometry = marked(old, larger)
    old.dispose()
  }

  fill(chosen: number[]) {
    this.grow(chosen.length)
    const { mesh, part } = this
    const { instanceMatrix, instanceColor } = mesh
    chosen.forEach((from, to) => {
      for (let k = 0; k < 16; k++) instanceMatrix.array[to * 16 + k] = part.matrices[from * 16 + k]
      if (instanceColor && part.colors) for (let k = 0; k < 3; k++) instanceColor.array[to * 3 + k] = part.colors[from * 3 + k]
    })
    if (part.marks) {
      const marks = mesh.geometry.getAttribute('mark') as THREE.InstancedBufferAttribute
      chosen.forEach((from, to) => marks.setXY(to, part.marks![from * 2], part.marks![from * 2 + 1]))
      marks.needsUpdate = true
    }
    mesh.count = chosen.length
    mesh.visible = chosen.length > 0
    instanceMatrix.needsUpdate = true
    if (instanceColor) instanceColor.needsUpdate = true
  }
}

class Shade {
  private held: ReturnType<typeof shaded>

  private scene: THREE.Object3D
  private geometry: THREE.BufferGeometry
  private matrices: Float32Array

  constructor(scene: THREE.Object3D, geometry: THREE.BufferGeometry, matrices: Float32Array) {
    this.scene = scene
    this.geometry = geometry
    this.matrices = matrices
    this.held = shaded(geometry, 32)
    scene.add(this.held.mesh)
  }

  fill(chosen: number[]) {
    if (this.held.mesh.instanceMatrix.count < chosen.length) {
      this.scene.remove(this.held.mesh)
      const depth = this.held.mesh.customDepthMaterial
      this.held.mesh.dispose()
      this.held = shaded(this.geometry, Math.ceil(chosen.length * 1.5))
      this.held.mesh.customDepthMaterial = depth
      this.scene.add(this.held.mesh)
    }
    const { array } = this.held.mesh.instanceMatrix
    chosen.forEach((from, to) => {
      for (let k = 0; k < 16; k++) array[to * 16 + k] = this.matrices[from * 16 + k]
    })
    this.held.hold(chosen.length)
  }
}

export class Herd {
  private shade: Shade | null
  private prime: Rank[]
  private near: Rank[]
  private middle: Rank[]
  private outer: Rank[]
  private far: { all: number[]; ranks: Rank[]; box: [number, number, number, number]; full: boolean }[]
  private at: [number, number] | null = null
  private from: [number, number] | null = null
  private inside: number[] = []
  private places: Float32Array
  private close: number
  private cast: number
  private clear: number
  private first: number
  private step: number
  private blend: number

  constructor(scene: THREE.Object3D, places: Float32Array, parts: Part[], close: number, size: number, cast = CAST, clear = cast, first = 0, shape: THREE.BufferGeometry | null = null, step = STEP, blend = 0) {
    this.step = step
    this.blend = blend
    this.shade = shape && new Shade(scene, shape, parts[0].matrices)
    this.places = places
    this.cast = cast
    this.clear = clear
    this.first = first
    this.close = close
    const distant = parts.filter((part) => part.far)
    this.prime = first ? parts.filter((part) => part.prime).map((part) => new Rank(scene, part.prime!, part, 16, !part.flat && !shape, true)) : []
    this.near = parts.filter((part) => part.near).map((part) => new Rank(scene, part.near!, part, 16, !part.flat && !shape, true))
    this.middle = distant.map((part) => new Rank(scene, part.far!, part, 16, !part.flat && !shape, !part.matte))
    this.outer = distant.filter((part) => part.distant).map((part) => new Rank(scene, part.distant!, part, 16, false, false))
    for (const { mesh } of [...this.prime, ...this.near, ...this.middle, ...this.outer]) mesh.frustumCulled = false
    const last = distant.filter(({ flat }) => !flat).map((part) => ({ part, shape: part.distant ? part.dot : part.far })).filter(({ shape }) => shape)
    this.far = sectors(places, size).map((all) => {
      const ranks = last.map(({ part, shape }) => new Rank(scene, shape!, part, all.length, false, false))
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
    this.at = this.from = null
    if (last) this.update(...last)
  }

  refresh() {
    const last = this.at
    this.at = null
    if (last) this.update(...last)
  }

  update(x: number, z: number) {
    if (this.at && Math.hypot(this.at[0] - x, this.at[1] - z) < this.step) return
    this.at = [x, z]
    if (!this.from || Math.hypot(this.from[0] - x, this.from[1] - z) >= (this.clear > this.cast ? STRIDE : this.step)) this.gather(x, z)
    const { near, middle, outer } = rings(this.places, this.inside, x, z, this.close, this.cast)
    const { near: closest, middle: close } = this.first ? rings(this.places, near, x, z, this.first, Infinity) : { near: [], middle: near }
    for (const rank of this.prime) rank.fill(closest)
    for (const rank of this.near) rank.fill(close)
    const both = this.blend ? near.filter((i) => Math.hypot(this.places[i * 2] - x, this.places[i * 2 + 1] - z) > this.close - this.blend) : []
    for (const rank of this.middle) rank.fill([...middle, ...both])
    for (const rank of this.outer) rank.fill(outer)
    this.shade?.fill([...near, ...middle])
  }

  private gather(x: number, z: number) {
    this.from = [x, z]
    this.inside = within(this.places, x, z, this.clear)
    const taken = new Set(this.inside)
    for (const sector of this.far) {
      const [x0, z0, x1, z1] = sector.box
      const touched = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < this.clear
      if (!touched && sector.full) continue
      const left = sector.all.filter((i) => !taken.has(i))
      for (const rank of sector.ranks) rank.fill(left)
      sector.full = left.length === sector.all.length
    }
  }
}
