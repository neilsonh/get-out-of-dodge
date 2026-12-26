import { Map as Atlas, Marker, setWorkerUrl, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl'
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import './atlas.css'
import { apart, nearestTown, outline, progress, SIZE, type Build, type Place } from './places'

const STYLE = 'https://tiles.openfreemap.org/styles/dark'
const TILES = 'https://tiles.openfreemap.org/planet'
const AERIAL = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}'
const COUNTRY: [number, number, number, number] = [-125, 24.4, -66.8, 49.5]
const LIMITS: [number, number, number, number] = [-150, 12, -42, 60]
const [REGION, CLOSE] = [9, 14.5]
const REACH = 150
const [WIDE, TALL] = [120, 20]
const SAME = 350
const POLL = 1000

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const panel = element('spot')
const go = element<HTMLButtonElement>('drop')
const making = element('making')

setWorkerUrl(worker)
document.body.classList.add('choosing')
element('atlas').hidden = false
element('loading').hidden = true

const places: Place[] = await fetch('/desk/places').then((reply) => (reply.ok ? reply.json() : []))
const map = new Atlas({ container: 'chart', style: STYLE, bounds: COUNTRY, fitBoundsOptions: { padding: 40 }, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxZoom: 17, maxBounds: LIMITS, attributionControl: { compact: true } })
map.touchZoomRotate.disableRotation()
let chosen: Omit<Place, 'id'> | null = null
let busy = false
let turn = 0

const play = (id: string) => location.assign(`/?town=${encodeURIComponent(id)}`)

const pins = places.map((place) => {
  const pin = document.createElement('button')
  pin.className = 'pin'
  pin.append(Object.assign(document.createElement('span'), { textContent: place.label }))
  pin.addEventListener('click', (event) => {
    event.stopPropagation()
    if (!busy) play(place.id)
  })
  new Marker({ element: pin, anchor: 'left', offset: [-7, 0] }).setLngLat([place.lon, place.lat]).addTo(map)
  return { place, pin }
})

function untangle() {
  const taken: { x: number; y: number }[] = []
  for (const { place, pin } of pins) {
    const at = map.project([place.lon, place.lat])
    const crowded = taken.some((other) => Math.abs(other.x - at.x) < WIDE && Math.abs(other.y - at.y) < TALL)
    pin.classList.toggle('crowded', crowded)
    if (!crowded) taken.push(at)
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
  map.addLayer({ id: 'unscanned', type: 'fill', source: 'unscanned', paint: { 'fill-color': '#14181d', 'fill-opacity': 0.35 } }, words)
  map.addLayer({ id: 'abroad', type: 'fill', source: 'abroad', paint: { 'fill-color': '#14181d', 'fill-opacity': 0.85 } }, words)
  map.addLayer({ id: 'towns', type: 'circle', source: 'towns', 'source-layer': 'place', paint: { 'circle-radius': 1, 'circle-opacity': 0 } })
  map.addLayer({ id: 'structures', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', minzoom: 13, paint: { 'fill-opacity': 0 } })
  map.addLayer({ id: 'box', type: 'line', source: 'box', paint: { 'line-color': '#f3efe6', 'line-width': 2 } })
})

const draw = (spot: { lon: number; lat: number } | null) =>
  map.getSource<GeoJSONSource>('box')?.setData({
    type: 'FeatureCollection',
    features: spot ? [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [outline(spot.lon, spot.lat, SIZE)] } }] : [],
  })

const settled = () => new Promise<void>((done) => (map.loaded() && !map.isMoving() ? done() : map.once('idle', () => done())))

function around(spot: { lon: number; lat: number }) {
  const ring = outline(spot.lon, spot.lat, REACH * 2).map((corner) => map.project(corner))
  return [ring[0], ring[2]] as [(typeof ring)[0], (typeof ring)[0]]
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

async function choose({ lng: lon, lat }: { lng: number; lat: number }) {
  const mine = ++turn
  const spot = { lon, lat }
  chosen = null
  panel.hidden = true
  draw(spot)
  map.easeTo({ center: [lon, lat], zoom: Math.max(CLOSE, map.getZoom()), duration: still ? 0 : 900 })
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
  go.disabled = !(inside && checks.photographed && checks.built)
  panel.hidden = false
}

map.on('click', (event: MapMouseEvent) => {
  if (busy || !map.getSource('box')) return
  if (map.getZoom() < REGION - 1) map.easeTo({ center: event.lngLat, zoom: REGION, duration: still ? 0 : 700 })
  else void choose(event.lngLat)
})

function show(build: Build) {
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
  panel.hidden = !chosen
}

async function follow(build: Build) {
  busy = true
  panel.hidden = true
  making.hidden = false
  draw(build)
  map.easeTo({ center: [build.lon, build.lat], zoom: CLOSE, duration: still ? 0 : 900 })
  let now: Build | null = build
  while (busy && now?.id === build.id) {
    show(now)
    if (now.stage === 'ready') return play(now.id)
    if (now.stage === 'failed') return
    await new Promise((done) => setTimeout(done, POLL))
    now = await fetch('/desk/build').then((reply) => reply.json()).catch(() => now)
  }
}

go.addEventListener('click', async () => {
  if (!chosen || busy) return
  const close = places.find((place) => apart(place, chosen!) < SAME)
  if (close) return play(close.id)
  go.disabled = true
  const reply = await fetch('/desk/build', { method: 'POST', body: JSON.stringify(chosen) }).catch(() => null)
  go.disabled = false
  if (reply?.ok || reply?.status === 409) void follow(await reply.json())
})
element('stop').addEventListener('click', async () => {
  await fetch('/desk/build', { method: 'DELETE' }).catch(() => undefined)
  release()
})

const running: Build | null = await fetch('/desk/build').then((reply) => reply.json()).catch(() => null)
if (running?.stage === 'building') map.once('load', () => void follow(running))
