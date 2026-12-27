import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { closeup } from '../closeup'
import { surroundings } from '../surroundings'

export type Line = [z: number, y: number, round?: number][]
export type Section = [z: number, y: number, tall: number, wide: number]
export type Spot3 = [x: number, y: number, z: number]
type Edge = 'box' | 'plate' | null

const MM = 0.001

function canvas(size: number, paint: (pen: CanvasRenderingContext2D) => void, color = false) {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = size
  paint(sheet.getContext('2d')!)
  const texture = new THREE.CanvasTexture(sheet)
  if (color) texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 8
  return texture
}

const speckle = (low: number, high: number, streaks: number) =>
  canvas(512, (pen) => {
    const image = pen.createImageData(512, 512)
    for (let i = 0; i < image.data.length; i += 4) {
      const shade = low + Math.random() * (high - low)
      image.data.set([shade, shade, shade, 255], i)
    }
    pen.putImageData(image, 0, 0)
    for (let i = 0; i < 26; i++) {
      const [x, y, size] = [Math.random() * 512, Math.random() * 512, 30 + Math.random() * 90]
      const cloud = pen.createRadialGradient(x, y, 0, x, y, size)
      const shade = Math.random() < 0.5 ? 40 : 255
      cloud.addColorStop(0, `rgba(${shade}, ${shade}, ${shade}, 0.13)`)
      cloud.addColorStop(1, `rgba(${shade}, ${shade}, ${shade}, 0)`)
      pen.fillStyle = cloud
      pen.fillRect(0, 0, 512, 512)
    }
    for (let i = 0; i < streaks; i++) {
      const [x, y] = [Math.random() * 512, Math.random() * 512]
      const shade = Math.random() < 0.4 ? 70 : 250
      pen.strokeStyle = `rgba(${shade}, ${shade}, ${shade}, ${0.05 + Math.random() * 0.2})`
      pen.lineWidth = 0.4 + Math.random() * 0.8
      pen.beginPath()
      pen.moveTo(x, y)
      pen.lineTo(x + Math.random() * 70 - 10, y + Math.random() * 12 - 6)
      pen.stroke()
    }
  })

const diamonds = () =>
  canvas(256, (pen) => {
    const image = pen.createImageData(256, 256)
    for (let i = 0; i < 256 * 256; i++) {
      const [x, y] = [i % 256, Math.floor(i / 256)]
      const [a, b] = [(x + y) % 16, (x - y + 256) % 16]
      const shade = Math.min(a, 16 - a, b, 16 - b) * 32
      image.data.set([shade, shade, shade, 255], i * 4)
    }
    pen.putImageData(image, 0, 0)
  })

const make = (color: string, roughness: number, metalness: number, shine = 1.6) => new THREE.MeshStandardMaterial({ color, roughness, metalness, vertexColors: true, envMapIntensity: shine })
const PAINT = {
  BLUED: make('#1d1e22', 0.27, 0.92, 2.1),
  PARK: make('#3b3d3b', 0.5, 0.85, 1.7),
  DARK: make('#2a2b2d', 0.42, 0.85, 1.9),
  STEEL: make('#77777b', 0.38, 0.92, 1.8),
  STAINLESS: make('#66676a', 0.22, 0.96, 1.7),
  POLYMER: make('#26272a', 0.78, 0),
  TAN: make('#7d6c50', 0.85, 0),
  GREEN: make('#3a402d', 0.82, 0),
  OLIVE: make('#4c4e34', 0.72, 0.15),
  BAKELITE: make('#40180d', 0.36, 0),
  RUBBER: make('#1b1b1c', 0.95, 0),
  HOLE: make('#070708', 1, 0, 0),
  BRASS: make('#c99a45', 0.34, 0.95, 2),
  COPPER: make('#a9623c', 0.36, 0.95, 2),
  WALNUT: make('#6b4128', 0.44, 0, 1),
  BEECH: make('#8f6440', 0.46, 0, 1),
  LAMINATE: make('#8a4a28', 0.36, 0, 1),
  WALNUT_CHECK: make('#4e301f', 0.6, 0, 1),
  BLACK_CHECK: make('#232326', 0.8, 0),
  BROWN_CHECK: make('#3b2318', 0.55, 0, 1),
  RED: make('#97261c', 0.55, 0),
  GLASS: make('#33456f', 0.06, 0.9),
  SMOKE: Object.assign(make('#5d5038', 0.3, 0), { transparent: true, opacity: 0.86 }),
}
export type Paint = keyof typeof PAINT
export const { BLUED, PARK, DARK, STEEL, STAINLESS, POLYMER, TAN, GREEN, OLIVE, BAKELITE, RUBBER, HOLE, BRASS, COPPER, WALNUT, BEECH, LAMINATE, WALNUT_CHECK, BLACK_CHECK, BROWN_CHECK, RED, GLASS, SMOKE } = PAINT
export const LENS = Object.assign(make('#9fc3ff', 0.05, 0), { transparent: true, opacity: 0.07, depthWrite: false })
export const GLOW = new THREE.MeshBasicMaterial({ color: '#ff2a1a', side: THREE.DoubleSide })

