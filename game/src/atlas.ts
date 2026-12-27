import { Map as Atlas, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl'
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import './atlas.css'
import { TRADES, tradeOf, type Trade } from './goods'
import { addFinder } from './find'
import { badge, icon } from './icons'
import * as orders from './orders'
import { apart, circle, drive, LEAST, milesApart, nameTown, nearestTown, outline, progress, same, SIZE, type Build, type Place } from './places'
import { warmed, type Pack } from './trip'

const STYLE = 'https://tiles.openfreemap.org/styles/dark'
const TILES = 'https://tiles.openfreemap.org/planet'
const AERIAL = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'
const COUNTRY: [number, number, number, number] = [-125, 24.4, -66.8, 49.5]
const LIMITS: [number, number, number, number] = [-150, 12, -42, 60]
const [REGION, CLOSE, NEARBY, SHARP, STREET] = [9, 14.5, 12, 13, 16]
const REACH = 150
const [DOT, LETTER, TALL] = [9, 8.5, 20]
const SAME = 350
const POLL = 1000
const SHOWN: Trade[] = ['outdoors', 'guns', 'mart', 'pawn', 'gas']
const ALWAYS: Trade[] = ['army', 'surplus']
const WORLD: [number, number][] = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const panel = element('spot')
const go = element<HTMLButtonElement>('drop')
const making = element('making')

setWorkerUrl(worker)
document.body.classList.add('choosing')
element('atlas').hidden = false

const places: Place[] = await fetch('/desk/places').then((reply) => (reply.ok ? reply.json() : []))
const packed = sessionStorage.getItem('pack')
const pack = packed ? (JSON.parse(packed) as Pack) : null
const from = pack?.from ?? null
const ring = pack && from ? circle(from, pack.gas) : null
const reach = (spot: { lon: number; lat: number }) => (pack ? drive(pack, spot) : { miles: 0, open: true })
let stores: { trade: Trade; name: string; lon: number; lat: number }[] = []
const frame: [number, number, number, number] = ring ? [ring[72][0], ring[48][1], ring[24][0], ring[0][1]] : COUNTRY
const map = new Atlas({ container: 'chart', style: STYLE, bounds: frame, fitBoundsOptions: { padding: 40 }, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxZoom: 18, zoomLevelsToOverscale: 18, maxBounds: LIMITS, attributionControl: { compact: true } })
map.touchZoomRotate.disableRotation()
map.scrollZoom.setWheelZoomRate(1 / 250)
map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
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

function play({ id, label, lon, lat }: Place) {
  entering = true
  if (pack) {
    const moved = !from || !same(from, { lon, lat })
    const trail = moved ? { heat: warmed(pack.heat, pack.stayed), stayed: 0, towns: pack.towns } : { towns: pack.towns - 1 }
    sessionStorage.setItem('pack', JSON.stringify({ ...pack, ...trail, gas: pack.gas - reach({ lon, lat }).miles, from: { label, lon, lat }, leaving: false }))
  }
  location.assign(`/?town=${encodeURIComponent(id)}`)
}

const pins = places.filter((place) => from && same(from, place)).map((place) => {
  const pin = document.createElement('button')
  pin.className = 'pin'
  pin.append(Object.assign(document.createElement('span'), { textContent: place.label }))
  pin.addEventListener('click', (event) => {
    event.stopPropagation()
    if (!busy && reach(place).open) play(place)
  })
  pin.disabled = !reach(place).open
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
  map.addSource('aerial', { type: 'raster', tiles: [AERIAL], tileSize: 256, maxzoom: 16, attribution: 'USGS' })
  map.addSource('photos', { type: 'vector', tiles: [`${location.origin}/desk/photos/{z}/{x}/{y}`], maxzoom: 14, attribution: 'Mapillary' })
  map.addSource('unscanned', { type: 'geojson', data: '/shared/unscanned.json' })
  map.addSource('abroad', { type: 'geojson', data: '/shared/abroad.json' })
  map.addSource('towns', { type: 'vector', url: TILES, maxzoom: 10 })
  map.addSource('box', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
  map.addLayer({ id: 'aerial', type: 'raster', source: 'aerial', minzoom: 11, paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 13, 0.85], 'raster-saturation': -0.35 } }, words)
  map.addLayer({ id: 'dots', type: 'circle', source: 'photos', 'source-layer': 'overview', maxzoom: 6, paint: { 'circle-color': '#e5a93b', 'circle-radius': 1.4, 'circle-opacity': 0.6 } }, words)
  map.addLayer({ id: 'photos', type: 'line', source: 'photos', 'source-layer': 'sequence', minzoom: 6, paint: { 'line-color': '#e5a93b', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.6, 14, 2.5], 'line-opacity': 0.75 } }, words)
  map.addLayer({ id: 'unscanned', type: 'fill', source: 'unscanned', paint: { 'fill-opacity': 0 } }, words)
  map.addLayer({ id: 'abroad', type: 'fill', source: 'abroad', paint: { 'fill-color': '#14181d', 'fill-opacity': 0.85 } }, words)
  map.addLayer({ id: 'towns', type: 'circle', source: 'towns', 'source-layer': 'place', paint: { 'circle-radius': 1, 'circle-opacity': 0 } })
  map.addLayer({ id: 'structures', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', minzoom: 13, paint: { 'fill-opacity': 0 } })
  if (pack && from && ring) {
    const area = (rings: [number, number][][]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: rings } })
    map.addSource('range', { type: 'geojson', data: area([ring]) })
    map.addSource('beyond', { type: 'geojson', data: area([WORLD, ring]) })
    map.addLayer({ id: 'beyond', type: 'fill', source: 'beyond', paint: { 'fill-color': '#14181d', 'fill-opacity': 0.55 } }, words)
    map.addSource('left', { type: 'geojson', data: area([circle(from, LEAST)]) })
    map.addLayer({ id: 'left', type: 'fill', source: 'left', paint: { 'fill-color': '#14181d', 'fill-opacity': 0.55 } }, words)
    map.addLayer({ id: 'range', type: 'line', source: 'range', paint: { 'line-color': '#f3efe6', 'line-width': 2.5 } })
    void stock(from, pack.gas)
  }
  map.addLayer({ id: 'box', type: 'line', source: 'box', paint: { 'line-color': '#f3efe6', 'line-width': 2 } })
})

