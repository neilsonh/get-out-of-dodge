import { FITTINGS, type Part } from './fittings.ts'
import { BLEED, force, HARM, REST, type Harm } from './harm.ts'
import type { Icon } from './icons'
import { HEAVY_BLOWS, isHeavy, isOdd, ODD, ODD_NAMES, ODD_SHOTS, oddly, type Heavy } from './oddments.ts'
import { each, fit, held, lay, PART, SOFTER, wait, type Parts } from './parts.ts'
import { serving } from './pantry.ts'
import { isRare, rarity, type Prize } from './rare.ts'
import { CARE, isWard, lifePrice, wardOf } from './wards.ts'
import type { Feed } from './reload'
import { DISHES, KITCHENS, OUTFIT, OUTFIT_BREAK, STORE_TOP } from './run.ts'

export const GUNS = [
  'm1911', 'p38', 'glock', 'luger', 'colt', 'beretta', 'python', 'eagle',
  'sten', 'mac10', 'uzi', 'mp40', 'thompson', 'mp5', 'ppsh', 'p90',
  'coach', 'trench', 'spas12', 'aa12',
  'kar98', 'winchester', 'garand', 'fal', 'stg44', 'ak47', 'm4', 'm16', 'famas', 'aug',
  'remington', 'dragunov', 'barrett',
  'bar1918', 'rpk', 'mg42', 'm60',
  'm79', 'bazooka', 'rpg7', 'heater',
  ...ODD,
] as const
export type Gun = (typeof GUNS)[number]
export type Melee = 'knife' | 'bat' | 'crowbar' | Heavy
export type Weapon = Gun | Melee
export type Perk = 'tough' | 'quick' | 'rapid' | 'wind' | 'numb' | 'plain'
export type Trade = 'guns' | 'outdoors' | 'mart' | 'army' | 'surplus' | 'gas' | 'used' | 'sport' | 'tools' | 'furniture' | 'pawn' | 'medicine' | 'hospital' | 'clinic' | 'meals' | 'coffee' | 'bar' | 'food' | 'clothes' | 'garage' | 'stand' | 'music'

export type Voice = 'pistol' | 'heavy' | 'magnum' | 'shotgun' | 'rifle' | 'sharp' | 'cannon' | 'thump' | 'rocket' | 'heat'

export interface Shot {
  label: string
  price: number
  rack: 'Pistols' | 'Submachine guns' | 'Shotguns' | 'Rifles' | 'Snipers' | 'Machine guns' | 'Launchers' | 'Bows' | 'Tools'
  voice: Voice
  damage: number
  reach: number
  wait: number
  pellets: number
  spread: number
  clip: number
  spare: number
  reload: number
  feed: Feed
  racks: 'L' | 'R' | null
  auto: boolean
  kick: number
  burst?: number
  gap?: number
  pierce?: number
  scope?: number
  glass?: 'chevron'
  strip?: boolean
  launch?: { speed: number; drop: number; reach: number }
  unit?: string
}

export const SHOTS: Record<Gun, Shot> = {
  m1911: { label: 'Colt M1911', price: 250, rack: 'Pistols', voice: 'heavy', damage: 110, reach: 70, wait: 0.16, pellets: 1, spread: 0.014, clip: 7, spare: 84, reload: 1.5, feed: 'mag', racks: null, auto: false, kick: 0.028 },
  p38: { label: 'Walther P38', price: 520, rack: 'Pistols', voice: 'pistol', damage: 115, reach: 70, wait: 0.14, pellets: 1, spread: 0.012, clip: 8, spare: 96, reload: 1.5, feed: 'mag', racks: null, auto: false, kick: 0.02 },
  glock: { label: 'Glock 17', price: 550, rack: 'Pistols', voice: 'pistol', damage: 70, reach: 70, wait: 0.13, pellets: 1, spread: 0.013, clip: 17, spare: 170, reload: 1.45, feed: 'mag', racks: null, auto: false, kick: 0.016 },
  luger: { label: 'Luger P08', price: 650, rack: 'Pistols', voice: 'pistol', damage: 125, reach: 75, wait: 0.13, pellets: 1, spread: 0.009, clip: 8, spare: 96, reload: 1.6, feed: 'mag', racks: 'L', auto: false, kick: 0.019 },
  colt: { label: 'Colt Single Action Army', price: 750, rack: 'Pistols', voice: 'magnum', damage: 240, reach: 85, wait: 0.46, pellets: 1, spread: 0.012, clip: 6, spare: 60, reload: 0.5, feed: 'gate', racks: null, auto: false, kick: 0.046 },
  beretta: { label: 'Beretta 93R', price: 800, rack: 'Pistols', voice: 'pistol', damage: 75, reach: 70, wait: 0.34, pellets: 1, spread: 0.016, clip: 20, spare: 160, reload: 1.55, feed: 'mag', racks: null, auto: false, kick: 0.011, burst: 3 },
  python: { label: 'Colt Python .357', price: 1000, rack: 'Pistols', voice: 'magnum', damage: 300, reach: 90, wait: 0.42, pellets: 1, spread: 0.01, clip: 6, spare: 60, reload: 2.8, feed: 'cylinder', racks: null, auto: false, kick: 0.05 },
  eagle: { label: 'Desert Eagle .50', price: 1500, rack: 'Pistols', voice: 'magnum', damage: 260, reach: 90, wait: 0.32, pellets: 1, spread: 0.016, clip: 7, spare: 63, reload: 1.7, feed: 'mag', racks: null, auto: false, kick: 0.06, pierce: 2 },
  sten: { label: 'Sten Mk II', price: 1300, rack: 'Submachine guns', voice: 'pistol', damage: 72, reach: 60, wait: 0.11, pellets: 1, spread: 0.028, clip: 32, spare: 256, reload: 2.1, feed: 'mag', racks: 'R', auto: true, kick: 0.0075 },
  mac10: { label: 'MAC-10', price: 1450, rack: 'Submachine guns', voice: 'heavy', damage: 46, reach: 40, wait: 0.054, pellets: 1, spread: 0.045, clip: 30, spare: 270, reload: 1.8, feed: 'mag', racks: 'L', auto: true, kick: 0.0088 },
  uzi: { label: 'Uzi', price: 1700, rack: 'Submachine guns', voice: 'pistol', damage: 62, reach: 55, wait: 0.1, pellets: 1, spread: 0.03, clip: 32, spare: 256, reload: 1.9, feed: 'mag', racks: 'L', auto: true, kick: 0.0065 },
  mp40: { label: 'MP 40', price: 2100, rack: 'Submachine guns', voice: 'pistol', damage: 85, reach: 65, wait: 0.12, pellets: 1, spread: 0.022, clip: 32, spare: 256, reload: 2.0, feed: 'mag', racks: 'L', auto: true, kick: 0.007 },
  thompson: { label: 'Thompson M1A1', price: 2500, rack: 'Submachine guns', voice: 'heavy', damage: 95, reach: 65, wait: 0.086, pellets: 1, spread: 0.027, clip: 30, spare: 240, reload: 2.0, feed: 'mag', racks: 'R', auto: true, kick: 0.0095 },
  mp5: { label: 'MP5', price: 2800, rack: 'Submachine guns', voice: 'pistol', damage: 92, reach: 75, wait: 0.075, pellets: 1, spread: 0.018, clip: 30, spare: 240, reload: 2.1, feed: 'mag', racks: 'L', auto: true, kick: 0.0055 },
  ppsh: { label: 'PPSh-41', price: 3400, rack: 'Submachine guns', voice: 'pistol', damage: 66, reach: 60, wait: 0.062, pellets: 1, spread: 0.034, clip: 71, spare: 355, reload: 2.7, feed: 'mag', racks: 'R', auto: true, kick: 0.007 },
  p90: { label: 'FN P90', price: 4100, rack: 'Submachine guns', voice: 'sharp', damage: 78, reach: 80, wait: 0.066, pellets: 1, spread: 0.022, clip: 50, spare: 300, reload: 2.5, feed: 'mag', racks: 'L', auto: true, kick: 0.0048 },
  coach: { label: 'Double barrel', price: 900, rack: 'Shotguns', voice: 'shotgun', damage: 62, reach: 22, wait: 0.28, pellets: 10, spread: 0.095, clip: 2, spare: 40, reload: 2.0, feed: 'break', racks: null, auto: false, kick: 0.078 },
  trench: { label: 'M1897 Trench Gun', price: 1800, rack: 'Shotguns', voice: 'shotgun', damage: 64, reach: 28, wait: 0.78, pellets: 9, spread: 0.065, clip: 6, spare: 54, reload: 0.44, feed: 'shell', racks: 'L', auto: false, kick: 0.055 },
  spas12: { label: 'SPAS-12', price: 3200, rack: 'Shotguns', voice: 'shotgun', damage: 92, reach: 34, wait: 0.95, pellets: 8, spread: 0.044, clip: 8, spare: 56, reload: 0.5, feed: 'shell', racks: 'L', auto: false, kick: 0.068 },
  aa12: { label: 'AA-12', price: 5200, rack: 'Shotguns', voice: 'shotgun', damage: 56, reach: 26, wait: 0.2, pellets: 8, spread: 0.058, clip: 20, spare: 100, reload: 2.5, feed: 'mag', racks: 'L', auto: true, kick: 0.028 },
  kar98: { label: 'Kar98k', price: 600, rack: 'Rifles', voice: 'rifle', damage: 420, reach: 180, wait: 1.2, pellets: 1, spread: 0.018, clip: 5, spare: 60, reload: 0.6, feed: 'top', racks: 'R', auto: false, kick: 0.048, strip: true },
  winchester: { label: 'Winchester 1894', price: 1250, rack: 'Rifles', voice: 'rifle', damage: 400, reach: 130, wait: 0.62, pellets: 1, spread: 0.018, clip: 7, spare: 70, reload: 0.42, feed: 'shell', racks: 'R', auto: false, kick: 0.04 },
  garand: { label: 'M1 Garand', price: 2300, rack: 'Rifles', voice: 'rifle', damage: 230, reach: 150, wait: 0.17, pellets: 1, spread: 0.016, clip: 8, spare: 96, reload: 1.75, feed: 'clip', racks: null, auto: false, kick: 0.032 },
  fal: { label: 'FN FAL', price: 4500, rack: 'Rifles', voice: 'rifle', damage: 330, reach: 180, wait: 0.27, pellets: 1, spread: 0.01, clip: 20, spare: 160, reload: 2.35, feed: 'mag', racks: 'L', auto: false, kick: 0.04, pierce: 2 },
  stg44: { label: 'StG 44', price: 3700, rack: 'Rifles', voice: 'rifle', damage: 132, reach: 110, wait: 0.11, pellets: 1, spread: 0.022, clip: 30, spare: 240, reload: 2.3, feed: 'mag', racks: 'L', auto: true, kick: 0.01 },
  ak47: { label: 'AK-47', price: 4300, rack: 'Rifles', voice: 'rifle', damage: 145, reach: 110, wait: 0.1, pellets: 1, spread: 0.026, clip: 30, spare: 240, reload: 2.2, feed: 'mag', racks: 'R', auto: true, kick: 0.0125 },
  m4: { label: 'M4A1', price: 4700, rack: 'Rifles', voice: 'sharp', damage: 112, reach: 115, wait: 0.075, pellets: 1, spread: 0.02, clip: 30, spare: 240, reload: 2.2, feed: 'mag', racks: null, auto: true, kick: 0.0072 },
  m16: { label: 'M16A2', price: 5000, rack: 'Rifles', voice: 'sharp', damage: 190, reach: 160, wait: 0.3, pellets: 1, spread: 0.008, clip: 30, spare: 240, reload: 2.25, feed: 'mag', racks: null, auto: false, kick: 0.0105, burst: 3, gap: 0.066 },
  famas: { label: 'FAMAS F1', price: 5400, rack: 'Rifles', voice: 'sharp', damage: 165, reach: 110, wait: 0.2, pellets: 1, spread: 0.015, clip: 25, spare: 225, reload: 2.3, feed: 'mag', racks: 'L', auto: false, kick: 0.0082, burst: 3, gap: 0.045 },
  aug: { label: 'Steyr AUG', price: 6000, rack: 'Rifles', voice: 'sharp', damage: 158, reach: 125, wait: 0.086, pellets: 1, spread: 0.016, clip: 30, spare: 270, reload: 2.4, feed: 'mag', racks: 'L', auto: true, kick: 0.0075 },
  remington: { label: 'Remington 700', price: 3000, rack: 'Snipers', voice: 'rifle', damage: 800, reach: 240, wait: 1.25, pellets: 1, spread: 0.024, clip: 5, spare: 50, reload: 0.6, feed: 'top', racks: 'R', auto: false, kick: 0.056, pierce: 2, scope: 14 },
  dragunov: { label: 'Dragunov SVD', price: 5800, rack: 'Snipers', voice: 'rifle', damage: 480, reach: 260, wait: 0.36, pellets: 1, spread: 0.022, clip: 10, spare: 70, reload: 2.4, feed: 'mag', racks: 'R', auto: false, kick: 0.044, pierce: 2, scope: 17, glass: 'chevron' },
  barrett: { label: 'Barrett M82', price: 9000, rack: 'Snipers', voice: 'cannon', damage: 1500, reach: 280, wait: 0.6, pellets: 1, spread: 0.03, clip: 10, spare: 50, reload: 3.0, feed: 'mag', racks: 'R', auto: false, kick: 0.088, pierce: 5, scope: 9 },
  bar1918: { label: 'BAR M1918', price: 5500, rack: 'Machine guns', voice: 'rifle', damage: 225, reach: 130, wait: 0.12, pellets: 1, spread: 0.024, clip: 20, spare: 200, reload: 2.3, feed: 'mag', racks: 'L', auto: true, kick: 0.015 },
  rpk: { label: 'RPK', price: 6700, rack: 'Machine guns', voice: 'rifle', damage: 165, reach: 135, wait: 0.1, pellets: 1, spread: 0.02, clip: 75, spare: 375, reload: 3, feed: 'mag', racks: 'R', auto: true, kick: 0.009 },
  mg42: { label: 'MG 42', price: 7500, rack: 'Machine guns', voice: 'rifle', damage: 150, reach: 120, wait: 0.05, pellets: 1, spread: 0.03, clip: 50, spare: 400, reload: 4.4, feed: 'belt', racks: 'R', auto: true, kick: 0.0095 },
  m60: { label: 'M60', price: 8200, rack: 'Machine guns', voice: 'rifle', damage: 210, reach: 130, wait: 0.109, pellets: 1, spread: 0.03, clip: 100, spare: 400, reload: 5.4, feed: 'belt', racks: 'R', auto: true, kick: 0.012 },
  m79: { label: 'M79 Thumper', price: 6500, rack: 'Launchers', voice: 'thump', damage: 900, reach: 0, wait: 0.3, pellets: 1, spread: 0.012, clip: 1, spare: 18, reload: 2.0, feed: 'break', racks: null, auto: false, kick: 0.06, launch: { speed: 46, drop: 9.8, reach: 6.5 } },
  bazooka: { label: 'M1A1 Bazooka', price: 8600, rack: 'Launchers', voice: 'rocket', damage: 1700, reach: 0, wait: 0.5, pellets: 1, spread: 0.012, clip: 1, spare: 8, reload: 3.3, feed: 'rear', racks: null, auto: false, kick: 0.05, launch: { speed: 62, drop: 3, reach: 9 } },
  rpg7: { label: 'RPG-7', price: 9800, rack: 'Launchers', voice: 'rocket', damage: 2200, reach: 0, wait: 0.5, pellets: 1, spread: 0.012, clip: 1, spare: 8, reload: 3.1, feed: 'front', racks: null, auto: false, kick: 0.055, launch: { speed: 80, drop: 1.6, reach: 10 } },
  heater: { label: 'Space Heater', price: 3000, rack: 'Launchers', voice: 'heat', damage: 1600, reach: 0, wait: 0.36, pellets: 1, spread: 0.008, clip: 20, spare: 40, reload: 3.4, feed: 'mag', racks: null, auto: false, kick: 0.034, launch: { speed: 74, drop: 0, reach: 5 } },
  ...ODD_SHOTS,
}