const WORN = new Map<THREE.Material, number>([[BLUED, 3.2], [PARK, 1.2], [DARK, 2], [STEEL, 0.7], [STAINLESS, 0.25], [POLYMER, 0.6], [TAN, 0.3], [GREEN, 0.5], [OLIVE, 1], [WALNUT, 0.35], [BEECH, 0.35], [LAMINATE, 0.35], [BAKELITE, 0.6]])

const CHIPPED = new Map<THREE.Material, number>([[BLUED, 0.8], [DARK, 0.8], [PARK, 0.85], [OLIVE, 1], [STEEL, 0.4], [STAINLESS, 0.35]])

const WOOD = new Set<THREE.Material>([WALNUT, BEECH, LAMINATE])

const ROUGH = `
float grit(vec3 at) { return fract(sin(dot(at, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float rough(vec3 at) {
  vec3 cell = floor(at), part = fract(at);
  part = part * part * (3.0 - 2.0 * part);
  return mix(
    mix(mix(grit(cell), grit(cell + vec3(1, 0, 0)), part.x), mix(grit(cell + vec3(0, 1, 0)), grit(cell + vec3(1, 1, 0)), part.x), part.y),
    mix(mix(grit(cell + vec3(0, 0, 1)), grit(cell + vec3(1, 0, 1)), part.x), mix(grit(cell + vec3(0, 1, 1)), grit(cell + vec3(1, 1, 1)), part.x), part.y),
    part.z);
}`

const UNEVEN = `
vec3 across = dFdx(-vViewPosition), upward = dFdy(-vViewPosition);
vec3 one = cross(upward, normal), two = cross(normal, across);
float area = dot(across, one);
normal = normalize(abs(area) * normal - sign(area) * (dFdx(uneven) * one + dFdy(uneven) * two));`

