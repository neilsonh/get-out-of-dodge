import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { dismantle, gather, type Cast } from './forging'

const FILES = import.meta.glob('./forged/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const WAIT = 20000

let made = new Map<string, Cast>()

export async function stock() {
  const loader = new GLTFLoader()
  made = await gather(FILES, async (url) => dismantle((await loader.loadAsync(url)).scene), WAIT)
}

export const casting = (name: string) => made.get(name)