export const BLOWS: Record<Melee, { label: string; damage: number; reach: number }> = {
  knife: { label: 'Knife', damage: 160, reach: 2.1 },
  bat: { label: 'Bat', damage: 360, reach: 2.5 },
  crowbar: { label: 'Crowbar', damage: 700, reach: 2.4 },
  ...HEAVY_BLOWS,
}

export type Thrown = 'frag' | 'flash' | 'claymore' | 'strike' | 'nuke'
export const THROWN: Record<Thrown, string> = { frag: 'Grenade', flash: 'Flashbang', claymore: 'Claymore', strike: 'Air strike', nuke: 'Nuke' }
export const CARRY: Record<Thrown, number> = { frag: 4, flash: 4, claymore: 3, strike: 2, nuke: 1 }
export const PUNCHED: Record<Gun, string> = {
  m1911: 'Judge Colt', p38: 'Cold Warrior', glock: 'Glockenspiel', luger: 'Toggle Boggle', colt: 'Snake Oil', beretta: 'Bella Donna', python: 'Pit Viper', eagle: 'Bald Eagle',
  sten: 'Plumber\'s Friend', mac10: 'Big Mac', uzi: 'Fuzzy Uzi', mp40: 'Paperhanger', thompson: 'Chicago Overcoat', mp5: 'Hush Money', ppsh: 'Baba Yaga', p90: 'Fish Tank',
  coach: 'Last Stagecoach', trench: 'Trench Mouth', spas12: 'Spa Day', aa12: 'Barn Burner',
  kar98: 'Karma', winchester: 'High Noon', garand: 'Grand Garand', fal: 'Pride and Fal', stg44: 'Thunderstorm', ak47: 'Red Dawn', m4: 'Independence', m16: 'Third Time Lucky', famas: 'Hall of Famas', aug: 'Dog Days',
  remington: 'Long Goodbye', dragunov: 'Puff', barrett: 'Next County',
  bar1918: 'Last Call', rpk: 'Drum Solo', mg42: 'Buzz Kill', m60: 'Hog Wild',
  m79: 'Big Thump', bazooka: 'Brass Section', rpg7: 'Moving Day', heater: 'Global Warming',
  ...ODD_NAMES,
}
export const DISGUISE = 10

export const PERKS: Record<Perk, string> = { tough: 'Double health', quick: 'Fast reload', rapid: 'Rapid fire', wind: 'Long sprint', numb: 'A third less damage', plain: 'Harder to spot' }

export const REWARD = { hit: 10, run: 20, kill: 60, head: 100, melee: 130 }
export const BOX = 950

export interface Good {
  label: string
  price: number
  detail: string
  icon?: Icon
  gun?: Gun
  melee?: Melee
  perk?: Perk
  thrown?: Thrown
  revive?: boolean
  stock?: number
  heal?: number
  least?: number
  stops?: boolean
  boards?: number
  tune?: boolean
  disguise?: boolean
  can?: boolean
  room?: number
  sold?: Gun
  gone?: boolean
  part?: Part
  on?: Gun
}

const power = ({ damage, pellets, burst, launch, pierce, auto, scope }: Shot) => [
  launch ? `Blast, ${launch.reach} m` : `${burst || pellets > 1 ? `${burst ?? pellets} × ` : ''}${damage.toLocaleString('en-US')} damage`,
  auto ? 'automatic' : '',
  scope ? 'scope' : '',
  pierce ? `through ${pierce} cops` : '',
].filter(Boolean).join(', ')

export const RACK: Good[] = GUNS.filter((gun) => !isRare(gun)).map((gun) => ({ label: SHOTS[gun].label, price: SHOTS[gun].price, detail: `${power(SHOTS[gun])}, ${SHOTS[gun].unit ? `${SHOTS[gun].spare} ${SHOTS[gun].unit}` : `${SHOTS[gun].clip} round${SHOTS[gun].clip > 1 ? 's' : ''}`}`, gun }))
const FRAG: Good = { label: 'Grenade', price: 250, detail: 'Blast, 7 m', thrown: 'frag' }
const FLASH: Good = { label: 'Flashbang', price: 200, detail: 'Blinds cops 6 s', thrown: 'flash' }
const CLAYMORE: Good = { label: 'Claymore', price: 600, detail: 'Blast, 8 m ahead', thrown: 'claymore' }
const STRIKE: Good = { label: 'Air strike', price: 4500, detail: 'Bombs a street', thrown: 'strike' }
const NUKE: Good = { label: 'Nuke', price: 15000, detail: 'Every cop in town', thrown: 'nuke' }
export const TUNE: Good = { label: 'Pack-a-Punch', price: 5000, detail: 'Double damage, more ammo', tune: true }

const BAT: Good = { label: 'Bat', price: 750, detail: '360 damage', melee: 'bat' }
const SHOES: Good = { label: 'Running shoes', price: 2000, detail: PERKS.wind, perk: 'wind' }
const LUMBER: Good = { label: 'Lumber', price: 150, detail: 'One barricade', boards: 1 }
const PLAIN: Good = { label: 'Plain clothes', price: 1500, detail: PERKS.plain, perk: 'plain' }
const ARMOR: Good = { label: 'Body armor', price: 2000, detail: PERKS.numb, perk: 'numb' }

