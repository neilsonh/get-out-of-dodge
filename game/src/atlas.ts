import { Map as Atlas, Marker, NavigationControl, setWorkerUrl, type EaseToOptions, type ExpressionSpecification, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl'
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import './atlas.css'
import { borderTown, CROSSINGS, isOpen, nearest, startOf, toward } from './borders'
import { showCredits } from './credits'
import { SHOTS, TUNE, tradeOf, type Headline, type Trade } from './goods'
import { addFinder } from './find'
import { extra, finds, hidden, holding, reachable, type Find } from './detours'
import { fresh, headlines, promised, type Store } from './headlines'
import { watch } from './health'
import { renew } from './renewal'
import { badge, icon, paint, type Icon } from './icons'
import { askKey } from './key'
import * as orders from './orders'
import { ease, once } from './roaming'
import { apart, circle, drive, LEAST, MILE, milesApart, nameTown, nearestTown, outline, progress, same, SIZE, type Build, type Place } from './places'
import { CLOSED, COUNTRIES, covered as share, DRIVES, NEEDED, ready, SHORTEST, townsFor } from './run'
import { stops } from './stops'
import { written } from './stretch'
import { openLobby } from './lobby'
import { fetchTown, stamp } from './delivery'
import { briefed, doorway, follows } from './membership'
import type { Group } from './group'
import type { Pack } from './trip'
import { GUNS, marks, nearby, VAGUE, vaguely } from './vague'
import { squared, tally, WARES, within, type Listing } from './wares'

const STYLE = 'https://tiles.openfreemap.org/styles/dark'
const TILES = 'https://tiles.openfreemap.org/planet'
const AERIAL = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'
const COUNTRY: [number, number, number, number] = [-125, 24.4, -66.8, 49.5]
const LIMITS: [number, number, number, number] = [-150, 12, -42, 60]
const [REGION, CLOSE, NEARBY, SHARP, STREET] = [9, 14.5, 12, 13, 16]
const REACH = 150
const LINES = 8
const [DOT, LETTER, TALL] = [9, 8.5, 20]
const [FINE, TIP] = [2, 7]
const SAME = 350
const GOAL = '#7fd08a'
const POLL = 1000
const SHOWN: Trade[] = [...GUNS, 'gas']
const MARKED = ['guns', 'gas'] as const
const AROUND = VAGUE / MILE
const OFFERS = { box: { icon: 'box', label: 'Mystery box', order: -30000 }, punch: { icon: 'tools', label: TUNE.label, order: -20000 } } as const
const ALWAYS: Trade[] = ['army', 'surplus']
const WORLD: [number, number][] = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const panel = element('spot')
const go = element<HTMLButtonElement>('drop')
const making = element('making')
const gate = element('gate')

setWorkerUrl(worker)
document.body.classList.add('choosing')
element('atlas').hidden = false

const places: Place[] = await fetch('/desk/places').then((reply) => (reply.ok ? reply.json() : []))
const packed = sessionStorage.getItem('pack')
const pack = packed ? (JSON.parse(packed) as Pack) : null
const remember = () => pack && sessionStorage.setItem('pack', JSON.stringify(pack))
if (pack) pack.seed ??= fresh()
const from = pack?.from ?? null
const start = startOf(pack)
if (pack && start) pack.start = start
remember()
const onWay = (spot: { lon: number; lat: number }) => Boolean(start && from && toward(start, from, spot))
const ring = pack && from ? circle(from, pack.gas) : null
const reach = (spot: { lon: number; lat: number }) => (pack ? drive(pack, spot) : { miles: 0, open: true })
let stores: Store[] = []
let ahead: Headline[] = pack?.ahead ?? []
let offers: Find[] = []
let goals: { lon: number; lat: number }[] = []
const frame: [number, number, number, number] = ring ? [ring[72][0], ring[48][1], ring[24][0], ring[0][1]] : COUNTRY
const framing = { padding: ring && innerWidth > 640 ? { top: 116, right: 40, bottom: 40, left: 40 } : 40 }
const map = new Atlas({ container: 'chart', style: STYLE, bounds: frame, fitBoundsOptions: framing, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxZoom: 19, zoomLevelsToOverscale: 18, maxBounds: LIMITS, attributionControl: { compact: true } })
const roaming = ease(map, still)
map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
const extras = Object.assign(document.createElement('div'), { className: 'maplibregl-ctrl maplibregl-ctrl-group' })
for (const [name, label, act] of [
  ['whole', 'Whole map', () => void map.fitBounds(frame, { ...framing, duration: still ? 0 : 900 })],
  ['key', 'Mapillary key', () => void askKey(false).then((saved) => saved && location.reload())],
  ['credits', 'Credits', () => void showCredits()],
] as const) {
  const button = Object.assign(document.createElement('button'), { className: 'here', title: label })
  button.setAttribute('aria-label', label)
  button.append(icon(name))
  button.addEventListener('click', act)
  extras.append(button)
}
map.addControl({ onAdd: () => extras, onRemove: () => extras.remove() }, 'top-right')
if (from) {
  const here = document.createElement('button')
  here.className = 'here'
  here.title = from.label
  here.setAttribute('aria-label', from.label)
  here.append(icon('car'))
  here.addEventListener('click', () => map.easeTo({ center: [from.lon, from.lat], zoom: NEARBY, duration: still ? 0 : 900 }))
  const holder = Object.assign(document.createElement('div'), { className: 'maplibregl-ctrl maplibregl-ctrl-group' })
  holder.append(here)
  map.addControl({ onAdd: () => holder, onRemove: () => holder.remove() }, 'top-right')
}
let chosen: Omit<Place, 'id'> | null = null
let busy = false
let entering = false
let turn = 0
let trip = 0
let shown: Build | null = null
let group: Group | null = null
const guest = follows()

function play({ id, label, lon, lat }: Place) {
  entering = true
  const spot = chosen && apart(chosen, { lon, lat }) < SAME ? chosen : { lon, lat }
  if (pack) {
    const moved = !from || !same(from, { lon, lat })
    const trail = moved ? { stayed: 0, ...(DRIVES ? { fled: pack.stayed } : {}), towns: pack.towns } : { towns: pack.towns - 1 }
    sessionStorage.setItem('pack', JSON.stringify({ ...pack, ...trail, gas: pack.gas - reach({ lon, lat }).miles, driven: (pack.driven ?? 0) + reach({ lon, lat }).miles, from: { label, lon, lat }, here: moved ? holding(spot, offers) : pack.here, leaving: false, promise: promised(spot, ahead), ahead: undefined }))
  }
  const road = DRIVES && pack?.car && from && milesApart(from, { lon, lat }) >= SHORTEST ? `drive=${written(from, { lon, lat })}&` : ''
  location.assign(`/?${road}town=${encodeURIComponent(id)}${doorway()}`)
}

const pins = places.filter((place) => from && same(from, place)).map((place) => {
  const pin = document.createElement('button')
  pin.className = 'pin'
  pin.append(Object.assign(document.createElement('span'), { textContent: place.label }))
  pin.addEventListener('click', (event) => {
    event.stopPropagation()
    if (!busy && !guest && reach(place).open) play(place)
  })
  pin.disabled = guest || !reach(place).open
  new Marker({ element: pin, anchor: 'left', offset: [-7, 0] }).setLngLat([place.lon, place.lat]).addTo(map)
  return { place, pin }
})

function untangle() {
  const taken: { from: number; to: number; y: number }[] = []
  const spots = pins.map((one) => ({ ...one, at: map.project([one.place.lon, one.place.lat]) }))
  for (const { at } of spots) taken.push({ from: at.x - DOT, to: at.x + DOT, y: at.y })
  for (const { place, pin, at } of spots) {
    const long = DOT + 6 + place.label.length * LETTER
    const free = (from: number, to: number) => !taken.some((other) => from < other.to && to > other.from && Math.abs(other.y - at.y) < TALL)
    const right = free(at.x + DOT, at.x + long)
    const left = !right && at.x > long && free(at.x - long, at.x - DOT)
    pin.classList.toggle('flip', left)
    pin.classList.toggle('crowded', !right && !left)
    if (right || left) taken.push({ from: at.x - (left ? long : -DOT), to: at.x + (left ? -DOT : long), y: at.y })
  }
}
map.on('move', untangle)
untangle()

map.on('load', () => {
  const words = map.getStyle().layers.find(({ id }) => id.startsWith('highway_name'))?.id
  for (const { id, type } of map.getStyle().layers) {
    if (type === 'background') map.setPaintProperty(id, 'background-color', '#36404a')
    if (id === 'water') map.setPaintProperty(id, 'fill-color', '#161c22')
    if (id.startsWith('landcover') || id.startsWith('landuse')) map.setPaintProperty(id, 'fill-opacity', 0)
    if (id.startsWith('highway') && type === 'line') map.setPaintProperty(id, 'line-color', '#5b6672')
    if (id.startsWith('boundary')) map.setPaintProperty(id, 'line-color', '#7d8893')
    if (type === 'symbol' && /^(place|highway_name)/.test(id)) {
      map.setPaintProperty(id, 'text-color', '#e3e6e9')
      map.setPaintProperty(id, 'text-halo-color', '#14181d')
      map.setPaintProperty(id, 'text-halo-width', 1.2)
    }
  }
  if (from) once(map, from)
  map.addSource('aerial', { type: 'raster', tiles: [AERIAL], tileSize: 256, maxzoom: 16, attribution: 'USGS' })
  map.addSource('overview', { type: 'vector', tiles: [`${location.origin}/desk/photos/{z}/{x}/{y}`], maxzoom: 5, attribution: 'Mapillary' })
  map.addSource('photos', { type: 'vector', tiles: [`${location.origin}/desk/photos/{z}/{x}/{y}`], minzoom: LINES, maxzoom: 14, attribution: 'Mapillary' })
  map.addSource('unscanned', { type: 'geojson', data: '/shared/unscanned.json' })
  map.addSource('abroad', { type: 'geojson', data: '/shared/abroad.json' })
  map.addSource('towns', { type: 'vector', url: TILES, maxzoom: 10 })
  map.addSource('box', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  map.addSource('outside', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  map.addLayer({ id: 'aerial', type: 'raster', source: 'aerial', minzoom: 11, paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 13, 0.85], 'raster-saturation': -0.35 } }, words)
  map.addLayer({ id: 'dots', type: 'circle', source: 'overview', 'source-layer': 'overview', maxzoom: LINES + 1, paint: { 'circle-color': '#e5a93b', 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 5, 1.4, LINES, 9], 'circle-blur': ['interpolate', ['linear'], ['zoom'], 5, 0, 6, 0.6], 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.6, LINES, 0.45, LINES + 1, 0] } }, words)
  map.addLayer({ id: 'photos', type: 'line', source: 'photos', 'source-layer': 'sequence', minzoom: LINES, paint: { 'line-color': '#e5a93b', 'line-width': ['interpolate', ['linear'], ['zoom'], LINES, 1.2, 14, 2.5], 'line-opacity': 0.75 } }, words)
  map.addLayer({ id: 'unscanned', type: 'fill', source: 'unscanned', paint: { 'fill-opacity': 0 } }, words)
  map.addLayer({ id: 'abroad', type: 'fill', source: 'abroad', paint: { 'fill-color': '#14181d', 'fill-opacity': 0.85 } }, words)
  map.addLayer({ id: 'towns', type: 'circle', source: 'towns', 'source-layer': 'place', paint: { 'circle-radius': 1, 'circle-opacity': 0 } })
  map.addLayer({ id: 'structures', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', minzoom: 13, paint: { 'fill-opacity': 0 } })
  map.addLayer({ id: 'outlines', type: 'line', source: 'openmaptiles', 'source-layer': 'building', minzoom: STREET - 1, paint: { 'line-color': '#f3efe6', 'line-width': 1, 'line-opacity': ['interpolate', ['linear'], ['zoom'], STREET - 1, 0, STREET, 0.6] } }, words)
  if (pack && from && ring) {
    const area = (rings: [number, number][][]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: rings } })
    map.addSource('range', { type: 'geojson', data: rim(ring) })
    map.addSource('beyond', { type: 'geojson', data: area([WORLD, ring]) })
    map.addLayer({ id: 'beyond', type: 'fill', source: 'beyond', paint: { 'fill-color': '#14181d', 'fill-opacity': 0.55 } }, words)
    map.addSource('left', { type: 'geojson', data: area([circle(from, LEAST)]) })
    map.addLayer({ id: 'left', type: 'fill', source: 'left', paint: { 'fill-color': '#14181d', 'fill-opacity': 0.55 } }, words)
    map.addLayer({ id: 'range', type: 'line', source: 'range', paint: { 'line-color': ['case', ['get', 'toward'], GOAL, '#f3efe6'], 'line-width': ['case', ['get', 'toward'], 5, 2] } })
    void flag().then(scout).then(() => stock(from, pack.gas))
  }
  border()
  if (start) enclose(start)
  map.addLayer({ id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': '#14181d', 'fill-opacity': 0.45 } }, words)
  map.addLayer({ id: 'box', type: 'line', source: 'box', paint: { 'line-color': '#f3efe6', 'line-width': 3 } })
})

function rim(ring: [number, number][]) {
  const pieces = ring.slice(1).map((end, i) => ({ line: [ring[i], end], toward: onWay({ lon: (ring[i][0] + end[0]) / 2, lat: (ring[i][1] + end[1]) / 2 }) }))
  return { type: 'FeatureCollection' as const, features: pieces.map(({ line, toward }) => ({ type: 'Feature' as const, properties: { toward }, geometry: { type: 'LineString' as const, coordinates: line } })) }
}

function border() {
  const empty = { type: 'FeatureCollection' as const, features: [] }
  for (const [name, shape, rim] of [['open', 'way', GOAL], ['closed', 'lock', '#8b939b']] as const) {
    const picture = badge(shape, rim, 9)
    map.addImage(name, picture.getContext('2d')!.getImageData(0, 0, picture.width, picture.height), { pixelRatio: 4 })
  }
  map.addSource('closed', { type: 'geojson', data: empty })
  map.addSource('crossings', { type: 'geojson', data: empty })
  map.addLayer({ id: 'closed', type: 'line', source: 'closed', paint: { 'line-color': '#f0806f', 'line-width': 2, 'line-dasharray': [3, 2.5] } })
  map.addLayer({
    id: 'crossings', type: 'symbol', source: 'crossings',
    layout: { 'icon-image': ['case', ['get', 'open'], 'open', 'closed'], 'icon-size': ['case', ['get', 'open'], 0.8, 0.6], 'icon-allow-overlap': true, 'symbol-sort-key': ['case', ['get', 'open'], 0, 1], 'text-field': ['step', ['zoom'], '', 5, ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, 1.1], 'text-optional': true },
    paint: { 'icon-opacity': ['case', ['get', 'open'], 1, 0.75], 'text-color': '#f3efe6', 'text-halo-color': '#14181d', 'text-halo-width': 1.4 },
  })
}

function enclose(start: { lon: number; lat: number } | null) {
  map.getSource<GeoJSONSource>('closed')?.setData({ type: 'FeatureCollection', features: start ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: circle(start, CLOSED) } }] : [] })
  map.getSource<GeoJSONSource>('crossings')?.setData({ type: 'FeatureCollection', features: start ? CROSSINGS.map((crossing) => ({ type: 'Feature', properties: { name: crossing.name, open: isOpen(start, crossing) }, geometry: { type: 'Point', coordinates: [crossing.lon, crossing.lat] } })) : [] })
}

