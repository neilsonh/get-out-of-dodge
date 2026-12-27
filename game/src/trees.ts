import * as THREE from 'three'
import { Herd, type Part } from './herd'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { trunk } from './stumps'
import type { Ground, Tree, TownData } from './town'

const SECTOR = 400
const CLOSE = 80
const SIDE = 512
const LEAF_TILE = 1.7
const BARK_TILE = 1.4
const CUT = 0.4
const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const SHAPES = 3

function randomFrom(seed: number) {
  let state = seed
  return () => (state = (state * 16807) % 2147483647) / 2147483647
}

function layered(pixels: Uint8ClampedArray, side: number) {
  const mean = [0, 0, 0]
  let solid = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue
    solid++
    for (let k = 0; k < 3; k++) mean[k] += pixels[i + k]
  }
  const first = new Uint8Array(pixels)
  for (let i = 0; i < first.length; i += 4) {
    if (first[i + 3] < 128) for (let k = 0; k < 3; k++) first[i + k] = mean[k] / solid
  }
  const share = solid / (side * side)
  const levels = [{ data: first, width: side, height: side }]
  for (let half = side / 2; half >= 1; half /= 2) {
    const above = levels[levels.length - 1]
    const data = new Uint8Array(half * half * 4)
    for (let y = 0; y < half; y++) {
      for (let x = 0; x < half; x++) {
        for (let k = 0; k < 4; k++) {
          const at = (dx: number, dy: number) => above.data[((y * 2 + dy) * above.width + x * 2 + dx) * 4 + k]
          data[(y * half + x) * 4 + k] = (at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4
        }
      }
    }
    levels.push({ data, width: half, height: half })
  }
  for (const { data, width } of levels.slice(1)) {
    const alphas = Array.from({ length: width * width }, (_, i) => data[i * 4 + 3]).sort((a, b) => b - a)
    const edge = alphas[Math.min(alphas.length - 1, Math.floor(share * alphas.length))]
    const scale = (CUT * 255) / Math.max(1, edge)
    for (let i = 3; i < data.length; i += 4) data[i] = Math.min(255, data[i] * scale)
  }
  const texture = new THREE.DataTexture(first, side, side)
  texture.mipmaps = levels
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.anisotropy = 4
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

function wrapped(draw: (pen: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIDE
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  draw(pen)
  return pen.getImageData(0, 0, SIDE, SIDE).data
}

function everywhere(pen: CanvasRenderingContext2D, x: number, y: number, reach: number, draw: () => void) {
  for (const dx of [-SIDE, 0, SIDE]) {
    for (const dy of [-SIDE, 0, SIDE]) {
      if (x + dx < -reach || x + dx > SIDE + reach || y + dy < -reach || y + dy > SIDE + reach) continue
      pen.save()
      pen.translate(x + dx, y + dy)
      draw()
      pen.restore()
    }
  }
}

function leafTexture() {
  const random = randomFrom(7)
  return layered(
    wrapped((pen) => {
      const twigs = 260
      for (let i = 0; i < twigs; i++) {
        const [x, y, turn] = [random() * SIDE, random() * SIDE, random() * Math.PI * 2]
        const depth = i / twigs
        const leaves = Array.from({ length: 9 }, (_, k) => ({ along: k * 7, side: k % 2 ? 1 : -1, size: 9 + random() * 6, lean: 0.6 + random() * 0.6, shade: (95 + depth * 95) * (0.82 + random() * 0.4) }))
        everywhere(pen, x, y, 90, () => {
          pen.rotate(turn)
          for (const { along, side, size, lean, shade } of leaves) {
            pen.save()
            pen.translate(along, 0)
            pen.rotate(side * lean)
            pen.fillStyle = `rgb(${shade * 0.93},${shade},${shade * 0.68})`
            pen.beginPath()
            pen.moveTo(0, 0)
            pen.quadraticCurveTo(size * 0.7, -size * 0.55, size * 1.7, 0)
            pen.quadraticCurveTo(size * 0.7, size * 0.55, 0, 0)
            pen.fill()
            pen.restore()
          }
        })
      }
    }),
    SIDE,
  )
}

function needleTexture() {
  const random = randomFrom(11)
  return layered(
    wrapped((pen) => {
      const sprays = 230
      pen.lineCap = 'round'
      for (let i = 0; i < sprays; i++) {
        const [x, y, turn] = [random() * SIDE, random() * SIDE, Math.PI / 2 + (random() - 0.5) * 1.5]
        const shade = (62 + (i / sprays) * 85) * (0.85 + random() * 0.3)
        const long = 60 + random() * 60
        const needles = Array.from({ length: Math.round(long / 1.7) }, (_, k) => {
          const along = k * 1.7
          return { along, side: k % 2 ? 1 : -1, size: (9 + random() * 9) * (1 - (along / long) * 0.55), light: 1 + (along / long) * 0.45 }
        })
        everywhere(pen, x, y, 150, () => {
          pen.rotate(turn)
          pen.lineWidth = 3
          pen.strokeStyle = `rgb(${shade * 0.8},${shade * 0.72},${shade * 0.55})`
          pen.beginPath()
          pen.moveTo(0, 0)
          pen.lineTo(long, 0)
          pen.stroke()
          pen.lineWidth = 1.5
          for (const { along, side, size, light } of needles) {
            pen.strokeStyle = `rgb(${shade * light * 0.84},${shade * light},${shade * light * 0.76})`
            pen.beginPath()
            pen.moveTo(along, 0)
            pen.lineTo(along + size * 0.9, side * size * 0.6)
            pen.stroke()
          }
        })
      }
    }),
    SIDE,
  )
}

function barkTexture() {
  const random = randomFrom(5)
  const texture = layered(
    wrapped((pen) => {
      pen.fillStyle = 'rgb(168,160,150)'
      pen.fillRect(0, 0, SIDE, SIDE)
      for (let i = 0; i < 900; i++) {
        const [x, y] = [random() * SIDE, random() * SIDE]
        const long = 30 + random() * 90
        const lean = (random() - 0.5) * 22
        const dark = random() < 0.62
        const shade = dark ? 55 + random() * 60 : 165 + random() * 60
        const wide = dark ? 2 + random() * 6 : 2 + random() * 9
        everywhere(pen, x, y, 130, () => {
          pen.strokeStyle = `rgba(${shade},${shade * 0.95},${shade * 0.88},0.7)`
          pen.lineWidth = wide
          pen.beginPath()
          pen.moveTo(0, -long / 2)
          pen.quadraticCurveTo(lean, 0, 0, long / 2)
          pen.stroke()
        })
      }
    }),
    SIDE,
  )
  return texture
}

function card(middle: THREE.Vector3, facing: THREE.Quaternion, wide: number, tall: number, normal: (spot: THREE.Vector3) => THREE.Vector3, light: (spot: THREE.Vector3) => number) {
  const geometry = new THREE.PlaneGeometry(wide, tall)
  geometry.applyQuaternion(facing)
  geometry.translate(middle.x, middle.y, middle.z)
  const points = geometry.getAttribute('position')
  const [colors, across, along] = [new Float32Array(12), new Float32Array(12), new Float32Array(12)]
  const u = new THREE.Vector3(wide, 0, 0).applyQuaternion(facing).toArray()
  const v = new THREE.Vector3(0, tall, 0).applyQuaternion(facing).toArray()
  for (let k = 0; k < 4; k++) {
    const spot = new THREE.Vector3().fromBufferAttribute(points, k)
    colors.fill(light(spot), k * 3, k * 3 + 3)
    geometry.getAttribute('normal').setXYZ(k, ...normal(spot).normalize().toArray())
    across.set(u, k * 3)
    along.set(v, k * 3)
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geometry.setAttribute('across', new THREE.BufferAttribute(across, 3))
  geometry.setAttribute('along', new THREE.BufferAttribute(along, 3))
  return geometry
}

function clumps(seed: number) {
  const random = randomFrom(seed * 971 + 13)
  const count = 11
  return Array.from({ length: count }, (_, i) => {
    const up = 0.95 - (1.5 * (i + 0.5)) / count
    const ring = Math.sqrt(Math.max(0, 1 - up * up)) * (0.5 + random() * 0.2)
    const turn = i * GOLDEN + random() * 0.7
    return { at: new THREE.Vector3(Math.cos(turn) * ring, up * 0.62, Math.sin(turn) * ring), size: 0.33 + random() * 0.13 }
  })
}

function roundCrown(seed: number, detail: number) {
  const random = randomFrom(seed * 377 + 29)
  const cards: THREE.BufferGeometry[] = []
  for (const { at, size } of clumps(seed)) {
    for (let i = 0; i < detail; i++) {
      const up = 1 - (2 * (i + 0.5)) / detail
      const ring = Math.sqrt(1 - up * up)
      const turn = i * GOLDEN + seed
      const out = new THREE.Vector3(Math.cos(turn) * ring, up, Math.sin(turn) * ring)
      const middle = at.clone().addScaledVector(out, size * 0.55)
      const loose = out.clone().add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5)).normalize()
      const facing = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), loose)
      facing.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), random() * 6))
      const wide = size * (detail > 4 ? 1.6 : 2.2)
      cards.push(
        card(
          middle, facing, wide, wide,
          (spot) => spot.clone().sub(at).normalize().add(spot.clone().normalize()).add(new THREE.Vector3(0, 0.35, 0)),
          (spot) => (0.42 + 0.4 * Math.min(1, spot.length()) + 0.18 * Math.min(1, spot.distanceTo(at) / size)) * (0.82 + 0.25 * spot.y),
        ),
      )
    }
  }
  return mergeGeometries(cards)
}