export const [ROOM, ROOMY] = [8, 14]
const JERRY: Good = { label: 'Gas can', price: 150, detail: 'Carries 25 miles', icon: 'can', can: true }
const BIG: Good = { label: 'Big pack', price: 1500, detail: `${ROOMY} spaces`, icon: 'pack', room: ROOMY }

const SOLD: Record<Trade, Good[]> = {
  guns: [{ label: 'Light trigger', price: 2000, detail: PERKS.rapid, perk: 'rapid' }, { label: 'Speed loader', price: 3000, detail: PERKS.quick, perk: 'quick' }],
  outdoors: [SHOES, BIG],
  mart: [LUMBER, PLAIN, BIG],
  army: [FRAG, FLASH, CLAYMORE, STRIKE, NUKE, ARMOR],
  surplus: [FRAG, FLASH, CLAYMORE, STRIKE, ARMOR],
  gas: [JERRY],
  used: [BAT, { ...LUMBER, label: 'Old door' }],
  sport: [SHOES, BIG],
  tools: [LUMBER, { label: 'Crowbar', price: 2000, detail: '700 damage', melee: 'crowbar' }],
  furniture: [{ label: 'Table and shelves', price: 250, detail: 'Two barricades', boards: 2 }],
  pawn: [],
  medicine: [],
  hospital: [{ label: 'Second life', price: lifePrice(), detail: 'One revive', revive: true, stock: 1 }],
  clinic: [],
  meals: [],
  coffee: [],
  bar: [],
  food: [],
  clothes: [PLAIN, { label: 'New outfit', price: OUTFIT, detail: `Disguise, ${DISGUISE} s, until you attack, +${OUTFIT_BREAK} s break`, disguise: true }],
  garage: [{ ...LUMBER, label: 'Old door' }, BAT, JERRY],
  stand: [],
  music: [],
}

interface Bite {
  icon: Icon
  price: number
  heal: number
  least?: number
  stops?: boolean
}

