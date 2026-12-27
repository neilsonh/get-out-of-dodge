import * as THREE from 'three'
import type { Point, Shape, TownData } from './town'

const DENSITY = 40
const PROUD = 0.04
const BARELY = 0.015
const CELL = 0.25
const DEEPEST = 1.6
const NEAR = 130
const FAR = 170
const GENTLE = '0.5'
const SHEER = '0.8'

async function picture(file: string) {
  const reply = await fetch(file)
  const map = new THREE.Texture(await createImageBitmap(await reply.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
  map.flipY = false
  map.needsUpdate = true
  return map
}

async function raised(file: string) {
  const reply = await fetch(file)
  if (!reply.ok || !reply.headers.get('content-type')?.includes('png')) return null
  const picture = await createImageBitmap(await reply.blob())
  const canvas = new OffscreenCanvas(picture.width, picture.height)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(picture, 0, 0)
  const { data, width, height } = context.getImageData(0, 0, picture.width, picture.height)
  return (share: number, rise: number) => {
    const x = Math.min(width - 1, Math.floor(share * (width - 1)))
    const y = Math.min(height - 1, Math.floor((1 - rise) * (height - 1)))
    return (data[(y * width + x) * 4] / 255) * DEEPEST
  }
}

function smooth(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float steep;\nvarying float vSteep;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSteep = steep;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vSteep;')
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vMapUv, 5.0).rgb * 0.85, smoothstep(${GENTLE}, ${SHEER}, vSteep));`,
    )
}

export interface WallPhoto {
  building: number
  edge: number
  view: number
  length: number
  bottom: number
  tall?: number
  span?: [number, number]
  side?: boolean
  color?: string
  grain?: number
}

export async function loadWallPhotos(name: string) {
  const reply = await fetch(`/${name}/walls/walls.json`)
  if (!reply.ok || !reply.headers.get('content-type')?.includes('json')) return []
  return ((await reply.json()) as WallPhoto[]).filter((view) => view.view === 0)
}

interface Distant {
  size: [number, number]
  walls: { building: number; edge: number; at: [number, number, number, number]; tall: number }[]
}

export async function hangDistant(name: string, data: TownData, views: WallPhoto[]) {
  const reply = await fetch(`/${name}/walls/distant.json`)
  if (!reply.ok || !reply.headers.get('content-type')?.includes('json')) return null
  const { size, walls } = (await reply.json()) as Distant
  const known = new Map(views.map((view) => [`${view.building}:${view.edge}`, view]))
  const places: number[] = []
  const spots: number[] = []
  const order: number[] = []
  for (const { building, edge, at, tall } of walls) {
    const view = known.get(`${building}:${edge}`)
    if (!view) continue
    const [a, b] = ends(data, view)
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const [ox, oz] = [(-(b[1] - a[1]) / long) * BARELY, ((b[0] - a[0]) / long) * BARELY]
    const [left, right, top, bottom] = [at[0] / size[0], (at[0] + at[2]) / size[0], 1 - at[1] / size[1], 1 - (at[1] + at[3]) / size[1]]
    const first = places.length / 3
    places.push(a[0] + ox, view.bottom, a[1] + oz, b[0] + ox, view.bottom, b[1] + oz, b[0] + ox, view.bottom + tall, b[1] + oz, a[0] + ox, view.bottom + tall, a[1] + oz)
    spots.push(left, bottom, right, bottom, right, top, left, top)
    order.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  const map = await picture(`/${name}/walls/distant.webp`)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(spots, 2))
  geometry.setIndex(order)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }))
  mesh.receiveShadow = true
  return mesh
}

export async function loadSides(name: string) {
  const reply = await fetch(`/${name}/walls/sides.json`)
  if (!reply.ok || !reply.headers.get('content-type')?.includes('json')) return []
  return (await reply.json()) as { building: number; edge: number; color: string; grain: number }[]
}

export async function loadTones(name: string) {
  const reply = await fetch(`/${name}/walls/tones.json`)
  if (!reply.ok || !reply.headers.get('content-type')?.includes('json')) return new Map<number, string>()
  const tones = (await reply.json()) as Record<string, { color: string }>
  return new Map(Object.entries(tones).map(([building, { color }]) => [Number(building), color]))
}

function ends(data: TownData, view: WallPhoto) {
  const { points } = data.buildings[view.building]
  return [points[view.edge], points[(view.edge + 1) % points.length]]
}

export class WallPhotos {
  private shown = new Map<WallPhoto, THREE.Mesh | null>()
  private middles: [WallPhoto, number, number][]
  readonly lines: [Point, Point][]
  added: (mesh: THREE.Mesh) => void = () => undefined
  private queue: WallPhoto[] = []
  private pumping = false

  constructor(
    private scene: THREE.Scene,
    private name: string,
    private data: TownData,
    views: WallPhoto[],
    private shapes: Map<string, Shape>,
    private flat: boolean,
  ) {
    this.lines = views.map((view) => ends(data, view) as [Point, Point])
    this.middles = views.map((view) => {
      const [a, b] = ends(data, view)
      return [view, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    })
  }

  update(x: number, z: number) {
    const wanted: [number, WallPhoto][] = []
    for (const [view, mx, mz] of this.middles) {
      const away = Math.hypot(mx - x, mz - z)
      const mesh = this.shown.get(view)
      if (away < NEAR && mesh === undefined) wanted.push([away, view])
      if (away > FAR && mesh) {
        this.scene.remove(mesh)
        mesh.geometry.dispose()
        const material = mesh.material as THREE.MeshStandardMaterial
        ;(material.map?.image as ImageBitmap | undefined)?.close()
        material.map?.dispose()
        material.dispose()
        this.shown.delete(view)
      }
    }
    this.queue = wanted.sort((a, b) => a[0] - b[0]).map(([, view]) => view)
  }

  async fill(filled: (share: number) => void) {
    const views = this.queue.splice(0)
    let done = 0
    await Promise.all(views.map((view) => this.show(view).then(() => filled(++done / views.length))))
  }

  async trickle() {
    if (this.pumping) return
    this.pumping = true
    try {
      while (this.queue.length) {
        await this.show(this.queue.shift()!)
        await new Promise(requestAnimationFrame)
      }
    } finally {
      this.pumping = false
    }
  }

  private async show(view: WallPhoto) {
    this.shown.set(view, null)
    const mesh = await this.build(view)
    this.shown.set(view, mesh)
    this.added(mesh)
    this.scene.add(mesh)
  }

  private async build(view: WallPhoto) {
    const { data, shapes, name, flat } = this
    {
      const map = await picture(`/${name}/walls/${view.building}-${view.edge}-0.webp`)
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 8
      const [a, b] = ends(data, view)
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const out = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length]
      const tall = view.tall ?? (map.image as ImageBitmap).height / DENSITY
      const shape = shapes.get(`${data.buildings[view.building].id}:${view.edge}`)
      const line = shape ? shape.outline : [[0, view.bottom + tall], [view.length, view.bottom + tall]]
      const roof = (u: number) => {
        let i = 1
        while (i < line.length - 1 && line[i][0] < u) i++
        const [[u0, h0], [u1, h1]] = [line[i - 1], line[i]]
        return Math.min(view.bottom + tall, h0 + ((h1 - h0) * Math.min(1, Math.max(0, (u - u0) / Math.max(u1 - u0, 0.001)))))
      }
      const raise = flat ? null : await raised(`/${name}/walls/${view.building}-${view.edge}-0.depth.png`)
      const [across, up] = [Math.max(1, Math.round(view.length / CELL)), Math.max(1, Math.round(tall / CELL))]
      const places: number[] = []
      const spots: number[] = []
      const order: number[] = []
      for (let j = 0; j <= up; j++) {
        for (let i = 0; i <= across; i++) {
          const share = i / across
          const high = Math.min(view.bottom + (j / up) * tall, roof(share * view.length))
          const rise = (high - view.bottom) / tall
          const edge = i === 0 || i === across || j === 0 || high >= roof(share * view.length) - 0.01
          const d = PROUD + (raise && !edge ? raise(share, rise) : 0)
          places.push(a[0] + (b[0] - a[0]) * share + out[0] * d, high, a[1] + (b[1] - a[1]) * share + out[1] * d)
          spots.push(share, rise)
          if (i && j) {
            const at = j * (across + 1) + i
            order.push(at - across - 2, at - across - 1, at, at - across - 2, at, at - 1)
          }
        }
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(spots, 2))
      geometry.setIndex(order)
      geometry.computeVertexNormals()
      const normals = geometry.getAttribute('normal')
      const steep = new Float32Array(normals.count)
      for (let i = 0; i < normals.count; i++) steep[i] = 1 - Math.abs(normals.getX(i) * out[0] + normals.getZ(i) * out[1])
      geometry.setAttribute('steep', new THREE.BufferAttribute(steep, 1))
      const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })
      material.onBeforeCompile = smooth
      material.customProgramCacheKey = () => 'wall-photo'
      const mesh = new THREE.Mesh(geometry, material)
      mesh.receiveShadow = true
      return mesh
    }
  }
}
