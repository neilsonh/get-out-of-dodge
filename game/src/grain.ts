import * as THREE from 'three'

type Field = (x: number, y: number) => number

function sown(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}

export function noise(wide: number, tall: number, next: () => number): Field {
  const values = Float32Array.from({ length: wide * tall }, next)
  return (x, y) => {
    const [px, py] = [x * wide, y * tall]
    const [ix, iy] = [Math.floor(px), Math.floor(py)]
    let [fx, fy] = [px - ix, py - iy]
    fx *= fx * (3 - 2 * fx)
    fy *= fy * (3 - 2 * fy)
    const [left, right] = [((ix % wide) + wide) % wide, (((ix + 1) % wide) + wide) % wide]
    const [top, bottom] = [(((iy % tall) + tall) % tall) * wide, ((((iy + 1) % tall) + tall) % tall) * wide]
    return (values[top + left] * (1 - fx) + values[top + right] * fx) * (1 - fy) + (values[bottom + left] * (1 - fx) + values[bottom + right] * fx) * fy
  }
}

function layered(wide: number, tall: number, count: number, next: () => number, fade = 0.5): Field {
  const layers = Array.from({ length: count }, (_, i) => noise(wide * 2 ** i, tall * 2 ** i, next))
  const total = layers.reduce((sum, _, i) => sum + fade ** i, 0)
  return (x, y) => layers.reduce((sum, layer, i) => sum + layer(x, y) * fade ** i, 0) / total
}

function spread(values: Float32Array) {
  const sorted = Float32Array.from({ length: 4096 }, (_, i) => values[Math.floor((i * values.length) / 4096)]).sort()
  const [low, high] = [sorted[20], sorted[4075]]
  return values.map((value) => Math.min(1, Math.max(0, (value - low) / (high - low))))
}

const fill = (wide: number, tall: number, field: Field) => Float32Array.from({ length: wide * tall }, (_, i) => field((i % wide) / wide, Math.floor(i / wide) / tall))

function drawn(wide: number, tall: number, paint: (pen: CanvasRenderingContext2D) => void) {
  const sheet = document.createElement('canvas')
  sheet.width = wide
  sheet.height = tall
  const pen = sheet.getContext('2d', { willReadFrequently: true })!
  pen.fillStyle = '#000'
  pen.fillRect(0, 0, wide, tall)
  pen.lineCap = 'round'
  paint(pen)
  const { data } = pen.getImageData(0, 0, wide, tall)
  return Float32Array.from({ length: wide * tall }, (_, i) => data[i * 4] / 255)
}

function wrapped(pen: CanvasRenderingContext2D, wide: number, tall: number, stroke: () => void) {
  for (const x of [-wide, 0, wide]) for (const y of [-tall, 0, tall]) {
    pen.setTransform(1, 0, 0, 1, x, y)
    stroke()
  }
}

