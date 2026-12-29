import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { bounded } from './bounded'
import { print } from './darkroom'
import { articulate } from './joints'
import { CHARACTERS } from './characters'
import { costumed, hung, tailored, type Costume, type Uniform } from './uniform'
import { FOLDER, handsfree, paces, Person, quietly, still } from './person'

type Layer = 'body' | 'head' | 'helmet' | 'equipment' | 'pistol' | 'opacity'

const GEAR: Layer[] = ['equipment', 'pistol']
const LOCALS: [code: string, tall: number, bald?: boolean][] = [
  ['f001', 1],
  ['m007', 1.05, true],
  ['f008', 0.95],
  ['m012', 0.98, true],
  ['f006', 1.02],
  ['m006', 1.03],
  ['f005', 0.97],
  ['m004', 1, true],
  ['f003', 0.94],
  ['m110', 1.02, true],
  ['f009', 1.03],
  ['m112', 1.06, true],
  ['f012', 0.96],
  ['m009', 0.97],
  ['f016', 0.99],
  ['m010', 1.01, true],
]
const UNIFORMS: [code: string, extra: Layer[]][] = [
  ['m157', [...GEAR, 'helmet', 'opacity']],
  ['m158', [...GEAR, 'helmet', 'opacity']],
  ['m172', GEAR],
  ['m173', GEAR],
  ['m175', []],
  ['m176', []],
]

interface Look {
  uniform: string
  head?: string
  hands?: [number, number, number]
  capped?: boolean
  tall: number
}

const PATROL: Look[] = [
  { uniform: 'm172', tall: 1 },
  { uniform: 'm176', tall: 1.02 },
  { uniform: 'm173', head: 'm010', capped: true, tall: 1.03 },
  { uniform: 'm172', head: 'm007', hands: [0.36, 0.27, 0.23], capped: true, tall: 1.04 },
  { uniform: 'm175', tall: 0.98 },
  { uniform: 'm173', head: 'm009', capped: true, tall: 0.98 },
  { uniform: 'm176', head: 'm006', hands: [0.6, 0.48, 0.4], tall: 1.01 },
  { uniform: 'm172', head: 'm004', capped: true, tall: 0.97 },
  { uniform: 'm175', head: 'm012', tall: 1.05 },
]

interface Actor {
  body: THREE.Group
  mesh: THREE.SkinnedMesh
  parts: string[]
}

export interface Police {
  patrol: Person[]
  riot: Person[]
  swat: Person[]
}

const root = (clip: THREE.AnimationClip) => clip.tracks.find(({ name }) => /^Bip0?1\.position$/.test(name))!

function fitted(clips: THREE.AnimationClip[], body: THREE.Object3D, tall: number) {
  const hips = body.getObjectByName('Bip01')!.position.toArray()
  const up = hips.reduce((best, far, axis) => (Math.abs(far) > Math.abs(hips[best]) ? axis : best), 0)
  const { values } = root(clips[0])
  const heights = Array.from({ length: values.length / 3 }, (_, i) => values[i * 3 + up])
  const size = hips[up] / (heights.reduce((sum, high) => sum + high, 0) / heights.length)
  return clips.map((clip) => {
    const own = clip.clone()
    own.tracks = own.tracks.filter((track) => track.name.endsWith('.quaternion') || track === root(own))
    root(own).values.forEach((far, i, all) => (all[i] = far * size))
    const pace = paces.get(clip)
    if (pace) paces.set(own, pace * size * tall)
    return own
  })
}

async function moving(names: string[]) {
  const loader = quietly()
  return Promise.all(names.map(async (name) => still((await loader.loadAsync(`${FOLDER}/${name}.fbx`)).animations[0])))
}

const part = ({ name }: THREE.Material) => (/equ/.test(name) ? 'equipment' : (/_(body|head|helmet|pistol|opacity)/.exec(name)?.[1] ?? 'spare'))

