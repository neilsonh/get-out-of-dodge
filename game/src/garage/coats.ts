import * as THREE from 'three'
import { settle } from '../closeup'
import { HELD, TILT } from './forging'
import { BENT, BROKEN, CRACKED, SCRAPED } from './dents'
import { glyphs, STAMP } from './plates'

const SHARP = 8
const HIGH = 0.05
export const GEARED = 2.4

type Shader = THREE.WebGLProgramParametersWithUniforms

export const MELT = [27.4, 30.4] as const
export const eye = { value: new THREE.Vector2() }

const MELTED = `float melted = clamp((vAway - ${MELT[0].toFixed(1)}) / ${(MELT[1] - MELT[0]).toFixed(1)}, 0.0, 1.0);
float speckled = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));`

export function melting(shader: Shader, far = false) {
  shader.uniforms.eye = eye
  shader.vertexShader = shader.vertexShader.replace('void main() {', 'uniform vec2 eye;\nvarying float vAway;\nvoid main() {').replace('#include <begin_vertex>', `#include <begin_vertex>
    vAway = 0.0;
    #ifdef USE_INSTANCING
    if (instanceMatrix[3].xz != vec2(0.0)) vAway = distance(instanceMatrix[3].xz, eye);
    #endif`)
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', `varying float vAway;\nvoid main() {\n${MELTED}\nif (speckled ${far ? '>=' : '<'} melted) discard;`)
}

const varied = (shader: Shader, names: string, vertex: string, extra = '') => {
  shader.vertexShader = shader.vertexShader.replace('void main() {', `${names}\n${extra}\nvoid main() {`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`)
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${names}\nvoid main() {`)
}

const DIRT = `float grain(vec2 at) { return fract(sin(dot(at, vec2(41.3, 289.1))) * 43758.5453); }
float cloud(vec2 at) { vec2 cell = floor(at), t = fract(at); t *= t * (3.0 - 2.0 * t); return mix(mix(grain(cell), grain(cell + vec2(1.0, 0.0)), t.x), mix(grain(cell + vec2(0.0, 1.0)), grain(cell + 1.0), t.x), t.y); }`

const NAMES = 'varying vec3 vWhere;\nvarying float vSeed;\nvarying float vHurt;\nvarying float vOpen;'

const SEED = `vWhere = transformed;
vSeed = mark.x;
vHurt = mark.y;
vOpen = color.g;`

const sized = (long: number, half: number, high: number) => ({ value: new THREE.Vector3(long / 2, half, high) })