const get = <T>(path: string, signal?: AbortSignal): Promise<T | null> => fetch(path, { signal }).then((reply) => (reply.ok ? reply.json() : null)).catch(() => null)

async function ask(center: { lon: number; lat: number }, miles: number): Promise<Store[] | null> {
  const found = await get<Listing[]>(`/desk/stores?lon=${center.lon}&lat=${center.lat}&miles=${miles}`)
  return found && found.flatMap(({ name, kind, what, lon, lat }) => {
    const trade = tradeOf(kind, what, name)
    return trade && [...SHOWN, ...ALWAYS].includes(trade) ? [{ trade, name, lon, lat }] : []
  })
}

function plot(covered: Set<string> | null) {
  const zones = marks(stores).filter(({ kind }) => kind === 'guns')
  map.getSource<GeoJSONSource>('areas')?.setData({ type: 'FeatureCollection', features: zones.map((at) => ({ type: 'Feature', properties: { index: stores.indexOf(at.store) }, geometry: { type: 'Polygon', coordinates: [circle(at, AROUND)] } })) })
  map.getSource<GeoJSONSource>('stores')?.setData(sorted(covered))
}

function sorted(covered: Set<string> | null) {
  const seen = ({ trade, lon, lat }: (typeof stores)[number]) => !covered || trade === 'gas' || ALWAYS.includes(trade) || covered.has(`${lon},${lat}`)
  return {
    type: 'FeatureCollection' as const,
    features: marks(stores).map(({ kind, lon, lat, store }) => ({
      type: 'Feature' as const,
      properties: { index: stores.indexOf(store), kind, badge: onWay({ lon, lat }) ? `${kind}-way` : kind, open: seen(store), order: seen(store) ? 0 : 10 },
      geometry: { type: 'Point' as const, coordinates: [lon, lat] },
    })),
  }
}

