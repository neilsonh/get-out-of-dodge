import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { RoadIndex } from './streets'
import { inside, type Ground, type StreetObject, type TownData } from './town'

const MODELS: Record<string, { file: string; keep: (name: string) => boolean; shift: number }> = {
  hydrant: { file: 'fire_hydrant', keep: (name) => !name.includes('aged'), shift: 0.3 },
  trash: { file: 'metal_trash_can', keep: (name) => !name.includes('rust'), shift: -0.5 },
  bench: { file: 'painted_wooden_bench', keep: () => true, shift: 0 },
  box: { file: 'utility_box_01', keep: () => true, shift: 0 },
}
const POLE = 10
const LONGEST = 65
const BLOCK = 40

type Spot = { x: number; z: number; angle: number }

const nearby: { mesh: THREE.Object3D; x: number; z: number; reach: number }[] = []

export function updateProps(x: number, z: number) {
  for (const item of nearby) item.mesh.visible = Math.hypot(item.x - x, item.z - z) < item.reach + BLOCK * 0.71
}

export function spread(scene: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, spots: Spot[], ground: Ground, lift: number, reach: number) {
  const blocks = new Map<string, Spot[]>()
  for (const spot of spots) {
    const key = `${Math.floor(spot.x / BLOCK)},${Math.floor(spot.z / BLOCK)}`
    if (!blocks.has(key)) blocks.set(key, [])
    blocks.get(key)!.push(spot)
  }
  for (const [key, group] of blocks) {
    const [column, row] = key.split(',').map(Number)
    const mesh = place(scene, geometry, material, group, ground, lift)
    nearby.push({ mesh, x: (column + 0.5) * BLOCK, z: (row + 0.5) * BLOCK, reach })
  }
}

function place(scene: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, spots: Spot[], ground: Ground, lift = 0.15) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length)
  const matrix = new THREE.Matrix4()
  spots.forEach(({ x, z, angle }, i) => {
    matrix.makeRotationY(angle).setPosition(x, ground.at(x, z) + lift, z)
    mesh.setMatrixAt(i, matrix)
  })
  mesh.castShadow = mesh.receiveShadow = true
  mesh.computeBoundingSphere()
  scene.add(mesh)
  return mesh
}

export function sortObjects(objects: StreetObject[], data: TownData, index: RoadIndex) {
  const groups = new Map<string, Spot[]>()
  for (const [kind, x, z] of objects) {
    if (index.covers(x, z, -0.4)) continue
    if (data.buildings.some(({ points }) => Math.abs(points[0][0] - x) < 90 && Math.abs(points[0][1] - z) < 90 && inside(points, x, z))) continue
    if (!groups.has(kind)) groups.set(kind, [])
    groups.get(kind)!.push({ x, z, angle: Math.abs(Math.sin(x * 3.3 + z * 7.7)) * 6 })
  }
  return groups
}

async function addModels(scene: THREE.Object3D, groups: Map<string, Spot[]>, ground: Ground) {
  const loader = new GLTFLoader()
  await Promise.all(
    Object.entries(MODELS).map(async ([kind, { file, keep, shift }]) => {
      const spots = groups.get(kind)
      if (!spots) return
      const { scene: model } = await loader.loadAsync(`/shared/models/${file}/model.gltf`)
      model.updateMatrixWorld(true)
      model.traverse((node) => {
        if (!(node instanceof THREE.Mesh) || !keep(node.name) || !keep(node.parent?.name ?? '')) return
        const geometry = node.geometry.clone().applyMatrix4(node.matrixWorld).translate(shift, 0, 0)
        spread(scene, geometry, node.material, spots, ground, 0.15, 45)
      })
    }),
  )
}