const EATEN = {
  'Fountain soda': { icon: 'soda', price: 15, heal: 10 },
  Apple: { icon: 'apple', price: 15, heal: 10 },
  'Tea egg': { icon: 'egg', price: 15, heal: 10 },
  'Ginger ale': { icon: 'soda', price: 15, heal: 10 },
  'Drip coffee': { icon: 'coffee', price: 15, heal: 10 },
  'Pickled egg': { icon: 'egg', price: 15, heal: 10 },
  'Pickle spear': { icon: 'jar', price: 15, heal: 10 },
  Slushie: { icon: 'soda', price: 20, heal: 15 },
  'Yogurt cup': { icon: 'jar', price: 20, heal: 15 },
  Peach: { icon: 'apple', price: 20, heal: 15 },
  'Cheese cubes': { icon: 'cheese', price: 20, heal: 15 },
  'Rice crispy square': { icon: 'candy', price: 20, heal: 15 },
  Latte: { icon: 'coffee', price: 20, heal: 15 },
  Edamame: { icon: 'rice', price: 20, heal: 15 },
  'Side salad': { icon: 'salad', price: 20, heal: 15 },
  'Gas station sushi': { icon: 'sushi', price: 25, heal: 70, least: 5 },
  'Roasted corn': { icon: 'corn', price: 25, heal: 20 },
  'Sesame balls': { icon: 'dumpling', price: 25, heal: 20 },
  'Cheap wine': { icon: 'wine', price: 25, heal: 20 },
  Lemonade: { icon: 'soda', price: 25, heal: 20 },
  Scone: { icon: 'bread', price: 25, heal: 20 },
  'Pint of beer': { icon: 'beer', price: 25, heal: 20 },
  'Garlic bread': { icon: 'bread', price: 25, heal: 20 },
  'Garlic knots': { icon: 'dumpling', price: 25, heal: 20 },
  'Egg roll': { icon: 'dumpling', price: 25, heal: 20 },
  'Miso soup': { icon: 'soup', price: 25, heal: 20 },
  'Garlic naan': { icon: 'bread', price: 25, heal: 20 },
  Cornbread: { icon: 'bread', price: 25, heal: 20 },
  'Hush puppies': { icon: 'dumpling', price: 25, heal: 20 },
  'Hash browns': { icon: 'fries', price: 25, heal: 20 },
  'Potato salad': { icon: 'salad', price: 25, heal: 20 },
  'Glazed donut': { icon: 'rings', price: 25, heal: 20 },
  'Single scoop': { icon: 'icecream', price: 25, heal: 20 },
  'Basket of strawberries': { icon: 'cherries', price: 30, heal: 25 },
  'Pork bun': { icon: 'dumpling', price: 30, heal: 25 },
  'Soup in a can': { icon: 'soup', price: 30, heal: 25 },
  'Pink lemonade': { icon: 'soda', price: 30, heal: 25 },
  Croissant: { icon: 'croissant', price: 30, heal: 25 },
  Fries: { icon: 'fries', price: 30, heal: 25 },
  'Wedge salad': { icon: 'salad', price: 30, heal: 25 },
  Churros: { icon: 'bread', price: 30, heal: 25 },
  'Caprese salad': { icon: 'salad', price: 30, heal: 25 },
  Breadsticks: { icon: 'bread', price: 30, heal: 25 },
  'Spring rolls': { icon: 'dumpling', price: 30, heal: 25 },
  'Mango lassi': { icon: 'soda', price: 30, heal: 25 },
  Baklava: { icon: 'cake', price: 30, heal: 25 },
  'Collard greens': { icon: 'salad', price: 30, heal: 25 },
  Oatmeal: { icon: 'soup', price: 30, heal: 25 },
  'Cup of soup': { icon: 'soup', price: 30, heal: 25 },
  'Fruit smoothie': { icon: 'soda', price: 30, heal: 25 },
  'Homemade brownie': { icon: 'candy', price: 35, heal: 30 },
  'Blueberry muffin': { icon: 'muffin', price: 35, heal: 30 },
  Pretzel: { icon: 'pretzel', price: 35, heal: 30 },
  'Onion rings': { icon: 'rings', price: 35, heal: 30 },
  'Baked potato': { icon: 'bread', price: 35, heal: 30 },
  Minestrone: { icon: 'soup', price: 35, heal: 30 },
  'Wonton soup': { icon: 'soup', price: 35, heal: 30 },
  'Greek salad': { icon: 'salad', price: 35, heal: 30 },
  'Sweet crepe': { icon: 'burrito', price: 35, heal: 30 },
  'Bear claw': { icon: 'rings', price: 35, heal: 30 },
  'Waffle cone': { icon: 'icecream', price: 35, heal: 30 },
  'Roller hot dog': { icon: 'hotdog', price: 40, heal: 35 },
  Tamale: { icon: 'burrito', price: 40, heal: 35 },
  Milkshake: { icon: 'soda', price: 40, heal: 35 },
  'Chips and guacamole': { icon: 'nachos', price: 40, heal: 35 },
  Tiramisu: { icon: 'cake', price: 40, heal: 35 },
  'Cheese slice': { icon: 'pizza', price: 40, heal: 35 },
  'Mango sticky rice': { icon: 'rice', price: 40, heal: 35 },
  Samosas: { icon: 'nachos', price: 40, heal: 35 },
  'Hummus and pita': { icon: 'soup', price: 40, heal: 35 },
  'Mac and cheese': { icon: 'noodles', price: 40, heal: 35 },
  'Clam chowder': { icon: 'soup', price: 40, heal: 35 },
  'Onion soup': { icon: 'soup', price: 40, heal: 35 },
  'Cinnamon roll': { icon: 'muffin', price: 40, heal: 35 },
  'Lentil soup': { icon: 'soup', price: 40, heal: 35 },
  'Nachos with pump cheese': { icon: 'nachos', price: 45, heal: 40 },
  'Tub of potato salad': { icon: 'salad', price: 45, heal: 40 },
  'Shrimp cocktail': { icon: 'shrimp', price: 45, heal: 40 },
  'Slice of pie': { icon: 'cake', price: 45, heal: 40 },
  'Chili dog': { icon: 'hotdog', price: 45, heal: 40 },
  'Pepperoni slice': { icon: 'pizza', price: 45, heal: 40 },
  Gyoza: { icon: 'dumpling', price: 45, heal: 40 },
  'Slice of cake': { icon: 'cake', price: 45, heal: 40 },
  'Microwave burrito': { icon: 'burrito', price: 50, heal: 45 },
  'Watermelon half': { icon: 'melon', price: 50, heal: 45 },
  'Pint of whiskey': { icon: 'bottle', price: 50, heal: 45 },
  'Avocado toast': { icon: 'avocado', price: 50, heal: 45 },
  Potstickers: { icon: 'dumpling', price: 50, heal: 45 },
  'California roll': { icon: 'sushi', price: 50, heal: 45 },
  'Lentil dal': { icon: 'soup', price: 50, heal: 45 },
  Falafel: { icon: 'dumpling', price: 50, heal: 45 },
  'Short stack': { icon: 'pancakes', price: 50, heal: 45 },
  'Hot fudge sundae': { icon: 'sundae', price: 50, heal: 45 },
  'Big salad': { icon: 'salad', price: 50, heal: 45 },
  'Deli sandwich': { icon: 'sandwich', price: 60, heal: 50 },
  'Smoked sausage': { icon: 'hotdog', price: 60, heal: 50 },
  'Six-pack': { icon: 'beer', price: 60, heal: 50 },
  Quiche: { icon: 'cake', price: 60, heal: 50 },
  'Bar nachos': { icon: 'nachos', price: 60, heal: 50 },
  'Steak bites': { icon: 'steak', price: 60, heal: 50 },
  'Street tacos': { icon: 'taco', price: 60, heal: 50 },
  'Banh mi': { icon: 'sandwich', price: 60, heal: 50 },
  'Fish tacos': { icon: 'taco', price: 60, heal: 50 },
  'Ham crepe': { icon: 'burrito', price: 60, heal: 50 },
  'Waffle with berries': { icon: 'pancakes', price: 60, heal: 50 },
  'Turkey club': { icon: 'sandwich', price: 60, heal: 50 },
  'Bento box': { icon: 'sushi', price: 70, heal: 60 },
  'Breakfast sandwich': { icon: 'sandwich', price: 70, heal: 60 },
  'Hot wings': { icon: 'chicken', price: 70, heal: 60 },
  "Chef's surprise": { icon: 'dish', price: 95, heal: 150, least: 15 },
  Cheeseburger: { icon: 'burger', price: 70, heal: 60 },
  Quesadilla: { icon: 'taco', price: 70, heal: 60 },
  'Fried rice': { icon: 'rice', price: 70, heal: 60 },
  Gyro: { icon: 'burrito', price: 70, heal: 60 },
  'Croque monsieur': { icon: 'sandwich', price: 70, heal: 60 },
  'Bacon and eggs': { icon: 'egg', price: 70, heal: 60 },
  'Bagel with lox': { icon: 'rings', price: 70, heal: 60 },
  'Banana split': { icon: 'sundae', price: 70, heal: 60 },
  'Veggie burger': { icon: 'burger', price: 70, heal: 60 },
  'Smoked salmon': { icon: 'fish', price: 80, heal: 70 },
  Sliders: { icon: 'burger', price: 80, heal: 70 },
  'Personal pizza': { icon: 'pizza', price: 80, heal: 70 },
  'Poke bowl': { icon: 'rice', price: 80, heal: 70 },
  'Pad thai': { icon: 'noodles', price: 80, heal: 70 },
  'Pulled pork sandwich': { icon: 'sandwich', price: 80, heal: 70 },
  'Biscuits and gravy': { icon: 'steak', price: 80, heal: 70 },
  'Meatball sub': { icon: 'sandwich', price: 80, heal: 70 },
  'Grain bowl': { icon: 'rice', price: 80, heal: 70 },
  'Bar burger': { icon: 'burger', price: 95, heal: 80 },
  'Bacon burger': { icon: 'burger', price: 95, heal: 80 },
  'Enchilada plate': { icon: 'taco', price: 95, heal: 80 },
  'Spaghetti and meatballs': { icon: 'noodles', price: 95, heal: 80 },
  Calzone: { icon: 'taco', price: 95, heal: 80 },
  'Orange chicken': { icon: 'rice', price: 95, heal: 80 },
  'Chicken teriyaki': { icon: 'chicken', price: 95, heal: 80 },
  'Green curry': { icon: 'rice', price: 95, heal: 80 },
  Bibimbap: { icon: 'rice', price: 95, heal: 80 },
  Biryani: { icon: 'rice', price: 95, heal: 80 },
  'Chicken shawarma': { icon: 'burrito', price: 95, heal: 80 },
  'Fish and chips': { icon: 'fish', price: 95, heal: 80 },
  'Mussels and fries': { icon: 'fries', price: 95, heal: 80 },
  'Country omelet': { icon: 'egg', price: 95, heal: 80 },
  'Hot pastrami': { icon: 'sandwich', price: 95, heal: 80 },
  'Rotisserie chicken': { icon: 'chicken', price: 110, heal: 90 },
  'Half roast duck': { icon: 'chicken', price: 110, heal: 90 },
  Sirloin: { icon: 'steak', price: 110, heal: 90 },
  'Carne asada burrito': { icon: 'burrito', price: 110, heal: 90 },
  Lasagna: { icon: 'noodles', price: 110, heal: 90 },
  'Kung pao beef': { icon: 'rice', price: 110, heal: 90 },
  'Pork ramen': { icon: 'noodles', price: 110, heal: 90 },
  'Bowl of pho': { icon: 'noodles', price: 110, heal: 90 },
  'Tikka masala': { icon: 'rice', price: 110, heal: 90 },
  'Grilled salmon': { icon: 'fish', price: 110, heal: 90 },
  'Foot-long Italian': { icon: 'sandwich', price: 110, heal: 90 },
  'Stuffed squash': { icon: 'salad', price: 110, heal: 90 },
  'Chicken parmesan': { icon: 'chicken', price: 120, heal: 100 },
  'Lamb vindaloo': { icon: 'rice', price: 120, heal: 100 },
  'Lamb kebab plate': { icon: 'skewer', price: 120, heal: 100 },
  'Brisket plate': { icon: 'steak', price: 120, heal: 100 },
  'Duck confit': { icon: 'chicken', price: 120, heal: 100 },
  'Sheet cake': { icon: 'cake', price: 145, heal: 120 },
  'Slab of ribs': { icon: 'ribs', price: 145, heal: 120 },
  'Triple burger': { icon: 'burger', price: 145, heal: 120 },
  Ribeye: { icon: 'steak', price: 145, heal: 120 },
  'Sizzling fajitas': { icon: 'skewer', price: 145, heal: 120 },
  'Crab boil': { icon: 'crab', price: 145, heal: 120 },
  'Steak frites': { icon: 'steak', price: 145, heal: 120 },
  'Lumberjack breakfast': { icon: 'egg', price: 145, heal: 120 },
  'Dozen donuts': { icon: 'rings', price: 145, heal: 120 },
  'Prime rib': { icon: 'steak', price: 180, heal: 150 },
  'Family-style pasta': { icon: 'noodles', price: 180, heal: 150 },
  'Deep dish pie': { icon: 'pizza', price: 180, heal: 150 },
  'Peking duck': { icon: 'chicken', price: 180, heal: 150 },
  'Sushi boat': { icon: 'sushi', price: 180, heal: 150 },
  'Table grill feast': { icon: 'skewer', price: 180, heal: 150 },
  'Tandoori platter': { icon: 'skewer', price: 180, heal: 150 },
  'Mixed grill platter': { icon: 'skewer', price: 180, heal: 150 },
  'Bucket of fried chicken': { icon: 'chicken', price: 180, heal: 150 },
  'Lobster dinner': { icon: 'crab', price: 180, heal: 150 },
  'T-bone for two': { icon: 'steak', price: 240, heal: 200 },
  'Large supreme': { icon: 'pizza', price: 240, heal: 200 },
  'Thai iced tea': { icon: 'soda', price: 25, heal: 20 },
  'Coconut soup': { icon: 'soup', price: 40, heal: 35 },
  'Satay skewers': { icon: 'skewer', price: 50, heal: 45 },
  'Drunken noodles': { icon: 'noodles', price: 80, heal: 70 },
  'Pineapple fried rice': { icon: 'rice', price: 95, heal: 80 },
  'Whole fried fish': { icon: 'fish', price: 145, heal: 120 },
  'Iced coffee with condensed milk': { icon: 'soda', price: 25, heal: 20 },
  'Summer rolls': { icon: 'dumpling', price: 35, heal: 30 },
  'Sizzling crepe': { icon: 'taco', price: 60, heal: 50 },
  'Broken rice plate': { icon: 'rice', price: 95, heal: 80 },
  'Shaking beef': { icon: 'steak', price: 120, heal: 100 },
  Kimchi: { icon: 'salad', price: 20, heal: 15 },
  'Rice cakes in hot sauce': { icon: 'soup', price: 40, heal: 35 },
  'Corn dog with sugar': { icon: 'hotdog', price: 45, heal: 40 },
  'Seafood pancake': { icon: 'pizza', price: 60, heal: 50 },
  'Fried chicken with beer': { icon: 'chicken', price: 110, heal: 90 },
  'Soup dumplings': { icon: 'dumpling', price: 50, heal: 45 },
  'Scallion pancake': { icon: 'pizza', price: 30, heal: 25 },
  'Crab rangoon': { icon: 'dumpling', price: 40, heal: 35 },
  'Dan dan noodles': { icon: 'noodles', price: 80, heal: 70 },
  'Mystery fortune cookie': { icon: 'cookie', price: 15, heal: 10 },
  Takoyaki: { icon: 'dumpling', price: 45, heal: 40 },
  'Pork katsu': { icon: 'chicken', price: 95, heal: 80 },
  'Birria tacos': { icon: 'taco', price: 80, heal: 70 },
  'Street corn in a cup': { icon: 'corn', price: 25, heal: 20 },
  'Walking taco': { icon: 'packet', price: 45, heal: 40 },
  'Spam musubi': { icon: 'sushi', price: 35, heal: 30 },
  'Shave ice': { icon: 'icecream', price: 25, heal: 20 },
  'Loco moco': { icon: 'egg', price: 95, heal: 80 },
  'Plate lunch': { icon: 'rice', price: 110, heal: 90 },
  'Kalua pig': { icon: 'steak', price: 145, heal: 120 },
  Empanada: { icon: 'dumpling', price: 40, heal: 35 },
  Arepa: { icon: 'sandwich', price: 50, heal: 45 },
  'Fried plantains': { icon: 'bread', price: 30, heal: 25 },
  Ceviche: { icon: 'fish', price: 70, heal: 60 },
  'Beef over fries': { icon: 'fries', price: 110, heal: 90 },
  'Whole roast chicken': { icon: 'chicken', price: 145, heal: 120 },
  'Giant pretzel': { icon: 'pretzel', price: 40, heal: 35 },
  Currywurst: { icon: 'hotdog', price: 60, heal: 50 },
  'Potato pancakes': { icon: 'pancakes', price: 45, heal: 40 },
  Schnitzel: { icon: 'chicken', price: 95, heal: 80 },
  Bratwurst: { icon: 'hotdog', price: 70, heal: 60 },
  'Pork knuckle': { icon: 'ribs', price: 145, heal: 120 },
  'Patatas bravas': { icon: 'fries', price: 35, heal: 30 },
  'Garlic shrimp': { icon: 'shrimp', price: 60, heal: 50 },
  'Ham croquettes': { icon: 'bread', price: 45, heal: 40 },
  'Chorizo sandwich': { icon: 'sandwich', price: 70, heal: 60 },
  Paella: { icon: 'rice', price: 120, heal: 100 },
  Octopus: { icon: 'shrimp', price: 95, heal: 80 },
  'Jamaican patty': { icon: 'taco', price: 40, heal: 35 },
  'Jerk chicken': { icon: 'chicken', price: 95, heal: 80 },
  'Oxtail stew': { icon: 'soup', price: 120, heal: 100 },
  Lumpia: { icon: 'dumpling', price: 35, heal: 30 },
  'Pork sisig': { icon: 'egg', price: 80, heal: 70 },
  'Chicken adobo': { icon: 'chicken', price: 95, heal: 80 },
  'Purple yam sundae': { icon: 'sundae', price: 45, heal: 40 },
  'Fried pickles': { icon: 'rings', price: 30, heal: 25 },
  'Corn dog': { icon: 'hotdog', price: 40, heal: 35 },
  'Tater tots': { icon: 'fries', price: 30, heal: 25 },
  'Loaded potato skins': { icon: 'bread', price: 50, heal: 45 },
  'Cheese curds': { icon: 'candy', price: 35, heal: 30 },
  'Patty melt': { icon: 'sandwich', price: 80, heal: 70 },
  'Sloppy joe': { icon: 'sandwich', price: 60, heal: 50 },
  'Blue plate special': { icon: 'dish', price: 110, heal: 90 },
  'Tuna melt': { icon: 'sandwich', price: 70, heal: 60 },
  Fondue: { icon: 'soup', price: 95, heal: 80 },
  'Chocolate fountain': { icon: 'chocolate', price: 60, heal: 50 },
  'Fried ravioli': { icon: 'dumpling', price: 45, heal: 40 },
  Cannoli: { icon: 'burrito', price: 30, heal: 25 },
  'Kitchen sink nachos': { icon: 'nachos', price: 95, heal: 80 },
  'Deep-fried butter': { icon: 'candy', price: 45, heal: 40 },
} satisfies Record<string, Bite>

