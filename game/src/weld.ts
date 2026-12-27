import * as THREE from 'three'

const float = new Float32Array(1)
const bits = new Uint32Array(float.buffer)

const own = (geometry: THREE.BufferGeometry) =>
  Object.entries(geometry.attributes).filter(([, one]) => !(one instanceof THREE.InstancedBufferAttribute)) as [string, THREE.BufferAttribute][]

const fixed = (geometry: THREE.BufferGeometry) =>
  !geometry.index &&
  geometry.attributes.position?.count > 3 &&
  !Object.keys(geometry.morphAttributes).length &&
  Object.values(geometry.attributes).every((one) => one instanceof THREE.BufferAttribute && one.usage === THREE.StaticDrawUsage)

export function weld(geometry: THREE.BufferGeometry) {
  if (!fixed(geometry)) return geometry
  const parts = own(geometry)
  const total = geometry.attributes.position.count
  const room = 2 ** Math.ceil(Math.log2(total * 2))
  const table = new Int32Array(room).fill(-1)
  const kept = new Uint32Array(total)
  const index = new Uint32Array(total)
  let count = 0
  const same = (a: number, b: number) => {
    for (const [, { array, itemSize }] of parts) for (let k = 0; k < itemSize; k++) if (array[a * itemSize + k] !== array[b * itemSize + k]) return false
    return true
  }
  for (let i = 0; i < total; i++) {
    let hash = 7
    for (const [, { array, itemSize }] of parts) {
      for (let k = 0; k < itemSize; k++) {
        float[0] = array[i * itemSize + k] + 0
        hash = Math.imul(hash ^ bits[0], 0x5bd1e995)
        hash ^= hash >>> 15
      }
    }
    let slot = (hash >>> 0) & (room - 1)
    while (table[slot] >= 0 && !same(kept[table[slot]], i)) slot = (slot + 1) & (room - 1)
    if (table[slot] < 0) {
      table[slot] = count
      kept[count++] = i
    }
    index[i] = table[slot]
  }
  if (count > total * 0.9) return geometry
  const welded = new THREE.BufferGeometry()
  welded.name = geometry.name
  welded.userData = geometry.userData
  for (const [name, one] of Object.entries(geometry.attributes) as [string, THREE.BufferAttribute][]) {
    if (one instanceof THREE.InstancedBufferAttribute) {
      welded.setAttribute(name, one)
      continue
    }
    const { array, itemSize, normalized } = one
    const values = new (array.constructor as Float32ArrayConstructor)(count * itemSize)
    for (let i = 0; i < count; i++) for (let k = 0; k < itemSize; k++) values[i * itemSize + k] = array[kept[i] * itemSize + k]
    const slim = new (one.constructor as typeof THREE.BufferAttribute)(values, itemSize, normalized)
    slim.gpuType = one.gpuType
    welded.setAttribute(name, slim)
  }
  welded.setIndex(new THREE.BufferAttribute(count > 65535 ? index : new Uint16Array(index), 1))
  for (const { start, count: long, materialIndex } of geometry.groups) welded.addGroup(start, long, materialIndex)
  welded.setDrawRange(geometry.drawRange.start, geometry.drawRange.count)
  welded.boundingBox = geometry.boundingBox?.clone() ?? null
  welded.boundingSphere = geometry.boundingSphere?.clone() ?? null
  return welded
}

export async function weldAll(root: THREE.Object3D, rest: () => Promise<unknown>) {
  const done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>()
  const found: (THREE.SkinnedMesh | THREE.InstancedMesh)[] = []
  root.traverse((item) => {
    if (item instanceof THREE.SkinnedMesh || item instanceof THREE.InstancedMesh) found.push(item)
  })
  let since = performance.now()
  for (const mesh of found) {
    const { geometry } = mesh
    if (!done.has(geometry)) done.set(geometry, weld(geometry))
    const slim = done.get(geometry)!
    if (slim === geometry) continue
    mesh.geometry = slim
    geometry.dispose()
    if (performance.now() - since < 30) continue
    await rest()
    since = performance.now()
  }
}
