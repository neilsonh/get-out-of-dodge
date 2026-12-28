import * as THREE from 'three'
import { decode } from './decode'
import type { Order, Print } from './developer'

const HANDS = 4

let crew: Worker[] = []
let broken = false
let asked = 0
const due = new Map<number, (image: ImageBitmap | null) => void>()

function hired() {
  if (crew.length || broken) return crew
  crew = Array.from({ length: HANDS }, () => {
    const worker = new Worker(new URL('./developer.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data: { id, image } }: MessageEvent<Print>) => {
      due.get(id)?.(image)
      due.delete(id)
    }
    worker.onerror = () => {
      broken = true
      for (const one of crew) one.terminate()
      crew = []
      for (const give of due.values()) give(null)
      due.clear()
    }
    return worker
  })
  return crew
}

async function develop(file: string, flip: boolean) {
  const id = asked++
  const hands = hired()
  const image = hands.length
    ? await new Promise<ImageBitmap | null>((done) => {
        due.set(id, done)
        hands[id % hands.length].postMessage({ id, file, flip } satisfies Order)
      })
    : null
  return image ?? decode(file, flip)
}

export interface Finish {
  color?: boolean
  flip?: boolean
  sharp?: number
  tiled?: boolean
}

let send: ((texture: THREE.Texture) => void) | null = null

const sent = new Map<THREE.Texture, { file: string; flip: boolean }>()

export function sending(renderer: THREE.WebGLRenderer) {
  send = (texture) => renderer.initTexture(texture)
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    for (const [texture, { file, flip }] of sent) {
      void develop(file, flip).then((image) => {
        texture.dispose()
        texture.image = image
        texture.needsUpdate = true
      })
    }
  })
}

export function lighten() {
  for (const texture of sent.keys()) {
    if (!(texture.image instanceof ImageBitmap)) continue
    texture.image.close()
    texture.image = document.createElement('canvas')
  }
}

export async function print(file: string, { color = false, flip = true, sharp = 1, tiled = false }: Finish = {}, now = true) {
  THREE.DefaultLoadingManager.itemStart(file)
  try {
    const address = new URL(file, location.href).href
    const texture = new THREE.Texture(await develop(address, flip))
    texture.flipY = false
    if (color) texture.colorSpace = THREE.SRGBColorSpace
    if (tiled) texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.anisotropy = sharp
    texture.needsUpdate = true
    if (now && send) {
      send(texture)
      sent.set(texture, { file: address, flip })
    }
    return texture
  } finally {
    THREE.DefaultLoadingManager.itemEnd(file)
  }
}
