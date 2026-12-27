import * as THREE from 'three'
import { Chunks, type Vec } from './mesh'
import { frayed, NOISE, VERGE, worn, type Materials } from './materials'
import { laneMarks } from './lanes'
import { STREETS, type RoadIndex } from './streets'
import type { Flat, Ground, Lots, Point, Road, Street, TownData } from './town'

const TILE = 100
const UP: Vec = [0, 1, 0]
const ASPHALT = new THREE.Color('#6d6c6a')
const SIDEWALK = new THREE.Color('#c2bcb0')
const DIRT = new THREE.Color('#8d7a5c')
const PAINT = new THREE.Color('#d9a52e')
const TRAILS = new Set(['track', 'path'])
const WALKS = new Set(['footway', 'steps', 'pedestrian'])
const WHITE = new THREE.Color('#d8d6cf')
const GRASS = new THREE.Color('#5f7440')
const STALL = [2.75, 5]
const ZEBRA = new THREE.Color('#e9e7e0')

export function addTerrain(scene: THREE.Object3D, data: TownData, ground: Ground, photo: THREE.Texture, cover: THREE.Texture | null, tint: THREE.Texture | null, materials: Materials) {
  if (cover && tint) frayed(materials.asphalt, cover, tint, materials.earth.map!, data.size)
  photo.colorSpace = THREE.SRGBColorSpace
  photo.anisotropy = 8
  const material = new THREE.MeshLambertMaterial({ map: photo })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.soil = { value: materials.earth.map }
    shader.uniforms.lawn = { value: materials.grass.map }
    shader.uniforms.tar = { value: materials.asphalt.map }
    shader.uniforms.cover = { value: cover }
    shader.uniforms.tint = { value: tint }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D soil;
        uniform sampler2D lawn;
        uniform sampler2D tar;
        uniform sampler2D cover;
        uniform sampler2D tint;
        varying vec3 vSpot;
        ${NOISE}
        ${VERGE}
        vec3 lit(vec3 seen) {
          float bright = dot(seen, vec3(0.3, 0.6, 0.1));
          float shade = 1.0 - smoothstep(0.03, 0.14, bright);
          float cold = clamp((seen.b - max(seen.r, seen.g)) * 30.0, 0.0, 1.0);
          seen = mix(seen, vec3(bright), cold * 0.85);
          return mix(seen, vec3(bright) * 2.2 + 0.02, shade * 0.8);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        diffuseColor.rgb = lit(diffuseColor.rgb);
        float close = 1.0 - smoothstep(${cover ? '70.0, 190.0' : '20.0, 120.0'}, distance(vSpot, cameraPosition));
        vec3 kinds = ${cover ? 'texture2D(cover, vMapUv).rgb' : 'vec3(0.0)'};
        float bare = clamp(1.0 - kinds.r - kinds.g, 0.0, 1.0);
        vec3 hue = ${cover && tint ? 'texture2D(tint, vMapUv).rgb' : 'diffuseColor.rgb'};
        float level = dot(hue, vec3(0.3, 0.6, 0.1));
        vec3 green = mix(hue, vec3(0.52, 0.8, 0.3) * level * 1.4, 0.8);
        vec3 dirt = mix(vec3(level), hue, 0.5) * vec3(1.08, 1.0, 0.82);
        dirt.b = min(dirt.b, dirt.g * 0.9);
        vec3 patchy = vec3(texture2D(soil, vSpot.xz / 23.0).g / 0.35) * 0.3 + 0.7;
        vec2 turned = vec2(vSpot.x * 0.8 - vSpot.z * 0.6, vSpot.x * 0.6 + vSpot.z * 0.8);
        float fine = 1.0 - smoothstep(6.0, 28.0, distance(vSpot, cameraPosition));
        float blades = texture2D(lawn, vSpot.xz / 2.0).g;
        blades = mix(blades, blades * 0.35 + texture2D(lawn, turned / 0.75).g * 0.65, fine);
        blades = max(0.04, 0.35 + (blades - 0.35) * (1.0 + fine * 0.7));
        vec3 surface =
          vec3(blades) * green * kinds.r +
          texture2D(tar, vSpot.xz / 4.04).rgb * vec3(clamp(level, 0.2, 0.3)) * kinds.g +
          vec3(texture2D(soil, vSpot.xz / 2.3).g) * dirt * bare;
        surface *= patchy / 0.35;
        ${
          cover && tint
            ? `float outward = shore(cover, vMapUv);
        float verge = outward < 1.1 ? 1.0 - smoothstep(0.0, 0.25, outward - ragged(vSpot.xz) * 0.9 + 0.1) : 0.0;
        surface = mix(surface, grit(hue, texture2D(soil, vSpot.xz / 2.3).g), verge * unpaved(cover, vMapUv, ${data.size.toFixed(1)}));`
            : ''
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, surface, close);`,
      )
  }
  const { side, grid, size } = data
  const slope = (row: number, column: number) => {
    const r = Math.min(side - 2, Math.max(1, row))
    const c = Math.min(side - 2, Math.max(1, column))
    const i = r * side + c
    return new THREE.Vector3(
      ground.heights[i - 1] - ground.heights[i + 1],
      grid * 2,
      ground.heights[i - side] - ground.heights[i + side],
    ).normalize()
  }
  for (let r0 = 0; r0 < side - 1; r0 += TILE) {
    for (let c0 = 0; c0 < side - 1; c0 += TILE) {
      const rows = Math.min(TILE, side - 1 - r0)
      const columns = Math.min(TILE, side - 1 - c0)
      const position: number[] = []
      const normal: number[] = []
      const uv: number[] = []
      const index: number[] = []
      for (let r = r0; r <= r0 + rows; r++) {
        for (let c = c0; c <= c0 + columns; c++) {
          position.push(c * grid - size / 2, ground.heights[r * side + c], r * grid - size / 2)
          normal.push(...slope(r, c).toArray())
          uv.push(c / (side - 1), 1 - r / (side - 1))
        }
      }
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < columns; c++) {
          const a = r * (columns + 1) + c
          const d = a + columns + 1
          index.push(a, d, a + 1, a + 1, d, d + 1)
        }
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geometry.setIndex(index)
      const mesh = new THREE.Mesh(geometry, material)
      mesh.receiveShadow = true
      scene.add(mesh)
    }
  }
  return material
}

const BANK = 0.7

function addBanks(scene: THREE.Object3D, data: TownData, ground: Ground, index: RoadIndex, walks: Flat, material: THREE.Material) {
  const position: number[] = []
  const uv: number[] = []
  const order: number[] = []
  const { points } = walks
  for (const [from, to, side] of rims(walks)) {
    const [ax, az, bx, bz] = [points[from * 2], points[from * 2 + 1], points[to * 2], points[to * 2 + 1]]
    const long = Math.hypot(bx - ax, bz - az)
    if (long < 0.01) continue
    const [ox, oz] = [(-(bz - az) * side) / long, ((bx - ax) * side) / long]
    if (index.covers((ax + bx) / 2 + ox * BANK, (az + bz) / 2 + oz * BANK, 1.2)) continue
    const first = position.length / 3
    for (const [x, z, lift] of [[ax, az, 0.25], [bx, bz, 0.25], [bx + ox * BANK, bz + oz * BANK, -0.03], [ax + ox * BANK, az + oz * BANK, -0.03]]) {
      position.push(x, ground.at(x, z) + lift, z)
      uv.push(x / data.size + 0.5, 0.5 - z / data.size)
    }
    if (side > 0) order.push(first, first + 2, first + 1, first, first + 3, first + 2)
    else order.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(order)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  scene.add(mesh)
}

export function rims({ points, corners }: Flat) {
  const edges = new Map<string, [from: number, to: number, side: number]>()
  for (let i = 0; i < corners.length; i += 3) {
    const [a, b, c] = [corners[i], corners[i + 1], corners[i + 2]]
    for (const [from, to, other] of [[a, b, c], [b, c, a], [c, a, b]]) {
      const key = from < to ? `${from},${to}` : `${to},${from}`
      if (edges.delete(key)) continue
      const [dx, dz] = [points[to * 2] - points[from * 2], points[to * 2 + 1] - points[from * 2 + 1]]
      const inner = (points[other * 2] - points[from * 2]) * -dz + (points[other * 2 + 1] - points[from * 2 + 1]) * dx
      edges.set(key, [from, to, inner > 0 ? -1 : 1])
    }
  }
  return edges.values()
}

function dense(road: Road, step: number) {
  const result: { x: number; z: number; nx: number; nz: number }[] = []
  const { points } = road
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1]
    const [bx, bz] = points[i]
    const length = Math.hypot(bx - ax, bz - az)
    const count = Math.max(1, Math.ceil(length / step))
    for (let k = i === 1 ? 0 : 1; k <= count; k++) {
      result.push({ x: ax + ((bx - ax) * k) / count, z: az + ((bz - az) * k) / count, nx: 0, nz: 0 })
    }
  }
  result.forEach((point, i) => {
    const before = result[Math.max(0, i - 1)]
    const after = result[Math.min(result.length - 1, i + 1)]
    const length = Math.hypot(after.x - before.x, after.z - before.z) || 1
    point.nx = -(after.z - before.z) / length
    point.nz = (after.x - before.x) / length
  })
  return result
}

function drape(layer: Chunks, flat: Flat, ground: Ground, lift: number, color: THREE.Color, curb: number) {
  const { points, corners } = flat
  const at = (i: number): Vec => [points[i * 2], ground.at(points[i * 2], points[i * 2 + 1]) + lift, points[i * 2 + 1]]
  for (let i = 0; i < corners.length; i += 3) {
    const [pa, pb, pc] = [at(corners[i]), at(corners[i + 1]), at(corners[i + 2])]
    layer.at(pa[0], pa[2]).triangle(pa, pb, pc, UP, color, [pa[0] / 4, pa[2] / 4, pb[0] / 4, pb[2] / 4, pc[0] / 4, pc[2] / 4])
  }
  if (!curb) return
  for (const [from, to, side] of rims(flat)) {
    const [a, b] = [at(from), at(to)]
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]]
    const long = Math.hypot(dx, dz) / 4
    layer.at(a[0], a[2]).quad([a[0], a[1] - curb, a[2]], [b[0], b[1] - curb, b[2]], b, a, [-dz * side, 0, dx * side], color, long, 0, curb / 4)
  }
}

export function addRoads(scene: THREE.Object3D, data: TownData, ground: Ground, index: RoadIndex, materials: Materials, street: Street | null, earth: THREE.Material, lots: Lots | null) {
  const layers = { asphalt: new Chunks(), concrete: new Chunks(), earth: new Chunks() }
  const chunks = new Chunks()
  const ribbon = (road: Road, from: number, to: number, lift: number, layer: Chunks, color: THREE.Color, keep?: (x: number, z: number) => boolean) => {
    const line = dense(road, 2)
    const strips = Math.max(1, Math.ceil((to - from) / 2))
    const at = (i: number, k: number): Vec => {
      const offset = from + (k / strips) * (to - from)
      const x = line[i].x + line[i].nx * offset
      const z = line[i].z + line[i].nz * offset
      return [x, ground.at(x, z) + lift, z]
    }
    for (let i = 1; i < line.length; i++) {
      const batch = layer.at(line[i].x, line[i].z)
      const middle = at(i, strips / 2)
      if (keep && !keep(middle[0], middle[2])) continue
      for (let k = 0; k < strips; k++) {
        batch.quad(at(i - 1, k), at(i - 1, k + 1), at(i, k + 1), at(i, k), UP, color, 0.5, i * 0.5, i * 0.5 + 0.5)
      }
      if (!keep) continue
      for (const k of [0, strips]) {
        const [a, b] = [at(i - 1, k), at(i, k)]
        const side = k ? 1 : -1
        batch.quad([a[0], a[1] - 0.3, a[2]], [b[0], b[1] - 0.3, b[2]], b, a, [line[i].nx * side, 0, line[i].nz * side], color)
      }
    }
  }
  const curbs = new Set(lots?.parked.map((i) => data.roads[i]))
  const open = (x: number, z: number) => !index.covers(x, z, 0.4)
  for (const road of data.roads) {
    if (street && (TRAILS.has(road.kind) || WALKS.has(road.kind))) continue
    const half = road.width / 2
    const main = STREETS.has(road.kind)
    const [layer, color] = TRAILS.has(road.kind) ? [layers.earth, DIRT] : WALKS.has(road.kind) ? [layers.concrete, SIDEWALK] : [layers.asphalt, ASPHALT]
    ribbon(road, -half, half, main ? 0.12 : 0.09, layer, color)
    if (!main) continue
    if (!street) {
      ribbon(road, half, half + 3.4, 0.27, layers.concrete, SIDEWALK, open)
      ribbon(road, -half - 3.4, -half, 0.27, layers.concrete, SIDEWALK, open)
    }
    const clear = (x: number, z: number) => !index.covers(x, z, 1.5, road.name)
    for (const { at, wide, yellow, dashed } of laneMarks(road, curbs.has(road))) paint(road, at - wide / 2, at + wide / 2, clear, yellow ? PAINT : WHITE, dashed)
  }
  function paint(road: Road, from: number, to: number, clear: (x: number, z: number) => boolean, color: THREE.Color, dashed: boolean) {
    const line = dense(road, 2)
    for (let i = 1; i < line.length; i++) {
      if ((dashed && i % 6 > 1) || !clear(line[i].x, line[i].z)) continue
      const at = (j: number, offset: number): Vec => {
        const [x, z] = [line[j].x + line[j].nx * offset, line[j].z + line[j].nz * offset]
        return [x, ground.at(x, z) + 0.14, z]
      }
      chunks.at(line[i].x, line[i].z).quad(at(i - 1, from), at(i - 1, to), at(i, to), at(i, from), UP, color)
    }
  }
  if (street) {
    drape(layers.concrete, street.walks, ground, 0.27, SIDEWALK, 0.4)
    addBanks(scene, data, ground, index, street.walks, earth)
    drape(layers.asphalt, street.corners, ground, 0.1, ASPHALT, 0)
    drape(layers.concrete, street.paths, ground, 0.09, SIDEWALK, 0)
    drape(layers.earth, street.trails, ground, 0.09, DIRT, 0)
    if (street.medians) drape(layers.concrete, street.medians, ground, 0.27, SIDEWALK, 0.35)
    if (street.lawns) drape(layers.earth, street.lawns, ground, 0.27, GRASS, 0.35)
  }
  for (const [x, z, angle] of lots?.stalls ?? []) {
    const [ax, az, sx, sz] = [Math.sin(angle), Math.cos(angle), Math.cos(angle), -Math.sin(angle)]
    const at = (side: number, along: number): Vec => {
      const [px, pz] = [x + sx * side + (ax * along * STALL[1]) / 2, z + sz * side + (az * along * STALL[1]) / 2]
      return [px, ground.at(px, pz) + 0.05, pz]
    }
    for (const side of [-STALL[0] / 2, STALL[0] / 2]) chunks.at(x, z).quad(at(side - 0.05, -1), at(side - 0.05, 1), at(side + 0.05, 1), at(side + 0.05, -1), UP, WHITE)
  }
  addCrosswalks(chunks, data, ground, street?.crossings ?? [])
  const lines = worn(new THREE.MeshStandardMaterial({ vertexColors: true, map: materials.concrete.map, normalMap: materials.concrete.normalMap, roughness: 0.8 }), 1.7, 0.6, 0.55)
  lines.color.setScalar(2.4)
  for (const material of [materials.asphalt, materials.concrete, lines]) {
    material.polygonOffset = true
    material.polygonOffsetFactor = material.polygonOffsetUnits = -2
  }
  layers.asphalt.addTo(scene, materials.asphalt, false)
  layers.concrete.addTo(scene, materials.concrete, false)
  layers.earth.addTo(scene, materials.earth, false)
  chunks.addTo(scene, lines, false)
}

const STRIPE = 0.95
const DEEP = 1.3
const BESIDE = 12

function addCrosswalks(chunks: Chunks, data: TownData, ground: Ground, mapped: Street['crossings']) {
  for (const [ax, az, bx, bz, painted] of mapped) {
    if (!painted) continue
    const length = Math.hypot(bx - ax, bz - az)
    const [dx, dz] = [(bx - ax) / length, (bz - az) / length]
    const count = Math.floor((length - 0.6) / STRIPE)
    const start = (length - count * STRIPE + STRIPE - 0.5) / 2
    for (let i = 0; i < count; i++) {
      const at = (across: number, t: number): Vec => {
        const s = start + i * STRIPE + t
        const [x, z] = [ax + dx * s - dz * across, az + dz * s + dx * across]
        return [x, ground.at(x, z) + 0.145, z]
      }
      chunks.at(ax, az).quad(at(-DEEP, 0), at(-DEEP, 0.5), at(DEEP, 0.5), at(DEEP, 0), UP, ZEBRA)
    }
  }
  const key = ([x, z]: Point) => `${Math.round(x)},${Math.round(z)}`
  const names = new Map<string, Set<string>>()
  for (const road of data.roads) {
    if (!road.name) continue
    for (const point of road.points) {
      if (!names.has(key(point))) names.set(key(point), new Set())
      names.get(key(point))!.add(road.name.replace(/^(North|South|East|West) /, ''))
    }
  }
  for (const road of data.roads) {
    if (!STREETS.has(road.kind)) continue
    for (const points of [road.points, [...road.points].reverse()]) {
      const [a, b] = points
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      if ((names.get(key(a))?.size ?? 0) < 2 || length < 13) continue
      const [dx, dz] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length]
      const [px, pz] = [a[0] + dx * 7.5, a[1] + dz * 7.5]
      if (mapped.some(([ax, az, bx, bz]) => Math.hypot((ax + bx) / 2 - px, (az + bz) / 2 - pz) < BESIDE)) continue
      const count = Math.floor((road.width - 1) / 0.95)
      for (let i = 0; i < count; i++) {
        const across = -road.width / 2 + 0.7 + i * 0.95
        const at = (s: number, t: number): Vec => {
          const x = a[0] + dx * s - dz * (across + t)
          const z = a[1] + dz * s + dx * (across + t)
          return [x, ground.at(x, z) + 0.145, z]
        }
        chunks.at(a[0], a[1]).quad(at(6.2, 0), at(6.2, 0.5), at(8.8, 0.5), at(8.8, 0), UP, ZEBRA)
      }
    }
  }
}