async function stock(center: { lon: number; lat: number }, miles: number) {
  if (miles < 1) return
  const { dataset } = element('tank')
  dataset.state = 'loading'
  const found = await ask(center, miles)
  if (!found) return void (dataset.state = 'failed')
  stores = found.filter((store) => milesApart(center, store) <= miles)
  if (!map.getSource('stores')) shelveMap()
  plot(null)
  const covered = await get<string[]>(`/desk/covered?lon=${center.lon}&lat=${center.lat}&miles=${miles}`)
  dataset.state = covered ? 'ready' : 'failed'
  const seen = new Set(covered)
  if (covered) plot(seen)
  if (!pack || (!covered && ahead.length)) return
  ahead = pack.ahead = headlines(pack.seed!, stores.filter(({ trade, lon, lat }) => ALWAYS.includes(trade) || seen.has(`${lon},${lat}`)), pack, offers.filter(({ kind }) => kind === 'gun'), (at) => (start ? extra(start, start, at) : 0))
  remember()
  await flag()
}

async function scout() {
  if (!pack || !start) return
  const known = await stops()
  const near = [...hidden(pack.seed!, start, known), ...finds(pack.seed!, start, known, 'gun')].filter((find) => reachable(pack, find))
  if (!near.length) return
  const seen = await get<string[]>(`/desk/covered?at=${near.map(({ lon, lat }) => `${lon},${lat}`).join(';')}`)
  offers = near.filter(({ lon, lat }) => seen?.includes(`${lon},${lat}`))
  await flag()
}

