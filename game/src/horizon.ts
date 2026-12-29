import * as THREE from 'three'
import { print } from './darkroom'
import { sectors } from './herd'
import type { TownData } from './town'

const RINGS = 120
const SECTOR = 1200
const REACH = 46
const DROP = 0.6
const CLOSE = 2.6
const WALLS = ['#b9aa92', '#a89a86', '#c4bba9', '#8f8577', '#9a7361', '#b7b9b6', '#d0c8b8']
const ROOFS = ['#5b5550', '#6b5f55', '#4d4b4a', '#74675a', '#5f4a40']
const LOW = 6.5

export interface Horizon {
  set: (haze: string, thick: number, light: string) => void
}

const VERTEX = `
varying vec2 vUv;
varying float vFar;
varying vec3 vNormalUp;
void main() {
  vUv = uv;
  vNormalUp = normal;
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  vFar = length(seen.xyz);
  gl_Position = projectionMatrix * seen;
  #ifdef DISTANT
  gl_Position.z = gl_Position.w * 0.99999;
  #endif
}`

const FRAGMENT = `
varying vec2 vUv;
varying float vFar;
varying vec3 vNormalUp;
uniform sampler2D map;
uniform vec3 haze, light, sun;
uniform float thick;
void main() {
  vec3 seen = texture2D(map, vUv).rgb;
  float lit = 0.45 + 0.75 * max(0.0, dot(normalize(vNormalUp), sun));
  vec3 color = seen * light * lit;
  float air = thick + (0.86 - thick) * (1.0 - exp(-max(0.0, vFar - 700.0) / 16000.0));
  gl_FragColor = vec4(mix(color, haze, max(air, thick)), 1.0);
}`

export interface Far {
  heights: Float32Array
  map: THREE.Texture
  outskirts: Outskirts
  on?: (x: number, z: number) => number | null
}

export async function loadHorizon(name: string): Promise<Far | null> {
  const reply = await fetch(`/${name}/horizon.bin`)
  if (!reply.ok || reply.headers.get('content-type')?.includes('html')) return null
  const heights = new Float32Array(await reply.arrayBuffer())
  const map = await print(`/${name}/horizon.jpg`, { color: true }, false)
  const outskirts = (await fetch(`/${name}/outskirts.json`).then((reply) => reply.json())) as Outskirts
  return { heights, map, outskirts }
}

export function addHorizon(scene: THREE.Object3D, { heights, map, outskirts, on }: Far, data: TownData, sun: THREE.Vector3): Horizon {
  map.wrapS = THREE.RepeatWrapping
  map.anisotropy = 8
  const around = heights.length / RINGS
  const wide = around + 1
  const position = new Float32Array(wide * RINGS * 3)
  const uv = new Float32Array(wide * RINGS * 2)
  for (let ring = 0; ring < RINGS; ring++) {
    const scale = REACH ** (ring / (RINGS - 1))
    for (let k = 0; k < wide; k++) {
      const turn = (k / around) * Math.PI * 2
      const [x, z] = [Math.cos(turn), Math.sin(turn)]
      const out = ((data.size / 2) * scale) / Math.max(Math.abs(x), Math.abs(z))
      const i = ring * wide + k
      position.set([x * out, heights[ring * around + (k % around)] - (ring ? 0 : DROP), z * out], i * 3)
      uv.set([k / around, 1 - ring / (RINGS - 1)], i * 2)
    }
  }
  const split = Math.ceil((Math.log(CLOSE) / Math.log(REACH)) * (RINGS - 1))
  const rings = (from: number, to: number) => {
    const index: number[] = []
    for (let ring = to - 1; ring >= from; ring--) {
      for (let k = 0; k < around; k++) {
        const a = ring * wide + k
        const b = a + wide
        index.push(a, a + 1, b, a + 1, b + 1, b)
      }
    }
    return index
  }
  const whole = new THREE.BufferGeometry()
  whole.setAttribute('position', new THREE.BufferAttribute(position, 3))
  whole.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  whole.setIndex(rings(0, RINGS - 1))
  whole.computeVertexNormals()
  const uniforms = { map: { value: map }, haze: { value: new THREE.Color() }, light: { value: new THREE.Color() }, sun: { value: sun.clone().normalize() }, thick: { value: 0 } }
  const show = (from: number, to: number, distant: boolean) => {
    const geometry = new THREE.BufferGeometry()
    for (const part of ['position', 'uv', 'normal']) geometry.setAttribute(part, whole.getAttribute(part))
    geometry.setIndex(rings(from, to))
    const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, depthWrite: !distant, defines: distant ? { DISTANT: 1 } : {} })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.renderOrder = distant ? -10 : 0
    mesh.frustumCulled = false
    scene.add(mesh)
  }
  show(split, RINGS - 1, true)
  show(0, split, false)
  const at = (x: number, z: number) => {
    const inner = on?.(x, z) ?? null
    if (inner !== null) return inner
    const ring = (Math.log((Math.max(Math.abs(x), Math.abs(z)) * 2) / data.size) / Math.log(REACH)) * (RINGS - 1)
    const turn = ((Math.atan2(z, x) / (Math.PI * 2) + 1) % 1) * around
    const [r, k] = [Math.max(0, Math.floor(ring)), Math.floor(turn)]
    const spot = (dr: number, dk: number) => heights[(r + dr) * around + ((k + dk) % around)]
    const [v, u] = [Math.max(0, ring - r), turn - k]
    return (spot(0, 0) * (1 - u) + spot(0, 1) * u) * (1 - v) + (spot(1, 0) * (1 - u) + spot(1, 1) * u) * v
  }
  addOutskirts(scene, outskirts, at)
  return {
    set: (haze, thick, light) => {
      uniforms.haze.value.set(haze)
      uniforms.light.value.set(light)
      uniforms.thick.value = thick
    },
  }
}

