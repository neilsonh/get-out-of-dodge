import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const MOST = 14000

export function* fused(parts: THREE.Mesh[], fuse: (some: THREE.Mesh[]) => THREE.Group, most = MOST): Generator<void, THREE.Group> {
  const pieces = new Map<THREE.Material, THREE.Mesh[]>()
  let [batch, size]: [THREE.Mesh[], number] = [[], 0]
  const close = () => {
    for (const mesh of fuse(batch).children as THREE.Mesh[]) {
      const material = mesh.material as THREE.Material
      pieces.set(material, [...(pieces.get(material) ?? []), mesh])
    }
    ;[batch, size] = [[], 0]
  }
  for (const part of parts) {
    const count = part.geometry.index?.count ?? part.geometry.getAttribute('position').count
    if (batch.length && size + count > most) {
      close()
      yield
    }
    batch.push(part)
    size += count
  }
  if (batch.length) close()
  const whole = new THREE.Group()
  for (const [first, ...rest] of pieces.values()) {
    if (rest.length) first.geometry = mergeGeometries([first, ...rest].map(({ geometry }) => geometry))
    whole.add(first)
  }
  return whole
}