function shelveMap() {
  for (const kind of MARKED) {
    for (const [name, picture] of [[kind, badge(kind)], [`${kind}-way`, badge(kind, GOAL, 11)]] as const) map.addImage(name, picture.getContext('2d')!.getImageData(0, 0, picture.width, picture.height), { pixelRatio: 4 })
  }
  const none = { type: 'FeatureCollection' as const, features: [] }
  map.addSource('stores', { type: 'geojson', data: none })
  const layout = { 'icon-image': ['get', 'badge'], 'symbol-sort-key': ['get', 'order'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 5, 0.65, 11, 0.95] } as const
  map.addSource('areas', { type: 'geojson', data: none })
  map.addLayer({ id: 'areas', type: 'fill', source: 'areas', minzoom: NEARBY - 1, paint: { 'fill-color': '#f3efe6', 'fill-opacity': 0.1 } })
  map.addLayer({ id: 'pumps', type: 'symbol', source: 'stores', minzoom: 8.5, filter: ['==', ['get', 'kind'], 'gas'], layout: layout as never })
  map.addLayer({ id: 'stores', type: 'symbol', source: 'stores', filter: ['!=', ['get', 'kind'], 'gas'], layout: layout as never, paint: { 'icon-opacity': ['case', ['get', 'open'], 1, 0.35] } })
  if (map.getLayer('headlines')) for (const id of ['pumps', 'stores']) map.moveLayer(id, 'headlines')
}

function emblem(name: Icon) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 88, height: 88 })
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#e5a93b'
  paint(pen, name, 44, 44, 80)
  return { source: canvas, width: 44, height: 44 }
}

function plaque(shape: { source: CanvasImageSource; width: number; height: number }, label: string, way: boolean) {
  const canvas = document.createElement('canvas')
  const pen = canvas.getContext('2d')!
  const font = '700 14px ui-sans-serif, system-ui, sans-serif'
  pen.font = font
  const wide = Math.ceil(Math.max(shape.width, pen.measureText(label).width)) + 20
  const tall = shape.height + 34
  canvas.width = wide * FINE
  canvas.height = (tall + TIP) * FINE
  pen.scale(FINE, FINE)
  pen.beginPath()
  pen.roundRect(1, 1, wide - 2, tall - 2, 6)
  pen.moveTo(wide / 2 - TIP, tall - 1)
  pen.lineTo(wide / 2, tall + TIP - 1)
  pen.lineTo(wide / 2 + TIP, tall - 1)
  pen.fillStyle = '#1b2026'
  pen.fill()
  if (way) {
    pen.lineWidth = 2
    pen.strokeStyle = GOAL
    pen.stroke()
  }
  pen.drawImage(shape.source, (wide - shape.width) / 2, 7, shape.width, shape.height)
  pen.font = font
  pen.textAlign = 'center'
  pen.fillStyle = '#f3efe6'
  pen.fillText(label, wide / 2, tall - 11)
  return pen.getImageData(0, 0, canvas.width, canvas.height)
}

