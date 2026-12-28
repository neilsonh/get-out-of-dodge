import * as THREE from 'three'

export const LETTERS = '0123456789BCDFGHJKLMNPRSTVWXYZ '
const [ACROSS, DOWN, CELL] = [8, 4, 64]
const INK = '#1d2a55'

const mix = (value: number, by: number) => Math.imul(value, by) >>> 0

export const markOf = (id: number) => (((id + 1) * 0.6180339887) % 1)

export function written(mark: number) {
  const seed = Math.floor(mark * 16777216)
  return Array.from({ length: 7 }, (_, slot) => {
    let held = (mix(seed, 2654435761) ^ mix(slot + 1, 1597334677)) >>> 0
    held = mix((held ^ (held >>> 15)) >>> 0, 2246822519)
    held = mix((held ^ (held >>> 13)) >>> 0, 3266489917)
    held = (held ^ (held >>> 16)) >>> 0
    return LETTERS[slot < 3 ? 10 + (held % 20) : held % 10]
  }).join('')
}

let sheet: THREE.Texture | null = null

export function glyphs() {
  if (sheet) return sheet
  const canvas = document.createElement('canvas')
  canvas.width = ACROSS * CELL
  canvas.height = DOWN * CELL
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#000'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.fillStyle = '#fff'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.font = `900 ${CELL * 0.98}px Arial, sans-serif`
  ;[...LETTERS].forEach((letter, i) => pen.fillText(letter, ((i % ACROSS) + 0.5) * CELL, (Math.floor(i / ACROSS) + 0.54) * CELL, CELL * 0.86))
  sheet = new THREE.CanvasTexture(canvas)
  sheet.anisotropy = 8
  return sheet
}

const ink = new THREE.Color(INK)

export const STAMP = `uniform sampler2D glyphs;
uint churn(uint value, uint by) { return value * by; }
vec3 stamped(vec2 at, float mark) {
  vec2 cell = vec2((at.x - 0.07) / 0.86 * 7.6, (at.y - 0.12) / 0.76);
  float past = step(3.6, cell.x);
  cell.x -= past * 0.6;
  float slot = floor(cell.x);
  vec2 spot = vec2(cell.x - slot, 1.0 - cell.y);
  vec2 size = vec2(${ACROSS}.0, ${DOWN}.0);
  vec2 across = dFdx(at) * vec2(8.84, -1.316) / size, down = dFdy(at) * vec2(8.84, -1.316) / size;
  uint held = churn(uint(mark * 16777216.0), 2654435761u) ^ churn(uint(max(slot, 0.0)) + 1u, 1597334677u);
  held = churn(held ^ (held >> 15u), 2246822519u);
  held = churn(held ^ (held >> 13u), 3266489917u);
  held = held ^ (held >> 16u);
  uint which = slot < 3.0 ? 10u + held % 20u : held % 10u;
  vec2 from = vec2(float(which % ${ACROSS}u), float(which / ${ACROSS}u));
  float shown = slot >= 0.0 && slot < 7.0 && spot.y > 0.0 && spot.y < 1.0 && (past > 0.5 || cell.x < 3.0) ? textureGrad(glyphs, vec2(from.x + spot.x, from.y + spot.y) / size * vec2(1.0, -1.0) + vec2(0.0, 1.0), across * vec2(1.0, -1.0), down * vec2(1.0, -1.0)).r : 0.0;
  vec2 rim = min(at, 1.0 - at) * vec2(2.0, 1.0);
  float edge = min(rim.x, rim.y);
  float line = smoothstep(0.03, 0.045, edge) * (1.0 - smoothstep(0.06, 0.075, edge));
  return mix(vec3(0.74, 0.75, 0.73), vec3(${[ink.r, ink.g, ink.b].map((part) => part.toFixed(4)).join(', ')}), max(shown, line * 0.8));
}`