export const PACKED = {
  'Candy bar': { icon: 'candy', price: 20, heal: 10 },
  'Cough drops': { icon: 'candy', price: 20, heal: 10 },
  Cookie: { icon: 'cookie', price: 20, heal: 10 },
  Chips: { icon: 'packet', price: 30, heal: 15 },
  'Granola bar': { icon: 'chocolate', price: 30, heal: 15 },
  'Jar of pickles': { icon: 'jar', price: 30, heal: 15 },
  'Rice crackers': { icon: 'packet', price: 30, heal: 15 },
  Peanuts: { icon: 'packet', price: 30, heal: 15 },
  Biscotti: { icon: 'chocolate', price: 30, heal: 15 },
  'Honey bun': { icon: 'muffin', price: 40, heal: 20 },
  'Dried apricots': { icon: 'packet', price: 40, heal: 20 },
  'Meat stick': { icon: 'jerky', price: 40, heal: 20 },
  'Dried mango': { icon: 'packet', price: 40, heal: 20 },
  'Pork rinds': { icon: 'packet', price: 40, heal: 20 },
  Vitamins: { icon: 'pills', price: 40, heal: 20 },
  'Homemade cookies': { icon: 'cookie', price: 40, heal: 20 },
  'Ration chocolate': { icon: 'chocolate', price: 40, heal: 20 },
  'Caramel corn': { icon: 'popcorn', price: 40, heal: 20 },
  Bandages: { icon: 'bandage', price: 50, heal: 20, stops: true },
  'Beef jerky': { icon: 'jerky', price: 50, heal: 25 },
  'Dried squid': { icon: 'packet', price: 50, heal: 25 },
  'Crackers and peanut butter': { icon: 'chocolate', price: 50, heal: 25 },
  'Trail mix': { icon: 'packet', price: 60, heal: 30 },
  Honeycomb: { icon: 'jar', price: 60, heal: 30 },
  'Instant noodles': { icon: 'noodles', price: 60, heal: 30 },
  'Banana bread': { icon: 'bread', price: 60, heal: 30 },
  'Bag of fudge': { icon: 'candy', price: 60, heal: 30 },
  'Protein bar': { icon: 'chocolate', price: 80, heal: 40 },
  'Goat cheese': { icon: 'cheese', price: 80, heal: 40 },
  'Loaf of sourdough': { icon: 'bread', price: 80, heal: 40 },
  'Peanut butter jar': { icon: 'jar', price: 100, heal: 50 },
  Painkillers: { icon: 'pills', price: 100, heal: 50 },
  'Pound of jerky': { icon: 'jerky', price: 120, heal: 60 },
  'Freeze-dried stew': { icon: 'packet', price: 120, heal: 60 },
  'Field ration': { icon: 'packet', price: 160, heal: 80 },
  'Trauma kit': { icon: 'kit', price: 250, heal: 100, stops: true },
  [CARE.label]: { icon: 'medicine', price: CARE.price, heal: CARE.heal, stops: true },
} satisfies Record<string, Bite>

type Food = keyof typeof EATEN | keyof typeof PACKED

const FOODS = new Map<string, Good>(
  Object.entries({ ...EATEN, ...PACKED } as Record<string, Bite>).map(([label, bite]) => [
    label,
    { label, ...bite, detail: [bite.least ? `+${bite.least} to +${bite.heal} health` : `+${bite.heal} health`, bite.stops ? 'stops bleeding' : ''].filter(Boolean).join(', ') },
  ]),
)

export const foodNamed = (label: string) => FOODS.get(label) ?? null

export const MENUS = {
  corner: { count: 4, foods: ['Roller hot dog', 'Fountain soda', 'Nachos with pump cheese', 'Slushie', 'Microwave burrito', 'Gas station sushi', 'Chips', 'Candy bar', 'Beef jerky', 'Honey bun', 'Trail mix'] },
  grocery: { count: 5, foods: ['Apple', 'Yogurt cup', 'Deli sandwich', 'Rotisserie chicken', 'Tub of potato salad', 'Sheet cake', 'Granola bar', 'Trail mix', 'Beef jerky', 'Protein bar', 'Chips', 'Peanut butter jar'] },
  produce: { count: 5, foods: ['Apple', 'Peach', 'Basket of strawberries', 'Watermelon half', 'Roasted corn', 'Tamale', 'Honeycomb', 'Dried apricots', 'Goat cheese', 'Jar of pickles'] },
  butcher: { count: 4, foods: ['Smoked sausage', 'Smoked salmon', 'Shrimp cocktail', 'Slab of ribs', 'Cheese cubes', 'Meat stick', 'Beef jerky', 'Pound of jerky'] },
  eastern: { count: 5, foods: ['Pork bun', 'Tea egg', 'Sesame balls', 'Half roast duck', 'Bento box', 'Dried mango', 'Rice crackers', 'Instant noodles', 'Dried squid'] },
  liquor: { count: 3, foods: ['Cheap wine', 'Pint of whiskey', 'Six-pack', 'Peanuts', 'Pork rinds', 'Beef jerky', 'Chips'] },
  medicine: { count: 3, always: ['Bandages', 'Trauma kit'], foods: ['Ginger ale', 'Soup in a can', 'Cough drops', 'Protein bar', 'Painkillers', 'Granola bar', 'Vitamins'] },
  stand: { count: 3, foods: ['Lemonade', 'Pink lemonade', 'Homemade brownie', 'Rice crispy square', 'Slice of pie', 'Homemade cookies'] },
  attic: { count: 2, foods: ['Ration chocolate', 'Crackers and peanut butter', 'Freeze-dried stew', 'Field ration'] },
  coffee: { count: 5, foods: ['Drip coffee', 'Latte', 'Blueberry muffin', 'Croissant', 'Avocado toast', 'Breakfast sandwich', 'Quiche', 'Scone', 'Biscotti', 'Banana bread'] },
  bar: { count: 4, foods: ['Pickled egg', 'Pint of beer', 'Pretzel', 'Bar nachos', 'Hot wings', 'Sliders', 'Bar burger', 'Fries', 'Peanuts'] },
  house: { count: 5, label: 'American', feast: 'Seven-pound meatloaf challenge', foods: ['Tater tots', 'Fried pickles', 'Cheese curds', 'Corn dog', 'Loaded potato skins', 'Sloppy joe', 'Tuna melt', 'Patty melt', 'Blue plate special', "Chef's surprise"] },
  grill: { count: 5, label: 'Burgers', feast: 'Nine-patty burger challenge', foods: ['Fries', 'Onion rings', 'Milkshake', 'Chili dog', 'Deep-fried butter', 'Walking taco', 'Cheeseburger', 'Kitchen sink nachos', 'Bacon burger', 'Triple burger'] },
  steak: { count: 5, label: 'Steakhouse', feast: '72-ounce steak challenge', foods: ['Baked potato', 'Wedge salad', 'Steak bites', 'Sirloin', 'Ribeye', 'Prime rib', 'T-bone for two'] },
  mexican: { count: 5, label: 'Mexican', feast: 'Five-pound burrito challenge', foods: ['Churros', 'Street corn in a cup', 'Chips and guacamole', 'Street tacos', 'Quesadilla', 'Birria tacos', 'Enchilada plate', 'Carne asada burrito', 'Sizzling fajitas'] },
  italian: { count: 5, label: 'Italian', feast: 'Bottomless pasta challenge', foods: ['Garlic bread', 'Cannoli', 'Minestrone', 'Tiramisu', 'Fried ravioli', 'Spaghetti and meatballs', 'Lasagna', 'Chicken parmesan', 'Family-style pasta'] },
  pizza: { count: 5, label: 'Pizza', feast: '30-inch pizza challenge', foods: ['Garlic knots', 'Cheese slice', 'Pepperoni slice', 'Breadsticks', 'Calzone', 'Personal pizza', 'Deep dish pie', 'Large supreme'] },
  chinese: { count: 5, label: 'Chinese', feast: 'Twelve-course banquet', foods: ['Mystery fortune cookie', 'Egg roll', 'Scallion pancake', 'Wonton soup', 'Crab rangoon', 'Pork bun', 'Soup dumplings', 'Dan dan noodles', 'Orange chicken', 'Kung pao beef', 'Peking duck'] },
  japanese: { count: 5, label: 'Japanese', feast: 'Volcano ramen challenge', foods: ['Miso soup', 'Edamame', 'Gyoza', 'Takoyaki', 'California roll', 'Chicken teriyaki', 'Pork katsu', 'Pork ramen', 'Sushi boat'] },
  thai: { count: 5, label: 'Thai', feast: 'Level 10 spicy curry challenge', foods: ['Thai iced tea', 'Mango sticky rice', 'Coconut soup', 'Satay skewers', 'Pad thai', 'Drunken noodles', 'Green curry', 'Pineapple fried rice', 'Whole fried fish'] },
  vietnamese: { count: 5, label: 'Vietnamese', feast: 'Gallon of pho challenge', foods: ['Iced coffee with condensed milk', 'Spring rolls', 'Summer rolls', 'Banh mi', 'Sizzling crepe', 'Broken rice plate', 'Bowl of pho', 'Shaking beef'] },
  korean: { count: 5, label: 'Korean', feast: 'Fire noodle challenge', foods: ['Kimchi', 'Rice cakes in hot sauce', 'Corn dog with sugar', 'Seafood pancake', 'Bibimbap', 'Fried chicken with beer', 'Table grill feast'] },
  asian: { count: 5, label: 'Pan-Asian', feast: 'Everything noodle challenge', foods: ['Egg roll', 'Edamame', 'Potstickers', 'Satay skewers', 'Fried rice', 'Pad thai', 'Orange chicken', 'Bowl of pho', 'Table grill feast'] },
  filipino: { count: 4, label: 'Filipino', feast: 'Whole roast pig', foods: ['Lumpia', 'Purple yam sundae', 'Pork sisig', 'Chicken adobo', 'Whole fried fish'] },
  hawaiian: { count: 4, label: 'Hawaiian', feast: 'Backyard luau', foods: ['Shave ice', 'Spam musubi', 'Poke bowl', 'Loco moco', 'Plate lunch', 'Kalua pig'] },
  latin: { count: 4, label: 'Latin American', feast: 'Mountain of grilled meat', foods: ['Fried plantains', 'Empanada', 'Arepa', 'Ceviche', 'Beef over fries', 'Whole roast chicken'] },
  caribbean: { count: 4, label: 'Caribbean', feast: 'Scotch bonnet challenge', foods: ['Fried plantains', 'Jamaican patty', 'Garlic shrimp', 'Jerk chicken', 'Oxtail stew'] },
  german: { count: 5, label: 'German', feast: 'Yard-long sausage challenge', foods: ['Potato pancakes', 'Giant pretzel', 'Pint of beer', 'Currywurst', 'Bratwurst', 'Schnitzel', 'Pork knuckle'] },
  spanish: { count: 5, label: 'Spanish', feast: 'Paella for eight', foods: ['Churros', 'Patatas bravas', 'Ham croquettes', 'Garlic shrimp', 'Chorizo sandwich', 'Octopus', 'Paella'] },
  fondue: { count: 4, label: 'Fondue', feast: 'Bottomless cheese pot', foods: ['Caprese salad', 'Pretzel', 'Chocolate fountain', 'Steak bites', 'Fondue'] },
  indian: { count: 5, label: 'Indian', feast: 'Phaal curry challenge', foods: ['Garlic naan', 'Samosas', 'Mango lassi', 'Lentil dal', 'Biryani', 'Tikka masala', 'Lamb vindaloo', 'Tandoori platter'] },
  mediterranean: { count: 5, label: 'Mediterranean', feast: 'Six-foot kebab', foods: ['Baklava', 'Hummus and pita', 'Falafel', 'Greek salad', 'Gyro', 'Chicken shawarma', 'Lamb kebab plate', 'Mixed grill platter'] },
  barbecue: { count: 5, label: 'Barbecue', feast: 'Whole hog challenge', foods: ['Cornbread', 'Mac and cheese', 'Collard greens', 'Hot wings', 'Pulled pork sandwich', 'Brisket plate', 'Slab of ribs', 'Bucket of fried chicken'] },
  seafood: { count: 5, label: 'Seafood', feast: 'Hundred-oyster challenge', foods: ['Hush puppies', 'Clam chowder', 'Shrimp cocktail', 'Fish tacos', 'Fish and chips', 'Grilled salmon', 'Crab boil', 'Lobster dinner'] },
  french: { count: 5, label: 'French', feast: 'Seven-course dinner', foods: ['Croissant', 'Onion soup', 'Sweet crepe', 'Ham crepe', 'Croque monsieur', 'Mussels and fries', 'Steak frites', 'Duck confit'] },
  breakfast: { count: 5, label: 'Breakfast', feast: 'Pancake stack challenge', foods: ['Hash browns', 'Short stack', 'Bacon and eggs', 'Oatmeal', 'Biscuits and gravy', 'Waffle with berries', 'Country omelet', 'Lumberjack breakfast'] },
  deli: { count: 5, label: 'Deli', feast: 'Six-foot sub', foods: ['Pickle spear', 'Cup of soup', 'Potato salad', 'Turkey club', 'Meatball sub', 'Hot pastrami', 'Foot-long Italian', 'Chips', 'Cookie'] },
  bakery: { count: 5, label: 'Bakery', feast: 'Donut the size of a tire', foods: ['Glazed donut', 'Croissant', 'Cinnamon roll', 'Bagel with lox', 'Slice of pie', 'Bear claw', 'Dozen donuts', 'Cookie', 'Loaf of sourdough'] },
  dessert: { count: 5, label: 'Sweets', feast: 'Twenty-scoop sundae', foods: ['Single scoop', 'Waffle cone', 'Milkshake', 'Hot fudge sundae', 'Banana split', 'Slice of cake', 'Bag of fudge', 'Caramel corn'] },
  green: { count: 5, label: 'Healthy', feast: 'Gallon of green juice', foods: ['Fruit smoothie', 'Lentil soup', 'Big salad', 'Veggie burger', 'Grain bowl', 'Side salad', 'Stuffed squash', 'Granola bar'] },
} satisfies Record<string, { count: number; label?: string; feast?: string; always?: Food[]; foods: Food[] }>
export type Menu = keyof typeof MENUS

