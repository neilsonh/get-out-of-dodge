import * as THREE from 'three'
import { codeOf, Faraway, glow, paper, picture, read } from './faraway'
import { patch, skyline } from './strip'
import type { Point, TownData, WallPhoto } from './town'

const PROUD = 0.04
const NEAR = 130
const FAR = 170
const HANDFUL = 12

export type Tones = Record<string, { color: string }>

interface Spot {
  view: WallPhoto
  ends: [Point, Point]
  x: number
  z: number
  mesh: THREE.Mesh | null
  shown: number
}

const folder = (name: string) => `/desk/walls/${name}`

export const loadWallPhotos = async (name: string) => ((await read<WallPhoto[]>(`${folder(name)}/walls.json`)) ?? []).filter(({ stamp }) => stamp)

export const loadTones = async (name: string) => (await read<Tones>(`${folder(name)}/tones.json`)) ?? {}

function discard(map: THREE.Texture | null) {
  ;(map?.image as ImageBitmap | undefined)?.close()
  map?.dispose()
}

const paint = (mesh: THREE.Mesh) => mesh.material as THREE.MeshStandardMaterial

export class WallPhotos {
  added: (mesh: THREE.Mesh) => void = () => undefined
  arrived: (view: WallPhoto) => void = () => undefined
  private spots = new Map<string, Spot>()
  private queue: Spot[] = []
  private busy = new Set<Spot>()
  private pumping = false
  private at: Point = [0, 0]
  private line = Promise.resolve()

  constructor(
    private scene: THREE.Scene,
    private name: string,
    private data: TownData,
    private faraway: Faraway,
    views: WallPhoto[],
  ) {
    for (const view of views) this.place(view)
  }

  get lines() {
    return [...this.spots.values()].map(({ ends }) => ends)
  }

  async spread() {
    await this.faraway.load(folder(this.name), this.spots)
    const missed = [...this.spots.values()].filter(({ view }) => !this.faraway.has(view)).map(({ view }) => view)
    this.hear(missed)
  }

  hear(views: WallPhoto[]) {
    const known = (view: WallPhoto) => this.spots.get(codeOf(view))
    for (const view of views) {
      const spot = known(view)
      if (spot && view.stamp > spot.view.stamp) spot.view = view
    }
    const fresh = views.filter((view) => !known(view) || !this.faraway.has(view))
    for (let from = 0; from < fresh.length; from += HANDFUL) this.line = this.line.then(() => this.arrive(fresh.slice(from, from + HANDFUL)))
  }

  update(x: number, z: number) {
    this.at = [x, z]
    const wanted: [number, Spot][] = []
    for (const spot of this.spots.values()) {
      const away = Math.hypot(spot.x - x, spot.z - z)
      if (away < NEAR && spot.shown !== spot.view.stamp && !this.busy.has(spot)) wanted.push([away, spot])
      if (away > FAR && spot.mesh) this.drop(spot)
    }
    this.queue = wanted.sort((a, b) => a[0] - b[0]).map(([, spot]) => spot)
  }

  async fill(filled: (share: number) => void) {
    const spots = this.queue.splice(0)
    let done = 0
    await Promise.all(spots.map((spot) => this.show(spot).then(() => filled(++done / spots.length))))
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

  private file({ building, edge, stamp }: WallPhoto) {
    return `${folder(this.name)}/${building}-${edge}-0.webp?v=${stamp}`
  }

  private place(view: WallPhoto) {
    const { points } = this.data.buildings[view.building]
    const ends: [Point, Point] = [points[view.edge], points[(view.edge + 1) % points.length]]
    const spot: Spot = { view, ends, x: (ends[0][0] + ends[1][0]) / 2, z: (ends[0][1] + ends[1][1]) / 2, mesh: null, shown: 0 }
    this.spots.set(codeOf(view), spot)
    return spot
  }

  private async arrive(views: WallPhoto[]) {
    const ready = await Promise.all(
      views.map(async (view) => {
        try {
          const map = await picture(this.file(view))
          return { view, map, small: await this.faraway.shrink(map, view) }
        } catch {
          return null
        }
      }),
    )
    await new Promise(requestAnimationFrame)
    const found = ready.filter((one) => one !== null)
    this.faraway.add(found.map(({ view, small }) => {
      const { points } = this.data.buildings[view.building]
      return { view, small, ends: [points[view.edge], points[(view.edge + 1) % points.length]] }
    }))
    for (const { view, map } of found) {
      const known = this.spots.get(codeOf(view))
      const spot = known ?? this.place(view)
      if (!known) this.arrived(view)
      if (!spot.mesh && Math.hypot(spot.x - this.at[0], spot.z - this.at[1]) < NEAR) this.hang(spot, view, map)
      else discard(map)
    }
  }

  private async show(spot: Spot) {
    const { view } = spot
    this.busy.add(spot)
    const map = await picture(this.file(view)).catch(() => null)
    this.busy.delete(spot)
    if (map) this.hang(spot, view, map)
    else spot.shown = view.stamp
  }

  private hang(spot: Spot, view: WallPhoto, map: THREE.Texture) {
    map.anisotropy = 8
    spot.shown = view.stamp
    if (spot.mesh) {
      discard(paint(spot.mesh).map)
      paint(spot.mesh).map = map
      return
    }
    const { places, spots, facing, order } = patch(skyline(view), view, spot.ends, PROUD)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(places, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(facing, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(glow(view, places.length / 3), 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(spots, 2))
    geometry.setIndex(order)
    spot.mesh = new THREE.Mesh(geometry, paper(map, 2))
    spot.mesh.receiveShadow = true
    this.added(spot.mesh)
    this.scene.add(spot.mesh)
  }

  private drop(spot: Spot) {
    const mesh = spot.mesh!
    this.scene.remove(mesh)
    mesh.geometry.dispose()
    discard(paint(mesh).map)
    paint(mesh).dispose()
    Object.assign(spot, { mesh: null, shown: 0 })
  }
}
