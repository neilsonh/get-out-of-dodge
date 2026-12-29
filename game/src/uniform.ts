import * as THREE from 'three'
import { merged, pieced, placed } from './garage/riders'
import { without } from './jacket'
import type { Person } from './person'
import { hidden } from './worn'

export interface Uniform {
  dress: (mesh: THREE.SkinnedMesh) => THREE.SkinnedMesh[]
  hung: () => THREE.Object3D
}

export const CUFF = '#232733'
const WORN = ['body', 'equipment']
const HEAD = ['head', 'opacity']

export interface Costume {
  body: (mesh: THREE.SkinnedMesh) => THREE.SkinnedMesh[]
  head: (mesh: THREE.SkinnedMesh) => THREE.SkinnedMesh[]
}

export function costumed(mesh: THREE.SkinnedMesh, parts: string[]) {
  const unseen = new THREE.MeshBasicMaterial({ visible: false })
  const only = (wanted: string[]) => (mesh.material as THREE.Material[]).map((material, i) => (wanted.includes(parts[i]) ? material.clone() : unseen))
  return { body: { geometry: without(mesh.geometry, hidden(mesh)), materials: only(['body']) }, head: { geometry: mesh.geometry, materials: only(HEAD) } }
}

export function tailored(mesh: THREE.SkinnedMesh, parts: string[]) {
  const unseen = new THREE.MeshBasicMaterial({ visible: false })
  const materials = (mesh.material as THREE.Material[]).map((material, i) => (WORN.includes(parts[i]) ? Object.assign(material.clone(), { side: THREE.DoubleSide }) : unseen))
  return { geometry: without(mesh.geometry, hidden(mesh)), materials }
}

export function hung(person: Person, dress: Uniform['dress']) {
  const { body } = person
  const [own] = body.getObjectsByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh[]
  dress(own)
  own.visible = false
  person.update(0, 'idle')
  const { materials, pieces } = pieced(person, true)
  const flat = pieces.flat()
  const model = new THREE.Mesh(merged(pieces, placed(person, flat)), materials)
  model.castShadow = true
  return new THREE.Group().add(model)
}