const CUISINES: [Menu, RegExp][] = [
  ['pizza', /pizz/i],
  ['mexican', /mexic|taco|burrito|tex_?-?mex|taqueria|cantina|salvador|\branchito\b/i],
  ['hawaiian', /hawaii|poke_|\bpoke\b|\bluau\b/i],
  ['caribbean', /caribbean|jamaica|\bcuban/i],
  ['latin', /latin|honduran|peru|colombia|venezuela|empanada|arepa|argentin|chilean/i],
  ['german', /german|austrian|schnitzel|bratwurst|bierg|eastern_european|polish/i],
  ['spanish', /spanish|basque|tapas/i],
  ['fondue', /fondue/i],
  ['dessert', /ice_?.?cream|gelato|frozen_yogurt|dessert|candy|chocolat|shaved_ice|popcorn|creamery|\byogurt/i],
  ['bakery', /baker|donut|doughnut|bagel|cupcake|pretzel|pastr/i],
  ['japanese', /sushi|japanese|ramen|izakaya|teriyaki|hibachi/i],
  ['chinese', /chinese|dim_?.?sum|dumpling|hunan|sichuan|szechuan|cantonese|taiwanese|mongolian|\bwok\b/i],
  ['thai', /thai|cambodia|malaysia/i],
  ['vietnamese', /vietnam|\bpho\b|\bbanh\b/i],
  ['korean', /korea|\bbulgogi\b/i],
  ['filipino', /filipino|\bsisig\b/i],
  ['asian', /asian|\bnoodles?\b|hot_?.?pot/i],
  ['indian', /indian_|\bindian (cuisine|restaurant|grill|kitchen)|nepal|pakistan|\bdosas?\b|tandoor|\bcurry\b/i],
  ['mediterranean', /mediterranean|greek|turkish|middle_eastern|halal|persian|moroccan|leban|kebab|falafel|\bgyros?\b/i],
  ['barbecue', /barbecue|\bbbq\b|smokehouse|southern|cajun|chicken|\bwings\b/i],
  ['seafood', /seafood|fish_and|\bfish\b|oyster|lobster|\bcrab\b/i],
  ['deli', /sandwich|delicatessen|\bdeli\b|\bsubs\b|cheesesteak/i],
  ['steak', /steak|chop_?.?house|brazilian/i],
  ['italian', /italian|trattoria|ristorante|osteria|antipast|spaghetti|macaroni|\bpasta\b/i],
  ['french', /french|brasserie|cr[eê]pe/i],
  ['breakfast', /breakfast|brunch|pancake|waffle|griddle|benedict|diner$/i],
  ['green', /vegetarian|vegan|salad|health_food|smoothie|soup/i],
  ['grill', /burger|american|fast_food|hot_dog|\bfranks\b|\bfry\b|grill|gastropub/i],
]

const KEPT: Partial<Record<Trade, Menu>> = { food: 'grocery', mart: 'grocery', medicine: 'medicine', meals: 'house', coffee: 'coffee', bar: 'bar', stand: 'stand', used: 'attic' }

const SPECIAL = new Map<string, Menu>(Object.entries({ convenience_store: 'corner', market: 'produce', farmers_market: 'produce', produce_store: 'produce', health_food_store: 'produce', butcher_shop: 'butcher', seafood_market: 'butcher', asian_grocery_store: 'eastern', international_grocery_store: 'eastern', liquor_store: 'liquor', beer_wine_spirits_store: 'liquor' }))

export function menuOf(trade: Trade, what: string | null = null, name = ''): Menu | null {
  if (trade === 'meals') for (const text of [what ?? '', name]) for (const [menu, words] of CUISINES) if (words.test(text)) return menu
  return (trade === 'food' || trade === 'bar' ? SPECIAL.get(what ?? '') : null) ?? KEPT[trade] ?? null
}

export function kitchen({ trade, what, name }: { trade: Trade; what?: string | null; name?: string }): { label?: string; feast?: string } {
  const menu = trade === 'meals' ? menuOf(trade, what, name) : null
  const known: { label?: string; feast?: string } & object = menu ? { ...MENUS[menu] } : {}
  return known
}

export function serve(menu: Menu, luck: () => number, most = Infinity) {
  const { count, always = [], foods }: { count: number; always?: Food[]; foods: Food[] } = MENUS[menu]
  const [first, ...rest] = foods.map((label) => FOODS.get(label)!).sort((a, b) => a.price - b.price)
  const [cheap, other] = shuffled([first, rest[0]], luck)
  return [...always.map((label) => FOODS.get(label)!), cheap, ...shuffled([other, ...rest.slice(1)], luck).slice(0, Math.min(most, count) - 1)].sort((a, b) => a.price - b.price)
}

export const TRADES: Record<Trade, { label: string; color: string; gear: boolean }> = {
  guns: { label: 'Gun store', color: '#17507f', gear: true },
  outdoors: { label: 'Outdoors', color: '#2f7d6b', gear: true },
  mart: { label: 'Big store', color: '#2b6fd0', gear: true },
  army: { label: 'Army post', color: '#5c6b2f', gear: true },
  surplus: { label: 'Army surplus', color: '#8a8b3c', gear: true },
  pawn: { label: 'Pawn shop', color: '#111417', gear: true },
  gas: { label: 'Gas station', color: '#c21f16', gear: true },
  sport: { label: 'Sports and shoes', color: '#4f93c9', gear: true },
  used: { label: 'Secondhand', color: '#6b6f73', gear: true },
  tools: { label: 'Hardware', color: '#b4581c', gear: true },
  furniture: { label: 'Furniture', color: '#e0a13a', gear: true },
  medicine: { label: 'Pharmacy', color: '#1c7a55', gear: true },
  hospital: { label: 'Hospital', color: '#0b7285', gear: true },
  clinic: { label: 'Urgent care', color: '#2a8fa3', gear: true },
  meals: { label: 'Restaurant', color: '#7a5b2b', gear: false },
  coffee: { label: 'Coffee', color: '#a8763e', gear: false },
  bar: { label: 'Bar', color: '#8a2f3c', gear: false },
  food: { label: 'Groceries', color: '#c2447c', gear: false },
  clothes: { label: 'Clothes', color: '#5b4a9c', gear: false },
  garage: { label: 'Garage sale', color: '#c97a4a', gear: false },
  stand: { label: 'Lemonade', color: '#d9c22e', gear: false },
  music: { label: 'Music store', color: '#7d4f9e', gear: true },
}

const listed = (trades: Partial<Record<Trade, string>>) => new Map(Object.entries(trades).flatMap(([trade, kinds]) => kinds.split(' ').map((kind) => [kind, trade as Trade] as const)))