export interface Outskirts {
  buildings: [x: number, z: number, long: number, wide: number, angle: number, high: number][]
  trees: [x: number, z: number, high: number][]
}

function gable() {
  const shape = new THREE.Shape([new THREE.Vector2(-0.54, 0), new THREE.Vector2(0.54, 0), new THREE.Vector2(0, 1)])
  return new THREE.ExtrudeGeometry(shape, { depth: 1.05, bevelEnabled: false }).translate(0, 0, -0.525).rotateY(Math.PI / 2)
}

function addOutskirts(scene: THREE.Object3D, { buildings, trees }: Outskirts, at: (x: number, z: number) => number) {
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  const scatter = <T extends [number, number, ...number[]]>(geometry: THREE.BufferGeometry, items: T[], put: (item: T, i: number) => string) => {
    if (!items.length) return
    const material = new THREE.MeshLambertMaterial()
    for (const mine of sectors(items.flatMap(([x, z]) => [x, z]), SECTOR)) {
      const mesh = new THREE.InstancedMesh(geometry, material, mine.length)
      mine.forEach((from, i) => {
        color.set(put(items[from], from))
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        mesh.setColorAt(i, color)
      })
      mesh.computeBoundingSphere()
      scene.add(mesh)
    }
  }
  scatter(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), buildings, ([x, z, long, wide, angle, high], i) => {
    dummy.position.set(x, at(x, z) - 3, z)
    dummy.rotation.y = angle
    dummy.scale.set(long, high + 3, wide)
    return WALLS[(i * 7919) % WALLS.length]
  })
  const homes = buildings.filter(([, , long, wide, , high]) => high < LOW && Math.min(long, wide) < 16)
  scatter(gable(), homes, ([x, z, long, wide, angle, high], i) => {
    dummy.position.set(x, at(x, z) + high, z)
    dummy.rotation.y = long >= wide ? angle : angle + Math.PI / 2
    dummy.scale.set(Math.max(long, wide), Math.min(long, wide) * 0.24, Math.min(long, wide))
    return ROOFS[(i * 7907) % ROOFS.length]
  })
  dummy.rotation.y = 0
  scatter(new THREE.IcosahedronGeometry(1, 0), trees, ([x, z, high], i) => {
    dummy.position.set(x, at(x, z) + high * 0.55, z)
    dummy.scale.set(high * 0.36, high * 0.46, high * 0.36)
    return color.setHSL(0.2 + ((i * 37) % 10) * 0.006, 0.3, 0.16 + ((i * 13) % 10) * 0.007).getStyle()
  })
}
