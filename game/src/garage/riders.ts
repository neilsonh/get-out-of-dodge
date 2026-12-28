import * as THREE from 'three'
import type { Person } from '../person'
import { weld } from '../weld'

export interface Rider {
  geometry: THREE.BufferGeometry
  materials: THREE.Material[]
}

const HIPS = new THREE.Vector3(0, -0.44, -0.42)
const HELM = new THREE.Vector3()
const RIM = 0.185
const [LOW, CROWN] = [0.37, 0.2]
const HIDDEN = /Calf|Foot|Toe/

const simple = new Map<string, THREE.MeshStandardMaterial>()

function plainly(material: THREE.Material) {
  const { map, normalMap, color, roughness, vertexColors, alphaTest, side } = material as THREE.MeshStandardMaterial
  const key = `${map?.uuid} ${color?.getHexString()} ${vertexColors}`
  if (!simple.has(key)) simple.set(key, new THREE.MeshStandardMaterial({ map, normalMap: normalMap ?? null, color, roughness: roughness ?? 0.8, vertexColors, alphaTest, side }))
  return simple.get(key)!
}

function frozen(mesh: THREE.Mesh) {
  const { geometry } = mesh
  const [places, ways, spots, tones] = ['position', 'normal', 'uv', 'color'].map((name) => geometry.getAttribute(name))
  const skinned = mesh instanceof THREE.SkinnedMesh ? mesh : null
  if (skinned) skinned.skeleton.update()
  const [bones, weights] = ['skinIndex', 'skinWeight'].map((name) => geometry.getAttribute(name))
  const low = skinned?.skeleton.bones.map(({ name }) => HIDDEN.test(name))
  const [at, tip] = [new THREE.Vector3(), new THREE.Vector3()]
  const straight = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)
  const known = new Map<number, { point: number[]; way: number[]; hidden: boolean }>()
  const corner = (i: number) => {
    const held = known.get(i)
    if (held) return held
    at.fromBufferAttribute(places, i)
    tip.fromBufferAttribute(ways, i)
    if (skinned) {
      tip.add(at)
      skinned.applyBoneTransform(i, at)
      skinned.applyBoneTransform(i, tip)
      tip.applyMatrix4(mesh.matrixWorld)
      at.applyMatrix4(mesh.matrixWorld)
      tip.sub(at).normalize()
    } else {
      at.applyMatrix4(mesh.matrixWorld)
      tip.applyMatrix3(straight).normalize()
    }
    const hidden = Boolean(low && [0, 1, 2, 3].reduce((sum, k) => sum + (low[bones.getComponent(i, k)] ? weights.getComponent(i, k) : 0), 0) > 0.6)
    const made = { point: at.toArray(), way: tip.toArray(), hidden }
    known.set(i, made)
    return made
  }
  const looks = [mesh.material].flat()
  const count = geometry.index?.count ?? places.count
  const groups = Array.isArray(mesh.material) ? geometry.groups : [{ start: 0, count, materialIndex: 0 }]
  return groups.flatMap(({ start, count: many, materialIndex }) => {
    const material = looks[materialIndex ?? 0]
    if (!material?.visible) return []
    const [points, normals, uvs, colors]: number[][] = [[], [], [], []]
    for (let i = start; i + 2 < Math.min(count, start + many); i += 3) {
      const names = [0, 1, 2].map((k) => geometry.index?.getX(i + k) ?? i + k)
      const corners = names.map(corner)
      if (corners.every(({ hidden }) => hidden)) continue
      corners.forEach(({ point, way }, k) => {
        points.push(...point)
        normals.push(...way)
        uvs.push(spots?.getX(names[k]) ?? 0, spots?.getY(names[k]) ?? 0)
        colors.push(...(material.vertexColors && tones ? [tones.getX(names[k]), tones.getY(names[k]), tones.getZ(names[k])] : [1, 1, 1]))
      })
    }
    return points.length ? [{ material: plainly(material), points, normals, uvs, colors }] : []
  })
}

export function riding(person: Person, room = LOW): Rider {
  const { body } = person
  const { parent, visible } = body
  const [place, turn] = [body.position.clone(), body.rotation.clone()]
  parent?.remove(body)
  body.visible = true
  body.position.set(0, 0, 0)
  body.rotation.set(0, 0, 0)
  person.sit(HIPS, HELM, RIM)
  const over = person.bone('Head').getWorldPosition(new THREE.Vector3()).y + CROWN * (body.scale.y / 0.01) - room
  if (over > 0) person.sit(HIPS.clone().setY(HIPS.y - over), HELM, RIM)
  body.updateMatrixWorld(true)
  const found: ReturnType<typeof frozen> = []
  body.traverseVisible((node) => {
    if (node instanceof THREE.Mesh) found.push(...frozen(node))
  })
  const materials = [...new Set(found.map(({ material }) => material))]
  const pieces = materials.map((material) => found.filter((piece) => piece.material === material))
  const geometry = new THREE.BufferGeometry()
  const all = (name: 'points' | 'normals' | 'uvs' | 'colors', size: number) => new THREE.Float32BufferAttribute(pieces.flat().flatMap((piece) => piece[name]), size)
  geometry.setAttribute('position', all('points', 3))
  geometry.setAttribute('normal', all('normals', 3))
  geometry.setAttribute('uv', all('uvs', 2))
  geometry.setAttribute('color', all('colors', 3))
  let start = 0
  pieces.forEach((own, i) => {
    const count = own.reduce((sum, { points }) => sum + points.length / 3, 0)
    geometry.addGroup(start, count, i)
    start += count
  })
  person.update(0, 'idle')
  body.position.copy(place)
  body.rotation.copy(turn)
  body.visible = visible
  parent?.add(body)
  return { geometry: weld(geometry), materials }
}
