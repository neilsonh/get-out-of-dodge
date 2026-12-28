import * as THREE from 'three'
import type { Build, Style } from './build'
import type { Spot3 } from './smith'

export const MOVING = ['action', 'bolt', 'trigger', 'hammer', 'mag', 'rounds', 'lid', 'drum', 'cases', 'link'] as const
export const MARKS = ['leftGrip', 'muzzle', 'ejection', 'sights'] as const

interface Notes {
  style: Style
  stroke?: number
  low?: boolean
  long?: boolean
  pull?: 'L' | 'R' | 'over'
  facts?: string
}

const SHARP = 8

const millimetres = ({ x, y, z }: THREE.Vector3): Spot3 => [x * 1000, y * 1000, z * 1000]

export function cast(scene: THREE.Object3D, dressed: (material: THREE.MeshStandardMaterial) => THREE.Material = (material) => material) {
  const root = scene.getObjectByName('gun')
  if (!root) throw new Error('No gun')
  root.removeFromParent()
  root.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return
    part.material = dressed(part.material)
    part.geometry.userData.forged = true
    part.castShadow = part.receiveShadow = true
  })
  return root
}

export function assemble(root: THREE.Object3D): Build {
  root.updateMatrixWorld(true)
  const { facts = '{}', style, stroke = 0, low, long = false, pull } = root.userData as Notes
  const spots = new Map<string, THREE.Vector3>()
  const pieces = new Map<string, THREE.Mesh[]>()
  for (const node of root.children) {
    const at = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld)
    spots.set(node.name, at)
    const meshes: THREE.Mesh[] = []
    node.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return
      const mesh = new THREE.Mesh(part.geometry.clone().applyMatrix4(part.matrixWorld), part.material)
      mesh.name = node.name
      mesh.castShadow = mesh.receiveShadow = true
      meshes.push(mesh)
    })
    if (meshes.length) pieces.set(node.name, meshes)
  }
  const missing = [...['body'].filter((name) => !pieces.has(name)), ...MARKS.filter((name) => !spots.has(name))]
  if (missing.length || !style) throw new Error(`Missing ${missing.join(', ') || 'style'}`)
  const spot = (name: string) => millimetres(spots.get(name)!)
  const swinging = (name: string) => {
    const parts = pieces.get(name)
    const [x, y, z] = parts ? spot(name) : [0, 0, 0]
    return parts && { parts, pivot: [y, z] as [number, number], across: x }
  }
  const marked = (name: string) => (spots.has(name) ? spot(name) : undefined)
  const [, high, ahead] = spot('muzzle')
  const [eye, sight] = spot('sights')
  const [action, mag] = [swinging('action'), pieces.get('mag')]
  const drum = swinging('drum')
  const still = [...pieces].filter(([name]) => !(MOVING as readonly string[]).includes(name)).flatMap(([, meshes]) => meshes)
  return {
    parts: still, action: action?.parts, pivot: action && [...action.pivot, action.across], bolt: pieces.get('bolt'), trigger: swinging('trigger'), hammer: swinging('hammer'), lid: swinging('lid'), link: swinging('link'),
    drum: drum && { ...drum, parts: [...drum.parts, ...(pieces.get('cases') ?? [])] },
    mag: mag && [...mag, ...(pieces.get('rounds') ?? [])], fore: spot('leftGrip'), muzzle: [high, ahead], port: spot('ejection'),
    long, style, sight, eye, stroke: stroke * 1000, low, finger: marked('finger'), palm: marked('rightGrip'), pull: pull && spots.has('pull') ? [pull, ...spot('pull')] : undefined,
    ...(JSON.parse(facts) as Partial<Build>),
  }
}

export async function gather<T>(files: Record<string, string>, read: (url: string) => Promise<T>, wait: number) {
  const found = new Map<string, T>()
  await Promise.all(Object.entries(files).map(async ([path, url]) => {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const late = new Promise<never>((_, fail) => (timer = setTimeout(() => fail(new Error('Late')), wait)))
      found.set(path.replace(/^.*\/|\.glb$/g, ''), await Promise.race([read(url), late]))
    } catch (error) {
      console.warn(path, error)
    } finally {
      clearTimeout(timer)
    }
  }))
  return found
}

export function crisp(material: THREE.MeshStandardMaterial) {
  for (const map of [material.map, material.normalMap, material.roughnessMap]) if (map) map.anisotropy = SHARP
  material.aoMapIntensity = 0.9
  material.userData.forged = true
  return material
}