async function flag() {
  const signs = [
    ...ahead.map((one) => ({ name: one.gun as string, order: -SHOTS[one.gun].price, goal: one })),
    ...offers.flatMap((find) => (find.kind === 'gun' ? [] : [{ name: find.kind as string, order: OFFERS[find.kind].order, goal: find }])),
  ]
  goals = signs.map(({ goal }) => goal)
  if (!signs.length && !map.getSource('headlines')) return
  for (const [name, { icon: shape, label }] of Object.entries(OFFERS)) {
    if (map.hasImage(name)) continue
    map.addImage(name, plaque(emblem(shape), label, false), { pixelRatio: FINE })
    map.addImage(`${name}-way`, plaque(emblem(shape), label, true), { pixelRatio: FINE })
  }
  const { profile } = await import('./pictures')
  for (const gun of new Set(ahead.map(({ gun }) => gun))) {
    if (map.hasImage(gun)) continue
    const source = profile(gun)
    await source.decode()
    if (map.hasImage(gun)) continue
    const shape = { source, width: source.width, height: source.height }
    map.addImage(gun, plaque(shape, SHOTS[gun].label, false), { pixelRatio: FINE })
    map.addImage(`${gun}-way`, plaque(shape, SHOTS[gun].label, true), { pixelRatio: FINE })
  }
  const data = {
    type: 'FeatureCollection' as const,
    features: signs.map((one, index) => ({ ...one, ...vaguely(one.goal), index })).map(({ name, order, lon, lat, index }) => ({ type: 'Feature' as const, properties: { index, offer: order <= OFFERS.punch.order, gun: onWay({ lon, lat }) ? `${name}-way` : name, order }, geometry: { type: 'Point' as const, coordinates: [lon, lat] } })),
  }
  const zones = { type: 'FeatureCollection' as const, features: signs.map(({ goal }) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [circle(vaguely(goal), AROUND)] } })) }
  map.getSource<GeoJSONSource>('zones')?.setData(zones)
  if (map.getSource('headlines')) map.getSource<GeoJSONSource>('headlines')!.setData(data)
  else {
    map.addSource('headlines', { type: 'geojson', data })
    map.addSource('zones', { type: 'geojson', data: zones })
    map.addLayer({ id: 'zones', type: 'line', source: 'zones', minzoom: NEARBY - 1, paint: { 'line-color': '#f3efe6', 'line-width': 2, 'line-dasharray': [3, 2.5] } })
    const shown = ['step', ['zoom'], 1, NEARBY, 0] as ExpressionSpecification
    map.addLayer({ id: 'heads', type: 'circle', source: 'headlines', paint: { 'circle-color': '#f3efe6', 'circle-radius': ['step', ['zoom'], 3.5, NEARBY, 16], 'circle-opacity': shown, 'circle-stroke-opacity': shown, 'circle-stroke-color': '#14181d', 'circle-stroke-width': 1.5 } })
    const layout = { 'icon-image': ['get', 'gun'], 'icon-anchor': 'bottom', 'icon-offset': ['step', ['zoom'], ['literal', [0, -4]], NEARBY, ['literal', [0, -24]]], 'symbol-sort-key': ['get', 'order'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 10, 1] } as const
    map.addLayer({ id: 'headlines', type: 'symbol', source: 'headlines', filter: ['!', ['get', 'offer']], layout: layout as never })
    map.addLayer({ id: 'offers', type: 'symbol', source: 'headlines', filter: ['get', 'offer'], layout: { ...layout, 'icon-allow-overlap': true } as never })
  }
  if (chosen) pledge(chosen)
}

function pledge(spot: { lon: number; lat: number }) {
  const { open } = reach(spot)
  const due = open ? promised(spot, ahead) : null
  const more = open && pack ? holding(spot, offers).flatMap((kind) => (kind === 'gun' ? [] : [OFFERS[kind]])) : []
  const row = element('promise')
  const key = [due?.gun, ...more.map(({ label }) => label)].join()
  row.hidden = !due && !more.length
  if (row.hidden) return row.replaceChildren()
  if (row.dataset.gun === key && row.childElementCount) return
  row.dataset.gun = key
  const named = (label: string) => Object.assign(document.createElement('strong'), { textContent: label })
  row.replaceChildren(...(due ? [named(SHOTS[due.gun].label)] : []), ...more.flatMap(({ icon: shape, label }) => [icon(shape), named(label)]))
  if (due) void import('./pictures').then(({ profile }) => row.dataset.gun === key && !row.querySelector('.shot') && row.prepend(profile(due.gun)))
}

function retry(act: () => void) {
  const button = Object.assign(document.createElement('button'), { className: 'retry' })
  button.append(icon('reload'), 'Try again')
  button.addEventListener('click', act)
  return button
}

function aim(start: { lon: number; lat: number }, here: { lon: number; lat: number }) {
  const { crossing, miles } = nearest(start, here)
  const block = Object.assign(document.createElement('div'), { className: 'goal' })
  const row = document.createElement('strong')
  row.append(icon('way'), `${crossing.name} ${Math.round(miles)} mi`)
  const track = Object.assign(document.createElement('div'), { className: 'track' })
  const done = document.createElement('i')
  done.style.transform = `scaleX(${share(miles, nearest(start, start).miles)})`
  track.append(done)
  block.append(row, track)
  return block
}