function packed(wide: number, tall: number, channels: Float32Array[]) {
  const data = new Uint8Array(wide * tall * 4)
  channels.forEach((channel, k) => channel.forEach((value, i) => (data[i * 4 + k] = value * 255 + 0.5)))
  const texture = new THREE.DataTexture(data, wide, tall, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

export function steel(size = 512) {
  const next = sown(7)
  const [brushed, fine, broken, smudged] = [noise(40, 256, next), noise(256, 256, next), layered(9, 9, 5, next, 0.62), layered(3, 4, 4, next, 0.5)]
  const nicks = drawn(size, size, (pen) => {
    for (let i = 0; i < 150; i++) {
      const [x, y, bright] = [next() * size, next() * size, 0.25 + next() ** 3 * 0.75]
      const turn = next() < 0.75 ? (next() - 0.5) * 0.7 : next() * Math.PI
      const long = 6 + next() ** 3 * 120
      const sag = (next() - 0.5) * long * 0.25
      const [c, s] = [Math.cos(turn), Math.sin(turn)]
      wrapped(pen, size, size, () => {
        const line = pen.createLinearGradient(x, y, x + c * long, y + s * long)
        line.addColorStop(0, 'rgba(255, 255, 255, 0)')
        line.addColorStop(0.3 + bright * 0.3, `rgba(255, 255, 255, ${bright})`)
        line.addColorStop(1, 'rgba(255, 255, 255, 0)')
        pen.strokeStyle = line
        pen.lineWidth = 0.6 + bright * 0.7
        pen.beginPath()
        pen.moveTo(x, y)
        pen.quadraticCurveTo(x + (c * long) / 2 - s * sag, y + (s * long) / 2 + c * sag, x + c * long, y + s * long)
        pen.stroke()
      })
    }
  })
  return packed(size, size, [spread(fill(size, size, (x, y) => brushed(x, y) * 0.55 + fine(x, y) * 0.45)), spread(fill(size, size, broken)), nicks, spread(fill(size, size, smudged))])
}

export function timber(wide = 512, tall = 1024) {
  const next = sown(23)
  const [bend, slow, bands, streaks, thread, figure] = [layered(2, 3, 3, next), noise(3, 6, next), noise(2, 34, next), noise(5, 150, next), noise(14, 512, next), layered(2, 7, 4, next, 0.6)]
  const pores = drawn(wide, tall, (pen) => {
    for (let i = 0; i < 2600; i++) {
      const [x, y, long] = [next() * wide, next() * tall, 3 + next() ** 2 * 26]
      const band = 0.35 + 0.65 * bands(x / wide, y / tall)
      wrapped(pen, wide, tall, () => {
        pen.strokeStyle = `rgba(255, 255, 255, ${(0.3 + next() * 0.7) * band})`
        pen.lineWidth = 0.8 + next() * 0.8
        pen.beginPath()
        pen.moveTo(x, y)
        pen.lineTo(x + long, y + (bend((x + long) / wide, y / tall) - bend(x / wide, y / tall)) * 40)
        pen.stroke()
      })
    }
  })
  const rings = (x: number, y: number) => {
    const at = y + (bend(x, y) - 0.5) * 0.12
    const band = (at * 26 + slow(x, y) * 3) % 1
    return ((band + 1) % 1) ** 2.2 * 0.6 + bands(x, at) * 0.4
  }
  return packed(wide, tall, [spread(fill(wide, tall, (x, y) => streaks(x, y + (bend(x, y) - 0.5) * 0.12) * 0.6 + thread(x, y) * 0.4)), pores, spread(fill(wide, tall, rings)), spread(fill(wide, tall, figure))])
}

export function cells(count: number, next: () => number): Field {
  const spots = Float32Array.from({ length: count * count * 2 }, next)
  return (x, y) => {
    const [px, py] = [x * count, y * count]
    const [ix, iy] = [Math.floor(px), Math.floor(py)]
    let [first, second] = [9, 9]
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const i = ((((iy + dy) % count) + count) % count) * count + ((((ix + dx) % count) + count) % count)
      const far = Math.hypot(ix + dx + spots[i * 2] - px, iy + dy + spots[i * 2 + 1] - py)
      if (far < first) [first, second] = [far, first]
      else if (far < second) second = far
    }
    return second - first
  }
}

export function pelt(size = 512) {
  const next = sown(41)
  const [plates, small, wander, mottled, broad] = [cells(26, next), cells(58, next), layered(6, 6, 3, next), layered(7, 7, 4, next, 0.6), layered(3, 3, 3, next)]
  const furrows = (x: number, y: number) => {
    const [a, b] = [x + (wander(x, y) - 0.5) * 0.05, y + (wander(y, x) - 0.5) * 0.05]
    return Math.min(1, plates(a, b) * 3) * 0.62 + Math.min(1, small(a, b) * 2.4) * 0.38
  }
  const pits = drawn(size, size, (pen) => {
    for (let i = 0; i < 210; i++) {
      const [x, y, far, deep] = [next() * size, next() * size, 2 + next() * 3.5, 0.3 + next() * 0.7]
      wrapped(pen, size, size, () => {
        const pit = pen.createRadialGradient(x, y, 0, x, y, far)
        pit.addColorStop(0, `rgba(255, 255, 255, ${deep})`)
        pit.addColorStop(1, 'rgba(255, 255, 255, 0)')
        pen.fillStyle = pit
        pen.fillRect(x - far, y - far, far * 2, far * 2)
      })
    }
  })
  return packed(size, size, [spread(fill(size, size, furrows)), spread(fill(size, size, mottled)), pits, spread(fill(size, size, broad))])
}

export const RELIEF = `
vec3 lifted(vec3 facing, vec3 at, vec2 slope) {
  vec3 across = dFdx(at), upward = dFdy(at);
  vec3 one = cross(upward, facing), two = cross(facing, across);
  float area = dot(across, one);
  return normalize(abs(area) * facing - sign(area) * (slope.x * one + slope.y * two));
}`
