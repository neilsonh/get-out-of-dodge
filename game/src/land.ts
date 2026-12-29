import type { flat } from './stretch'
import { readTile, tileAt, type Shape, type Tile } from './tiles'
import { patched, readHeights, sampler } from './tiff'
import type { Point } from './town'

const MAP = 'https://tiles.openfreemap.org/planet'
const PHOTO = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile'
const HEIGHT = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage'
const PATIENCE = 14000

type Near = ReturnType<typeof flat>
export type Layers = Record<string, Shape[]>

const corner = ({ z, x, y }: Tile): Point => {
  const all = 2 ** z
  return [(x / all) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / all))) * 180) / Math.PI]
}

function under(near: Near, span: number, z: number): Tile[] {
  const [a, b] = [near.back([-span / 2, -span / 2]), near.back([span / 2, span / 2])]
  const [from, to] = [tileAt(a.lon, a.lat, z), tileAt(b.lon, b.lat, z)]
  return Array.from({ length: (to.x - from.x + 1) * (to.y - from.y + 1) }, (_, i) => ({ z, x: from.x + (i % (to.x - from.x + 1)), y: from.y + Math.floor(i / (to.x - from.x + 1)) }))
}

const get = (address: string) => fetch(address, { signal: AbortSignal.timeout(PATIENCE) }).then((reply) => {
  if (!reply.ok) throw new Error(String(reply.status))
  return reply
})

let template: Promise<string> | null = null
const pieces = new Map<string, Promise<Layers>>()

export async function mapped(near: Near, span: number, z: number, layers: string[]): Promise<Layers> {
  template ??= get(MAP).then((reply) => reply.json()).then(({ tiles }) => tiles[0] as string)
  const address = await template
  const parts = await Promise.all(under(near, span, z).map((tile) => {
    const key = `${tile.z}/${tile.x}/${tile.y}`
    const whole = `${key} ${layers}`
    if (!pieces.has(whole)) pieces.set(whole, get(address.replace('{z}/{x}/{y}', key)).then((reply) => reply.arrayBuffer()).then((bytes) => readTile(new Uint8Array(bytes), tile, layers)))
    return pieces.get(whole)!.catch((): Layers => ({}))
  }))
  return Object.fromEntries(layers.map((layer) => [layer, parts.flatMap((part) => part[layer] ?? [])]))
}

export const forget = () => pieces.clear()

export async function photographed(near: Near, span: number, side: number, zooms: number[]) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.fillStyle = '#8f8768'
  pen.fillRect(0, 0, side, side)
  const sheets = zooms.map((z) => Promise.all(under(near, span, z).map(async (tile) => {
    const image = await get(`${PHOTO}/${tile.z}/${tile.y}/${tile.x}`).then((reply) => reply.blob()).then((blob) => createImageBitmap(blob)).catch(() => null)
    return { tile, image }
  })))
  for (const sheet of sheets) {
    for (const { tile, image } of await sheet) {
      if (!image) continue
      const [[ax, az], [bx, bz]] = [near.place(corner(tile)), near.place(corner({ ...tile, x: tile.x + 1, y: tile.y + 1 }))].map(([x, z]) => [Math.round((x / span + 0.5) * side), Math.round((z / span + 0.5) * side)])
      pen.drawImage(image, ax, az, bx - ax, bz - az)
      image.close()
    }
  }
  return canvas
}

export async function measured(near: Near, span: number, side: number) {
  const [a, b] = [near.back([-span / 2, span / 2]), near.back([span / 2, -span / 2])]
  const query = new URLSearchParams({ bbox: [a.lon, a.lat, b.lon, b.lat].join(','), bboxSR: '4326', imageSR: '4326', size: `${side},${side}`, format: 'tiff', pixelType: 'F32', interpolation: 'RSP_BilinearInterpolation', f: 'image' })
  const pull = () => get(`${HEIGHT}?${query}`).then((reply) => reply.arrayBuffer()).then(readHeights)
  return sampler(patched(await pull().catch(pull)), span)
}

export function rolling(x: number, z: number) {
  return Math.sin(x / 410 + 1.3) * Math.cos(z / 530) * 7 + Math.sin(x / 170 + z / 230) * 2.4
}
