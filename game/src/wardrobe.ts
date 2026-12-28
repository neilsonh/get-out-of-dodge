import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { gather } from './arsenal/forging'
import { paired, type Pair } from './worn'

const FILES = import.meta.glob('./worn/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const WAIT = 20000

let worn: Promise<Map<string, Pair>> | undefined

export function wardrobe() {
  const loader = new GLTFLoader()
  return (worn ??= gather(FILES, async (url) => paired((await loader.loadAsync(url)).scene), WAIT))
}
