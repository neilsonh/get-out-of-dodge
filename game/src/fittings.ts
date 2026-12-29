import type { Gun } from './goods'

export const PARTS = ['scope', 'suppressor', 'extended', 'taped', 'quick'] as const
export type Part = (typeof PARTS)[number]
export const SLOTS = ['top', 'muzzle', 'magazine'] as const
export type Slot = (typeof SLOTS)[number]
export const SLOT: Record<Part, Slot> = { scope: 'top', suppressor: 'muzzle', extended: 'magazine', taped: 'magazine', quick: 'magazine' }
const PAIRED = ['uzi', 'mp40', 'thompson', 'mp5', 'stg44', 'ak47', 'm4', 'm16', 'aug', 'mac10', 'fal', 'famas', 'dragunov', 'bar1918'] as const
const EASED = ['m1911', 'p38', 'glock', 'luger', 'beretta', 'eagle', 'sten', 'ppsh', 'p90', 'aa12', 'barrett', 'rpk'] as const
type Fed = (typeof PAIRED | typeof EASED)[number]
export const PIECES = ['glass', 'prism', 'magnifier', 'can', 'hush', ...PAIRED.flatMap((gun) => [`${gun}-long`, `${gun}-taped`] as const), ...EASED.flatMap((gun) => [`${gun}-long`, `${gun}-quick`] as const)] as const
export type Piece = (typeof PIECES)[number]

export interface Fitting {
  piece: Piece
  at: readonly [x: number, y: number, z: number]
  rings?: readonly number[]
  lens?: number
  long?: number
  wide?: number
  rounds?: number
  label?: string
}

const [CAN, HUSH] = [172, 196]
const can = (y: number, z: number): Fitting => ({ piece: 'can', at: [0, y, z], long: CAN, wide: 1.2 })
const hush = (y: number, z: number): Fitting => ({ piece: 'hush', at: [0, y, z], long: HUSH, wide: 1.18 })
const longer = (gun: Fed, rounds: number): Fitting => ({ piece: `${gun}-long`, at: [0, 0, 0], rounds })
const pair = (gun: (typeof PAIRED)[number]): Fitting => ({ piece: `${gun}-taped`, at: [0, 0, 0] })
const swift = (gun: (typeof EASED)[number], label: string): Fitting => ({ piece: `${gun}-quick`, at: [0, 0, 0], label })
const prism = (y: number, z: number, lens = 26): Fitting => ({ piece: 'prism', at: [0, y, z], rings: [0], lens })
const glass = (x: number, y: number, z: number, rings: readonly number[], lens = 20): Fitting => ({ piece: 'glass', at: [x, y, z], rings, lens })

export const FITTINGS: Partial<Record<Gun, Partial<Record<Part, Fitting>>>> = {
  m1911: { extended: longer('m1911', 15), quick: swift('m1911', 'Magwell') },
  p38: { extended: longer('p38', 16), quick: swift('p38', 'Magwell') },
  glock: { extended: longer('glock', 33), quick: swift('glock', 'Magwell') },
  luger: { extended: longer('luger', 32), quick: swift('luger', 'Magwell') },
  beretta: { extended: longer('beretta', 32), quick: swift('beretta', 'Magwell') },
  eagle: { extended: longer('eagle', 12), quick: swift('eagle', 'Magwell') },
  sten: { extended: longer('sten', 50), quick: swift('sten', 'Pull loop') },
  mac10: { extended: longer('mac10', 40), taped: pair('mac10') },
  uzi: { scope: prism(122, 0), suppressor: can(52, 205), extended: longer('uzi', 50), taped: pair('uzi') },
  mp40: { scope: prism(108, 10), suppressor: hush(52, 434), extended: longer('mp40', 40), taped: pair('mp40') },
  thompson: { suppressor: hush(50, 428), extended: longer('thompson', 50), taped: pair('thompson') },
  mp5: { scope: prism(121, 40), suppressor: can(46, 345), extended: longer('mp5', 50), taped: pair('mp5') },
  ppsh: { scope: prism(101, 190), extended: longer('ppsh', 100), quick: swift('ppsh', 'Pull loop') },
  p90: { extended: longer('p90', 80), quick: swift('p90', 'Pull loop') },
  aa12: { extended: longer('aa12', 32), quick: swift('aa12', 'Pull loop') },
  kar98: { scope: glass(0, 104, 235, [-32, 40]), suppressor: hush(46, 780) },
  winchester: { scope: glass(0, 92, 160, [-32, 38]), suppressor: hush(44, 452) },
  garand: { scope: glass(26, 96, 30, [-32, 36]) },
  stg44: { scope: glass(0, 118, 30, [-32, 36]), suppressor: hush(46, 466), extended: longer('stg44', 40), taped: pair('stg44') },
  ak47: { scope: prism(112, 10, 24), suppressor: can(43, 536), extended: longer('ak47', 40), taped: pair('ak47') },
  m4: { scope: { piece: 'magnifier', at: [0, 106, 2], lens: 20 }, suppressor: can(46, 470), extended: longer('m4', 60), taped: pair('m4') },
  m16: { extended: longer('m16', 40), taped: pair('m16') },
  aug: { suppressor: can(44, 450), extended: longer('aug', 42), taped: pair('aug') },
  fal: { extended: longer('fal', 30), taped: pair('fal') },
  famas: { extended: longer('famas', 40), taped: pair('famas') },
  dragunov: { extended: longer('dragunov', 20), taped: pair('dragunov') },
  barrett: { extended: longer('barrett', 20), quick: swift('barrett', 'Pull loop') },
  rpk: { extended: longer('rpk', 100), quick: swift('rpk', 'Pull loop') },
  bar1918: { extended: longer('bar1918', 40), taped: pair('bar1918') },
}