type Listing = { name: string; kind: string; what: string; lon: number; lat: number }

async function ask(center: { lon: number; lat: number }, miles: number) {
  const found: Listing[] = await fetch(`/desk/stores?lon=${center.lon}&lat=${center.lat}&miles=${miles}`).then((reply) => (reply.ok ? reply.json() : [])).catch(() => [])
  return found.flatMap(({ name, kind, what, lon, lat }) => {
    const trade = tradeOf(kind, what, name)
    return trade && [...SHOWN, ...ALWAYS].includes(trade) ? [{ trade, name, lon, lat }] : []
  })
}

function plot(covered: Set<string> | null) {
  const seen = ({ trade, lon, lat }: (typeof stores)[number]) => !covered || trade === 'gas' || ALWAYS.includes(trade) || covered.has(`${lon},${lat}`)
  return {
    type: 'FeatureCollection' as const,
    features: stores.filter(({ trade }) => SHOWN.includes(trade)).map((store) => ({
      type: 'Feature' as const,
      properties: { trade: store.trade, open: seen(store), order: SHOWN.indexOf(store.trade) + (seen(store) ? 0 : 10) },
      geometry: { type: 'Point' as const, coordinates: [store.lon, store.lat] },
    })),
  }
}

async function stock(center: { lon: number; lat: number }, miles: number) {
  if (miles < 1) return
  element('tank').dataset.loading = 'true'
  stores = (await ask(center, miles)).filter((store) => milesApart(center, store) <= miles)
  element('tank').dataset.loading = 'false'
  for (const trade of SHOWN) {
    const picture = badge(trade)
    map.addImage(trade, picture.getContext('2d')!.getImageData(0, 0, picture.width, picture.height), { pixelRatio: 4 })
  }
  map.addSource('stores', { type: 'geojson', data: plot(null) })
  const layout = { 'icon-image': ['get', 'trade'], 'symbol-sort-key': ['get', 'order'], 'icon-size': ['interpolate', ['linear'], ['zoom'], 5, 0.65, 11, 0.95] } as const
  map.addLayer({ id: 'pumps', type: 'symbol', source: 'stores', minzoom: 8.5, filter: ['==', ['get', 'trade'], 'gas'], layout: layout as never })
  map.addLayer({ id: 'stores', type: 'symbol', source: 'stores', filter: ['!=', ['get', 'trade'], 'gas'], layout: layout as never, paint: { 'icon-opacity': ['case', ['get', 'open'], 1, 0.35] } })
  const covered: string[] | null = await fetch(`/desk/covered?lon=${center.lon}&lat=${center.lat}&miles=${miles}`).then((reply) => (reply.ok ? reply.json() : null)).catch(() => null)
  if (covered) map.getSource<GeoJSONSource>('stores')?.setData(plot(new Set(covered)))
}

function tank() {
  if (!pack || !from) return
  const fuel = document.createElement('strong')
  fuel.append(icon('gas'), `${pack.gas} mi`)
  const cash = document.createElement('strong')
  cash.append(icon('cash'), `$${pack.money.toLocaleString('en-US')}`)
  const kinds = SHOWN.map((trade) => {
    const row = document.createElement('span')
    row.append(icon(trade), TRADES[trade].label)
    return row
  })
  const heat = warmed(pack.heat, pack.stayed)
  const danger = document.createElement('strong')
  danger.className = 'danger'
  danger.append(icon('heat'), `+${heat}`)
  element('tank').replaceChildren(fuel, cash, ...(heat ? [danger] : []), ...kinds)
  element('tank').hidden = false
  element('legend').hidden = true
  go.textContent = 'Drive'
}
tank()

