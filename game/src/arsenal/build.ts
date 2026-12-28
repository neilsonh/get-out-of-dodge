import type * as THREE from 'three'
import type { Spot } from '../reload'
import type { Spot3 } from './smith'

export type Style = 'slide' | 'bolt' | 'pump' | 'break' | 'gas' | 'revolver' | 'lever' | 'tube' | 'toggle'

export interface Swinging {
  parts: THREE.Mesh[]
  pivot: [y: number, z: number]
  across?: number
}

export interface Placed {
  at: Spot3
  along: Spot3
  across: Spot3
  rides?: 'action' | 'lid'
}

export interface Build {
  parts: THREE.Mesh[]
  action?: THREE.Mesh[]
  bolt?: THREE.Mesh[]
  pivot?: [y: number, z: number, x?: number]
  drum?: Swinging
  link?: Swinging
  mag?: THREE.Mesh[]
  lid?: Swinging
  trigger?: Swinging
  hammer?: Swinging
  fore: Spot3
  muzzle: [y: number, z: number]
  port: Spot3
  long: boolean
  style: Style
  sight: number
  stroke?: number
  butt?: number
  tilt?: 1 | -1
  eye?: number
  upright?: boolean
  low?: boolean
  finger?: Spot3
  palm?: Spot3
  drawn?: Spot3
  held?: readonly [left: number, bottom: number, right: number, top: number, z: number]
  tips?: number
  pull?: [side: 'L' | 'R' | 'over', x: number, y: number, z: number]
  poses?: Partial<Record<Spot, Placed>>
  dot?: readonly [y: number, back: number, front: number, wide: number]
}
