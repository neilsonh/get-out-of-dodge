import * as THREE from 'three'
import type { Pair } from './worn'

export function ballcap({ geometry, material: { map, normalMap } }: Pair, color: string) {
  for (const sheet of [map!, normalMap!]) {
    sheet.colorSpace = THREE.NoColorSpace
    sheet.anisotropy = 8
  }
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, map, normalMap, normalScale: new THREE.Vector2(1, -1), vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }))
}

export function glazed(geometry: THREE.BufferGeometry) {
  const index = geometry.index!
  const paint = geometry.getAttribute('color')
  let from = 0
  while (from < index.count && paint.getW(index.getX(from)) > 0.99) from++
  geometry.clearGroups()
  geometry.addGroup(0, from, 0)
  geometry.addGroup(from, index.count - from, 1)
  return geometry
}

export function shades({ geometry }: Pair) {
  return new THREE.Mesh(glazed(geometry), [
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, metalness: 0, transparent: true }),
  ])
}