const soiled = (shader: Shader, much: number) => {
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `${DIRT}\nvoid main() {`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float low = smoothstep(0.72, 0.16, vWhere.y);
      float used = fract(vSeed * 57.31);
      float patchy = cloud(vWhere.zy * vec2(5.0, 9.0) + vWhere.x);
      float dirt = (low * low * (0.35 + 0.65 * patchy) * (0.2 + 0.8 * used) + smoothstep(0.7, 1.0, used) * (0.1 + 0.3 * patchy * smoothstep(1.3, 0.5, vWhere.y))) * ${much.toFixed(2)};
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.17, 0.135) * (0.45 + 0.55 * vOpen), dirt);
      roughnessFactor = mix(roughnessFactor, 0.95, dirt);`)
}

export function lacquer(carved: THREE.Texture | null, coat: THREE.Texture | null, [long, half, high]: number[]) {
  const girth = sized(long, half, high)
  const paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.35, normalMap: carved, map: coat })
  if (carved) carved.anisotropy = SHARP
  if (coat) coat.anisotropy = SHARP
  return settle(paint, 'car paint', (shader) => {
    melting(shader)
    shader.uniforms.girth = girth
    varied(shader, `${NAMES}\nvarying float vBent;`, `${SEED}\nvBent = mark.y > 0.0 ? dented(transformed, bruise) : 0.0;`, `attribute vec2 mark;\n${BENT}`)
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 bruise = objectNormal;\nif (mark.y > 0.0) { vec3 held = position; dented(held, objectNormal); }')
    soiled(shader, 0.75)
    shader.fragmentShader = shader.fragmentShader.replace('float dirt = (', `${SCRAPED}\nfloat dirt = (`)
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
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= gap * smoothstep(0.1, 0.75, vOpen) * (1.0 - dirt * 0.9) * (1.0 - scraped);')
  }) as THREE.MeshPhysicalMaterial
}

const TURN = `if (hub > ${(HELD / 2).toFixed(1)}) {
  float s = sin(-spun.y * ${GEARED.toFixed(2)}), c = cos(spun.y * ${GEARED.toFixed(2)});
  const mat3 lean = mat3(1.0, 0.0, 0.0, 0.0, ${Math.cos(TILT).toFixed(5)}, ${Math.sin(TILT).toFixed(5)}, 0.0, ${(-Math.sin(TILT)).toFixed(5)}, ${Math.cos(TILT).toFixed(5)});
  WHAT = lean * mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0) * transpose(lean) * (WHAT - helm * AT) + helm * AT;
} else if (hub != 0.0) {
  float s = sin(spun.x), c = cos(spun.x), high = nave.y;
  WHAT.yz = mat2(c, s, -s, c) * (WHAT.yz - vec2(high, hub) * AT) + vec2(high, hub) * AT;
  if (hub > 0.0 && spun.y != 0.0) {
    float t = sin(spun.y), d = cos(spun.y);
    vec2 middle = vec2(sign(position.x) * nave.x, hub) * AT;
    WHAT.xz = mat2(d, -t, t, d) * (WHAT.xz - middle) + middle;
  }
}`

const READABLE = `float dim = dot(diffuseColor.rgb, vec3(0.333));
diffuseColor.rgb += vec3(0.042, 0.042, 0.043) * max(smoothstep(0.003, 0.008, dim) * smoothstep(0.09, 0.03, dim) * (1.0 - step(0.1, use.y)), abs(vRim));
if (vRim > 0.5) use.y *= 0.45;`

export function fittings(nave: [number, number, number], [long, half, high]: number[], helm: [number, number, number], mixed: boolean) {
  const girth = sized(long, half, high)
  const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })
  const turned = (what: string, at: string) => TURN.replaceAll('WHAT', what).replaceAll('AT', at)
  return settle(trim, 'car trim', (shader) => {
    melting(shader)
    Object.assign(shader.uniforms, { girth, helm: { value: new THREE.Vector3(...helm) }, nave: { value: new THREE.Vector2(nave[0], nave[1]) }, mixed: { value: Number(mixed) }, glyphs: { value: glyphs() } })
    shader.vertexShader = shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${turned('objectNormal', '0.0')}\nvec3 bruise = objectNormal;\nif (mark.y > 0.0 && hub == 0.0) { vec3 held = position; dented(held, objectNormal); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${turned('transformed', '1.0')}`)
    varied(shader, `${NAMES}\nvarying vec2 vUse;\nvarying float vRim;`, `${SEED}\nvUse = uv;\nvRim = hub != 0.0 && hub < ${(HELD / 2).toFixed(1)} ? (uv.y > 0.1 ? 1.0 : -step(0.005, color.g)) : 0.0;\nif (mark.y > 0.0 && hub == 0.0) dented(transformed, bruise);`, `attribute float hub;\nattribute vec2 spun;\nattribute vec2 mark;\nuniform vec2 nave;\nuniform vec3 helm;\n${BENT}`)
    soiled(shader, 0.35)
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform float mixed;\nuniform vec3 girth;\n${STAMP}\nvoid main() {`)
      .replace('float used = ', `vec2 use = vUse;
      if (use.x > 5.0) {
        diffuseColor.rgb = stamped(vec2(use.x - 10.0, use.y), vSeed);
        use = vec2(0.45, 0.0);
      }
      if (vRim > 0.5 && mixed > 0.5) {
        float finish = fract(vSeed * 91.7);
        diffuseColor.rgb *= finish < 0.45 ? 1.0 : finish < 0.68 ? 0.6 : finish < 0.82 ? 0.3 : 1.2;
        use.x *= finish < 0.82 ? 1.0 : 0.55;
      }
      ${BROKEN}
      ${READABLE}
      roughnessFactor *= use.x;
      float used = `)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= use.y * (1.0 - dirt);')
  })
}

export function pane([long, half, high]: number[]) {
  const girth = sized(long, half, high)
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.03, metalness: 0, transparent: true })
  return settle(glass, 'car glass', (shader) => {
    melting(shader)
    shader.uniforms.girth = girth
    varied(shader, NAMES, `${SEED}\nif (mark.y > 0.0) dented(transformed, bruise);`, `attribute vec2 mark;\n${BENT}`)
    shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 bruise = objectNormal;')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `uniform vec3 girth;\n${DIRT}\n${CRACKED}\nvoid main() {`).replace(
      '#include <opaque_fragment>',
      `float glance = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
      diffuseColor.a = mix(vColor.a, 1.0, glance * 0.75);
      outgoingLight += reflectedLight.indirectSpecular * (0.5 + glance * 0.6);
      if (vHurt > 0.0) {
        float shattered = cracked(vColor.r > 0.3);
        outgoingLight = mix(outgoingLight, vec3(0.5, 0.53, 0.54) * (0.25 + dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.33)) + dot(reflectedLight.indirectSpecular, vec3(4.0))), shattered);
        diffuseColor.a = max(diffuseColor.a, shattered * 0.9);
      }
      #include <opaque_fragment>`,
    )
  }) as THREE.MeshStandardMaterial
}

export function distant(coat: THREE.Texture | null) {
  const all = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, map: coat, envMapIntensity: 1.6 })
  return settle(all, 'car far', (shader) => {
    melting(shader, true)
    varied(shader, `${NAMES}\nvarying vec2 vUse;\nvarying float vTint;`, `${SEED}\nvUse = uv;\nvTint = tint;`, 'attribute vec2 mark;\nattribute float tint;')
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = mix(color.rgb, vColor.rgb, tint);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', '#ifdef USE_MAP\nif (vTint > 0.5) diffuseColor *= texture2D(map, vMapUv) * 1.12;\n#endif')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nvec2 use = mix(vUse, vec2(0.14, 0.18), vTint);\nroughnessFactor *= use.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= use.y;')
    soiled(shader, 0.6)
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

export function shadow() {
  const soft = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, side: THREE.DoubleSide })
  soft.onBeforeCompile = (shader) => melting(shader)
  return soft
}
