import type * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { settle } from '../closeup'
import type { Build } from './build'
import { assemble, cast, crisp, gather } from './forging'

const FILES = import.meta.glob('./forged/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const WAIT = 20000

let made = new Map<string, THREE.Object3D>()

export async function forge() {
  const loader = new GLTFLoader()
  const known = new Map<THREE.Material, THREE.Material>()
  const dressed = (material: THREE.MeshStandardMaterial) => {
    if (!known.has(material)) known.set(material, settle(crisp(material), 'forged'))
    return known.get(material)!
  }
  made = await gather(FILES, async (url) => cast((await loader.loadAsync(url)).scene, dressed), WAIT)
}

export const casting = (name: string) => made.get(name)

export function forged(name: string): Build | undefined {
  const root = casting(name)
  try {
    return root && assemble(root)
  } catch (error) {
    console.warn(name, error)
  }
}
