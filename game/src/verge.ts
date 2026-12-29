import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, post } from './backs'
import { FENCED, type Highway } from './highway'
import { Chunks, type Vec } from './mesh'
import { along, beside, measure } from './routes'
import type { Materials } from './materials'
import type { Ground, Point } from './town'

const [POSTS, POLES, FENCE, RAIL] = [60, 55, 5, 3.8]
const SECTOR = 300
const [DECK, WALL] = [1.1, 0.9]
const ASPHALT = new THREE.Color('#6d6c6a')
const CONCRETE = new THREE.Color('#c2bcb0')
const UP: Vec = [0, 1, 0]

interface Stand {
  x: number
  z: number
  angle: number
  lift?: number
  tilt?: number
  long?: number
}

const delineator = () => mergeGeometries([post(0.035, 1.15, 0, 0.57, 0, '#d9dad6'), box(0.09, 0.16, 0.03, 0, 1.05, 0, '#e8b23f')])
const picket = () => mergeGeometries([post(0.045, 1.35, 0, 0.6, 0, '#7b6a55'), ...[0.45, 0.8, 1.12].map((y) => box(0.012, 0.012, FENCE, 0, y, FENCE / 2, '#8a8a86'))])
const guard = () => mergeGeometries([box(0.06, 0.3, RAIL, 0, 0.62, 0, '#a9adb0'), box(0.09, 0.08, RAIL, 0.02, 0.7, 0, '#b9bdbf'), box(0.09, 0.08, RAIL, 0.02, 0.54, 0, '#b9bdbf'), box(0.14, 0.9, 0.12, -0.1, 0.35, 0, '#6e5f4c')])
const pole = () => mergeGeometries([post(0.15, 9.5, 0, 4.6, 0, '#6b5743'), box(2.4, 0.12, 0.1, 0, 8.9, 0, '#5d4b39'), ...[-1.05, 0, 1.05].map((x) => post(0.05, 0.2, x, 9.05, 0, '#8f9a9c'))])

function stand(scene: THREE.Object3D, shape: THREE.BufferGeometry, spots: Stand[], ground: Ground, shade = true) {
  if (!spots.length) return
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })
  const groups = new Map<string, Stand[]>()
  for (const spot of spots) {
    const key = `${Math.floor(spot.x / SECTOR)},${Math.floor(spot.z / SECTOR)}`
    groups.set(key, [...(groups.get(key) ?? []), spot])
  }
  const body = new THREE.Object3D()
  body.rotation.order = 'YXZ'
  for (const mine of groups.values()) {
    const mesh = new THREE.InstancedMesh(shape, material, mine.length)
    mine.forEach(({ x, z, angle, lift = 0, tilt = 0, long = 1 }, i) => {
      body.position.set(x, ground.at(x, z) + lift, z)
      body.rotation.set(-tilt, angle, 0)
      body.scale.set(1, 1, long)
      body.updateMatrix()
      mesh.setMatrixAt(i, body.matrix)
    })
    mesh.castShadow = shade
    mesh.receiveShadow = true
    mesh.computeBoundingSphere()
    scene.add(mesh)
  }
}

function every(points: Point[], step: number, from = 0): Stand[] {
  const marks = measure(points)
  return Array.from({ length: Math.max(0, Math.floor((marks.at(-1)! - from) / step)) }, (_, i) => along({ points, marks }, from + i * step))
}

function sloped(spots: Stand[], ground: Ground, reach: number, middle: boolean): Stand[] {
  return spots.map((spot) => {
    const [dx, dz] = [Math.sin(spot.angle), Math.cos(spot.angle)]
    const [behind, ahead] = middle ? [-reach / 2, reach / 2] : [0, reach]
    const [a, b] = [ground.at(spot.x + dx * behind, spot.z + dz * behind), ground.at(spot.x + dx * ahead, spot.z + dz * ahead)]
    const rise = Math.atan2(b - a, reach)
    return { ...spot, tilt: rise, long: 1 / Math.cos(rise), lift: middle ? (a + b) / 2 - ground.at(spot.x, spot.z) : 0 }
  })
}

