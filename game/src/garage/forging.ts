import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const LEVELS = 3
export const PARTS = ['paint', 'glass', 'trim', 'wheel', 'plate'] as const
export const STAMPED = 10
export const HELD = 50
export const TILT = -0.42
const [WIDE, DEEP] = [0.205, 0.05]

export interface Level {
  paint: THREE.BufferGeometry
  glass: THREE.BufferGeometry
  trim: THREE.BufferGeometry
}

type Three = [number, number, number]

export interface Cast {
  levels: Level[]
  whole: THREE.BufferGeometry
  hull: THREE.BufferGeometry
  carved: THREE.Texture | null
  coat: THREE.Texture | null
  hub: Three
  seat: Three
  helm: Three
}

interface Notes {
  hub: Three
  seat: Three
  helm: Three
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

function stamped(plate: THREE.BufferGeometry) {
  const spots = plate.getAttribute('uv')
  for (let i = 0; i < spots.count; i++) spots.setX(i, spots.getX(i) + STAMPED)
  return plate
}

export function whole({ paint, glass, trim }: { paint: THREE.BufferGeometry; glass: THREE.BufferGeometry | null; trim: THREE.BufferGeometry }) {
  const parts = ([[paint, 1], [glass, 0], [trim, 0]] as const).flatMap(([from, tint]) => {
    if (!from) return []
    const into = new THREE.BufferGeometry()
    const count = from.getAttribute('position').count
    for (const name of ['position', 'normal']) into.setAttribute(name, from.getAttribute(name))
    const [tones, spots] = [from.getAttribute('color'), from.getAttribute('uv')]
    const [colors, use] = [new Float32Array(count * 3), new Float32Array(count * 2)]
    for (let i = 0; i < count; i++) {
      const plate = tint === 0 && spots && spots.getX(i) >= STAMPED
      const lens = from === glass && tones.getX(i) > 0.3 && tones.getY(i) > 0.3 ? 0.45 : 1
      colors.set(plate ? [0.6, 0.6, 0.58] : [tones.getX(i), tones.getY(i), tones.getZ(i)].map((tone) => Math.max(tone * lens, from === trim ? 0.02 : 0)), i * 3)
      use.set(plate ? [0.5, 0] : from === glass || !spots ? [0.05, 0] : [spots.getX(i), spots.getY(i)], i * 2)
    }
    into.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    into.setAttribute('uv', new THREE.BufferAttribute(use, 2))
    into.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(count).fill(tint), 1))
    into.setIndex(from.index ?? new THREE.BufferAttribute(Uint32Array.from({ length: count }, (_, i) => i), 1))
    return into
  })
  return mergeGeometries(parts)
}

export function hull({ paint, glass, trim }: Level) {
  const [at, way, hub] = ['position', 'normal', 'hub'].map((name) => trim.getAttribute(name))
  paint.computeBoundingBox()
  const { max, min } = paint.boundingBox!
  const outside = (i: number) => {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)]
    return hub.getX(i) !== 0 || (y < 0.5 && way.getY(i) < -0.6) || (Math.abs(x) > max.x * 0.75 && way.getX(i) * x > 0.3) || (z > max.z * 0.88 && way.getZ(i) > 0.4) || (z < min.z * 0.88 && way.getZ(i) < -0.4)
  }
  const faces = trim.index!.array
  const kept = Array.from({ length: faces.length / 3 }, (_, i) => [faces[i * 3], faces[i * 3 + 1], faces[i * 3 + 2]]).filter((face) => face.every(outside)).flat()
  const bare = (from: THREE.BufferGeometry, index: THREE.BufferAttribute) => {
    const into = new THREE.BufferGeometry()
    into.setAttribute('position', from.getAttribute('position'))
    return into.setIndex(index)
  }
  return mergeGeometries([bare(paint, paint.index!), bare(glass, glass.index!), bare(trim, new THREE.BufferAttribute(Uint32Array.from(kept), 1))]).scale(0.98, 0.99, 0.992)
}

export function gripped(trim: THREE.BufferGeometry, [x, y, z]: Three) {
  const [places, hub] = ['position', 'hub'].map((name) => trim.getAttribute(name) as THREE.BufferAttribute)
  const faces = trim.index!.array
  const near = Array.from({ length: places.count }, (_, i) => {
    if (hub.getX(i)) return false
    const [dy, dz] = [places.getY(i) - y, places.getZ(i) - z]
    return Math.hypot(places.getX(i) - x, dy * Math.cos(TILT) + dz * Math.sin(TILT)) < WIDE && Math.abs(dz * Math.cos(TILT) - dy * Math.sin(TILT)) < DEEP
  })
  const loose = new Set<number>()
  for (let i = 0; i < faces.length; i += 3) {
    const face = [faces[i], faces[i + 1], faces[i + 2]]
    if (!face.every((one) => near[one])) for (const one of face) loose.add(one)
  }
  near.forEach((held, i) => {
    if (held && !loose.has(i)) hub.setX(i, HELD)
  })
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
  const { hub, axles, seat, helm } = root.userData as Notes
  const missing = Array.from({ length: LEVELS }, (_, level) => PARTS.map((part) => `${part}${level}`)).flat().filter((name) => !(root.getObjectByName(name) instanceof THREE.Mesh))
  if (missing.length || !hub || !seat || !helm || axles?.length !== 2) throw new Error(`Missing ${missing.join(', ') || 'wheels'}`)
  const levels = Array.from({ length: LEVELS }, (_, level) => {
    const [paint, glass, trim, wheel, plate] = PARTS.map((part) => {
      const mesh = root.getObjectByName(`${part}${level}`) as THREE.Mesh
      return plain(mesh, mesh.scale.x)
    })
    for (const part of [trim, plate]) part.setAttribute('hub', new THREE.BufferAttribute(new Float32Array(part.getAttribute('position').count), 1))
    return { paint: opaque(paint), glass, trim: mergeGeometries([...fourfold(opaque(wheel), hub, axles), opaque(trim), stamped(opaque(plate))]) }
  })
  gripped(levels[0].trim, helm)
  const { normalMap: carved, map: coat } = (root.getObjectByName('paint0') as THREE.Mesh).material as THREE.MeshStandardMaterial
  return { levels, whole: whole(levels[LEVELS - 1]), hull: hull(levels[LEVELS - 1]), carved, coat, hub, seat, helm }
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