function coneCrown(seed: number, tiers: number, around: number) {
  const random = randomFrom(seed * 523 + 41)
  const cards: THREE.BufferGeometry[] = []
  const up = new THREE.Vector3(0, 1, 0)
  for (let tier = 0; tier < tiers; tier++) {
    const drop = tier / (tiers - 1)
    const reach = (0.12 + Math.pow(drop, 0.8) * 0.88) * (0.86 + random() * 0.2)
    const y = 0.9 - drop * 1.72
    const count = Math.max(3, Math.round(around * (0.5 + drop * 0.5)))
    for (let i = 0; i < count; i++) {
      const turn = (i / count) * Math.PI * 2 + tier * GOLDEN + random() * 0.4
      const out = new THREE.Vector3(Math.cos(turn), 0, Math.sin(turn))
      const facing = new THREE.Quaternion().setFromAxisAngle(up, Math.PI / 2 - turn)
      facing.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.35 - random() * 0.5))
      facing.multiply(new THREE.Quaternion().setFromAxisAngle(up, (random() - 0.5) * 1.1))
      const long = reach * (0.8 + random() * 0.25)
      const tall = 4.4 / tiers
      const middle = out.clone().multiplyScalar(reach * 0.58).setY(y - 0.04 + random() * 0.05)
      cards.push(
        card(
          middle, facing, Math.max(0.3, long * 1.25), tall,
          (spot) => new THREE.Vector3(spot.x, 0.35 + (spot.y - y) * 1.5, spot.z),
          (spot) => 0.45 + 0.42 * Math.min(1, Math.hypot(spot.x, spot.z) / Math.max(0.15, reach)) + 0.5 * (spot.y - y),
        ),
      )
    }
  }
  return mergeGeometries(cards)
}