function board(text: string[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 200 * text.length + 80
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#e9ebe6'
  pen.beginPath()
  pen.roundRect(0, 0, canvas.width, canvas.height, 60)
  pen.fill()
  pen.fillStyle = '#15613f'
  pen.beginPath()
  pen.roundRect(12, 12, canvas.width - 24, canvas.height - 24, 50)
  pen.fill()
  pen.fillStyle = '#f1f2ec'
  pen.textBaseline = 'middle'
  pen.textAlign = 'center'
  text.forEach((line, i) => {
    let size = 150
    do pen.font = `600 ${size}px "Helvetica Neue", Arial, sans-serif`
    while (pen.measureText(line).width > 900 && (size -= 6) > 40)
    pen.fillText(line, 512, 140 + i * 200)
  })
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return { map, tall: canvas.height / canvas.width }
}

function sign(scene: THREE.Object3D, text: string[], { x, z, angle }: Stand, ground: Ground) {
  const { map, tall } = board(text)
  const wide = 4.4
  const back = new THREE.MeshStandardMaterial({ color: '#8f9497', roughness: 0.6, metalness: 0.4 })
  const face = new THREE.Mesh(new THREE.BoxGeometry(wide, wide * tall, 0.05), [back, back, back, back, back, new THREE.MeshStandardMaterial({ map, roughness: 0.5 })])
  face.position.y = 2.3 + (wide * tall) / 2
  const body = new THREE.Group().add(face, ...[-1.4, 1.4].map((side) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 8), back)
    leg.position.set(side, 1.6, -0.08)
    return leg
  }))
  body.traverse((part) => (part.castShadow = true))
  body.position.set(x, ground.at(x, z), z)
  body.rotation.y = angle + Math.PI
  scene.add(body)
}

const square = (x: number, z: number, angle: number, long: number, half: number): { points: Point[] } => ({ points: ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([s, t]): Point => [x + Math.sin(angle) * s * long * 0.5 + Math.cos(angle) * t * half, z + Math.cos(angle) * s * long * 0.5 - Math.sin(angle) * t * half]) })

function wires(scene: THREE.Object3D, poles: Stand[], ground: Ground) {
  const places: number[] = []
  for (let i = 1; i < poles.length; i++) {
    const [a, b] = [poles[i - 1], poles[i]]
    for (const across of [-1.05, 0, 1.05]) {
      const spot = (one: Stand): Vec => [one.x + Math.cos(one.angle) * across, ground.at(one.x, one.z) + 9.1, one.z - Math.sin(one.angle) * across]
      const [p, q] = [spot(a), spot(b)]
      const at = (t: number) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - 4 * t * (1 - t) * 0.9, p[2] + (q[2] - p[2]) * t]
      for (let k = 0; k < 8; k++) places.push(...at(k / 8), ...at((k + 1) / 8))
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3))
  scene.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#2c2b29' })))
}

function bridges(scene: THREE.Object3D, { spans, ground, corridor }: Highway, materials: Materials) {
  const [slab, tar] = [new Chunks(), new Chunks()]
  const solid: { points: Point[] }[] = []
  for (const { at: [x, z], angle, long, half, high } of spans) {
    const [ax, az, sx, sz] = [Math.sin(angle), Math.cos(angle), Math.cos(angle), -Math.sin(angle)]
    const put = (ahead: number, up: number, aside: number): Vec => [x + ax * ahead + sx * aside, up, z + az * ahead + sz * aside]
    const block = (layer: Chunks, color: THREE.Color, from: Vec, to: Vec) => {
      const batch = layer.at(x, z)
      const corner = (i: number, j: number, k: number) => put(i ? to[0] : from[0], j ? to[1] : from[1], k ? to[2] : from[2])
      const turned = (ahead: number, up: number, aside: number): Vec => [ax * ahead + sx * aside, up, az * ahead + sz * aside]
      const [deep, tall, wide] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
      batch.quad(corner(0, 1, 0), corner(1, 1, 0), corner(1, 1, 1), corner(0, 1, 1), UP, color, deep / 4, 0, wide / 4)
      batch.quad(corner(0, 0, 0), corner(1, 0, 0), corner(1, 0, 1), corner(0, 0, 1), [0, -1, 0], color, deep / 4, 0, wide / 4)
      for (const k of [0, 1]) batch.quad(corner(0, 0, k), corner(1, 0, k), corner(1, 1, k), corner(0, 1, k), turned(0, 0, k ? 1 : -1), color, deep / 4, 0, tall / 4)
      for (const i of [0, 1]) batch.quad(corner(i, 0, 0), corner(i, 0, 1), corner(i, 1, 1), corner(i, 1, 0), turned(i ? 1 : -1, 0, 0), color, wide / 4, 0, tall / 4)
    }
    const reach = long / 2 + 4
    block(slab, CONCRETE, [-reach, high - DECK, -half], [reach, high, half])
    block(tar, ASPHALT, [-reach, high, 0.4 - half], [reach, high + 0.03, half - 0.4])
    for (const side of [-1, 1]) block(slab, CONCRETE, [-reach, high, side > 0 ? half - 0.35 : -half], [reach, high + WALL, side > 0 ? half : 0.35 - half])
    for (let ahead = -long / 2; ahead <= long / 2; ahead += 1) {
      const [px, , pz] = put(ahead, 0, 0)
      const gap = corridor.near(px, pz)?.gap ?? 0
      const before = corridor.near(...(([a, , b]) => [a, b] as Point)(put(ahead - 1, 0, 0)))?.gap ?? 0
      const after = corridor.near(...(([a, , b]) => [a, b] as Point)(put(ahead + 1, 0, 0)))?.gap ?? 0
      if (gap < 3.4 || gap > 9.5 || Math.abs(ahead) > long / 2 - 5 || before > gap || after > gap) continue
      for (const aside of half > 5 ? [-half * 0.6, 0, half * 0.6] : [-half * 0.5, half * 0.5]) {
        const low = ground.at(px + sx * aside, pz + sz * aside) - 0.5
        block(slab, CONCRETE, [ahead - 0.45, low, aside - 0.45], [ahead + 0.45, high - DECK, aside + 0.45])
        solid.push(square(px + sx * aside, pz + sz * aside, angle, 0.9, 0.45))
      }
    }
  }
  slab.addTo(scene, materials.concrete, true)
  tar.addTo(scene, materials.asphalt, false)
  return solid
}

