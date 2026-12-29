import * as THREE from 'three'
import * as smith from './arsenal/smith'
import { GUNS } from './goods'
import { modelGun } from './guns'
import { isOdd } from './oddments'

export function coats() {
  smith.dress()
  const shape = new THREE.PlaneGeometry(0.01, 0.01)
  shape.setAttribute('color', new THREE.BufferAttribute(new Float32Array(12).fill(1), 3))
  const plain = Object.values(smith).filter((made) => made instanceof THREE.Material).map((material) => {
    const mesh = new THREE.Mesh(shape, material)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  })
  return new THREE.Group().add(...plain, ...GUNS.filter(isOdd).map((gun) => modelGun(gun).body.clone()))
}