function tank() {
  if (!pack || !from) return
  const fuel = document.createElement('strong')
  fuel.append(icon('gas'), `${pack.gas} mi`)
  const cash = document.createElement('strong')
  cash.append(icon('cash'), `$${pack.money.toLocaleString('en-US')}`)
  const goal = start ? [aim(start, from)] : []
  const kinds = WARES.filter(({ icon: shape }) => (MARKED as readonly string[]).includes(shape)).map(({ icon: shape, label }) => {
    const row = document.createElement('span')
    row.title = label
    row.append(icon(shape), Object.assign(document.createElement('em'), { textContent: label }))
    return row
  })
  const again = retry(() => from && void stock(from, pack.gas))
  element('tank').replaceChildren(...goal, fuel, cash, ...kinds, again)
  element('tank').hidden = false
  if (pack.gas >= 1) element('tank').dataset.state = 'loading'
  element('legend').hidden = true
  go.textContent = 'Drive'
}
tank()

function clear(spot: { lon: number; lat: number } | null) {
  if (!map.getLayer('stores')) return
  const near = spot ? marks(stores).filter((mark) => mark.kind === 'guns' && apart(spot, mark) < SIZE + VAGUE).map(({ store }) => stores.indexOf(store)) : []
  const away: ExpressionSpecification = ['!', ['in', ['get', 'index'], ['literal', near]]]
  map.setFilter('stores', ['all', ['!=', ['get', 'kind'], 'gas'], away])
  map.setFilter('areas', away)
}

const draw = (spot: { lon: number; lat: number } | null) => {
  clear(spot)
  map.getSource<GeoJSONSource>('outside')?.setData({ type: 'FeatureCollection', features: spot ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [WORLD, outline(spot.lon, spot.lat, SIZE)] } }] : [] })
  map.getSource<GeoJSONSource>('box')?.setData({
    type: 'FeatureCollection',
    features: spot ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [outline(spot.lon, spot.lat, SIZE)] } }] : [],
  })
}

const settled = () => new Promise<void>((done) => (map.loaded() && !map.isMoving() ? done() : map.once('idle', () => done())))

const arrive = (view: EaseToOptions) => new Promise<void>((done) => {
  roaming.hold(true)
  map.easeTo(view)
  const free = () => {
    roaming.hold(false)
    done()
  }
  if (map.isMoving()) map.once('moveend', free)
  else free()
})

function around(spot: { lon: number; lat: number }) {
  const edge = outline(spot.lon, spot.lat, REACH * 2).map((corner) => map.project(corner))
  return [edge[0], edge[2]] as [(typeof edge)[0], (typeof edge)[0]]
}

function wide({ lon, lat }: { lon: number; lat: number }) {
  if (map.getZoom() < SHARP) return CLOSE
  const [[west, south], , [east, north]] = outline(lon, lat, SIZE)
  return Math.max(SHARP, Math.min(map.getZoom(), map.cameraForBounds([west, south, east, north], { padding: 24 })?.zoom ?? CLOSE))
}

function named(spot: { lon: number; lat: number }) {
  const towns = map.querySourceFeatures('towns', { sourceLayer: 'place' }).flatMap(({ geometry, properties }) => {
    if (geometry.type !== 'Point') return []
    const [lon, lat] = geometry.coordinates
    return [{ name: String(properties['name:en'] ?? properties.name), kind: String(properties.class), lon, lat }]
  })
  return nearestTown(spot, towns)
}

function row(id: string, ok: boolean) {
  element(id).textContent = ok ? 'Yes' : 'No'
  element(id).dataset.ok = String(ok)
}

const grip = document.createElement('button')
grip.className = 'grip'
grip.title = 'Move'
grip.setAttribute('aria-label', 'Move')
grip.append(icon('move'))
grip.addEventListener('click', (event) => event.stopPropagation())
const handle = new Marker({ element: grip, draggable: true })
handle.on('drag', () => {
  const { lng: lon, lat } = handle.getLngLat()
  turn++
  go.disabled = true
  draw({ lon, lat })
  measure({ lon, lat })
  waiting()
})
handle.on('dragend', () => void choose(handle.getLngLat(), true))

function measure(spot: { lon: number; lat: number }) {
  const trip = reach(spot)
  element('far').textContent = `${trip.miles} mi`
  element('far').dataset.ok = String(trip.open)
  pledge(spot)
  gauge(spot)
  return trip
}

function gauge(spot: { lon: number; lat: number }) {
  const { crossing, miles } = nearest(start ?? spot, spot)
  element('end-label').textContent = COUNTRIES[crossing.country]
  element('end').textContent = `${crossing.name} ${Math.round(miles)} mi`
  if (!start || !from) {
    element('trend-label').textContent = 'Towns'
    element('trend').textContent = String(townsFor(miles))
    return enclose(spot)
  }
  const gained = Math.round(nearest(start, from).miles - miles)
  element('trend-label').textContent = gained < 0 ? 'Farther' : 'Closer'
  element('trend').textContent = `${Math.abs(gained)} mi`
  element('trend').dataset.ok = String(gained >= 0)
}

let asking = new AbortController()

function waiting() {
  asking.abort()
  asking = new AbortController()
  const row = element('has-stores')
  row.hidden = false
  row.dataset.state = 'loading'
  row.setAttribute('aria-busy', 'true')
  row.replaceChildren(...WARES.map(({ icon: shape }) => {
    const mark = document.createElement('span')
    mark.append(icon(shape))
    return mark
  }))
}

