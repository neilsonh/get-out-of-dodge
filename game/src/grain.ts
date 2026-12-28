import * as THREE from 'three'
import { PATTERNS, type Cloth, type Pattern } from './weave.ts'

const coming = new Map<Pattern, Promise<void>>()

const woven = (pattern: Pattern) =>
  new Promise<Cloth>((done, fail) => {
    const worker = new Worker(new URL('./weaver.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Cloth>) => {
      worker.terminate()
      done(data)
    }
    worker.onerror = (error) => {
      worker.terminate()
      fail(error)
    }
    worker.postMessage(pattern)
  }).catch(() => PATTERNS[pattern]())

function sheet(pattern: Pattern) {
  const texture = new THREE.DataTexture(null, 1, 1, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  coming.set(pattern, woven(pattern).then((made) => {
    texture.image = made
    texture.needsUpdate = true
  }))
  return texture
}

export const steel = () => sheet('steel')
export const timber = () => sheet('timber')
export const pelt = () => sheet('pelt')

export const grained = async () => void (await Promise.all(coming.values()))

export const RELIEF = `
vec3 lifted(vec3 facing, vec3 at, vec2 slope) {
  vec3 across = dFdx(at), upward = dFdy(at);
  vec3 one = cross(upward, facing), two = cross(facing, across);
  float area = dot(across, one);
  return normalize(abs(area) * facing - sign(area) * (slope.x * one + slope.y * two));
}`
