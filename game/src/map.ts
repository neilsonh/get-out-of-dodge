import './map.css'
import { Arrows, PAN_SPEED } from './arrows'
import { coasted, Flick, kept, opening, panned, seenAt, zoomed, type Chart, type Room } from './chart'
import type { Shop } from './doors'
import { ARMED, TRADES, type Trade } from './goods'
import { icon, paint } from './icons'
import { LOOT, type Loot } from './loot'
import { joined, nameStreets, Taken, type Label } from './naming'
import { onPinch, scrolled } from './pinch'
import { stamped } from './stamps'
import type { Point, TownData } from './town'
import { rough, SEARCH } from './trip'

const SECRET: Trade[] = ['army', 'surplus']
const CARE: string[] = ['medicine', 'hospital', 'clinic']
const RAILS = new Set(['tram', 'light_rail', 'standard_gauge', 'subway', 'narrow_gauge', 'monorail', 'funicular'])
const [PAPER, BEYOND, BLOCK, EDGE] = ['#e9dfc6', '#d5c8a6', '#cdbf9f', '#b5a57f']
const [MAIN, SIDE, WALK, LANE] = ['#6d5b41', '#9c8967', '#b9a883', '#f6eed9']
const PUNCH = '#8a4fc0'
const INK = '#3e3220'
const [CELL, SLACK] = [200, 4]
const [STREET_FONT, STORE_FONT] = ['600 13px Georgia, serif', '600 12px ui-sans-serif, system-ui, sans-serif']
const [STREET_TALL, STORE_TALL] = [15, 14]
const [PUMP, DOT, ALIKE, NAMED, LONGEST] = [10, 2.5, 55, 3, 26]
const [NUDGE, SETTLE, SMOOTH] = [4, 0.002, 0.07]
const PAD_ZOOM = 2.4

interface Piece {
  path: Path2D
  low: Point
  high: Point
}

interface Band {
  width: number
  kind: 'road' | 'walk' | 'rail'
  pieces: Piece[]
}

interface Known {
  shop: Shop
  trade: Trade
  at: Point
}

interface Layout {
  size: number
  stamps: Known[]
  dots: Known[]
  streets: Label[]
  stores: { text: string; at: Point; down: number }[]
}

export interface Live {
  x: number
  z: number
  yaw: number
  loot: { kind: Loot; at: Point }[]
  box: { at: Point; clue: Point | null; found: boolean }
  trip: { driving: unknown; mine: { x: number; z: number } | null; ways: Point[] }
}

