import type { Shop } from './doors'
import { ARMED, TRADES, type Trade } from './goods'
import { ICONS } from './icons'
import { LOOT, type Loot } from './loot'
import type { Point, TownData } from './town'
import { PARTS, rough, SEARCH, type Hidden } from './trip'

const SECRET: Trade[] = ['army', 'surplus']

export function drawMap(canvas: HTMLCanvasElement, data: TownData, shops: Shop[], found: Set<Shop>, pumps: Point[]) {
  const sought = shops.filter(({ trade }) => ARMED[trade]).map((shop) => ({ shop, area: rough(shop.door, data.size) }))
  const known = shops.filter(({ trade }) => !ARMED[trade] && trade !== 'gas')
  const side = 1600
  canvas.width = canvas.height = side
  const pen = canvas.getContext('2d')!
  const at = (value: number) => ((value + data.size / 2) / data.size) * side
  pen.fillStyle = '#e9dfc6'
  pen.fillRect(0, 0, side, side)
  pen.fillStyle = '#cdbf9f'
  for (const { points } of data.buildings) {
    pen.beginPath()
    points.forEach(([x, z]) => pen.lineTo(at(x), at(z)))
    pen.fill()
  }
  pen.lineCap = pen.lineJoin = 'round'
  for (const road of data.roads) {
    pen.strokeStyle = road.width > 8 ? '#6d5b41' : '#9c8967'
    pen.lineWidth = road.width > 8 ? 9 : road.width > 4 ? 5 : 2
    pen.beginPath()
    road.points.forEach(([x, z]) => pen.lineTo(at(x), at(z)))
    pen.stroke()
  }
  pen.textAlign = 'center'
  const taken: [number, number, number, number][] = []
  const write = (text: string, x: number, y: number) => {
    const half = pen.measureText(text).width / 2 + 5
    if (x - half < 0 || x + half > side || y < 20 || y > side - 8) return false
    if (taken.some(([x0, y0, x1, y1]) => x - half < x1 && x + half > x0 && y - 19 < y1 && y + 6 > y0)) return false
    taken.push([x - half, y - 19, x + half, y + 6])
    pen.lineWidth = 5
    pen.strokeStyle = '#e9dfc6'
    pen.strokeText(text, x, y)
    pen.fillText(text, x, y)
    return true
  }
  const trades = Object.entries(TRADES).filter(([trade]) => !SECRET.includes(trade as Trade)).map(([, trade]) => trade)
  taken.push([0, side - 54 - trades.length * 34, 270, side])
  for (const { door } of known) taken.push([at(door[0]) - 9, at(door[1]) - 9, at(door[0]) + 9, at(door[1]) + 9])
  pen.font = '600 19px Georgia, serif'
  pen.fillStyle = '#3e3220'
  const named = new Set<string>()
  for (const road of [...data.roads].sort((a, b) => b.width - a.width)) {
    if (!road.name || named.has(road.name)) continue
    const middle = Math.floor(road.points.length / 2)
    const spots = [road.points[middle], road.points[0], road.points[road.points.length - 1]]
    if (spots.some(([x, z]) => write(road.name!, at(x), at(z)))) named.add(road.name)
  }
  const dot = (x: number, y: number, size: number, color: string) => {
    pen.beginPath()
    pen.arc(x, y, size, 0, Math.PI * 2)
    pen.fillStyle = color
    pen.lineWidth = 3
    pen.strokeStyle = '#f6efdd'
    pen.stroke()
    pen.fill()
  }
  for (const { trade, door } of [...known].sort((a, b) => Number(TRADES[a.trade].gear) - Number(TRADES[b.trade].gear))) {
    dot(at(door[0]), at(door[1]), TRADES[trade].gear ? 10 : 6, TRADES[trade].color)
  }
  const ring = (x: number, y: number, color: string) => {
    pen.beginPath()
    pen.arc(x, y, (SEARCH / data.size) * side, 0, Math.PI * 2)
    pen.fillStyle = `${color}2e`
    pen.fill()
    pen.setLineDash([16, 12])
    pen.lineWidth = 5
    pen.strokeStyle = color
    pen.stroke()
    pen.setLineDash([])
  }
  const stamp = (x: number, y: number, size: number, trade: Shop['trade']) => {
    dot(x, y, size, TRADES[trade].color)
    pen.save()
    pen.translate(x, y)
    pen.scale(size / 17, size / 17)
    pen.translate(-12, -12)
    pen.lineWidth = 2
    pen.strokeStyle = '#fffaf0'
    pen.stroke(new Path2D(ICONS[trade]))
    pen.restore()
  }
  for (const [x, z] of pumps) stamp(at(x), at(z), 18, 'gas')
  pen.fillStyle = '#f6efdd'
  pen.fillRect(16, side - 38 - trades.length * 34, 240, trades.length * 34 + 22)
  pen.textAlign = 'left'
  pen.font = '700 21px Georgia, serif'
  trades.forEach(({ label, color }, i) => {
    const y = side - 10 - (trades.length - i) * 34
    dot(42, y, 10, color)
    pen.fillStyle = '#3e3220'
    pen.fillText(label, 64, y + 7)
  })
  const base = document.createElement('canvas')
  base.width = base.height = side
  base.getContext('2d')!.drawImage(canvas, 0, 0)
  return (x: number, z: number, yaw: number, loot: { kind: Loot; at: Point }[], box: { at: Point; clue: Point | null; found: boolean }, trip: { stage: string; missing: Hidden[]; at: { x: number; z: number }; ways: Point[] }) => {
    pen.drawImage(base, 0, 0)
    for (const { shop, area } of sought) {
      const { color } = TRADES[shop.trade]
      if (found.has(shop)) {
        dot(at(shop.door[0]), at(shop.door[1]), 14, color)
        continue
      }
      if (SECRET.includes(shop.trade)) continue
      const [cx, cy] = [at(area[0]), at(area[1])]
      ring(cx, cy, color)
      stamp(cx, cy, 26, shop.trade)
    }
    for (const { kind, at: spot } of loot) {
      pen.fillStyle = LOOT[kind].color
      pen.strokeStyle = '#1d1a14'
      pen.lineWidth = 4
      pen.strokeRect(at(spot[0]) - 9, at(spot[1]) - 9, 18, 18)
      pen.fillRect(at(spot[0]) - 9, at(spot[1]) - 9, 18, 18)
    }
    const guess = box.found ? box.at : box.clue
    if (guess && Number.isFinite(guess[0])) {
      if (!box.found) ring(at(guess[0]), at(guess[1]), '#1f6fae')
      dot(at(guess[0]), at(guess[1]), 18, '#1f6fae')
      pen.fillStyle = '#fff'
      pen.font = '900 28px Georgia, serif'
      pen.textAlign = 'center'
      pen.fillText('?', at(guess[0]), at(guess[1]) + 10)
    }
    if (trip.stage !== 'none') {
      const pins = [...trip.missing.map(({ part, at: [px, pz] }) => ({ text: PARTS[part].label, x: at(px), y: at(pz), color: '#d49a1c', ink: '#7a5200', size: 14 })), { text: 'Car', x: at(trip.at.x), y: at(trip.at.z), color: '#c21f16', ink: '#8f1410', size: 16 }]
      for (const [px, pz] of trip.ways) dot(at(px), at(pz), 13, '#2f8a4c')
      for (const { x: px, y: py, color, size } of pins) dot(px, py, size, color)
      pen.font = '800 28px Georgia, serif'
      pen.textAlign = 'left'
      const used = pins.map(({ x: px, y: py }) => [px - 18, py - 18, px + 18, py + 18])
      for (const { text, x: px, y: py, ink } of pins) {
        const wide = pen.measureText(text).width
        const spots = [[px + 26, py - 14], [px - wide - 26, py - 14], [px - wide / 2, py - 48], [px - wide / 2, py + 22], [px + 26, py - 44], [px - wide - 26, py + 16]].map(([left, top]) => [left, top, left + wide, top + 28])
        const box = spots.find((next) => used.every((other) => next[2] < other[0] || next[0] > other[2] || next[3] < other[1] || next[1] > other[3])) ?? spots[0]
        used.push(box)
        pen.lineWidth = 8
        pen.lineJoin = 'round'
        pen.strokeStyle = '#fffaf0'
        pen.strokeText(text, box[0], box[1] + 23)
        pen.fillStyle = ink
        pen.fillText(text, box[0], box[1] + 23)
      }
    }
    pen.save()
    pen.translate(at(x), at(z))
    pen.rotate(-yaw)
    pen.beginPath()
    for (const [px, py] of [[0, -24], [15, 17], [0, 9], [-15, 17]]) pen.lineTo(px, py)
    pen.closePath()
    pen.fillStyle = '#b3261e'
    pen.lineWidth = 4
    pen.strokeStyle = '#fffaf0'
    pen.stroke()
    pen.fill()
    pen.restore()
  }
}