const EXACT = listed({
  guns: 'gun_and_ammo_store gun_store',
  sport: 'hunting_and_fishing_store sporting_goods_store outdoor_store shoe_store bike_store ski_and_snowboard_store skate_store',
  tools: 'hardware_store building_supply_store auto_parts_store tire_shop',
  furniture: 'furniture_store home_goods_store mattress_store appliance_store',
  pawn: 'pawn_shop',
  used: 'second_hand_store antique_store flea_market auction_house',
  gas: 'gas_station fueling_station',
  medicine: 'pharmacy drug_store medical_supply_store',
  bar: 'liquor_store beer_wine_spirits_store',
  food: 'grocery_store asian_grocery_store international_grocery_store health_food_store specialty_foods_store produce_store butcher_shop seafood_market',
  clothes: 'department_store clothing_store womens_clothing_store mens_clothing_store fashion_boutique second_hand_clothing_store hat_store fashion_and_apparel_store',
})

const BROAD = listed({
  tools: 'vehicle_parts_store',
  medicine: 'pharmacy_and_drug_store',
  gas: 'gas_station fueling_station',
  food: 'convenience_store market farmers_market',
  meals: 'restaurant casual_eatery fast_food_restaurant food_truck_stand',
  coffee: 'cafe coffee_shop',
  bar: 'bar brewery',
  music: 'musical_instrument_and_pro_audio_store',
})

const OUTDOORS = /cabela|bass pro|scheels|sportsm[ae]n|\bguns?\b|firearm|rifle|\bammo\b|hunting|\bhunters?\b|^hunt/i
const SPORTS = /^(big 5|dick.s (sporting|house of sport)|academy sports)/i
const MART = /^(walmart|(super ?)?target\b)/i
const TOYS = /air ?soft|air ?guns?|paintball|bb guns?/i
const POST = /national guard|armory|air force base|\bafb\b|army (base|depot|garrison)|^fort |naval (air )?(station|base)|marine corps (air|base)|barracks|arsenal/i
const DESK = /recruit|museum|memorial|former|community|school|credit union|housing|headquarters|office/i
const SURPLUS = /(army|navy|military).*surplus|surplus.*(army|navy|military)|\barmy ?(&|and|\/) ?navy\b/i
const SCRAP = /salvage|corporation/i
const FIELD = ['sporting_goods_store', 'outdoor_store', 'hunting_and_fishing_store']
const LARGE = ['department_store', 'superstore']

export function tradeOf(kind: string | null, what: string | null = null, name = ''): Trade | null {
  const ward = wardOf(what, name)
  if (ward) return ward
  const known = EXACT.get(what ?? '') ?? BROAD.get(kind ?? '') ?? null
  if (what === 'military_base' || what === 'military_site') return POST.test(name) && !DESK.test(name) ? 'army' : null
  if (SURPLUS.test(name) || (what === 'military_surplus_store' && !SCRAP.test(name))) return 'surplus'
  if (TOYS.test(name)) return known === 'guns' ? 'sport' : known
  if (LARGE.includes(what ?? '') && MART.test(name)) return 'mart'
  if ([...LARGE, ...FIELD].includes(what ?? '') && SPORTS.test(name)) return 'outdoors'
  if (FIELD.includes(what ?? '') && OUTDOORS.test(name)) return 'outdoors'
  return known
}

type Rack = Shot['rack']
interface Style {
  odds: number
  racks: [Rack[], number][]
}
export const HEAVY: Rack[] = ['Machine guns', 'Launchers']
export const LIGHT: Rack[] = ['Pistols', 'Submachine guns', 'Shotguns', 'Rifles', 'Snipers']

export const ARMED: Partial<Record<Trade, { from?: number; to?: number; styles: Style[] }>> = {
  guns: { to: STORE_TOP, styles: [
    { odds: 5, racks: [[['Pistols'], 5]] },
    { odds: 5, racks: [[['Submachine guns'], 4], [['Pistols'], 2]] },
    { odds: 5, racks: [[['Rifles', 'Snipers'], 5], [['Shotguns'], 2]] },
    { odds: 9, racks: [[LIGHT, 7]] },
  ] },
  outdoors: { to: STORE_TOP, styles: [
    { odds: 10, racks: [[['Rifles', 'Snipers'], 5], [['Shotguns'], 1]] },
    { odds: 5, racks: [[['Shotguns'], 3], [['Rifles'], 2]] },
    { odds: 3, racks: [[['Pistols'], 5]] },
    { odds: 6, racks: [[['Pistols', 'Shotguns', 'Rifles', 'Snipers'], 6]] },
  ] },
  mart: { to: 2300, styles: [{ odds: 2, racks: [[['Shotguns'], 2]] }, { odds: 2, racks: [[['Rifles'], 2]] }, { odds: 3, racks: [[['Pistols', 'Shotguns', 'Rifles'], 3]] }] },
  pawn: { from: 500, to: 2500, styles: [{ odds: 1, racks: [[LIGHT, 1]] }] },
  army: { from: 3700, styles: [
    { odds: 1, racks: [[['Launchers'], 3], [['Rifles'], 2]] },
    { odds: 1, racks: [[['Machine guns'], 3], [['Rifles'], 2]] },
    { odds: 1, racks: [[['Machine guns'], 2], [['Launchers'], 2], [['Rifles'], 2]] },
  ] },
  surplus: { from: 2300, styles: [
    { odds: 1, racks: [[['Launchers'], 2], [['Rifles'], 2]] },
    { odds: 1, racks: [[['Machine guns'], 2], [['Rifles'], 2]] },
    { odds: 1, racks: [[HEAVY, 2], [['Rifles'], 2]] },
  ] },
}
const FIRST: Trade[] = ['guns', 'outdoors', 'pawn', 'used', 'garage']
const DINING: Trade[] = ['meals', 'coffee', 'bar', 'food', 'stand']
const CANS: Trade[] = ['gas', 'garage', 'tools', 'mart', 'used']

export interface Headline {
  gun: Gun
  trade: Trade
  name: string
  lon: number
  lat: number
}

interface Stocked {
  trade: Trade
  door: [number, number]
  goods: Good[]
  what?: string | null
  name?: string
  shut?: boolean
}

export function shuffled<T>(items: readonly T[], luck: () => number) {
  const all = [...items]
  for (let i = all.length - 1; i > 0; i--) {
    const k = Math.floor(luck() * (i + 1))
    ;[all[i], all[k]] = [all[k], all[i]]
  }
  return all
}

export function arm(trade: Trade, luck: () => number): Good[] {
  const { from = 0, to = Infinity, styles = [] } = ARMED[trade] ?? {}
  let left = luck() * styles.reduce((sum, { odds }) => sum + odds, 0)
  const style = styles.find(({ odds }) => (left -= odds) < 0)
  if (!style) return []
  return style.racks.flatMap(([racks, count]) => shuffled(RACK.filter(({ gun, price }) => racks.includes(SHOTS[gun!].rack) && price >= from && price <= to), luck).slice(0, count))
}

export function boast(trade: Trade, luck: () => number): Gun | null {
  const guns = arm(trade, luck).sort((a, b) => b.price - a.price)
  if (!guns.length) return null
  return guns[Math.floor(luck() * Math.ceil(guns.length / 2))].gun!
}

export function shelve<T extends Stocked>(shops: T[], from: [number, number], reached: (door: [number, number]) => boolean = () => true, luck: () => number = Math.random, promise: Headline | null = null, cook: (shop: T) => () => number = () => luck): T | null {
  const away = ({ door }: Stocked) => Math.hypot(door[0] - from[0], door[1] - from[1])
  const within = shops.filter(({ door }) => reached(door))
  const fed = (within.length ? within : shops).filter(({ trade, what, name }) => trade !== 'medicine' && menuOf(trade, what, name))
  const cooks = new Map(shops.map((shop) => [shop, cook(shop)]))
  const serves = serving(fed, away, (shop) => cooks.get(shop)!(), KITCHENS)
  for (const shop of shops) {
    shop.shut = DINING.includes(shop.trade) && !serves.has(shop)
    shop.goods = []
    if (shop.shut) continue
    const menu = serves.has(shop) || shop.trade === 'medicine' ? menuOf(shop.trade, shop.what, shop.name) : null
    const { feast } = kitchen(shop)
    const odd = oddly(shop.trade, shop.what)
    shop.goods = [...arm(shop.trade, luck), ...RACK.filter(({ gun }) => isOdd(gun!) && odd.guns.includes(gun)), ...odd.melee, ...SOLD[shop.trade], ...(isWard(shop.trade) ? [{ ...FOODS.get(CARE.label)!, stock: CARE.stock }] : []), ...(shop.trade === 'clothes' && shop.what === 'department_store' ? [BIG] : []), ...(shop.trade === 'guns' && luck() < MINED ? [CLAYMORE] : []), ...(menu ? serve(menu, cooks.get(shop)!, shop.trade === 'medicine' ? undefined : DISHES) : []), ...(feast ? [{ label: feast, price: 2500, detail: PERKS.tough, perk: 'tough' as const, icon: 'dish' as const }] : [])]
  }
  const near = (within.length ? within : shops).filter(({ shut }) => !shut).sort((a, b) => away(a) - away(b))
  const supply = (good: Good, shop: Stocked | undefined) => shop && !shop.goods.includes(good) && shop.goods.push(good)
  supply(RACK[0], near.find(({ trade }) => FIRST.includes(trade)) ?? near[0])
  if (!near.some(({ goods }) => goods.includes(JERRY))) supply(JERRY, CANS.flatMap((trade) => near.find((shop) => shop.trade === trade) ?? [])[0] ?? near[0])
  const keeper = promise && (near.find(({ trade, name }) => trade === promise.trade && name === promise.name) ?? near.find(({ trade }) => trade === promise.trade) ?? near.find(({ trade }) => ARMED[trade]) ?? near[0] ?? null)
  if (promise && keeper) supply(RACK.find(({ gun }) => gun === promise.gun)!, keeper)
  lay(near, luck)
  const order = (good: Good) => (good.gun ? RACK.indexOf(good) : RACK.length)
  for (const { goods } of shops) goods.sort((a, b) => order(a) - order(b))
  return keeper
}

export function stock(goods: Good[], carried: Gun[]) {
  if (!goods.some(({ gun }) => gun && !isOdd(gun))) return goods
  return [...goods, ...RACK.filter((good) => carried.includes(good.gun!) && !goods.includes(good))]
}

const odds = (gun: Gun) => (gun === 'm1911' ? 0 : SHOTS[gun].launch || SHOTS[gun].rack === 'Machine guns' || SHOTS[gun].price > 7000 ? 1 : 5)

const zero = () => Object.fromEntries(GUNS.map((gun) => [gun, 0])) as Record<Gun, number>

export const TANK = 200
export const CAN = 25
export const REFILL = 1200
const MINED = 0.4
const RESALE = 0.25