async function survey(spot: { lon: number; lat: number }): Promise<Trade[] | null> {
  waiting()
  const { signal } = asking
  const found = await get<Listing[]>(`/desk/stores?lon=${spot.lon}&lat=${spot.lat}&miles=1&all`, signal)
  if (signal.aborted) return null
  const row = element('has-stores')
  row.removeAttribute('aria-busy')
  row.dataset.state = found ? 'ready' : 'failed'
  if (!found) {
    row.replaceChildren(Object.assign(document.createElement('span'), { textContent: 'Stores unknown' }), retry(() => void judge(spot)))
    return null
  }
  const sold = within(spot, found)
  row.replaceChildren(...tally(sold).map(({ icon: shape, label, count }) => {
    const mark = document.createElement('span')
    mark.title = count ? `${label}, ${count}` : `No ${label.toLowerCase()}`
    mark.setAttribute('role', 'img')
    mark.setAttribute('aria-label', mark.title)
    mark.dataset.has = String(count > 0)
    mark.append(icon(shape), ...(count ? [String(count)] : []))
    return mark
  }))
  return sold
}

let fits = false
let playable = false

async function judge(spot: { lon: number; lat: number }) {
  const mine = turn
  const posted = stores.some((store) => ALWAYS.includes(store.trade) && squared(spot, store))
  go.disabled = !(fits && (playable || posted))
  const sold = await survey(spot)
  if (mine === turn && sold?.some((trade) => ALWAYS.includes(trade))) go.disabled = !fits
}

const leaves = start && from ? borderTown(start, from) : null
const out = leaves && reach(leaves).miles

function offer() {
  if (!pack || !leaves || out === null) return
  gate.hidden = false
  element('gate-name').textContent = `${leaves.name}, ${COUNTRIES[leaves.country]}`
  element('gate-far').textContent = `${out} mi`
  element('gate-far').dataset.ok = String(out <= pack.gas)
  element('gate-rounds').textContent = `${Math.min(NEEDED, pack.stayed)} / ${NEEDED}`
  element('gate-rounds').dataset.ok = String(pack.stayed >= NEEDED)
  element<HTMLButtonElement>('cross').disabled = !(ready(pack.stayed, out) && out <= pack.gas)
}

function leave() {
  turn++
  chosen = null
  panel.hidden = true
  handle.remove()
  draw(null)
  offer()
}

function win() {
  const passed = CROSSINGS.find(({ name }) => name === pack?.crossed)
  if (!pack || !passed) return
  busy = true
  if (group) group.stand = { at: 'crossed', label: passed.name }
  gate.hidden = panel.hidden = true
  const facts = { country: COUNTRIES[passed.country], crossing: passed.name, start: start?.label ?? '', towns: pack.towns, miles: (pack.driven ?? 0).toLocaleString('en-US'), rounds: pack.round, downed: pack.downed, money: `$${pack.money.toLocaleString('en-US')}` }
  for (const [name, fact] of Object.entries(facts)) element(`won-${name}`).textContent = String(fact)
  element<HTMLDialogElement>('won').showModal()
}

element('won').addEventListener('cancel', (event) => event.preventDefault())
element('won').addEventListener('keydown', (event) => event.stopPropagation())
element('restart').addEventListener('click', () => {
  sessionStorage.removeItem('pack')
  location.assign('/')
})
element('cross').addEventListener('click', () => {
  if (!pack || !leaves || out === null || busy || guest) return
  cross(leaves.name, out)
})
function cross(name: string, far: number) {
  if (!pack || pack.crossed) return
  Object.assign(pack, { crossed: name, driven: (pack.driven ?? 0) + far, gas: pack.gas - far })
  remember()
  win()
}
if (pack?.crossed) win()
else offer()

const looked = (spot: { lon: number; lat: number }) => {
  const near = around(spot)
  return { photographed: map.queryRenderedFeatures(near, { layers: ['photos'] }).length > 0, built: map.queryRenderedFeatures(near, { layers: ['structures'] }).length > 0 }
}

function settle(spot: { lon: number; lat: number }, goal: { lon: number; lat: number }) {
  for (const other of nearby(spot)) {
    if (!squared(other, goal)) continue
    const { photographed, built } = looked(other)
    if (photographed && built) return other
  }
  return spot
}

async function choose({ lng: lon, lat }: { lng: number; lat: number }, moved = false, goal: { lon: number; lat: number } | null = null): Promise<void> {
  const mine = ++turn
  const spot = { lon, lat }
  chosen = null
  delete panel.dataset.back
  gate.hidden = true
  panel.hidden = !moved
  if (moved) waiting()
  draw(spot)
  handle.setLngLat([lon, lat]).addTo(map)
  do {
    await arrive({ center: [lon, lat], zoom: wide(spot), duration: still ? 0 : moved ? 300 : 900 })
    await settled()
    if (mine !== turn) return
  } while (map.getZoom() < SHARP)
  const better = goal ? settle(spot, goal) : spot
  if (better !== spot) return choose({ lng: better.lon, lat: better.lat }, moved)
  const checks = {
    ...looked(spot),
    scanned: !map.queryRenderedFeatures(map.project([lon, lat]), { layers: ['unscanned'] }).length,
  }
  const inside = !map.queryRenderedFeatures(map.project([lon, lat]), { layers: ['abroad'] }).length
  chosen = { label: named(spot), lon, lat }
  element('spot-name').textContent = chosen.label
  row('has-photos', checks.photographed)
  row('has-scan', checks.scanned)
  row('has-buildings', checks.built)
  const trip = measure(spot)
  element('far').hidden = element('far-label').hidden = !from
  fits = inside && trip.open
  playable = checks.photographed && checks.built
  void judge(spot)
  panel.hidden = false
}