async function actor(code: string, layers: Layer[]): Promise<Actor> {
  const paint = (layer: string) => print(`${FOLDER}/cast/${code}_${layer}.webp`, { color: layer.endsWith('color'), sharp: 4, tiled: true })
  const [body, looks] = await Promise.all([
    quietly().loadAsync(`${FOLDER}/cast/${code}.fbx`),
    Promise.all(
      layers.map(async (layer) => {
        const hair = layer === 'opacity'
        const [map, normalMap] = await Promise.all([paint(`${layer}_color`), hair ? null : paint(`${layer}_normal`)])
        const roughness = layer === 'head' ? 0.65 : layer === 'body' ? 0.85 : 0.7
        const material = hair ? new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map, normalMap, roughness })
        return [layer, material] as const
      }),
    ),
  ])
  const unseen = new THREE.MeshBasicMaterial({ visible: false })
  const wardrobe = new Map<string, THREE.Material>(looks)
  const mesh = body.getObjectsByProperty('isSkinnedMesh', true)[0] as THREE.SkinnedMesh
  const parts = [mesh.material].flat().map(part)
  mesh.material = parts.map((name) => wardrobe.get(name) ?? unseen)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  for (const light of body.getObjectsByProperty('isLight', true)) light.removeFromParent()
  body.scale.setScalar(0.01)
  return { body, mesh, parts }
}

function gloved(geometry: THREE.BufferGeometry, skeleton: THREE.Skeleton, tone: [number, number, number]) {
  const out = geometry.clone()
  const hand = skeleton.bones.map(({ name }) => /Hand|Finger/.test(name))
  const [bones, weights] = ['skinIndex', 'skinWeight'].map((name) => geometry.getAttribute(name))
  const colors = new Float32Array(bones.count * 3).fill(1)
  for (let i = 0; i < bones.count; i++) {
    const held = [0, 1, 2, 3].reduce((sum, k) => sum + (hand[bones.getComponent(i, k)] ? weights.getComponent(i, k) : 0), 0)
    if (held > 0.5) colors.set(tone, i * 3)
  }
  out.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return out
}

const HAT = { from: 'm172', above: 168, wide: 15, looser: 1.06 }

function hatOf({ mesh, parts }: Actor) {
  const { geometry } = mesh
  const at = geometry.getAttribute('position')
  const key = (i: number) => [at.getX(i), at.getY(i), at.getZ(i)].map((far) => far.toFixed(2)).join()
  const up = new Map<string, string>()
  const top = (name: string): string => {
    let here = name
    while (up.get(here) !== here) here = up.get(here)!
    return here
  }
  const faces = geometry.groups.filter(({ materialIndex }) => parts[materialIndex!] === 'head').flatMap(({ start, count }) => Array.from({ length: count / 3 }, (_, i) => start + i * 3))
  for (const face of faces) {
    const names = [0, 1, 2].map((k) => key(face + k))
    for (const name of names) if (!up.has(name)) up.set(name, name)
    up.set(top(names[0]), top(names[1]))
    up.set(top(names[1]), top(names[2]))
  }
  const pieces = new Map<string, number[]>()
  for (const face of faces) {
    const name = top(key(face))
    pieces.set(name, [...(pieces.get(name) ?? []), face, face + 1, face + 2])
  }
  const worn = [...pieces.values()].filter((points) => {
    const across = points.map((i) => at.getX(i))
    return points.every((i) => at.getZ(i) > HAT.above) && Math.max(...across) - Math.min(...across) > HAT.wide
  })
  const hat = geometry.clone()
  hat.clearGroups()
  hat.setIndex(worn.flat())
  const places = hat.getAttribute('position')
  for (const i of new Set(worn.flat())) places.setXYZ(i, places.getX(i) * HAT.looser, places.getY(i) * HAT.looser, places.getZ(i))
  return hat
}

function attach(mesh: THREE.SkinnedMesh, from: Actor, geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]) {
  const own = new Map(mesh.skeleton.bones.map((bone) => [bone.name, bone]))
  const bones = from.mesh.skeleton.bones.map(({ name }) => own.get(name) ?? own.get('Bip01_Head')!)
  const extra = new THREE.SkinnedMesh(geometry, material)
  extra.castShadow = extra.receiveShadow = true
  extra.frustumCulled = false
  extra.position.copy(from.mesh.position)
  extra.quaternion.copy(from.mesh.quaternion)
  extra.scale.copy(from.mesh.scale)
  mesh.parent!.add(extra)
  extra.bind(new THREE.Skeleton(bones, from.mesh.skeleton.boneInverses), from.mesh.bindMatrix)
  return extra
}

