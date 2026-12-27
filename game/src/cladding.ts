import * as THREE from 'three'
import { worship } from './facades.ts'
import type { Surface } from './materials'
import type { Building } from './town'

const FINISHES: Record<string, Surface> = {
  brick: 'brick',
  cement_block: 'painted',
  clay: 'stucco',
  concrete: 'stucco',
  glass: 'stucco',
  metal: 'stucco',
  plaster: 'stucco',
  plastic: 'wood',
  stone: 'stone',
  timber_framing: 'wood',
  wood: 'wood',
}
const BRICKS = ['#9c6552', '#87594c', '#8f5f4e', '#a5705a']
const USUAL = 66
const GRAY = 0.25

export const finishOf = (material?: string | null): Surface | undefined => FINISHES[material ?? '']

export const brickOf = ({ material, seed }: Pick<Building, 'material' | 'seed'>) => (material === 'brick' ? BRICKS[seed % BRICKS.length] : undefined)

function gray(color: string) {
  const bands = [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
  return Math.max(...bands) - Math.min(...bands) < GRAY * Math.max(...bands)
}

export function brightened(tone: string, gain: number) {
  const color = new THREE.Color(tone)
  return `#${color.setRGB(Math.min(1, color.r * gain), Math.min(1, color.g * gain), Math.min(1, color.b * gain), THREE.LinearSRGBColorSpace).getHexString()}`
}

export function evened(tone: string) {
  const color = new THREE.Color(tone)
  const light = 116 * Math.cbrt(Math.max(0.01, 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b)) - 16
  const lifted = (light + USUAL) / 2
  return brightened(tone, ((lifted + 16) / (light + 16)) ** 3)
}

export function wallColor({ wall, use, material }: Pick<Building, 'wall' | 'use' | 'material'>, tone: string | undefined) {
  if (wall || !tone) return wall ?? undefined
  return (worship(use) || material === 'brick') && gray(tone) ? undefined : evened(tone)
}