export class Pockets {
  money = 500
  health = 100
  guns: Gun[] = []
  held: Gun | null = null
  melee: Melee = 'knife'
  thrown: Record<Thrown, number> = { frag: 0, flash: 0, claymore: 0, strike: 0, nuke: 0 }
  loaded = zero()
  spare = zero()
  tuned = new Set<Gun>()
  parts: Parts = {}
  turned = new Set<Gun>()
  perks = new Set<Perk>()
  revive = false
  boards = 1
  disguise = 0
  uniform = false
  can: number | null = null
  room = ROOM
  bag: Good[] = []
  bleeding = 0

  get used() {
    return Object.values(this.thrown).reduce((sum, count) => sum + count, 0) + this.boards + this.bag.length + (this.can === null ? 0 : 2)
  }

  fits(size: number) {
    return this.used + size <= this.room
  }

  get most() {
    return this.perks.has('tough') ? 200 : 100
  }

  clip(gun: Gun) {
    const { clip, feed } = SHOTS[gun]
    if (isRare(gun)) return clip
    return held(gun, this.parts[gun] ?? [], clip, this.tuned.has(gun) && feed === 'mag')
  }

  full(gun: Gun) {
    const clip = this.clip(gun)
    return this.tuned.has(gun) && !isRare(gun) ? Math.ceil((SHOTS[gun].spare * 1.5) / clip) * clip : SHOTS[gun].spare
  }

  force(gun: Gun) {
    return SHOTS[gun].damage * (this.tuned.has(gun) ? 2 : 1) * (this.fitted(gun, 'suppressor') ? SOFTER : 1)
  }

  slow(gun: Gun) {
    return SHOTS[gun].reload * wait(gun, this.parts[gun] ?? [])
  }

  each(gun: Gun) {
    return each(gun, this.parts[gun] ?? [])
  }

  flips(gun: Gun) {
    return this.fitted(gun, 'taped') && !this.turned.has(gun)
  }

  fitted(gun: Gun, part: Part) {
    return this.parts[gun]?.includes(part) ?? false
  }

  lens(gun: Gun) {
    return SHOTS[gun].scope ?? (this.fitted(gun, 'scope') ? FITTINGS[gun]?.scope?.lens : undefined)
  }

  name(gun: Gun) {
    return this.tuned.has(gun) ? PUNCHED[gun] : SHOTS[gun].label
  }

  take(gun: Gun) {
    const owned = this.guns.includes(gun)
    if (!owned) {
      if (this.guns.length < 2) this.guns.push(gun)
      else {
        const old = this.held ?? this.guns[0]
        this.tuned.delete(old)
        delete this.parts[old]
        this.guns[this.guns.indexOf(old)] = gun
      }
    }
    this.held = gun
    if (!owned || !isRare(gun)) this.fill(gun)
  }

  private fill(gun: Gun) {
    this.turned.delete(gun)
    this.loaded[gun] = this.clip(gun)
    this.spare[gun] = this.full(gun)
  }

  suffer(harm: Harm, share = 1, luck: () => number = Math.random) {
    const { bleeds, spares } = HARM[harm]
    const before = this.health
    const lost = force(harm, share, luck()) * (this.perks.has('numb') ? 0.67 : 1)
    this.health = Math.max(Math.min(before, spares), before - lost)
    if (bleeds && luck() < bleeds * share) this.bleeding = BLEED.lasts
    return before - this.health
  }

  rest(delta: number, calm: number) {
    if (this.bleeding > 0) {
      this.bleeding = Math.max(0, this.bleeding - delta)
      this.health = Math.max(Math.min(this.health, BLEED.spares), this.health - BLEED.drip * delta)
      return
    }
    const enough = this.most * REST.share
    if (calm > REST.after && this.health < enough) this.health = Math.min(enough, this.health + delta * REST.rate)
  }

  get ration(): Good | null {
    const missing = this.most - this.health
    const [aid, food] = [true, false].map((stops) => this.bag.filter((good) => Boolean(good.stops) === stops).sort((a, b) => a.heal! - b.heal!))
    if (this.bleeding > 0 && aid.length) return aid[0]
    if (missing < 1) return null
    const kept = food.length ? food : aid
    return kept.filter(({ heal }) => heal! <= missing).at(-1) ?? kept[0] ?? null
  }

  best(stops: boolean): Good | null {
    const missing = this.most - this.health
    const kept = this.bag.filter((good) => Boolean(good.stops) === stops).sort((a, b) => a.heal! - b.heal!)
    return kept.filter(({ heal }) => heal! <= missing).at(-1) ?? kept[0] ?? null
  }

  unwrap(good = this.ration) {
    if (good) this.bag.splice(this.bag.indexOf(good), 1)
    return good
  }

  eat({ heal = 0, least = heal, stops }: Good, luck = Math.random()) {
    const before = this.health
    this.health = Math.min(this.most, before + Math.round(least + (heal - least) * luck))
    if (stops) this.bleeding = 0
    return this.health - before
  }

  pump(car: { gas: number } | null, price: number) {
    const full = car ? car.gas + 1 > TANK : this.can === null || this.can + 1 > CAN
    if (full || this.money < price) return false
    if (car) car.gas++
    else this.can!++
    this.money -= price
    return true
  }

  worth(gun: Gun) {
    return Math.round(((SHOTS[gun].price + (this.tuned.has(gun) ? TUNE.price : 0) + (this.parts[gun] ?? []).reduce((sum, part) => sum + PART[part].price, 0)) * RESALE) / 10) * 10
  }

  get sales(): Good[] {
    return this.guns.map((gun) => ({ label: `Sell ${this.name(gun)}`, price: this.worth(gun), detail: this.tuned.has(gun) ? TUNE.label : SHOTS[gun].rack, sold: gun }))
  }

  sell(gun: Gun) {
    if (!this.guns.includes(gun)) return false
    this.money += this.worth(gun)
    this.guns = this.guns.filter((other) => other !== gun)
    this.tuned.delete(gun)
    delete this.parts[gun]
    this.loaded[gun] = this.spare[gun] = 0
    if (this.held === gun) this.held = this.guns[0] ?? null
    return true
  }

  refill() {
    for (const gun of this.guns) if (!isRare(gun)) this.spare[gun] = this.full(gun)
  }

  private starved({ heal, stops }: Good) {
    return Boolean(heal && !stops) && this.health < this.most
  }

  offer(good: Good): { label: string; price: number; detail: string; blocked: string | null } {
    if (good.gone) return { label: good.label, price: good.price, detail: good.detail, blocked: 'Sold' }
    if (good.sold) return { label: good.label, price: good.price, detail: good.detail, blocked: this.guns.includes(good.sold) ? null : 'Sold' }
    if (good.part) {
      const { label, price, detail, part, on } = good
      return { label, price, detail, blocked: !on || !this.guns.includes(on) ? 'No gun' : this.fitted(on, part) ? 'Fitted' : price > this.money ? 'Not enough' : null }
    }
    const ammo = good.gun && this.guns.includes(good.gun)
    const price = ammo ? Math.max(10, Math.ceil((Math.min(good.price / 2, REFILL) * (1 - this.spare[good.gun!] / this.full(good.gun!))) / 10) * 10) : good.price
    const size = good.thrown || good.heal ? 1 : good.can ? 2 : (good.boards ?? 0)
    const owned = (good.tune && this.held && this.tuned.has(this.held)) || (good.melee && (good.melee === this.melee || (!isHeavy(good.melee) && !isHeavy(this.melee) && BLOWS[this.melee].damage >= BLOWS[good.melee].damage))) || (good.perk && this.perks.has(good.perk)) || (good.revive && this.revive) || (good.disguise && this.disguise > 0) || (good.can && this.can !== null) || (good.room && this.room >= good.room)
    const full = (ammo && this.spare[good.gun!] >= this.full(good.gun!)) || (good.thrown && this.thrown[good.thrown] >= CARRY[good.thrown]) || (size > 0 && !this.fits(size) && !this.starved(good))
    return {
      label: ammo ? `${this.name(good.gun!)} ${SHOTS[good.gun!].unit ?? 'ammo'}` : good.label,
      price,
      detail: ammo ? `${this.full(good.gun!)} ${SHOTS[good.gun!].unit ?? 'rounds'}` : good.detail,
      blocked: good.tune && !this.held ? 'No gun' : owned ? 'Owned' : full ? 'Full' : price > this.money ? 'Not enough' : null,
    }
  }

  buy(good: Good) {
    if (good.sold) return this.sell(good.sold)
    const { price, blocked } = this.offer(good)
    if (blocked) return false
    this.money -= price
    if (good.part && good.on) this.mount(good.on, good.part)
    if (good.gun && this.guns.includes(good.gun)) this.spare[good.gun] = this.full(good.gun)
    else if (good.gun) this.take(good.gun)
    if (good.thrown) this.thrown[good.thrown]++
    if (good.tune && this.held) {
      this.tuned.add(this.held)
      if (!isRare(this.held)) this.fill(this.held)
    }
    if (good.melee) this.melee = good.melee
    if (good.perk) this.perks.add(good.perk)
    if (good.perk === 'tough') this.health = this.most
    if (good.revive) this.revive = true
    if (good.heal && this.fits(1)) this.bag.push(good)
    else if (good.heal) this.eat(good)
    if (good.boards) this.boards += good.boards
    if (good.disguise) this.disguise = DISGUISE
    if (good.can) this.can = 0
    if (good.room) this.room = good.room
    return true
  }

  prize(luck: number): Prize {
    const { rare, rest } = rarity(luck, (name) => (name === 'uniform' ? this.uniform : this.guns.includes(name)))
    if (rare) return rare
    const fresh = GUNS.filter((gun) => !isRare(gun) && !this.guns.includes(gun))
    let left = rest * fresh.reduce((sum, gun) => sum + odds(gun), 0)
    return fresh.find((gun) => (left -= odds(gun)) < 0) ?? 'thompson'
  }

  mystery(luck = Math.random()): Prize | null {
    if (this.money < BOX) return null
    this.money -= BOX
    return this.prize(luck)
  }

  private mount(gun: Gun, part: Part) {
    this.parts[gun] = fit(this.parts[gun] ?? [], part)
    this.turned.delete(gun)
    const over = Math.max(0, this.loaded[gun] - this.clip(gun))
    this.loaded[gun] -= over
    this.spare[gun] += over
  }

  reload(gun: Gun, most = Infinity) {
    if (this.flips(gun)) this.turned.add(gun)
    else this.turned.delete(gun)
    const moved = Math.min(most, this.clip(gun) - this.loaded[gun], this.spare[gun])
    this.loaded[gun] += moved
    this.spare[gun] -= moved
    return moved
  }

  rise() {
    if (!this.revive) return false
    this.revive = false
    this.perks.clear()
    this.bleeding = 0
    this.health = this.most
    return true
  }
}
