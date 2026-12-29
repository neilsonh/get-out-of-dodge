import * as THREE from 'three'

export const LANDING = 2.6
const HIGH = 170

export const KEYS = [
  ['WASD', 'Move'],
  ['Mouse', 'Look'],
  ['Shift', 'Sprint'],
  ['C', 'Crouch'],
  ['Click', 'Attack'],
  ['Right-click', 'Aim'],
  ['R', 'Reload'],
  ['Q', 'Swap gun'],
  ['V', 'Melee'],
  ['E', 'Use'],
  ['G', 'Grenade'],
  ['T', 'Flashbang'],
  ['B', 'Claymore'],
  ['Tab', 'Pack, hold'],
  ['F', 'Barricade'],
  ['H', 'Heal'],
  ['X', 'Change view'],
  ['M', 'Town map'],
  ['Enter', 'Start round'],
  ['N', 'Day or night'],
  ['Esc', 'Pause'],
]

const DOWN = new THREE.Quaternion()
const facing = new THREE.Euler(0, 0, 0, 'YXZ')

export function swoop(camera: THREE.PerspectiveCamera, share: number) {
  const ease = share < 0.5 ? 4 * share ** 3 : 1 - (-2 * share + 2) ** 3 / 2
  facing.setFromQuaternion(camera.quaternion)
  DOWN.setFromEuler(facing.set(-Math.PI / 2 + 0.05, facing.y, 0))
  const turn = THREE.MathUtils.smoothstep(ease, 0.45, 1)
  camera.quaternion.copy(DOWN.slerp(camera.quaternion, turn))
  camera.position.y += HIGH * (1 - ease)
}

const DEAF = ['keydown', 'mousedown', 'mousemove', 'pointermove', 'wheel'] as const

export function hush(held: () => boolean) {
  addEventListener('wheel', (event) => Math.abs(event.deltaX) > Math.abs(event.deltaY) && event.preventDefault(), { capture: true, passive: false })
  for (const kind of DEAF) addEventListener(kind, (event) => held() && event.stopImmediatePropagation(), { capture: true })
}