function addPoles(scene: THREE.Object3D, spots: Spot[], ground: Ground, data: TownData) {
  const roofed = (x: number, z: number) => data.buildings.some(({ points }) => Math.abs(points[0][0] - x) < 90 && Math.abs(points[0][1] - z) < 90 && inside(points, x, z))
  const wires: number[] = []
  const links = new Set<string>()
  spots.forEach((spot, i) => {
    const near = spots
      .map((other, k) => ({ other, k, gap: Math.hypot(other.x - spot.x, other.z - spot.z) }))
      .filter(({ k, gap }) => k !== i && gap > 14 && gap < LONGEST)
      .sort((a, b) => a.gap - b.gap)
    const first = near[0]
    const across = first && near.find(({ other }) => {
      const dot = (other.x - spot.x) * (first.other.x - spot.x) + (other.z - spot.z) * (first.other.z - spot.z)
      return dot < 0 && Math.abs(dot) > 0.8 * first.gap * Math.hypot(other.x - spot.x, other.z - spot.z)
    })
    if (first) spot.angle = Math.atan2(first.other.x - spot.x, first.other.z - spot.z)
    for (const link of [first, across]) {
      if (!link) continue
      const key = [i, link.k].sort((a, b) => a - b).join()
      if (links.has(key)) continue
      if ([0.25, 0.5, 0.75].some((t) => roofed(spot.x + (link.other.x - spot.x) * t, spot.z + (link.other.z - spot.z) * t))) continue
      links.add(key)
      const [dx, dz] = [(link.other.z - spot.z) / link.gap, -(link.other.x - spot.x) / link.gap]
      const [y0, y1] = [ground.at(spot.x, spot.z), ground.at(link.other.x, link.other.z)]
      for (const [side, up] of [[-0.95, POLE - 0.55], [0.4, POLE - 0.55], [0.95, POLE - 0.55], [0.1, POLE - 2.6]]) {
        const at = (t: number) => [
          spot.x + (link.other.x - spot.x) * t + dx * side,
          y0 + (y1 - y0) * t + up - 4 * t * (1 - t) * link.gap * 0.022,
          spot.z + (link.other.z - spot.z) * t + dz * side,
        ]
        for (let step = 0; step < 8; step++) wires.push(...at(step / 8), ...at((step + 1) / 8))
      }
    }
  })
  const geometry = mergeGeometries([
    new THREE.CylinderGeometry(0.11, 0.17, POLE, 8).translate(0, POLE / 2, 0),
    new THREE.BoxGeometry(2.2, 0.12, 0.1).translate(0, POLE - 0.65, 0.12),
    ...[-0.95, 0.4, 0.95].map((x) => new THREE.CylinderGeometry(0.035, 0.05, 0.14, 6).translate(x, POLE - 0.52, 0.12)),
  ])
  place(scene, geometry, new THREE.MeshStandardMaterial({ color: '#4d4036', roughness: 0.95 }), spots, ground, -0.1)
  const line = new THREE.BufferGeometry()
  line.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3))
  scene.add(new THREE.LineSegments(line, new THREE.LineBasicMaterial({ color: '#1b1c1e' })))
}

function addMailboxes(scene: THREE.Object3D, spots: Spot[], ground: Ground) {
  const box = new THREE.CapsuleGeometry(0.1, 0.34, 4, 10).rotateX(Math.PI / 2).translate(0, 1.12, 0)
  const post = new THREE.BoxGeometry(0.09, 1.05, 0.09).translate(0, 0.52, 0)
  spread(scene, box, new THREE.MeshStandardMaterial({ color: '#34383a', roughness: 0.45, metalness: 0.5 }), spots, ground, 0, 70)
  spread(scene, post, new THREE.MeshStandardMaterial({ color: '#6b5a48', roughness: 0.95 }), spots, ground, 0, 70)
}

export async function addProps(scene: THREE.Object3D, groups: Map<string, Spot[]>, ground: Ground, data: TownData) {
  const poles = groups.get('pole')
  if (poles) addPoles(scene, poles, ground, data)
  const mailboxes = groups.get('mailbox')
  if (mailboxes) addMailboxes(scene, mailboxes, ground)
  await addModels(scene, groups, ground)
}
