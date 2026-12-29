import type { FilterSpecification, Map as Atlas, MapMouseEvent } from 'maplibre-gl'
import { onPinch } from './pinch'
import { circle } from './places'
import { Arrows } from './arrows'

const RATE = 1 / 140
const THROW = { linearity: 1, deceleration: 3000, maxSpeed: 3000, easing: (t: number) => 1 - (1 - t) ** 2 }
const TWICE = 240
const SAME_TOWN = 15

export function ease(map: Atlas, still: boolean) {
  let held = false
  map.touchZoomRotate.disableRotation()
  map.keyboard.disable()
  map.scrollZoom.setZoomRate(RATE)
  map.scrollZoom.setWheelZoomRate(RATE)
  map.dragPan.enable(still ? false : THROW)

  let [levels, waiting] = [0, false]
  onPinch(map.getCanvasContainer(), (more, x, y) => {
    if (held) return
    levels += more
    if (waiting) return
    waiting = true
    requestAnimationFrame(() => {
      waiting = false
      if (!held && levels) map.easeTo({ zoom: map.getZoom() + levels, around: map.unproject([x, y]), duration: 0 })
      levels = 0
    })
  })

  const steer = new Arrows()
  let last = 0
  const move = (now: number) => {
    const { x, y, zoom } = steer.read(Math.min(0.05, (now - last) / 1000))
    last = now
    if (held) steer.drop()
    else if (zoom) map.easeTo({ zoom: map.getZoom() + zoom, duration: 0 })
    else if (x || y) map.panBy([x, y], { duration: 0 })
    if (steer.busy) requestAnimationFrame(move)
  }
  addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return
    const idle = !steer.busy
    if (!steer.press(event.code)) return
    event.preventDefault()
    if (!idle) return
    last = performance.now()
    requestAnimationFrame(move)
  })
  addEventListener('keyup', (event) => steer.lift(event.code))
  addEventListener('blur', () => steer.drop())

  return {
    hold(on: boolean) {
      held = on
      if (on) map.scrollZoom.disable()
      else map.scrollZoom.enable()
    },
    onTap(act: (event: MapMouseEvent) => void) {
      let timer = 0
      let gliding = false
      const forget = () => clearTimeout(timer)
      map.on('mousedown', () => (gliding = map.isMoving()))
      map.on('movestart', forget)
      map.on('dblclick', forget)
      map.on('click', (event) => {
        forget()
        if (gliding || event.originalEvent.detail > 1) return
        timer = window.setTimeout(() => act(event), TWICE)
      })
    },
  }
}

export function once(map: Atlas, { label, lon, lat }: { label: string; lon: number; lat: number }) {
  const near = { type: 'Polygon', coordinates: [circle({ lon, lat }, SAME_TOWN)] }
  for (const { id } of map.getStyle().layers) {
    if (/^place_(other|suburb|village|town|city)/.test(id)) map.setFilter(id, ['all', map.getFilter(id) ?? true, ['!', ['all', ['==', ['coalesce', ['get', 'name_en'], ['get', 'name']], label], ['within', near]]]] as FilterSpecification)
  }
}