roaming.onTap((event: MapMouseEvent) => {
  if (busy || !map.getSource('box')) return
  const [passage] = map.queryRenderedFeatures(event.point, { layers: ['crossings'] })
  if (leaves && passage?.properties.name === leaves.name) return leave()
  const [store] = map.queryRenderedFeatures(event.point, { layers: ['offers', 'headlines', 'heads', 'crossings', 'stores', 'pumps'].filter((id) => map.getLayer(id)) })
  if (store && store.layer.id !== 'crossings') {
    const goal = (['stores', 'pumps'].includes(store.layer.id) ? stores : goals)[store.properties.index]
    const { lon, lat } = store.layer.id === 'pumps' ? goal : vaguely(goal)
    return void choose({ lng: lon, lat }, false, goal)
  }
  if (store?.geometry.type === 'Point') return void choose({ lng: store.geometry.coordinates[0], lat: store.geometry.coordinates[1] })
  if (map.getZoom() < REGION - 1) map.easeTo({ center: event.lngLat, zoom: REGION, duration: still ? 0 : 700 })
  else void choose(event.lngLat)
})

addFinder(({ lon, lat, kind, box }) => {
  if (busy) return
  turn++
  chosen = null
  panel.hidden = true
  handle.remove()
  draw(null)
  const fits = box ? (map.cameraForBounds(box, { padding: 60 })?.zoom ?? SHARP) : SHARP
  map.flyTo({ center: [lon, lat], zoom: kind === 'town' ? Math.min(CLOSE, Math.max(SHARP, fits)) : STREET, duration: still ? 0 : 1600 })
  if (kind === 'spot' && map.getSource('box')) map.once('moveend', () => void choose({ lng: lon, lat }))
})

let furthest = 0

function show(build: Build) {
  const now = progress(build.done, (Date.now() - build.started) / 1000, build.count)
  const { label } = now
  const share = (furthest = shown?.id === build.id && shown.stage === 'building' ? Math.max(furthest, now.share) : now.share)
  shown = build
  if (group?.hosting && build.stage !== 'failed') group.stand = { at: 'building', label: build.label, share: build.stage === 'ready' ? 1 : share }
  element('making-name').textContent = build.label
  element('making-step').textContent = build.stage === 'failed' ? 'Could not build this spot' : build.stage === 'ready' ? 'Ready' : label
  element('making-share').textContent = build.stage === 'failed' ? '' : `${Math.round((build.stage === 'ready' ? 1 : share) * 100)}%`
  element('making-bar').style.transform = `scaleX(${build.stage === 'ready' ? 1 : share})`
  element('stop').textContent = build.stage === 'failed' ? 'Back to map' : 'Stop'
}

function release() {
  busy = false
  if (group?.hosting) group.stand = { at: 'map' }
  making.hidden = true
  panel.dataset.back = 'true'
  panel.hidden = !chosen
  if (!chosen) return
  draw(chosen)
  handle.setLngLat([chosen.lon, chosen.lat]).addTo(map)
}

function frameUp(build: Build) {
  draw(build)
  map.easeTo({ center: [build.lon, build.lat], zoom: CLOSE, duration: still ? 0 : 900 })
}

async function follow(first: Build, answer: Promise<Build | null>) {
  const mine = ++trip
  let now = first
  busy = true
  panel.hidden = gate.hidden = true
  handle.remove()
  making.hidden = false
  frameUp(now)
  show(now)
  for (let joining = true; ; joining = false) {
    const heard = await answer
    if (mine !== trip) return
    if (!heard || (!joining && heard.id !== now.id)) return release()
    if (heard.id !== now.id) frameUp(heard)
    now = heard
    show(now)
    if (now.stage === 'ready') return play(now)
    if (now.stage === 'failed') return
    await new Promise((done) => setTimeout(done, POLL))
    if (mine !== trip) return
    answer = orders.look()
  }
}

function stop() {
  trip++
  void orders.stop()
  if (entering) {
    window.stop()
    remember()
    entering = false
  }
  const joined = busy && !chosen ? shown : null
  release()
  if (joined) void choose({ lng: joined.lon, lat: joined.lat })
}

go.addEventListener('click', () => {
  if (!chosen || busy || guest) return
  const close = places.find((place) => apart(place, chosen!) < SAME)
  if (close) return play(close)
  void follow({ id: nameTown(chosen), ...chosen, done: {}, stage: 'building', started: Date.now() }, orders.drop(chosen))
})
element('stop').addEventListener('click', stop)
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !(busy || entering)) return
  event.preventDefault()
  stop()
})

let heading = false
async function head(town: string, group: Group, say: (text: string | null) => void) {
  const { stand } = group
  if (stand.stamp && (await stamp(town)) !== stand.stamp) {
    const got = await fetchTown(group, town, (share) => say(`${stand.label} ${Math.floor(share * 100)}%`))
    if (!got) return false
  }
  const all: Place[] = await fetch('/desk/places').then((reply) => reply.json())
  const place = all.find(({ id }) => id === town)
  if (!place || group.stand.town !== town || group.stand.at !== 'town') return false
  briefed(group.stand.trip)
  play(place)
  return true
}
group = openLobby((stand, group, say) => {
  if (stand.at === 'crossed' && stand.label) return cross(stand.label, out ?? 0)
  if (stand.at !== 'town' || heading || pack?.crossed) return
  heading = true
  void head(stand.town!, group, say).catch(() => false).then((off) => {
    if (off) return
    say(null)
    setTimeout(() => (heading = false), POLL)
  })
})
if (group?.hosting && pack?.crossed) group.stand = { at: 'crossed', label: pack.crossed }
if (guest) document.body.dataset.guest = 'true'

void watch(element('health'))
void renew(element<HTMLButtonElement>('renewal'))
const running = await orders.look()
if (running?.stage === 'building' && !busy && !guest) {
  const join = () => void (busy || follow(running, orders.look()))
  if (map.getSource('box')) join()
  else map.once('load', join)
}
