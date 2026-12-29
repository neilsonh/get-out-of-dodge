export interface Turned {
  deltaY: number
  deltaMode: number
}

const [LINE, PAGE] = [40, 800]
const [SCROLL, HARDEST] = [1 / 200, 1]
const [PINCH, WIDEST] = [1 / (100 * Math.LN2), 60]

const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value))

const pixels = ({ deltaY, deltaMode }: Turned) => deltaY * (deltaMode === 1 ? LINE : deltaMode === 2 ? PAGE : 1)

export const scrolled = (event: Turned) => clamp(-pixels(event) * SCROLL, HARDEST) || 0

export const pinched = (event: Turned) => clamp(-pixels(event), WIDEST) * PINCH || 0

export const spread = (scale: number, before: number) => (scale > 0 && before > 0 ? Math.log2(scale / before) : 0)

interface Gesture extends UIEvent {
  scale: number
  clientX: number
  clientY: number
}

export function onPinch(target: HTMLElement, zoom: (levels: number, x: number, y: number) => void) {
  let last: number | null = null
  const hear = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
    return event as Gesture
  }
  const at = (x: number, y: number) => {
    const { left, top } = target.getBoundingClientRect()
    return [x - left, y - top] as const
  }
  target.addEventListener('gesturestart', (event) => (last = hear(event).scale), { capture: true })
  target.addEventListener('gesturechange', (event) => {
    const { scale, clientX, clientY } = hear(event)
    zoom(spread(scale, last ?? 1), ...at(clientX, clientY))
    last = scale
  }, { capture: true })
  target.addEventListener('gestureend', (event) => {
    hear(event)
    last = null
  }, { capture: true })
  target.addEventListener('wheel', (event) => {
    if (!event.ctrlKey) return
    hear(event)
    if (last === null) zoom(pinched(event), ...at(event.clientX, event.clientY))
  }, { capture: true, passive: false })
}
