import type { Gun } from './goods'

export const PARTS = ['scope', 'suppressor'] as const
export type Part = (typeof PARTS)[number]
export const SLOTS = ['top', 'muzzle'] as const
export type Slot = (typeof SLOTS)[number]
export const SLOT: Record<Part, Slot> = { scope: 'top', suppressor: 'muzzle' }
export const PIECES = ['glass', 'prism', 'magnifier', 'can', 'hush'] as const
export type Piece = (typeof PIECES)[number]

export interface Fitting {
  piece: Piece
  at: readonly [x: number, y: number, z: number]
  rings?: readonly number[]
  lens?: number
  long?: number
  wide?: number
}

const [CAN, HUSH] = [172, 196]
const can = (y: number, z: number): Fitting => ({ piece: 'can', at: [0, y, z], long: CAN, wide: 1.2 })
const hush = (y: number, z: number): Fitting => ({ piece: 'hush', at: [0, y, z], long: HUSH, wide: 1.18 })
const prism = (y: number, z: number, lens = 26): Fitting => ({ piece: 'prism', at: [0, y, z], rings: [0], lens })
const glass = (x: number, y: number, z: number, rings: readonly number[], lens = 20): Fitting => ({ piece: 'glass', at: [x, y, z], rings, lens })

export const FITTINGS: Partial<Record<Gun, Partial<Record<Part, Fitting>>>> = {
  uzi: { scope: prism(122, 0), suppressor: can(52, 205) },
  mp40: { scope: prism(108, 10), suppressor: hush(52, 434) },
  thompson: { suppressor: hush(50, 428) },
  mp5: { scope: prism(121, 40), suppressor: can(46, 345) },
  ppsh: { scope: prism(101, 190) },
  kar98: { scope: glass(0, 104, 235, [-32, 40]), suppressor: hush(46, 780) },
  winchester: { scope: glass(0, 92, 160, [-32, 38]), suppressor: hush(44, 452) },
  garand: { scope: glass(26, 96, 30, [-32, 36]) },
  stg44: { scope: glass(0, 118, 30, [-32, 36]), suppressor: hush(46, 466) },
  ak47: { scope: prism(112, 10, 24), suppressor: can(43, 536) },
  m4: { scope: { piece: 'magnifier', at: [0, 106, 2], lens: 20 }, suppressor: can(46, 470) },
  aug: { suppressor: can(44, 450) },
}