function recast(uniform: Actor, from: Actor, tone?: [number, number, number], hat?: { from: Actor; geometry: THREE.BufferGeometry }) {
  const body = clone(uniform.body)
  const mesh = body.getObjectsByProperty('isSkinnedMesh', true)[0] as THREE.SkinnedMesh
  const unseen = new THREE.MeshBasicMaterial({ visible: false })
  if (tone) mesh.geometry = gloved(mesh.geometry, mesh.skeleton, tone)
  mesh.material = (mesh.material as THREE.Material[]).map((material, i) => {
    if (uniform.parts[i] === 'head') return unseen
    return tone && uniform.parts[i] === 'body' ? Object.assign(material.clone(), { vertexColors: true }) : material
  })
  const looks = (from.mesh.material as THREE.Material[]).map((material, i) => (['head', 'opacity'].includes(from.parts[i]) ? material : unseen))
  attach(mesh, from, from.mesh.geometry, looks)
  if (hat) attach(mesh, hat.from, hat.geometry, (hat.from.mesh.material as THREE.Material[])[hat.from.parts.indexOf('head')])
  return body
}

export async function loadCast(patrol: number, riot: number, swat: number): Promise<{ locals: Person[]; police: Police; uniform: Uniform; costumes: (Costume | null)[] }> {
  const [men, women, locals, officers] = await Promise.all([
    moving(['idle', 'walk', 'run']),
    moving(['cast/f_idle', 'cast/f_walk', 'cast/f_run']),
    Promise.all(LOCALS.map(([code, , bald]) => actor(code, bald ? ['body', 'head'] : ['body', 'head', 'opacity']))),
    Promise.all(UNIFORMS.map(([code, extra]) => actor(code, ['body', 'head', ...extra]))),
  ])
  const actors = new Map([...LOCALS.map(([code], i) => [code, locals[i]] as const), ...UNIFORMS.map(([code], i) => [code, officers[i]] as const)])
  const hatter = actors.get(HAT.from)!
  const hat = { from: hatter, geometry: hatOf(hatter) }
  for (const { mesh } of officers) articulate(mesh)
  const person = (body: THREE.Object3D, moves: THREE.AnimationClip[], tall: number) => {
    const [idle, walk, run] = fitted(moves, body, tall)
    body.scale.multiplyScalar(tall)
    return new Person(bounded(body), [idle, walk, run, run.clone()])
  }
  const steady = men.map(handsfree)
  const squad = (count: number, looks: Look[]) => {
    const models = looks.map(({ uniform, head, hands, capped }) => (head ? recast(actors.get(uniform)!, actors.get(head)!, hands, capped ? hat : undefined) : actors.get(uniform)!.body))
    return Array.from({ length: count }, (_, i) => {
      const at = i % looks.length
      return person(clone(models[at]), steady, looks[at].tall)
    })
  }
  const police = {
    patrol: squad(patrol, PATROL),
    riot: squad(riot, [{ uniform: 'm157', tall: 1.03 }, { uniform: 'm157', tall: 0.98 }]),
    swat: squad(swat, [{ uniform: 'm158', tall: 1.04 }, { uniform: 'm158', tall: 1 }]),
  }
  const worn = tailored(hatter.mesh, hatter.parts)
  const dress = (mesh: THREE.SkinnedMesh) => [attach(mesh, hatter, worn.geometry, worn.materials), attach(mesh, hatter, hat.geometry, (hatter.mesh.material as THREE.Material[])[hatter.parts.indexOf('head')])]
  const uniform = { dress, hung: () => hung(person(clone(hatter.body), steady, 1), dress) }
  const costumes = CHARACTERS.map(({ code }): Costume | null => {
    const from = actors.get(code ?? '')
    if (!from) return null
    const { body, head } = costumed(from.mesh, from.parts)
    const wear = ({ geometry, materials }: typeof body) => (mesh: THREE.SkinnedMesh) => [attach(mesh, from, geometry, materials.map((material) => material.clone()))]
    return { body: wear(body), head: wear(head) }
  })
  const strangers = LOCALS.filter(([code]) => !CHARACTERS.some((one) => one.code === code))
  const crowd = LOCALS.map((local, i) => (strangers.includes(local) ? local : strangers[i % strangers.length]))
  const townspeople = crowd.map(([code], i) => {
    const { body } = actors.get(code)!
    return { code, tall: LOCALS[i][1], body: crowd.findIndex((one) => one[0] === code) === i ? body : clone(body) }
  })
  return { uniform, costumes, locals: townspeople.map(({ code, tall, body }) => person(body, code.startsWith('f') ? women : men, tall)), police }
}
