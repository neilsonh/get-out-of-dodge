import * as THREE from 'three'
import type { Kind, Level } from './squeeze'
import type { Answer, Ask } from './squeezer'

const HANDS = 3
const MOST: Record<'packed' | 'loose', Record<Kind, number>> = { packed: { color: 2048, normal: 2048, surface: 1024 }, loose: { color: 1024, normal: 1024, surface: 512 } }
const SHARP = 8

let renderer: THREE.WebGLRenderer | null = null
let packed = false
let asked = 0
let crew: Worker[] = []
const due = new Map<number, { done: (made: Level[]) => void; fail: (error: unknown) => void }>()

export function ready(drawn: THREE.WebGLRenderer) {
  renderer = drawn
  packed = drawn.extensions.has('EXT_texture_compression_bptc') && drawn.extensions.has('EXT_texture_compression_rgtc')
}

function hired() {
  if (crew.length) return crew
  crew = Array.from({ length: HANDS }, () => {
    const worker = new Worker(new URL('./squeezer.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data: { id, made } }: MessageEvent<Answer>) => {
      due.get(id)?.done(made)
      due.delete(id)
    }
    worker.onerror = (error) => {
      for (const { fail } of due.values()) fail(error)
      due.clear()
    }
    return worker
  })
  return crew
}

export async function pressed(source: CanvasImageSource & ImageBitmapSource, kind: Kind) {
  const image = source instanceof ImageBitmap ? source : await createImageBitmap(source, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const id = asked++
  return new Promise<Level[]>((done, fail) => {
    due.set(id, { done, fail })
    const ask: Ask = { id, image, kind, packed, most: MOST[packed ? 'packed' : 'loose'][kind] }
    hired()[id % HANDS].postMessage(ask, [image])
  })
}

const blank = (): Level[] => [{ data: new Uint8Array(packed ? 16 : 64), width: 4, height: 4 }]

export function sheet(kind: Kind) {
  const texture = packed
    ? new THREE.CompressedTexture([], 4, 4, kind === 'normal' ? THREE.RED_GREEN_RGTC2_Format : THREE.RGBA_BPTC_Format)
    : new THREE.DataTexture(null, 4, 4)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.anisotropy = SHARP
  texture.generateMipmaps = false
  texture.unpackAlignment = 4
  texture.colorSpace = kind === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace
  fill(texture)
  return texture
}

export function fill(texture: THREE.Texture, made = blank()) {
  texture.dispose()
  const [{ data, width, height }] = made
  Object.assign(texture, { image: packed ? { width, height } : { data, width, height }, mipmaps: made })
  texture.needsUpdate = true
}

export const show = (texture: THREE.Texture) => renderer?.initTexture(texture)

export const weight = (texture: THREE.Texture) => (texture.mipmaps as Level[]).reduce((sum, { data }) => sum + data.byteLength, 0)