function chipped(shader: { vertexShader: string; fragmentShader: string }, material: THREE.Material) {
  const grime = (material === STAINLESS ? 0.22 : material === STEEL ? 0.45 : 1).toFixed(2)
  const [amount, share] = [WORN.get(material) ?? 1, CHIPPED.get(material)!]
  shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vMade;\nvoid main() {\nvMade = position * 1000.0;')
  shader.fragmentShader = shader.fragmentShader
    .replace(
      'void main() {',
      `varying vec3 vMade;
      ${ROUGH}
      void main() {
        float handled = rough(vMade * vec3(0.045, 0.06, 0.03));
        float broken = rough(vMade * 0.5) * 0.55 + rough(vMade * vec3(1.7, 1.7, 0.8)) * 0.45;
        float sharp = length(fwidth(normalize(vNormal))) / max(length(fwidth(vViewPosition)), 0.00001);
        float worn = clamp((vColor.r - 1.0) / ${amount.toFixed(2)} * 1.6, 0.0, 1.0) * (1.0 - smoothstep(20.0, 60.0, sharp) * (1.0 - smoothstep(180.0, 320.0, sharp))) * ${share.toFixed(2)} * (0.42 + handled * 0.8);
        float scuff = smoothstep(0.80, 0.86, rough(vMade * vec3(0.9, 2.4, 0.16))) * smoothstep(0.55, 0.8, handled) * 0.16;
        float hair = 0.0;
        for (int i = 0; i < 3; i++) {
          float turn = 0.5 + float(i) * 0.9;
          vec3 way = vec3(vMade.x + vMade.y * cos(turn) - vMade.z * sin(turn), vMade.y * sin(turn) + vMade.z * cos(turn), float(i) * 17.0);
          hair = max(hair, smoothstep(0.86, 0.93, rough(vec3(way.x * 3.2, way.y * 0.07, way.z))) * smoothstep(0.5, 0.75, rough(vec3(way.x * 0.11, way.y * 0.05, way.z + 5.0))));
        }
        float bare = max(smoothstep(-0.12, 0.2, worn - broken * 0.92) * 0.75, max(scuff, hair * 0.3));
        float mottle = rough(vMade * 0.12) * 0.6 + rough(vMade * 0.4) * 0.4;
        float dusty = smoothstep(0.45, 0.85, rough(vMade * vec3(0.05, 0.08, 0.03) + 60.0) * 0.6 + mottle * 0.4) * (1.0 - bare);`,
    )
    .replace('#include <color_fragment>', `diffuseColor.rgb = mix(mix(diffuseColor.rgb * mix(1.0, 0.55 + mottle * 0.9, ${grime}), vec3(0.085, 0.078, 0.064), dusty * 0.5 * ${grime}), vec3(0.3, 0.29, 0.275), bare);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (1.5 - handled * 0.6 - mottle * 0.45) + dusty * 0.22 * ${grime}, 0.3, bare);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nfloat uneven = rough(vMade * vec3(0.05, 0.07, 0.035)) * 0.00042 + rough(vMade * 0.22) * 0.00005 + rough(vMade * 1.3) * 0.00001 - bare * 0.00002 - hair * 0.00001;${UNEVEN}`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor * (1.0 - dusty * 0.35 * ${grime}), 0.95, bare);`)
}

function grained(shader: { vertexShader: string; fragmentShader: string }, material: THREE.Material) {
  const ply = material === LAMINATE
  shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vMade;\nvoid main() {\nvMade = position * 1000.0;')
  shader.fragmentShader = shader.fragmentShader
    .replace(
      'void main() {',
      `varying vec3 vMade;
      ${ROUGH}
      void main() {
        vec3 log = vColor.b < 0.5 ? vec3(vMade.x, vMade.z, vMade.y) : vMade;
        vec3 bent = log + vec3(rough(log * vec3(0.03, 0.03, 0.011)) * 13.0, rough(log * vec3(0.02, 0.03, 0.013) + 40.0) * 13.0, 0.0);
        float rings = 0.5 + 0.5 * sin(length(bent.xy * vec2(0.5, 1.0) + vec2(9.0, 31.0)) * 1.55);
        float fibre = rough(bent * vec3(1.5, 1.5, 0.035)) * 0.55 + rough(bent * vec3(4.2, 4.2, 0.09)) * 0.45;
        float pores = smoothstep(0.66, 0.82, rough(bent * vec3(3.4, 3.4, 0.14) + 90.0));
        float oily = rough(log * vec3(0.03, 0.04, 0.016) + 20.0);
        float dent = smoothstep(0.83, 0.9, rough(log * vec3(0.24, 0.24, 0.1) + 70.0));
        ${ply ? 'float layer = step(0.5, fract(vMade.x / 3.0)); rings = mix(rings, layer, 0.65);' : ''}`,
    )
    .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.r * mix(0.62, 1.22, rings * 0.42 + fibre * 0.58) * (1.0 - pores * 0.42) * mix(0.72, 1.1, oily) * (1.0 - dent * 0.35);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), (1.0 - oily) * 0.25);')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * mix(0.78, 1.3, oily) + pores * 0.2 + fibre * 0.08, 0.2, 1.0);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nfloat uneven = rough(log * vec3(0.05, 0.05, 0.02)) * 0.0004 - pores * 0.00005 - dent * 0.0002 + fibre * 0.00002;${UNEVEN}`)
}

function shaded(material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, closeup)
    if (CHIPPED.has(material)) chipped(shader, material)
    if (WOOD.has(material)) grained(shader, material)
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec4 vClose;\nuniform mat4 closeMatrix;\nvoid main() {')
      .replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\nvClose = closeMatrix * (modelMatrix * vec4(transformed, 1.0) + vec4(normalize(inverseTransformDirection(transformedNormal, viewMatrix)) * 0.0025, 0.0));')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `varying vec4 vClose;
        uniform sampler2D closeDepth;
        float shadeClose() {
          if (any(greaterThan(abs(vClose.xyz - 0.5), vec3(0.5)))) return 1.0;
          float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
          float lit = 0.0;
          for (int i = 0; i < 10; i++) {
            float angle = turn + float(i) * 2.3999632;
            lit += step(vClose.z - 0.0005, texture2D(closeDepth, vClose.xy + vec2(cos(angle), sin(angle)) * sqrt((float(i) + 0.5) / 10.0) * 0.0011).x);
          }
          return lit / 10.0;
        }
        void main() {`,
      )
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= shadeClose();'))
  }
  material.customProgramCacheKey = () => (CHIPPED.has(material) ? `gun ${WORN.get(material)}` : WOOD.has(material) ? `wood ${material === LAMINATE}` : 'gun')
}

let dressed = false

export function dress() {
  if (dressed) return
  dressed = true
  const [metal, rough, grit, check] = [speckle(165, 230, 220), speckle(120, 255, 40), speckle(90, 255, 0), diamonds()]
  check.repeat.set(4.5, 4.5)
  for (const material of [BLUED, DARK, STEEL, STAINLESS, BRASS, COPPER]) Object.assign(material, { roughnessMap: metal, bumpMap: metal, bumpScale: 0.09 })
  for (const material of [PARK, OLIVE]) Object.assign(material, { roughnessMap: rough, bumpMap: rough, bumpScale: 0.22 })
  for (const material of [POLYMER, TAN, GREEN, RUBBER]) Object.assign(material, { bumpMap: grit, bumpScale: 0.5 })
  for (const material of [WALNUT_CHECK, BLACK_CHECK, BROWN_CHECK]) Object.assign(material, { bumpMap: check, bumpScale: 2.2, map: check })
  for (const material of [WALNUT_CHECK, BLACK_CHECK, BROWN_CHECK]) material.color.multiplyScalar(1.7)
  for (const material of [...Object.values(PAINT)]) {
    shaded(material)
    surroundings.materials.add(material)
  }
}

const [GILT, INK]: [THREE.Material[], THREE.Material[]] = [[BLUED, PARK, STAINLESS, POLYMER, TAN, GREEN, OLIVE], [DARK, STEEL, RUBBER, WALNUT, BEECH, LAMINATE, BAKELITE, WALNUT_CHECK, BLACK_CHECK, BROWN_CHECK]]
const plated = new Map<THREE.Material, THREE.Material>()

export function gilded(plain: THREE.Material) {
  const gold = GILT.includes(plain)
  if (!gold && !INK.includes(plain)) return plain
  const known = plated.get(plain)
  if (known) return known
  const material = (plain as THREE.MeshStandardMaterial).clone()
  material.color.set(gold ? '#d8992b' : '#17161a')
  Object.assign(material, gold ? { roughness: 0.24, metalness: 1, envMapIntensity: 2.2 } : { roughness: 0.34, metalness: 0.5, envMapIntensity: 1.8 })
  shaded(material)
  surroundings.materials.add(material)
  plated.set(plain, material)
  return material
}

interface Notes {
  edge?: Edge
  upright?: boolean
  rubbed?: (x: number, y: number, z: number) => number
}

export const shaped = (geometry: THREE.BufferGeometry, material: THREE.Material, notes: Notes = {}) => Object.assign(new THREE.Mesh(geometry, material), { userData: notes })

function level(geometry: THREE.BufferGeometry, axis: 'x' | 'z') {
  const [spots, facing] = [geometry.getAttribute('position'), geometry.getAttribute('normal')]
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < spots.count; i += 3) {
    a.fromBufferAttribute(spots, i)
    b.fromBufferAttribute(spots, i + 1).sub(a)
    c.fromBufferAttribute(spots, i + 2).sub(a)
    b.cross(c).normalize()
    if (Math.abs(b[axis]) < 0.999) continue
    for (let k = 0; k < 3; k++) facing.setXYZ(i + k, b.x, b.y, b.z)
  }
  return geometry
}

function outline(line: Line, path: THREE.Path) {
  const count = line.length
  line.forEach(([z, y, round = 0], i) => {
    if (!round) {
      if (i) path.lineTo(z, y)
      else path.moveTo(z, y)
      return
    }
    const [before, after] = [line[(i + count - 1) % count], line[(i + 1) % count]]
    const cut = ([oz, oy]: number[]) => {
      const far = Math.hypot(oz - z, oy - y)
      const share = Math.min(0.48, round / far)
      return [z + (oz - z) * share, y + (oy - y) * share] as const
    }
    const [from, to] = [cut(before as number[]), cut(after as number[])]
    if (i) path.lineTo(...from)
    else path.moveTo(...from)
    path.quadraticCurveTo(z, y, ...to)
  })
  path.closePath()
  return path
}

interface Cut {
  bevel?: number
  holes?: Line[]
  x?: number
  upright?: boolean
}

export function plate(line: Line, thick: number, material: THREE.Material, { bevel = 1.2, holes = [], x = 0, upright = false }: Cut = {}) {
  const shape = outline(line, new THREE.Shape()) as THREE.Shape
  shape.holes.push(...holes.map((hole) => outline(hole, new THREE.Path())))
  const depth = Math.max(0.2, thick - bevel * 2)
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelOffset: -bevel * 0.85, bevelSegments: 2, curveSegments: 6 })
  geometry.translate(0, 0, -depth / 2).rotateY(-Math.PI / 2).translate(x, 0, 0).scale(MM, MM, MM)
  return shaped(level(toCreasedNormals(geometry, 0.6), 'x'), material, { edge: 'plate', upright })
}

export function beam(line: [x: number, y: number, round?: number][], from: number, to: number, material: THREE.Material, bevel = 0) {
  const shape = outline(line as Line, new THREE.Shape()) as THREE.Shape
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: to - from - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 6 })
  geometry.translate(0, 0, from + bevel).scale(MM, MM, MM)
  return shaped(level(toCreasedNormals(geometry, 0.6), 'z'), material, { edge: 'plate' })
}

export const bar = (half: [x: number, y: number, round?: number][], from: number, to: number, material: THREE.Material, bevel = 0.8) => beam([...half, ...[...half].reverse().filter(([x]) => x > 0.01).map(([x, y, round]) => [-x, y, round] as [number, number, number?])], from, to, material, bevel)

export const flute = (from: number, to: number, y: number, radius: number, count: number, size: number, material: THREE.Material = HOLE, turn = 0) => Array.from({ length: count }, (_, i) => {
  const angle = turn + (i / count) * Math.PI * 2
  return rod(from, to, y + Math.sin(angle) * radius, size, material, Math.cos(angle) * radius, 10)
})

export function strap(points: [z: number, y: number][], thick: number, wide: number, material: THREE.Material, x = 0, bevel = Math.min(thick, wide) * 0.28) {
  const curve = new THREE.CatmullRomCurve3(points.map(([z, y]) => new THREE.Vector3(z, y, 0)), false, 'centripetal')
  const count = points.length * 6
  const sides: [Line, Line] = [[], []]
  for (let i = 0; i <= count; i++) {
    const [at, way] = [curve.getPoint(i / count), curve.getTangent(i / count)]
    sides[0].push([at.x - way.y * thick / 2, at.y + way.x * thick / 2])
    sides[1].unshift([at.x + way.y * thick / 2, at.y - way.x * thick / 2])
  }
  return plate([...sides[0], ...sides[1]], wide, material, { x, bevel })
}

export function lathe(line: [z: number, radius: number][], material: THREE.Material, { y = 0, x = 0, sides = 28 } = {}) {
  const wall = [[line[0][0], 0], ...line, [line[line.length - 1][0], 0]].map(([z, radius]) => new THREE.Vector2(radius, z))
  const geometry = new THREE.LatheGeometry(wall, sides).rotateX(Math.PI / 2)
  const spots = geometry.getAttribute('position')
  for (let i = 0; i < spots.count; i++) spots.setZ(i, spots.getZ(i))
  geometry.translate(x, y, 0).scale(MM, MM, MM)
  return shaped(toCreasedNormals(turned(geometry), 0.5), material)
}

function turned(geometry: THREE.BufferGeometry) {
  geometry.computeBoundingBox()
  const [spots, index] = [geometry.getAttribute('position'), geometry.index!]
  const normal = geometry.getAttribute('normal')
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3())
  let away = 0
  for (let i = 0; i < index.count; i += 3) {
    a.fromBufferAttribute(spots, index.getX(i))
    b.fromBufferAttribute(spots, index.getX(i + 1)).sub(a)
    c.fromBufferAttribute(spots, index.getX(i + 2)).sub(a)
    const middle = geometry.boundingBox!.getCenter(new THREE.Vector3())
    n.set(a.x - middle.x, a.y - middle.y, 0)
    away += b.cross(c).dot(n)
  }
  if (away < 0) {
    const order = index.array
    for (let i = 0; i < order.length; i += 3) [order[i], order[i + 1]] = [order[i + 1], order[i]]
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i))
  }
  return geometry
}

export function hoop(from: number, to: number, outer: number, inner: number, material: THREE.Material, y = 0, x = 0) {
  const wall = [[inner, from], [outer, from], [outer, to], [inner, to], [inner, from]].map(([radius, z]) => new THREE.Vector2(radius, z))
  const geometry = turned(new THREE.LatheGeometry(wall, 32).rotateX(Math.PI / 2).translate(x, y, 0).scale(MM, MM, MM))
  return shaped(toCreasedNormals(geometry, 0.5), material)
}

export function loft(sections: Section[], material: THREE.Material, square = 2.6, notes: Notes = {}) {
  const around = 32
  const path = new THREE.CatmullRomCurve3(sections.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal')
  const size = new THREE.CatmullRomCurve3(sections.map(([z, , tall, wide]) => new THREE.Vector3(wide, tall, z)), false, 'centripetal')
  const steps = (sections.length - 1) * 6
  const spots: number[] = []
  const faces: number[] = []
  for (let i = 0; i <= steps; i++) {
    const [middle, half] = [path.getPoint(i / steps), size.getPoint(i / steps)]
    for (let k = 0; k < around; k++) {
      const angle = (k / around) * Math.PI * 2
      const [c, s] = [Math.cos(angle), Math.sin(angle)]
      spots.push(Math.sign(c) * Math.abs(c) ** (2 / square) * half.x * MM, (middle.y + Math.sign(s) * Math.abs(s) ** (2 / square) * half.y) * MM, middle.z * MM)
    }
  }
  const backward = sections[0][0] > sections[sections.length - 1][0]
  const face = (a: number, b: number, c: number) => faces.push(...(backward ? [a, c, b] : [a, b, c]))
  for (let i = 0; i < steps; i++) {
    for (let k = 0; k < around; k++) {
      const [a, b] = [i * around + k, i * around + ((k + 1) % around)]
      face(a, b, a + around)
      face(b, b + around, a + around)
    }
  }
  for (const [ring, flip] of [[0, true], [steps, false]] as const) {
    for (let k = 1; k < around - 1; k++) {
      const [a, b, c] = [ring * around, ring * around + k, ring * around + k + 1]
      if (flip) face(a, c, b)
      else face(a, b, c)
    }
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)).setIndex(faces)
  geometry.computeVertexNormals()
  return shaped(toCreasedNormals(geometry, 0.9), material, notes)
}

export function grip(material: THREE.Material, long = 112, lean = 0.3, sections?: Section[]) {
  const mesh = loft(sections ?? [[-14, 4, 25, 14.5], [12, 2, 21, 14.5], [32, -6, 22.5, 15.5], [58, -12, 21.5, 16], [85, -21, 23.5, 16.5], [long - 4, -long * lean, 25, 16], [long, -long * lean, 23, 14]], material, 3, { upright: true })
  mesh.rotation.x = Math.PI / 2
  return mesh
}

export function box(wide: number, tall: number, deep: number, [x, y, z]: Spot3, material: THREE.Material, round = 1.2) {
  const mesh = shaped(new RoundedBoxGeometry(wide * MM, tall * MM, deep * MM, 2, Math.min(round, wide / 2.1, tall / 2.1, deep / 2.1) * MM), material, { edge: 'box' })
  mesh.position.set(x * MM, y * MM, z * MM)
  return mesh
}

export function rod(from: number, to: number, y: number, radius: number, material: THREE.Material, x = 0, sides = 20) {
  const soft = Math.min(radius * 0.25, 0.8)
  return lathe([[from, radius - soft], [from + soft, radius], [to - soft, radius], [to, radius - soft]], material, { y, x, sides })
}

export function pin(y: number, z: number, radius: number, wide: number, material: THREE.Material = STEEL, x = 0) {
  const soft = Math.min(0.6, radius * 0.25)
  const half = wide / 2
  const geometry = new THREE.LatheGeometry([[0, -half], [radius - soft, -half], [radius, soft - half], [radius, half - soft], [radius - soft, half], [0, half]].map(([r, h]) => new THREE.Vector2(r, h)), 20)
  return shaped(toCreasedNormals(geometry.rotateZ(Math.PI / 2).translate(x, y, z).scale(MM, MM, MM), 0.5), material)
}

export const screw = (y: number, z: number, radius: number, side: number, material: THREE.Material = STEEL) => {
  const slot = box(0.5, radius * 0.32, radius * 1.7, [side + Math.sign(side) * 0.62, y, z], HOLE, 0.1)
  slot.rotation.x = y * 1.7 + z
  return [pin(y, z, radius, 1.6, material, side), slot]
}
export const screws = (y: number, z: number, radius: number, half: number, material: THREE.Material = STEEL) => [...screw(y, z, radius, half, material), ...screw(y, z, radius, -half, material)]

export function trigger(y: number, z: number, material: THREE.Material = STEEL) {
  return strap([[z - 2, y + 10], [z, y + 2], [z - 1, y - 7], [z + 5, y - 15]], 4, 7, material)
}

export const guard = (back: number, front: number, top: number, drop: number, material: THREE.Material = BLUED, wide = 11, lift = 0) => strap([[back, top], [back + 3, top - drop * 0.62], [back + (front - back) * 0.28, top - drop], [front - (front - back) * 0.24, top - drop + 1], [front - 1, top - drop * 0.55 + lift * 0.5], [front, top + lift]], 3, wide, material)

export function magazine(z: number, top: number, deep: number, long: number, sweep: number, thick: number, material: THREE.Material, ribs = 2) {
  const at = (t: number): [number, number] => [z + sweep * t * t, top - long * t]
  const steps = Array.from({ length: 11 }, (_, i) => at(i / 10))
  const outlineOf = (front: number, back: number, from = 0, to = 11): Line => [...steps.slice(from, to).map(([x, y]): [number, number] => [x + back, y]), ...steps.slice(from, to).reverse().map(([x, y]): [number, number] => [x + front, y])]
  const foot = at(1)
  const lines = Array.from({ length: ribs }, (_, i) => -deep / 2 + (deep / (ribs + 1)) * (i + 1))
  const slope = Math.atan2(2 * sweep, long)
  const base = box(thick + 5, 7, deep + 6, [0, foot[1], foot[0]], material, 1.4)
  base.rotation.x = -slope
  return [plate(outlineOf(deep / 2, -deep / 2), thick, material, { bevel: 2 }), ...lines.map((line) => plate(outlineOf(line + 3, line - 3, 3, 10), thick + 1.8, material, { bevel: 0.8 })), base]
}

export const ridges = (count: number, from: number, step: number, wide: number, tall: number, y: number, material: THREE.Material = HOLE, deep = 2, x = 0) => Array.from({ length: count }, (_, i) => box(wide, tall, deep, [x, y, from + i * step], material, 0.5))

export function rail(from: number, to: number, y: number) {
  const count = Math.floor((to - from) / 10)
  return [bar([[7.5, y - 5], [7.5, y - 1], [10.6, y + 1.5], [8.5, y + 3.4]], from, to, DARK, 0.4), ...Array.from({ length: count }, (_, i) => bar([[7.5, y + 3.2], [8.6, y + 3.2], [7.6, y + 5.6, 0.6]], from + i * 10 + 2, from + i * 10 + 7.4, DARK, 0.4))]
}

export const bore = (z: number, y: number, radius: number, material = HOLE) => shaped(new THREE.CircleGeometry(radius * MM, 24).translate(0, y * MM, (z + 0.3) * MM), material)
export const slots = (count: number, from: number, step: number, y: number, side: number, tall = 10, deep = 24) => [-1, 1].flatMap((turn) => Array.from({ length: count }, (_, i) => box(2.6, tall, deep, [turn * side, y, from + i * step], HOLE, tall / 2.2)))

const stamps = new Map<string, THREE.Material>()

export function stamp(words: string, side: number, y: number, z: number, tall: number, color = 'rgba(205, 205, 205, 0.5)') {
  const lines = words.split('\n')
  const wide = Math.max(...lines.map(({ length }) => length)) * 0.62
  const key = words + color
  if (!stamps.has(key)) {
    const sheet = document.createElement('canvas')
    sheet.width = 1024
    sheet.height = Math.max(32, Math.round((1024 / wide) * lines.length))
    const pen = sheet.getContext('2d')!
    const size = 1024 / wide
    pen.font = `600 ${size * 0.86}px "Arial Narrow", Arial, sans-serif`
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    lines.forEach((line, i) => {
      pen.fillStyle = 'rgba(0, 0, 0, 0.75)'
      pen.fillText(line, 512, (i + 0.5) * size, 1000)
      pen.fillStyle = color
      pen.fillText(line, 512 + size * 0.03, (i + 0.53) * size, 1000)
    })
    const map = new THREE.CanvasTexture(sheet)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    stamps.set(key, new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.6, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 }))
  }
  const geometry = new THREE.PlaneGeometry(wide * tall * MM, lines.length * tall * MM).rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2)
  const mesh = shaped(geometry, stamps.get(key)!)
  mesh.position.set((side + Math.sign(side) * 0.15) * MM, y * MM, z * MM)
  return mesh
}

export function engraved(words: string, y: number, z: number, tall: number, slope = 0) {
  const mesh = stamp(words, 1, 0, 0, tall, 'rgba(150, 150, 150, 0.32)')
  mesh.geometry.rotateY(-Math.PI / 2).rotateY(Math.PI).rotateX(Math.PI / 2 - slope)
  mesh.position.set(0, y * MM, z * MM)
  return mesh
}

export function pressed(from: number, to: number, bottom: number, top: number, half: number, ribs: number[], slope: number, drop: number, material: THREE.Material) {
  const around = 28
  const swell = (z: number) => Math.max(0, ...ribs.map((rib) => Math.exp(-(((z - rib) / 3.4) ** 4))))
  const fall = (z: number) => drop * Math.max(0, 1 - (z - from) / slope) ** 1.15
  const count = Math.round((to - from) / 1.6)
  const rows = Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count)
  const profile = (z: number, k: number) => {
    const angle = (k / (around - 1)) * Math.PI
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const [square, high] = [3, top - bottom - fall(z)]
    const lift = swell(z) * 1.5 * Math.min(1, s * 1.7)
    return [Math.sign(c) * Math.abs(c) ** (2 / square) * (half + lift * 0.5), bottom + s ** (2 / square) * (high + lift)]
  }
  const spots = rows.flatMap((z) => Array.from({ length: around }, (_, k) => [...profile(z, k), z])).flat()
  const faces: number[] = []
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k + 1 < around; k++) {
    const a = i * around + k
    faces.push(a, a + 1, a + around, a + 1, a + around + 1, a + around)
  }
  for (let k = 1; k + 1 < around; k++) {
    const last = (rows.length - 1) * around
    faces.push(0, k + 1, k, last, last + k, last + k + 1)
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)).setIndex(faces)
  geometry.scale(MM, MM, MM)
  const rubbed = (x: number, y: number, z: number) => {
    const crest = swell(z) * (y > bottom + 12 ? 0.75 : 0.2)
    const brow = Math.exp(-(((z - from - slope) / 2.6) ** 2)) * (y > bottom + 8 ? 0.8 : 0.3)
    const shoulder = Math.exp(-(((Math.abs(x) - half * 0.8) / 1.5) ** 2)) * (y > (top + bottom) / 2 ? 0.45 : 0)
    const rear = Math.exp(-(((z - from) / 1.8) ** 2)) * 0.7
    return Math.min(1, Math.max(crest, brow, shoulder, rear))
  }
  return shaped(toCreasedNormals(geometry, 0.75), material, { rubbed })
}

export function scope(from: number, to: number, y: number, wide: number, mounts: number[], base: number) {
  const long = to - from
  const at = (share: number) => from + long * share
  const middle = at(0.48)
  return [
    lathe([[at(0), 17], [at(0.01), 19], [at(0.1), 19], [at(0.11), 18], [at(0.2), 18], [at(0.27), 13], [at(0.68), 13], [at(0.82), wide - 1], [at(0.84), wide], [at(0.985), wide], [at(1), wide - 1.5]], DARK, { y }),
    ...ridges(12, at(0.115), long * 0.0065, 0.1, 0.1, y, HOLE, 0.1),
    shaped(new THREE.CircleGeometry((wide - 2.5) * MM, 28).translate(0, y * MM, (to + 0.4) * MM), GLASS),
    shaped(new THREE.CircleGeometry(15.5 * MM, 28).rotateY(Math.PI).translate(0, y * MM, (from - 0.4) * MM), GLASS),
    box(27, 27, 32, [0, y, middle], DARK, 7),
    turret([0, y + 18, middle], 0), turret([-18, y, middle], Math.PI / 2),
    ...mounts.flatMap((z) => [box(20, y - base - 8, 16, [0, (y + base) / 2 - 4, z], DARK, 1.5), rod(z - 8, z + 8, y, 16.4, DARK), box(37, 5, 13, [0, y, z], DARK, 1.5), ...screws(y - 8, z, 2.4, 12)]),
  ]
}

function turret([x, y, z]: Spot3, turn: number) {
  const geometry = new THREE.LatheGeometry([[0, -9], [11, -9], [11, 5], [10, 6.5], [0, 6.5]].map(([r, h]) => new THREE.Vector2(r, h)), 24)
  return shaped(toCreasedNormals(geometry.rotateZ(turn).translate(x, y, z).scale(MM, MM, MM), 0.5), DARK)
}

export const redDot = (z: number, y: number, base: number) => [
  box(25, y - base - 14, 52, [0, (y + base) / 2 - 7, z], DARK, 2),
  hoop(z - 30, z + 32, 21.5, 18.5, DARK, y), hoop(z - 31, z - 26, 22.5, 18.4, DARK, y), hoop(z + 28, z + 33, 22.5, 18.4, DARK, y),
  shaped(new THREE.CircleGeometry(0.0185, 24).translate(0, y * MM, (z + 26) * MM), LENS), shaped(new THREE.CircleGeometry(0.0185, 24).rotateY(Math.PI).translate(0, y * MM, (z - 26) * MM), LENS),
  shaped(new THREE.CircleGeometry(0.0009, 12).rotateY(Math.PI).translate(0, y * MM, (z + 22) * MM), GLOW),
  pin(y, z, 8, 11, DARK, -24), turret([0, y + 21, z - 4], 0),
]

export function weld(parts: THREE.Mesh[]) {
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>()
  for (const part of parts) {
    const material = part.material as THREE.Material
    const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry
    const own = geometry.getAttribute('normal')
    const count = own.count
    const colors = new Float32Array(count * 3).fill(1)
    const amount = WORN.get(material) ?? 0
    const { edge, upright, rubbed } = part.userData as Notes
    part.updateMatrix()
    const flats = Array.from({ length: count }, (_, i) => [Math.abs(own.getX(i)), Math.abs(own.getY(i)), Math.abs(own.getZ(i))])
    geometry.applyMatrix4(part.matrix)
    const [spots, facing] = [geometry.getAttribute('position'), geometry.getAttribute('normal')]
    const lettered = (material as THREE.MeshStandardMaterial).polygonOffset
    const uv = lettered ? null : new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      const first = i - (i % 3)
      const [x, y, z] = [spots.getX(i), spots.getY(i), spots.getZ(i)]
      const [nx, ny, nz] = [Math.abs(facing.getX(first)), Math.abs(facing.getY(first)), Math.abs(facing.getZ(first))]
      const flat = nz > nx && nz > ny ? [x * 6, y * 6] : nx > ny ? [z * 6, y * 6] : [z * 6, x * 6]
      uv?.set(upright ? [y * 6, (nx > nz ? z : x) * 6] : flat, i * 2)
      const largest = Math.max(...flats[i])
      const sides = [0, 1, 2].map((k) => Math.hypot(spots.getX(first + k) - spots.getX(first + ((k + 1) % 3)), spots.getY(first + k) - spots.getY(first + ((k + 1) % 3)), spots.getZ(first + k) - spots.getZ(first + ((k + 1) % 3))))
      const half = (sides[0] + sides[1] + sides[2]) / 2
      const across = (2 * Math.sqrt(Math.max(0, half * (half - sides[0]) * (half - sides[1]) * (half - sides[2])))) / Math.max(...sides) / MM
      const narrow = Math.max(0, Math.min(1, (4.5 - across) / 2))
      const rim = edge === 'box' ? 1 - largest : edge === 'plate' && largest < 0.985 && largest > 0.5 ? 0.24 : 0
      const patchy = 0.5 + 0.5 * Math.sin(x * 310 + z * 170) * Math.sin(y * 260 - z * 90)
      colors.fill(1 + (rubbed ? rubbed(x / MM, y / MM, z / MM) : Math.min(1, rim * 3.3) * narrow * (0.25 + patchy * 0.75)) * amount, i * 3, i * 3 + 3)
      if (WOOD.has(material)) colors[i * 3 + 2] = Number(!upright)
    }
    if (uv) geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    if (!buckets.has(material)) buckets.set(material, [])
    buckets.get(material)!.push(geometry)
  }
  const group = new THREE.Group()
  for (const [material, pieces] of buckets) {
    const mesh = new THREE.Mesh(mergeGeometries(pieces), material)
    const solid = material !== LENS && !(material as THREE.MeshStandardMaterial).polygonOffset
    mesh.castShadow = mesh.receiveShadow = solid
    group.add(mesh)
  }
  return group
}
