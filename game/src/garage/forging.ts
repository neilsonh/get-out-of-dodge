import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const LEVELS = 3
export const PARTS = ['paint', 'glass', 'trim', 'wheel'] as const

export interface Level {
  paint: THREE.BufferGeometry
  glass: THREE.BufferGeometry
  trim: THREE.BufferGeometry
}

export interface Cast {
  levels: Level[]
  carved: THREE.Texture | null
  coat: THREE.Texture | null
  hub: [number, number, number]
}

interface Notes {
  hub: [number, number, number]
  axles: [number, number]
}

function plain(mesh: THREE.Mesh, scale: number) {
  const from = mesh.geometry
  const into = new THREE.BufferGeometry()
  const places = from.getAttribute('position')
  const points = new Float32Array(places.count * 3)
  for (let i = 0; i < places.count; i++) points.set([places.getX(i) * scale, places.getY(i) * scale, places.getZ(i) * scale], i * 3)
  into.setAttribute('position', new THREE.BufferAttribute(points, 3))
  const ways = from.getAttribute('normal')
  const normals = new Float32Array(ways.count * 3)
  for (let i = 0; i < ways.count; i++) normals.set([ways.getX(i), ways.getY(i), ways.getZ(i)], i * 3)
  into.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  const tones = from.getAttribute('color')
  const colors = new Float32Array(tones.count * 4)
  for (let i = 0; i < tones.count; i++) colors.set([tones.getX(i) ** 2, tones.getY(i) ** 2, tones.getZ(i) ** 2, tones.getW(i)], i * 4)
  into.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  const spots = from.getAttribute('uv')
  if (spots) {
    const held = new Float32Array(spots.count * 2)
    for (let i = 0; i < spots.count; i++) held.set([spots.getX(i), spots.getY(i)], i * 2)
    into.setAttribute('uv', new THREE.BufferAttribute(held, 2))
  }
  into.setIndex(new THREE.BufferAttribute(new Uint32Array(from.index!.array), 1))
  return into
}

const opaque = (geometry: THREE.BufferGeometry) => {
  const tones = geometry.getAttribute('color')
  const colors = new Float32Array(tones.count * 3)
  for (let i = 0; i < tones.count; i++) colors.set([tones.getX(i), tones.getY(i), tones.getZ(i)], i * 3)
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}

function fourfold(wheel: THREE.BufferGeometry, [x, y]: number[], axles: number[]) {
  return axles.flatMap((axle) => [1, -1].map((side) => {
    const one = wheel.clone()
    if (side < 0) one.rotateY(Math.PI)
    one.translate(side * x, y, axle)
    one.setAttribute('hub', new THREE.BufferAttribute(new Float32Array(one.getAttribute('position').count).fill(axle), 1))
    return one
  }))
}

export function dismantle(scene: THREE.Object3D): Cast {
  const root = scene.getObjectByName('car')
  if (!root) throw new Error('No car')
  const { hub, axles } = root.userData as Notes
  const missing = Array.from({ length: LEVELS }, (_, level) => PARTS.map((part) => `${part}${level}`)).flat().filter((name) => !(root.getObjectByName(name) instanceof THREE.Mesh))
  if (missing.length || !hub || axles?.length !== 2) throw new Error(`Missing ${missing.join(', ') || 'wheels'}`)
  const levels = Array.from({ length: LEVELS }, (_, level) => {
    const [paint, glass, trim, wheel] = PARTS.map((part) => {
      const mesh = root.getObjectByName(`${part}${level}`) as THREE.Mesh
      return plain(mesh, mesh.scale.x)
    })
    trim.setAttribute('hub', new THREE.BufferAttribute(new Float32Array(trim.getAttribute('position').count), 1))
    return { paint: opaque(paint), glass, trim: mergeGeometries([...fourfold(opaque(wheel), hub, axles), opaque(trim)]) }
  })
  const { normalMap: carved, map: coat } = (root.getObjectByName('paint0') as THREE.Mesh).material as THREE.MeshStandardMaterial
  return { levels, carved, coat, hub }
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