function inSquare(spot: { lon: number; lat: number }) {
  const up = SIZE / 2 / 111320
  const across = up / Math.cos((spot.lat * Math.PI) / 180)
  return stores.filter(({ lon, lat }) => Math.abs(lon - spot.lon) < across && Math.abs(lat - spot.lat) < up)
}

const draw = (spot: { lon: number; lat: number } | null) =>
  map.getSource<GeoJSONSource>('box')?.setData({
    type: 'FeatureCollection',
    features: spot ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [outline(spot.lon, spot.lat, SIZE)] } }] : [],
  })

const settled = () => new Promise<void>((done) => (map.loaded() && !map.isMoving() ? done() : map.once('idle', () => done())))

function around(spot: { lon: number; lat: number }) {
  const edge = outline(spot.lon, spot.lat, REACH * 2).map((corner) => map.project(corner))
  return [edge[0], edge[2]] as [(typeof edge)[0], (typeof edge)[0]]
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
})
handle.on('dragend', () => void choose(handle.getLngLat(), true))

function measure(spot: { lon: number; lat: number }) {
  const trip = reach(spot)
  element('far').textContent = `${trip.miles} mi`
  element('far').dataset.ok = String(trip.open)
  return trip
}

async function choose({ lng: lon, lat }: { lng: number; lat: number }, moved = false) {
  const mine = ++turn
  const spot = { lon, lat }
  chosen = null
  delete panel.dataset.back
  panel.hidden = !moved
  draw(spot)
  handle.setLngLat([lon, lat]).addTo(map)
  map.easeTo({ center: [lon, lat], zoom: map.getZoom() < SHARP ? CLOSE : map.getZoom(), duration: still ? 0 : moved ? 300 : 900 })
  await settled()
  if (mine !== turn) return
  const near = around(spot)
  const checks = {
    scanned: !map.queryRenderedFeatures(map.project([lon, lat]), { layers: ['unscanned'] }).length,
    photographed: map.queryRenderedFeatures(near, { layers: ['photos'] }).length > 0,
    built: map.queryRenderedFeatures(near, { layers: ['structures'] }).length > 0,
  }
  const inside = !map.queryRenderedFeatures(map.project([lon, lat]), { layers: ['abroad'] }).length
  chosen = { label: named(spot), lon, lat }
  element('spot-name').textContent = chosen.label
  row('has-photos', checks.photographed)
  row('has-scan', checks.scanned)
  row('has-buildings', checks.built)
  const trip = measure(spot)
  element('far').hidden = element('far-label').hidden = !from
  if (inside && trip.open && !pack && !(checks.photographed && checks.built)) {
    stores = await ask(spot, 1)
    if (mine !== turn) return
  }
  const sold = inSquare(spot)
  const special = sold.some(({ trade }) => ALWAYS.includes(trade))
  const has = element('has-stores')
  has.hidden = !sold.some(({ trade }) => SHOWN.includes(trade))
  has.replaceChildren(
    ...SHOWN.filter((trade) => sold.some((store) => store.trade === trade)).map((trade) => {
      const mark = document.createElement('span')
      mark.title = TRADES[trade].label
      mark.append(icon(trade), String(sold.filter((store) => store.trade === trade).length))
      return mark
    }),
  )
  go.disabled = !(inside && trip.open && (special || (checks.photographed && checks.built)))
  panel.hidden = false
}

map.on('click', (event: MapMouseEvent) => {
  if (busy || !map.getSource('box')) return
  const store = map.getLayer('stores') && map.queryRenderedFeatures(event.point, { layers: ['stores', 'pumps'] })[0]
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

function show(build: Build) {
  shown = build
  const { share, label } = progress(build.done, (Date.now() - build.started) / 1000)
  element('making-name').textContent = build.label
  element('making-step').textContent = build.stage === 'failed' ? 'Could not build this spot' : build.stage === 'ready' ? 'Ready' : label
  element('making-share').textContent = build.stage === 'failed' ? '' : `${Math.round((build.stage === 'ready' ? 1 : share) * 100)}%`
  element('making-bar').style.transform = `scaleX(${build.stage === 'ready' ? 1 : share})`
  element('stop').textContent = build.stage === 'failed' ? 'Back to map' : 'Stop'
}

function release() {
  busy = false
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
  panel.hidden = true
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
    if (packed) sessionStorage.setItem('pack', packed)
    entering = false
  }
  const joined = busy && !chosen ? shown : null
  release()
  if (joined) void choose({ lng: joined.lon, lat: joined.lat })
}

go.addEventListener('click', () => {
  if (!chosen || busy) return
  const close = places.find((place) => apart(place, chosen!) < SAME)
  if (close) return play(close)
  void follow({ id: nameTown(chosen), ...chosen, done: [], stage: 'building', started: Date.now() }, orders.drop(chosen))
})
element('stop').addEventListener('click', stop)
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !(busy || entering)) return
  event.preventDefault()
  stop()
})

const running = await orders.look()
if (running?.stage === 'building' && !busy) {
  const join = () => void (busy || follow(running, orders.look()))
  if (map.getSource('box')) join()
  else map.once('load', join)
}