function tube(from: THREE.Vector3, to: THREE.Vector3, thick: number, thin: number, bend: THREE.Vector3) {
  const middle = from.clone().lerp(to, 0.5).add(bend)
  const curve = new THREE.QuadraticBezierCurve3(from, middle, to)
  const geometry = new THREE.TubeGeometry(curve, 4, 1, 5)
  const points = geometry.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    const t = Math.floor(i / 6) / 4
    const center = curve.getPointAt(t)
    const spot = new THREE.Vector3().fromBufferAttribute(points, i).sub(center).multiplyScalar(thick + (thin - thick) * t).add(center)
    points.setXYZ(i, spot.x, spot.y, spot.z)
    geometry.getAttribute('uv').setXY(i, (i % 6) / 5, t * from.distanceTo(to))
  }
  return geometry
}

function limbs(seed: number) {
  const random = randomFrom(seed * 199 + 3)
  return mergeGeometries(clumps(seed).map(({ at }) => {
    const from = new THREE.Vector3(0, Math.min(at.y - 0.25, -0.5 + random() * 0.5), 0)
    return tube(from, at, 0.024, 0.008, new THREE.Vector3(at.x * 0.15, -0.06, at.z * 0.15))
  }))
}

function trunkShape(around: number) {
  const rings = [[0, 1.75], [0.03, 1.32], [0.09, 1.08], [0.3, 0.95], [0.6, 0.78], [0.85, 0.5], [1, 0.16]]
  const geometry = new THREE.CylinderGeometry(1, 1, 1, around, rings.length - 1, true)
  const points = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < points.count; i++) {
    const ring = rings.length - 1 - Math.floor(i / (around + 1))
    const [y, wide] = rings[ring]
    const turn = ((i % (around + 1)) / around) * Math.PI * 2
    const root = 1 + 0.16 * Math.sin(turn * 5) * (ring < 2 ? 1 : 0.25)
    points.setXYZ(i, Math.sin(turn) * wide * root, y - 0.5, Math.cos(turn) * wide * root)
    uv.setXY(i, i % (around + 1) / around, y)
  }
  geometry.computeVertexNormals()
  return geometry
}

