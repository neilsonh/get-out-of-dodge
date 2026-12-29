import type { Gun } from './goods.ts'

export const KILOS: Record<Gun, number> = {
  m1911: 1.1, p38: 0.95, glock: 0.9, beretta: 1.2, python: 1.2, luger: 0.87, colt: 1.05, eagle: 2,
  uzi: 3.8, mac10: 2.8, sten: 3, mp40: 4.7, thompson: 5.3, mp5: 3.1, ppsh: 5.4, p90: 3,
  coach: 3.2, trench: 3.6, spas12: 4.6, aa12: 7,
  kar98: 3.9, winchester: 3.1, garand: 4.4, fal: 4.7, stg44: 5.1, ak47: 4.3, m4: 3.4, m16: 3.9, famas: 3.8, aug: 4.1,
  remington: 4.1, dragunov: 4.6, barrett: 13.5, bar1918: 8.8, rpk: 6.8, mg42: 11.6, m60: 10.5,
  m79: 2.9, bazooka: 8, rpg7: 8.9, heater: 2.6, bow: 1, crossbow: 4.5, chainsaw: 6, nailgun: 2.5,
}

const [LIGHT, LADEN] = [0.9, 10.5]

export const heft = (gun: Gun | null) => (gun ? Math.min(1, Math.max(0, (KILOS[gun] - LIGHT) / (LADEN - LIGHT))) : 0.15)
