import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box } from './backs'
import { airy, PILLAR, pillarBox, pillars } from './roofs'
import type { Ground, TownData } from './town'

const DEEP = 0.55

export function addCanopies(scene: THREE.Scene, data: TownData, ground: Ground) {
  const parts: THREE.BufferGeometry[] = []
  const posts: ReturnType<typeof pillarBox>[] = []
  const solid = data.buildings.filter((building) => !airy(building))
  for (const building of data.buildings.filter(airy)) {
    const [x0, z0] = building.points[0]
    const near = solid.filter(({ points }) => Math.abs(points[0][0] - x0) < 120 && Math.abs(points[0][1] - z0) < 120)
    const top = building.floor + building.height
    const shape = new THREE.Shape(building.points.map(([x, z]) => new THREE.Vector2(x, -z)))
    const slab = new THREE.ExtrudeGeometry(shape, { depth: DEEP, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, top - DEEP, 0)
    const { r, g, b } = new THREE.Color('#d6d4cc')
    slab.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: slab.getAttribute('position').count }, () => [r, g, b]).flat(), 3))
    parts.push(slab)
    for (const at of pillars(building, near)) {
      const base = ground.at(...at)
      const tall = top - DEEP - base
      if (tall < 1.5) continue
      parts.push(box(PILLAR * 2, tall + 0.2, PILLAR * 2, at[0], base + tall / 2 - 0.1, at[1], '#a9a9a4'))
      posts.push(pillarBox(at))
    }
  }
  if (parts.length) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }))
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
  }
  return posts
}
