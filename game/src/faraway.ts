import * as THREE from 'three'
import { patch, Shelves, type Tile } from './strip'
import type { Point, WallPhoto } from './town'

const BARELY = 0.015
const [WIDE, TALL] = [4096, 2048]
const DENSITY = 8
const MOST = 2400
const RIM = 1

type Ends = readonly [Point, Point]

export const codeOf = ({ building, edge }: { building: number; edge: number }) => `${building}:${edge}`

export function paper(map: THREE.Texture, lift: number) {
  return new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.5, roughness: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -lift, polygonOffsetUnits: lift ** 2 * -2 })
}

export const glow = ({ gain = 1 }: Pick<WallPhoto, 'gain'>, corners: number) => new Array<number>(corners * 3).fill(gain)

export async function picture(file: string) {
  const reply = await fetch(file)
  if (!reply.ok) throw new Error('no picture')
  const map = new THREE.Texture(await createImageBitmap(await reply.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
  map.flipY = false
  map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  return map
}

export async function read<T>(file: string): Promise<T | null> {
  const reply = await fetch(file)
  return reply.ok && reply.headers.get('content-type')?.includes('json') ? reply.json() : null
}

function smaller(map: THREE.Texture, { length, tall }: WallPhoto) {
  const [resizeWidth, resizeHeight] = [length, tall].map((side) => Math.max(1, Math.round(side * DENSITY)))
  return createImageBitmap(map.image as ImageBitmap, { resizeWidth, resizeHeight, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
}

class Sheet {
  readonly mesh: THREE.Mesh
  private count = 0
  private most: number

  constructor(map: THREE.Texture, most: number) {
    this.most = most
    map.anisotropy = 4
    const geometry = new THREE.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]] as const) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(most * 4 * size), size))
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(most * 6), 1))
    geometry.setDrawRange(0, 0)
    this.mesh = new THREE.Mesh(geometry, paper(map, 1))
    this.mesh.receiveShadow = true
    this.mesh.frustumCulled = false
  }

  get full() {
    return this.count >= this.most
  }

  add(view: Pick<WallPhoto, 'length' | 'bottom' | 'tall' | 'gain'>, ends: Ends, tile: Tile) {
    const { geometry } = this.mesh
    const { places, spots, facing, order } = patch([[0, view.bottom + view.tall], [view.length, view.bottom + view.tall]], view, ends, BARELY, tile)
    const first = this.count++ * 4
    const put = (attribute: THREE.BufferAttribute, values: number[], from: number) => {
      attribute.set(values, from)
      attribute.addUpdateRange(from, values.length)
      attribute.needsUpdate = true
    }
    for (const [name, values] of [['position', places], ['normal', facing], ['color', glow(view, 4)], ['uv', spots]] as const) {
      const attribute = geometry.getAttribute(name) as THREE.BufferAttribute
      put(attribute, values, first * attribute.itemSize)
    }
    put(geometry.index!, order.map((corner) => corner + first), (first / 4) * 6)
    geometry.setDrawRange(0, this.count * 6)
  }
}

class Atlas {
  readonly sheet: Sheet
  private map = new THREE.DataTexture(null, WIDE, TALL)
  private shelves = new Shelves(WIDE, TALL)

  constructor(private renderer: THREE.WebGLRenderer) {
    const { map } = this
    map.source.dataReady = false
    map.colorSpace = THREE.SRGBColorSpace
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    this.sheet = new Sheet(map, MOST)
    renderer.initTexture(map)
  }

  add(view: WallPhoto, ends: Ends, small: ImageBitmap) {
    const spot = this.sheet.full ? null : this.shelves.place(small.width + 2 * RIM, small.height + 2 * RIM)
    if (!spot) return false
    const [x, y] = [spot[0] + RIM, spot[1] + RIM]
    this.copy(new THREE.Texture(small), x, y, false)
    this.sheet.add(view, ends, [x / WIDE, y / TALL, (x + small.width) / WIDE, (y + small.height) / TALL])
    return true
  }

  blend(blank: THREE.Texture) {
    this.copy(blank, WIDE - 1, TALL - 1, true)
  }

  private copy(piece: THREE.Texture, x: number, y: number, blend: boolean) {
    this.map.mipmapsAutoUpdate = blend
    this.renderer.copyTextureToTexture(piece, this.map, null, new THREE.Vector2(x, y))
  }
}

interface Distant {
  size: [number, number]
  walls: { building: number; edge: number; at: [number, number, number, number]; tall: number }[]
}

export class Faraway {
  private atlases: Atlas[] = []
  private blank = new THREE.DataTexture(new Uint8Array(4), 1, 1)
  private known = new Set<string>()

  constructor(
    private renderer: THREE.WebGLRenderer,
    private hung: (mesh: THREE.Mesh) => void,
  ) {}

  has(view: WallPhoto) {
    return this.known.has(codeOf(view))
  }

  async load(folder: string, views: Map<string, { view: WallPhoto; ends: Ends }>) {
    this.open()
    const distant = await read<Distant>(`${folder}/distant.json`)
    const walls = distant?.walls.filter((wall) => views.has(codeOf(wall))) ?? []
    if (!distant || !walls.length) return
    const [wide, high] = distant.size
    const sheet = new Sheet(await picture(`${folder}/distant.webp`), walls.length)
    for (const { building, edge, at: [x, y, w, h], tall } of walls) {
      const { view, ends } = views.get(codeOf({ building, edge }))!
      sheet.add({ ...view, tall }, ends, [x / wide, 1 - (y + h) / high, (x + w) / wide, 1 - y / high])
      this.known.add(codeOf(view))
    }
    this.hung(sheet.mesh)
  }

  shrink(map: THREE.Texture, view: WallPhoto) {
    return smaller(map, view)
  }

  add(some: { view: WallPhoto; ends: Ends; small: ImageBitmap }[]) {
    const used = new Set<Atlas>()
    for (const { view, ends, small } of some) {
      if (this.has(view)) continue
      if (!this.atlases.at(-1)?.add(view, ends, small)) this.open().add(view, ends, small)
      used.add(this.atlases.at(-1)!)
      this.known.add(codeOf(view))
      small.close()
    }
    for (const atlas of used) atlas.blend(this.blank)
  }

  private open() {
    const atlas = new Atlas(this.renderer)
    this.atlases.push(atlas)
    this.hung(atlas.sheet.mesh)
    return atlas
  }
}