function gather(shapes: { points: Point[] }[], closed: boolean): Piece[] {
  const cells = new Map<string, Piece>()
  for (const { points } of shapes) {
    const [x, z] = points[Math.floor(points.length / 2)]
    const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`
    let piece = cells.get(key)
    if (!piece) cells.set(key, (piece = { path: new Path2D(), low: [Infinity, Infinity], high: [-Infinity, -Infinity] }))
    for (const [i, [px, pz]] of points.entries()) {
      if (i) piece.path.lineTo(px, pz)
      else piece.path.moveTo(px, pz)
      piece.low = [Math.min(piece.low[0], px), Math.min(piece.low[1], pz)]
      piece.high = [Math.max(piece.high[0], px), Math.max(piece.high[1], pz)]
    }
    if (closed) piece.path.closePath()
  }
  return [...cells.values()]
}

function gatherRoads(roads: TownData['roads']): Band[] {
  const sorted = new Map<string, { band: Omit<Band, 'pieces'>; roads: TownData['roads'] }>()
  for (const road of roads) {
    const kind = RAILS.has(road.kind) ? 'rail' : road.width <= SLACK ? 'walk' : 'road'
    const width = kind === 'road' ? Math.round(road.width) : 2
    const key = `${kind}${width}`
    if (!sorted.has(key)) sorted.set(key, { band: { kind, width }, roads: [] })
    sorted.get(key)!.roads.push(road)
  }
  const order = { walk: 0, road: 1, rail: 2 }
  return [...sorted.values()].map(({ band, roads }) => ({ ...band, pieces: gather(roads, false) })).sort((a, b) => order[a.kind] - order[b.kind] || a.width - b.width)
}

const weight = (trade: Trade) => (CARE.includes(trade) ? 2 : Number(TRADES[trade].gear))
const clipped = (name: string) => (name.length > LONGEST ? `${name.slice(0, LONGEST - 1).trimEnd()}…` : name)
const share = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)))

export class TownMap {
  private base = document.createElement('canvas')
  private top = document.createElement('canvas')
  private sheet = Object.assign(document.createElement('div'), { className: 'sheet' })
  private home: HTMLButtonElement
  private room: Room
  private chart: Chart = { x: 0, z: 0, scale: 0 }
  private fine = 1
  private following = true
  private stale = true
  private last = 0
  private waiting = { levels: 0, px: 0, py: 0 }
  private speed: [number, number] = [0, 0]
  private arrows = new Arrows()
  private layouts = new Map<number, Layout>()
  private words = new Map<string, HTMLCanvasElement>()
  private ruler = document.createElement('canvas').getContext('2d')!
  private blocks: Piece[]
  private bands: Band[]
  private known: { shop: Shop; trade: Trade }[]
  private sought: { shop: Shop; area: Point; mark: Trade; color: string; secret: boolean }[]
  private streets: { name: string; width: number; points: Point[] }[]

  constructor(
    private host: HTMLElement,
    private data: Pick<TownData, 'size' | 'buildings' | 'roads'>,
    shops: Shop[],
    private found: Set<Shop>,
    private pumps: Point[],
    keeper: Shop | null,
    punch: Shop | null,
    private still: boolean,
    private toggled: (open: boolean) => void,
  ) {
    this.sought = shops.filter((shop) => ARMED[shop.trade] || shop === keeper).map((shop) => ({ shop, area: rough(shop.door, data.size), mark: ARMED[shop.trade] ? shop.trade : 'guns', color: TRADES[ARMED[shop.trade] ? shop.trade : 'guns'].color, secret: SECRET.includes(shop.trade) }))
    if (punch) this.sought.push({ shop: punch, area: rough(punch.door, data.size), mark: 'tools', color: PUNCH, secret: false })
    this.known = shops
      .filter((shop) => !ARMED[shop.trade] && shop.trade !== 'gas' && shop !== keeper)
      .sort((a, b) => weight(b.trade) - weight(a.trade))
      .map((shop) => ({ shop, trade: shop.trade }))
    this.blocks = gather(data.buildings, true)
    this.bands = gatherRoads(data.roads)
    this.streets = joined(data.roads.flatMap(({ name, width, points, kind }) => (name && !RAILS.has(kind) ? [{ name, width, points }] : [])))
    this.room = { town: data.size, wide: 0, tall: 0 }
    const tools = Object.assign(document.createElement('div'), { className: 'tools' })
    tools.addEventListener('pointerdown', (event) => event.stopPropagation())
    const button = (mark: Element, label: string, act: () => void) => {
      const one = Object.assign(document.createElement('button'), { title: label, type: 'button' as const })
      one.setAttribute('aria-label', label)
      one.append(mark)
      one.addEventListener('mousedown', (event) => event.preventDefault())
      one.addEventListener('click', act)
      tools.append(one)
      return one
    }
    button(icon('plus'), 'Zoom in', () => this.nudge(1))
    button(icon('minus'), 'Zoom out', () => this.nudge(-1))
    this.home = button(icon('aim'), 'You', () => this.center())
    button(icon('close'), 'Close', () => this.show(false))
    this.sheet.append(this.base, this.top, tools)
    host.replaceChildren(this.sheet)
    this.listen()
    new ResizeObserver(() => this.open && this.fit()).observe(this.sheet)
  }

  get open() {
    return !this.host.hidden
  }

  show(open: boolean) {
    if (open === this.open) return
    this.host.hidden = !open
    this.arrows.drop()
    this.speed = [0, 0]
    this.waiting.levels = 0
    this.following = true
    this.last = performance.now()
    if (open) this.fit()
    this.toggled(open)
  }

  center() {
    this.following = true
    this.speed = [0, 0]
    this.waiting.levels = 0
  }

  nudge(levels: number) {
    this.zoom(levels, this.room.wide / 2, this.room.tall / 2)
  }

  slide(right: number, down: number, levels: number, delta: number) {
    if (right || down) this.pan(right * PAN_SPEED * delta, down * PAN_SPEED * delta)
    if (levels) this.apply(levels * PAD_ZOOM * delta, this.room.wide / 2, this.room.tall / 2)
  }

  private zoom(levels: number, px: number, py: number) {
    if (this.still) this.apply(levels, px, py)
    else this.waiting = { levels: this.waiting.levels + levels, px, py }
  }

  private apply(levels: number, px: number, py: number) {
    const { scale } = this.chart
    this.chart = zoomed(this.chart, this.room, levels, px, py)
    this.stale = true
    return this.chart.scale !== scale
  }

  private pan(right: number, down: number) {
    this.following = false
    this.chart = panned(this.chart, this.room, right, down)
    this.stale = true
  }

  private fit() {
    const { clientWidth: wide, clientHeight: tall } = this.sheet
    if (!wide || !tall) return
    const fine = Math.min(2, devicePixelRatio)
    if (fine !== this.fine) this.words.clear()
    this.fine = fine
    this.room = { town: this.data.size, wide, tall }
    this.chart = kept({ ...this.chart, scale: this.chart.scale || opening(this.room) }, this.room)
    for (const canvas of [this.base, this.top]) {
      canvas.width = Math.round(wide * fine)
      canvas.height = Math.round(tall * fine)
    }
    this.stale = true
  }

  private listen() {
    const { host, sheet } = this
    const tools = sheet.lastElementChild!
    const place = (event: MouseEvent) => {
      const { left, top } = sheet.getBoundingClientRect()
      return [event.clientX - left, event.clientY - top] as const
    }
    for (const kind of ['mousedown', 'mouseup', 'click', 'pointermove', 'dblclick'] as const) host.addEventListener(kind, (event) => event.stopPropagation())
    onPinch(host, (levels, px, py) => {
      this.following = false
      this.waiting.levels = 0
      this.apply(levels, px - sheet.offsetLeft, py - sheet.offsetTop)
    })
    host.addEventListener('wheel', (event) => {
      event.preventDefault()
      event.stopPropagation()
      const levels = scrolled(event)
      if (!levels) return
      this.following = false
      this.zoom(levels, ...place(event))
    }, { passive: false })
    host.addEventListener('pointerdown', (event) => event.target === host && event.button === 0 && this.show(false))
    sheet.addEventListener('dblclick', (event) => {
      if (tools.contains(event.target as Node)) return
      this.following = false
      this.zoom(1, ...place(event))
    })
    const flick = new Flick()
    let from: { id: number; x: number; y: number; moved: boolean } | null = null
    sheet.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || from) return
      from = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
      this.speed = [0, 0]
      flick.mark(event.clientX, event.clientY, event.timeStamp)
      sheet.setPointerCapture(event.pointerId)
    })
    sheet.addEventListener('pointermove', (event) => {
      if (from?.id !== event.pointerId) return
      const [x, y] = [event.clientX - from.x, event.clientY - from.y]
      if (!from.moved && Math.hypot(x, y) < NUDGE) return
      flick.mark(event.clientX, event.clientY, event.timeStamp)
      from = { ...from, x: event.clientX, y: event.clientY, moved: true }
      sheet.dataset.held = 'true'
      this.pan(-x, -y)
    })
    const lift = (event: PointerEvent) => {
      if (from?.id !== event.pointerId) return
      const [x, y] = flick.thrown(event.timeStamp)
      if (from.moved && event.type === 'pointerup' && !this.still) this.speed = [-x, -y]
      from = null
      delete sheet.dataset.held
    }
    for (const kind of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) sheet.addEventListener(kind, lift)
    addEventListener('keydown', (event) => {
      if (!this.open || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return
      if (event.code === 'Digit0' || event.code === 'Numpad0') this.center()
      else if (!this.arrows.press(event.code)) return
      event.preventDefault()
      event.stopImmediatePropagation()
    }, { capture: true })
    addEventListener('keyup', (event) => this.arrows.lift(event.code), { capture: true })
    addEventListener('blur', () => this.arrows.drop())
  }

  draw(live: Live) {
    const now = performance.now()
    const delta = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.advance(delta)
    if (this.following) {
      const next = kept({ ...this.chart, x: live.x, z: live.z }, this.room)
      if (next.x !== this.chart.x || next.z !== this.chart.z) this.stale = true
      this.chart = next
    }
    if (this.home.ariaPressed !== String(this.following)) this.home.ariaPressed = String(this.following)
    if (this.stale) this.drawTown()
    this.stale = false
    this.drawLive(live)
  }

  private advance(delta: number) {
    const { x, y, zoom } = this.arrows.read(delta)
    if (x || y) this.pan(x, y)
    if (zoom) this.apply(zoom, this.room.wide / 2, this.room.tall / 2)
    const { waiting } = this
    if (waiting.levels) {
      const step = Math.abs(waiting.levels) < SETTLE ? waiting.levels : waiting.levels * (1 - Math.exp(-delta / SMOOTH))
      if (step) waiting.levels = this.apply(step, waiting.px, waiting.py) ? waiting.levels - step : 0
    }
    if (this.speed[0] || this.speed[1]) {
      const { moved, speed } = coasted(this.speed, delta)
      this.pan(...moved)
      this.speed = speed
    }
  }

  private layout(): Layout {
    const scale = 2 ** (Math.floor(Math.log2(this.chart.scale) * 2 + 1e-6) / 2)
    const ready = this.layouts.get(scale)
    if (ready) return ready
    const size = 8 + 4 * share(scale, 0.6, 4)
    const taken = new Taken()
    const known: Known[] = this.known.map((one) => ({ ...one, at: [one.shop.door[0] * scale, one.shop.door[1] * scale] }))
    const pumps = this.pumps.map(([x, z]): Point => [x * scale, z * scale])
    const gap = size * 2 + 4
    const care = known.filter(({ trade }) => CARE.includes(trade))
    const others = known.filter(({ trade }) => !CARE.includes(trade))
    const stamps = new Set([...care, ...stamped(others, gap, Math.max(gap, ALIKE * (1 - share(scale, 1.5, 4))), [...pumps, ...care.map(({ at }) => at)])])
    for (const [x, y] of pumps) taken.add(x, y, PUMP + 3)
    for (const { at: [x, y] } of stamps) taken.add(x, y, size + 2)
    const dots = known.filter((one) => {
      if (stamps.has(one) || !taken.free(...one.at, DOT + 1)) return false
      taken.add(...one.at, DOT + 1)
      return true
    })
    this.ruler.font = STREET_FONT
    const streets = nameStreets(this.streets, scale, (text) => this.ruler.measureText(text).width, STREET_TALL, taken)
    this.ruler.font = STORE_FONT
    const stores: Layout['stores'] = []
    for (const { shop, at: [x, y] } of scale < NAMED ? [] : stamps) {
      const text = clipped(shop.name)
      const long = this.ruler.measureText(text).width
      const off = size + STORE_TALL / 2 + 4
      const down = [off, -off].find((way) => taken.row(x, y + way, 0, long, STORE_TALL))
      if (down) stores.push({ text, at: shop.door, down })
    }
    const made = { size, stamps: [...stamps], dots, streets, stores }
    this.layouts.set(scale, made)
    return made
  }

  private word(text: string, font: string, tall: number) {
    const key = `${font}|${text}`
    const ready = this.words.get(key)
    if (ready) return ready
    this.ruler.font = font
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil((this.ruler.measureText(text).width + 8) * this.fine)
    canvas.height = Math.ceil((tall + 8) * this.fine)
    const pen = canvas.getContext('2d')!
    pen.scale(this.fine, this.fine)
    pen.font = font
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.lineJoin = 'round'
    pen.lineWidth = 3.5
    pen.strokeStyle = PAPER
    pen.fillStyle = INK
    const [x, y] = [canvas.width / this.fine / 2, canvas.height / this.fine / 2]
    pen.strokeText(text, x, y)
    pen.fillText(text, x, y)
    this.words.set(key, canvas)
    return canvas
  }

  private write(pen: CanvasRenderingContext2D, word: HTMLCanvasElement, x: number, y: number, turn = 0) {
    const [wide, tall] = [word.width / this.fine, word.height / this.fine]
    if (!turn) return pen.drawImage(word, Math.round((x - wide / 2) * this.fine) / this.fine, Math.round((y - tall / 2) * this.fine) / this.fine, wide, tall)
    pen.save()
    pen.translate(x, y)
    pen.rotate(turn)
    pen.drawImage(word, -wide / 2, -tall / 2, wide, tall)
    pen.restore()
  }

  private at([x, z]: Point) {
    return seenAt(this.chart, this.room, x, z)
  }

  private near([x, y]: Point, margin = 30) {
    return x > -margin && y > -margin && x < this.room.wide + margin && y < this.room.tall + margin
  }

  private drawTown() {
    const pen = this.base.getContext('2d')!
    const { room: { wide, tall }, fine } = this
    const layout = this.layout()
    this.drawStreets(pen)
    pen.setTransform(fine, 0, 0, fine, 0, 0)
    for (const { text, at, turn } of layout.streets) {
      const spot = this.at(at)
      if (this.near(spot, 120)) this.write(pen, this.word(text, STREET_FONT, STREET_TALL), ...spot, turn)
    }
    const drawn = (door: Point) => {
      const spot = this.at(door)
      return this.near(spot) ? spot : null
    }
    for (const { shop, trade } of layout.dots) {
      const spot = drawn(shop.door)
      if (spot) this.dot(pen, ...spot, DOT, TRADES[trade].color, 1.2)
    }
    for (const { shop, trade } of layout.stamps) {
      const spot = drawn(shop.door)
      if (spot) this.stamp(pen, ...spot, layout.size, trade)
    }
    for (const pump of this.pumps) {
      const spot = drawn(pump)
      if (spot) this.stamp(pen, ...spot, PUMP, 'gas')
    }
    for (const { text, at, down } of layout.stores) {
      const [x, y] = this.at(at)
      if (x > -120 && x < wide + 120 && y > -40 && y < tall + 40) this.write(pen, this.word(text, STORE_FONT, STORE_TALL), x, y + down)
    }
  }

  private drawStreets(pen: CanvasRenderingContext2D) {
    const { room: { wide, tall, town }, chart: { x, z, scale }, fine } = this
    const [across, down] = [wide / 2 / scale + 10, tall / 2 / scale + 10]
    const inView = ({ low, high }: Piece) => high[0] > x - across && low[0] < x + across && high[1] > z - down && low[1] < z + down
    pen.setTransform(fine, 0, 0, fine, 0, 0)
    pen.fillStyle = BEYOND
    pen.fillRect(0, 0, wide, tall)
    pen.save()
    pen.setTransform(fine * scale, 0, 0, fine * scale, (wide / 2 - x * scale) * fine, (tall / 2 - z * scale) * fine)
    pen.fillStyle = PAPER
    pen.fillRect(-town / 2, -town / 2, town, town)
    pen.beginPath()
    pen.rect(-town / 2, -town / 2, town, town)
    pen.clip()
    pen.lineCap = pen.lineJoin = 'round'
    pen.fillStyle = BLOCK
    pen.strokeStyle = EDGE
    pen.lineWidth = 1 / scale
    for (const { path } of this.blocks.filter(inView)) {
      pen.fill(path)
      if (scale > 2.2) pen.stroke(path)
    }
    const line = (band: Band, thick: number, color: string) => {
      pen.lineWidth = thick / scale
      pen.strokeStyle = color
      for (const { path } of band.pieces.filter(inView)) pen.stroke(path)
    }
    const thick = (band: Band) => (band.kind === 'road' ? Math.max(1.6, band.width * scale * 0.9) : Math.min(2.4, 0.7 + scale * 0.3))
    for (const band of this.bands) line(band, thick(band), band.kind === 'walk' ? WALK : band.width > 8 ? MAIN : SIDE)
    for (const band of this.bands) {
      const lit = band.kind === 'road' ? share(thick(band), 6, 13) : 0
      if (!lit) continue
      pen.globalAlpha = lit
      line(band, thick(band) - 3, LANE)
      pen.globalAlpha = 1
    }
    pen.restore()
  }

  private dot(pen: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, rim = 2) {
    pen.beginPath()
    pen.arc(x, y, size, 0, Math.PI * 2)
    pen.fillStyle = color
    pen.lineWidth = rim
    pen.strokeStyle = '#f6efdd'
    pen.stroke()
    pen.fill()
  }

  private stamp(pen: CanvasRenderingContext2D, x: number, y: number, size: number, trade: Trade | 'car', color = trade === 'car' ? '#c21f16' : TRADES[trade].color) {
    this.dot(pen, x, y, size, color)
    pen.fillStyle = '#fffaf0'
    paint(pen, trade, x, y, (size * 24) / 17)
  }

  private ring(pen: CanvasRenderingContext2D, x: number, y: number, color: string) {
    pen.beginPath()
    pen.arc(x, y, SEARCH * this.chart.scale, 0, Math.PI * 2)
    pen.fillStyle = `${color}2e`
    pen.fill()
    pen.setLineDash([8, 6])
    pen.lineWidth = 2.5
    pen.strokeStyle = color
    pen.stroke()
    pen.setLineDash([])
  }

  private drawLive({ x, z, yaw, loot, box, trip }: Live) {
    const pen = this.top.getContext('2d')!
    pen.setTransform(this.fine, 0, 0, this.fine, 0, 0)
    pen.clearRect(0, 0, this.room.wide, this.room.tall)
    for (const { kind, at } of loot) {
      const [px, py] = this.at(at)
      pen.fillStyle = LOOT[kind].color
      pen.strokeStyle = '#1d1a14'
      pen.lineWidth = 2
      pen.strokeRect(px - 4.5, py - 4.5, 9, 9)
      pen.fillRect(px - 4.5, py - 4.5, 9, 9)
    }
    for (const { shop, area, mark, color, secret } of this.sought) {
      if (this.found.has(shop)) {
        const [px, py] = this.at(shop.door)
        this.stamp(pen, px, py, 12, mark, color)
        if (this.chart.scale >= NAMED) this.write(pen, this.word(clipped(shop.name), STORE_FONT, STORE_TALL), px, py + 23)
        continue
      }
      if (secret) continue
      const spot = this.at(area)
      this.ring(pen, ...spot, color)
      this.stamp(pen, ...spot, 13, mark, color)
    }
    const guess = box.found ? box.at : box.clue
    if (guess && Number.isFinite(guess[0])) {
      const spot = this.at(guess)
      if (!box.found) this.ring(pen, ...spot, '#1f6fae')
      this.dot(pen, ...spot, 10, '#1f6fae')
      pen.fillStyle = '#fffaf0'
      paint(pen, 'box', ...spot, 14)
    }
    if (trip.driving) for (const way of trip.ways) this.dot(pen, ...this.at(way), 7, '#2f8a4c')
    else if (trip.mine) this.stamp(pen, ...this.at([trip.mine.x, trip.mine.z]), 11, 'car')
    pen.save()
    pen.translate(...this.at([x, z]))
    pen.rotate(-yaw)
    pen.beginPath()
    for (const [px, py] of [[0, -14], [9, 10], [0, 5], [-9, 10]]) pen.lineTo(px, py)
    pen.closePath()
    pen.lineJoin = 'round'
    pen.fillStyle = '#b3261e'
    pen.lineWidth = 2.5
    pen.strokeStyle = '#fffaf0'
    pen.stroke()
    pen.fill()
    pen.restore()
  }
}