function leafy(material: THREE.Material, lit: boolean) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 across;\nattribute vec3 along;\nvarying vec2 vCard;\nvarying float vSeed;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        mat3 grown = mat3(instanceMatrix);
        vCard = uv - 0.5;
        vSeed = fract(dot(across, vec3(17.3, 41.7, 29.1)) + dot(instanceMatrix[3].xz, vec2(0.37, 0.71)));
        vMapUv = uv * vec2(length(grown * across), length(grown * along)) / ${LEAF_TILE} + vSeed * vec2(7.0, 13.0);`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vCard;\nvarying float vSeed;`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.a *= 1.0 - smoothstep(0.62, 1.0, length(vCard) * 2.0 + sin(atan(vCard.y, vCard.x) * 7.0 + vSeed * 40.0) * 0.14);`,
      )
    if (lit) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <map_fragment>', 'if (length(vViewPosition) < 2.5 + 2.5 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;\n#include <map_fragment>')
    }
  }
  material.customProgramCacheKey = () => `leafy-${lit}`
  return material
}

function barky() {
  const bark = barkTexture()
  const material = new THREE.MeshLambertMaterial({ map: bark, bumpMap: bark, bumpScale: 2.5 })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vMapUv = vec2(uv.x * 2.0, uv.y * length(instanceMatrix[1].xyz) / ${BARK_TILE}) + fract(instanceMatrix[3].xz * 0.37);
      vBumpMapUv = vMapUv;`,
    )
  }
  material.customProgramCacheKey = () => 'barky'
  return material
}

export function addTrees(scene: THREE.Object3D, data: TownData, ground: Ground, measured: Tree[] | null, shrubs: [number, number][]) {
  const bushes = shrubs.map(([x, z]): Tree => [x, z, 1.1 + Math.abs(Math.sin(x * 3.1 + z * 5.7)) * 0.6, 0.75, 0])
  const list: Tree[] = [...(measured ?? data.trees.map(([x, z, height]): Tree => [x, z, height, height * 0.36, 0])), ...bushes]
  const groups = new Map<string, Tree[]>()
  for (const tree of list) {
    const key = `${tree[4]},${Math.floor(Math.abs(Math.sin(tree[0] * 7.3 + tree[1] * 31.7)) * 997) % SHAPES}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(tree)
  }
  const seeds = Array.from({ length: SHAPES }, (_, i) => i + 1)
  const near = [seeds.map((seed) => roundCrown(seed, 9)), seeds.map((seed) => coneCrown(seed, 12, 10))]
  const far = [seeds.map((seed) => roundCrown(seed, 2)), seeds.map((seed) => coneCrown(seed, 6, 4))]
  const branches = seeds.map(limbs)
  const trunks = [trunkShape(10), trunkShape(5)]
  const leaves = [leafTexture(), needleTexture()].map((map) => ({
    color: leafy(new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest: CUT, side: THREE.DoubleSide }), true),
    shadow: leafy(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: CUT, side: THREE.DoubleSide }), false),
  }))
  const bark = barky()
  const herds: Herd[] = []
  const matrix = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const at = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const color = new THREE.Color()
  for (const [key, trees] of groups) {
    const [kind, shape] = key.split(',').map(Number)
    const places = new Float32Array(trees.length * 2)
    const crown = { matrices: new Float32Array(trees.length * 16), colors: new Float32Array(trees.length * 3) }
    const stem = { matrices: new Float32Array(trees.length * 16), colors: new Float32Array(trees.length * 3) }
    trees.forEach(([x, z, height, reach], i) => {
      places.set([x, z], i * 2)
      const base = ground.at(x, z)
      const variety = Math.abs(Math.sin(x * 12.9 + z * 78.2))
      const deep = kind ? height * 0.88 : Math.min(height * 0.8, Math.max(reach * 2, height * 0.68))
      const wide = reach * (kind ? 1.25 : 1.12)
      turn.setFromAxisAngle(up, variety * 40)
      matrix.compose(at.set(x, base + height - deep / 2, z), turn, scale.set(wide, deep / 2, wide * (0.9 + variety * 0.2))).toArray(crown.matrices, i * 16)
      if (kind) color.setHSL(0.25 + variety * 0.04, 0.18, 0.2 + variety * 0.07)
      else color.setHSL(0.19 + variety * 0.06, 0.25, 0.27 + variety * 0.1)
      color.toArray(crown.colors, i * 3)
      const thick = trunk(height)
      const tall = height - deep * (kind ? 0.12 : 0.38)
      matrix.compose(at.set(x, base + tall / 2 - 0.2, z), turn, scale.set(thick, tall + 0.4, thick)).toArray(stem.matrices, i * 16)
      color.setHSL(0.07 + variety * 0.03, 0.12 + variety * 0.08, 0.3 + variety * 0.12).toArray(stem.colors, i * 3)
    })
    const parts: Part[] = [
      { near: near[kind][shape], far: far[kind][shape], material: leaves[kind].color, depth: leaves[kind].shadow, matte: true, ...crown },
      { near: trunks[0], far: trunks[1], material: bark, matte: true, ...stem },
    ]
    if (!kind) parts.push({ near: branches[shape], material: bark, matrices: crown.matrices, colors: stem.colors })
    herds.push(new Herd(scene, places, parts, CLOSE, SECTOR))
  }
  return (x: number, z: number) => {
    for (const herd of herds) herd.update(x, z)
  }
}
