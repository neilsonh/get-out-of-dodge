import * as THREE from 'three'
import { GLTFLoader, type GLTFParser } from 'three/addons/loaders/GLTFLoader.js'
import { pause } from '../breath'
import { settle } from '../closeup'
import type { Build } from './build'
import { assemble, cast, crisp, gather } from './forging'
import { fill, pressed, ready, sheet, show, weight } from './sheets'
import { gilded } from './smith'
import type { Kind } from './squeeze'

const FILES = import.meta.glob('./forged/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const PORTRAITS = import.meta.glob('./forged/*.webp', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const WAIT = 20000
const MAPS = [['map', 'color'], ['normalMap', 'normal'], ['roughnessMap', 'surface']] as const satisfies [keyof THREE.MeshStandardMaterial, Kind][]

const MOONLIT = `#include <map_fragment>
  float dim = dusk * (1.0 - smoothstep(0.04, 0.3, dot(diffuseColor.rgb, vec3(0.3333))));
  diffuseColor.rgb *= 1.0 + dim * vec3(1.25, 1.07, 0.77);`

type Coat = THREE.MeshStandardMaterial

const sealed = (parser: GLTFParser) => ({
  name: 'EXT_texture_webp',
  async loadTexture(index: number) {
    const { textures, images } = parser.json
    const { bufferView, mimeType } = images[textures[index].extensions.EXT_texture_webp.source]
    return Object.assign(new THREE.Texture(), { image: new Blob([await parser.getDependency('bufferView', bufferView)], { type: mimeType }) })
  },
})
const loader = new GLTFLoader().register(sealed)
const made = new Map<string, THREE.Object3D>()
const coats = new Map<string, Coat>()

export const shaped = (name: string) => `./forged/${name}.glb` in FILES
export const portrait = (name: string) => PORTRAITS[`./forged/${name}.webp`]
export const casting = (name: string) => made.get(name)
export const heavy = () => [...coats.values()].flatMap((coat) => MAPS.map(([slot]) => coat[slot]!)).reduce((sum, texture) => sum + weight(texture), 0)

function coated() {
  const [map, normalMap, surface] = MAPS.map(([, kind]) => sheet(kind))
  const coat = crisp(new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: surface, metalnessMap: surface, aoMap: surface, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(1, -1), side: THREE.DoubleSide }))
  return settle(coat, 'forged', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'uniform float dusk;\nvoid main() {').replace('#include <map_fragment>', MOONLIT)
  })
}

async function dress(coat: Coat, from: Coat) {
  const sheets = await Promise.all(MAPS.map(([slot, kind]) => pressed((from[slot] as THREE.Texture).image as Blob, kind)))
  for (const [i, [slot]] of MAPS.entries()) {
    fill(coat[slot]!, sheets[i])
    show(coat[slot]!)
    await pause()
  }
}

async function read(url: string, coat: (from: Coat) => Coat) {
  const { scene } = await loader.loadAsync(url)
  const worn = new Map<Coat, Coat>()
  const root = cast(scene, (from) => {
    if (!worn.has(from)) worn.set(from, from.map && from.normalMap && from.roughnessMap ? coat(from) : settle(crisp(from), 'forged plain'))
    return worn.get(from)!
  })
  for (const [from, to] of worn) if (from !== to) await dress(to, from)
  return root
}

export async function bring(name: string) {
  const path = `./forged/${name}.glb`
  const found = await gather({ [path]: FILES[path] }, (url) => read(url, () => coats.get(name)!), WAIT)
  if (!found.has(name)) return false
  made.set(name, found.get(name)!)
  return true
}

export function shed(name: string) {
  casting(name)?.traverse((part) => part instanceof THREE.Mesh && part.geometry.dispose())
  made.delete(name)
  const coat = coats.get(name)
  if (coat) for (const [slot] of MAPS) fill(coat[slot]!)
}

export async function forge(renderer: THREE.WebGLRenderer, later: (name: string) => boolean = () => false) {
  ready(renderer)
  const now: Record<string, string> = {}
  for (const [path, url] of Object.entries(FILES)) {
    const name = path.replace(/^.*\/|\.glb$/g, '')
    if (later(name)) coats.set(name, coated())
    else now[path] = url
  }
  for (const [name, root] of await gather(now, (url) => read(url, coated), WAIT)) made.set(name, root)
}

export function swatches() {
  const shape = new THREE.PlaneGeometry(0.01, 0.01)
  const supple = shape.clone()
  supple.morphAttributes = { position: [shape.getAttribute('position')], normal: [shape.getAttribute('normal')] }
  const worn = [...coats.values()].flatMap((coat) => [coat, gilded(coat)])
  return [...worn.map((coat) => [shape, coat] as const), ...worn.slice(0, 2).map((coat) => [supple, coat] as const)].map(([form, coat]) => {
    const mesh = new THREE.Mesh(form, coat)
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  })
}

export function forged(name: string): Build | undefined {
  const root = casting(name)
  try {
    return root && assemble(root)
  } catch (error) {
    console.warn(name, error)
  }
}
