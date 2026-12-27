import * as THREE from 'three'
import type { Ground } from './town'

const LONG = 3
const GAP = 0.12
const PROFILE = [[-0.3, 0], [0.3, 0], [0.3, 0.1], [0.13, 0.36], [0.08, 0.95], [-0.08, 0.95], [-0.13, 0.36], [-0.3, 0.1]]

export function addRim(scene: THREE.Scene, ground: Ground, size: number, solid: (x: number, z: number) => boolean) {
  const shape = new THREE.Shape(PROFILE.map(([x, y]) => new THREE.Vector2(x, y)))
  const block = new THREE.ExtrudeGeometry(shape, { depth: LONG - GAP, bevelEnabled: false }).translate(0, 0, (GAP - LONG) / 2)
  const edge = size / 2 - 4.2
  const places: THREE.Matrix4[] = []
  const body = new THREE.Object3D()
  body.rotation.order = 'YXZ'
  for (let along = -edge + LONG / 2; along < edge; along += LONG) {
    for (const [x, z, turn] of [[edge, along, 0], [-edge, along, 0], [along, edge, Math.PI / 2], [along, -edge, Math.PI / 2]]) {
      if (solid(x, z)) continue
      const [dx, dz] = [(Math.sin(turn) * LONG) / 2, (Math.cos(turn) * LONG) / 2]
      const [ahead, behind] = [ground.at(x + dx, z + dz), ground.at(x - dx, z - dz)]
      body.position.set(x, (ahead + behind) / 2 - 0.02, z)
      body.rotation.set(-Math.atan2(ahead - behind, LONG), turn, 0)
      body.updateMatrix()
      places.push(body.matrix.clone())
    }
  }
  const mesh = new THREE.InstancedMesh(block, new THREE.MeshStandardMaterial({ color: '#a8a49b', roughness: 0.95 }), places.length)
  places.forEach((place, i) => mesh.setMatrixAt(i, place))
  mesh.receiveShadow = true
  scene.add(mesh)
}