export function addVerge(scene: THREE.Object3D, road: Highway, materials: Materials, label: string) {
  const { stretch, carriageways, corridor, ground, data } = road
  const inside = ({ x, z }: Stand) => Math.max(Math.abs(x), Math.abs(z)) < data.size / 2 - 6
  const clear = ({ x, z }: Stand, margin: number) => data.roads.slice(carriageways.length).every(({ points, width }) => points.every(([px, pz]) => Math.hypot(px - x, pz - z) > width / 2 + margin + 3))
  const half = carriageways[0].width / 2
  const divided = carriageways.length > 1
  const sides = carriageways.flatMap(({ points }) => (divided ? [1] : [1, -1]).map((side) => ({ points: side > 0 ? points : [...points].reverse() })))
  stand(scene, delineator(), sides.flatMap(({ points }) => every(beside(points, half + 1.6), POSTS, 20)).filter((spot) => inside(spot) && clear(spot, 1)), ground)
  const solid: { points: Point[] }[] = []
  const near = (spot: Stand, reach: number) => road.spans.some(({ at }) => Math.hypot(at[0] - spot.x, at[1] - spot.z) < reach)
  const drops = ({ x, z, angle }: Stand) => ground.at(x, z) - ground.at(x - Math.cos(angle) * 14, z + Math.sin(angle) * 14) > 3.4
  const guards = sloped(sides.flatMap(({ points }) => every(beside(points, half + 1.1), RAIL)).filter((spot) => inside(spot) && clear(spot, 2) && (near(spot, 48) || drops(spot))), ground, RAIL, true)
  stand(scene, guard(), guards, ground)
  for (const { x, z, angle } of guards) solid.push(square(x, z, angle, RAIL, 0.1))
  const wild = data.buildings.length < 25
  if (wild) {
    const fences = sloped(sides.flatMap(({ points }) => every(beside(points, half + FENCED + 1), FENCE)).filter((spot) => inside(spot) && clear(spot, 3) && !near(spot, 70) && (corridor.near(spot.x, spot.z)?.gap ?? 0) > FENCED - 2), ground, FENCE, false)
    stand(scene, picket(), fences, ground, false)
  }
  if (!divided) {
    const poles = every(beside(stretch.points, -(half + 13)), POLES, 10).filter(inside)
    stand(scene, pole(), poles, ground)
    wires(scene, poles, ground)
    for (const { x, z, angle } of poles) solid.push(square(x, z, angle, 0.3, 0.15))
  }
  const edge = (far: number, out: number): Stand => {
    const { x, z, angle } = along(stretch, far)
    return { x: x - Math.cos(angle) * (half + out), z: z + Math.sin(angle) * (half + out), angle }
  }
  const place = label.split(',')[0]
  const signs = [{ text: [place], spot: edge(stretch.to - 380, 5) }, ...(road.data.roads[0].name ? [{ text: [road.data.roads[0].name], spot: edge(stretch.from + 260, 4) }] : [])]
  for (const { text, spot } of signs) {
    sign(scene, text, spot, ground)
    solid.push(square(spot.x, spot.z, spot.angle, 0.2, 1.5))
  }
  return [...solid, ...bridges(scene, road, materials)]
}
