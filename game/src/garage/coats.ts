import * as THREE from 'three'
import { settle } from '../closeup'

const SHARP = 8
const HIGH = 0.05

type Shader = THREE.WebGLProgramParametersWithUniforms

const varied = (shader: Shader, names: string, vertex: string, extra = '') => {
  shader.vertexShader = shader.vertexShader.replace('void main() {', `${names}\n${extra}\nvoid main() {`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`)
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${names}\nvoid main() {`)
}

const DIRT = `float grain(vec2 at) { return fract(sin(dot(at, vec2(41.3, 289.1))) * 43758.5453); }
float cloud(vec2 at) { vec2 cell = floor(at), t = fract(at); t *= t * (3.0 - 2.0 * t); return mix(mix(grain(cell), grain(cell + vec2(1.0, 0.0)), t.x), mix(grain(cell + vec2(0.0, 1.0)), grain(cell + 1.0), t.x), t.y); }`

const SEED = `vWhere = transformed;
#ifdef USE_INSTANCING
vSeed = fract(sin(dot(floor(vec2(instanceColor.r * 37.0 + instanceMatrix[0][0] * 5.0, instanceMatrix[0][2] * 5.0)), vec2(12.9898, 78.233))) * 43758.5453);
#else
vSeed = 0.4;
#endif
vOpen = color.g;`

const soiled = (shader: Shader, much: number) => {
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${DIRT}\nvoid main() {`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float low = smoothstep(0.72, 0.16, vWhere.y);
      float dirt = low * low * (0.35 + 0.65 * cloud(vWhere.zy * vec2(5.0, 9.0) + vWhere.x)) * (0.25 + 0.75 * vSeed) * ${much.toFixed(2)};
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.135) * (0.45 + 0.55 * vOpen), dirt);
      roughnessFactor = mix(roughnessFactor, 0.95, dirt);`)
}

export function lacquer(carved: THREE.Texture | null, coat: THREE.Texture | null) {
  const paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.35, normalMap: carved, map: coat })
  if (carved) carved.anisotropy = SHARP
  if (coat) coat.anisotropy = SHARP
  return settle(paint, 'car paint', (shader) => {
    varied(shader, 'varying vec3 vWhere;\nvarying float vSeed;\nvarying float vOpen;', SEED)
    soiled(shader, 0.75)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_maps>', `float gap = 1.0;
        #ifdef USE_NORMALMAP_TANGENTSPACE
        vec3 cut = texture2D(normalMap, vNormalMapUv).xyz;
        gap = cut.z;
        cut.xy = (cut.xy * 255.0 - 128.0) / 127.0;
        normal = normalize(tbn * vec3(cut.xy, sqrt(max(0.05, 1.0 - dot(cut.xy, cut.xy)))));
        #endif
        diffuseColor.rgb *= gap;`)
      .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= gap * smoothstep(0.1, 0.75, vOpen) * (1.0 - dirt * 0.9);')
  }) as THREE.MeshPhysicalMaterial
}

const TURN = `if (hub != 0.0) {
  float s = sin(spun.x), c = cos(spun.x), high = NAVE.y;
  WHAT.yz = mat2(c, s, -s, c) * (WHAT.yz - vec2(high, hub) * AT) + vec2(high, hub) * AT;
  if (hub > 0.0 && spun.y != 0.0) {
    float t = sin(spun.y), d = cos(spun.y);
    vec2 middle = vec2(sign(position.x) * NAVE.x, hub) * AT;
    WHAT.xz = mat2(d, -t, t, d) * (WHAT.xz - middle) + middle;
  }
}`

export function fittings(nave: [number, number, number]) {
  const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })
  const turned = (what: string, at: string) => TURN.replaceAll('WHAT', what).replaceAll('AT', at).replaceAll('NAVE', `vec2(${nave[0].toFixed(3)}, ${nave[1].toFixed(3)})`)
  return settle(trim, `car trim ${nave.join(' ')}`, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${turned('objectNormal', '0.0')}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${turned('transformed', '1.0')}`)
    varied(shader, 'varying vec3 vWhere;\nvarying float vSeed;\nvarying float vOpen;\nvarying vec2 vUse;', `${SEED.replaceAll('instanceColor.r', '1.0')}\nvUse = uv;`, 'attribute float hub;\nattribute vec2 spun;')
    soiled(shader, 0.35)
    shader.fragmentShader = shader.fragmentShader.replace('float dirt = ', 'roughnessFactor *= vUse.x;\nfloat dirt = ').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vUse.y * (1.0 - dirt);')
  })
}

export function pane() {
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.03, metalness: 0, transparent: true })
  return settle(glass, 'car glass', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float glance = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
      diffuseColor.a = mix(vColor.a, 1.0, glance * 0.75);
      outgoingLight += reflectedLight.indirectSpecular * (0.5 + glance * 0.6);
      #include <opaque_fragment>`,
    )
  })
}

export function shade(long: number, half: number) {
  const around = 32
  const rows = [[0.3, 0.72], [0.72, 0.66], [0.94, 0.4], [1.12, 0]]
  const [points, colors, faces]: [number[], number[], number[]] = [[0, HIGH, 0], [0, 0, 0, 0.72], []]
  const bent = (value: number) => Math.sign(value) * Math.abs(value) ** 0.45
  rows.forEach(([size, dark], row) => {
    for (let i = 0; i < around; i++) {
      const angle = (i / around) * Math.PI * 2
      points.push(bent(Math.cos(angle)) * half * size, HIGH, bent(Math.sin(angle)) * (long / 2) * (size > 1 ? 1.05 : size))
      colors.push(0, 0, 0, dark)
      const [a, b] = [1 + row * around + i, 1 + row * around + ((i + 1) % around)]
      if (row) faces.push(a - around, a, b, a - around, b, b - around)
      else faces.push(0, b, a)
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  geometry.setIndex(faces)
  return geometry
}

export const shadow = () => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, side: THREE.DoubleSide })
