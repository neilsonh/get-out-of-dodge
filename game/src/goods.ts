import type { Feed } from './reload'

export const GUNS = [
  'm1911', 'glock', 'beretta', 'python', 'eagle',
  'uzi', 'mp40', 'thompson', 'mp5', 'ppsh',
  'coach', 'trench', 'aa12',
  'kar98', 'winchester', 'garand', 'stg44', 'ak47', 'm4', 'aug',
  'remington', 'barrett',
  'bar1918', 'mg42', 'm60',
  'm79', 'bazooka', 'rpg7',
] as const
export type Gun = (typeof GUNS)[number]
export type Melee = 'knife' | 'bat' | 'crowbar'
export type Weapon = Gun | Melee
export type Perk = 'tough' | 'quick' | 'rapid' | 'wind' | 'numb'
export type Trade = 'guns' | 'sport' | 'tools' | 'furniture' | 'pawn' | 'medicine' | 'meals' | 'coffee' | 'bar' | 'food' | 'clothes' | 'garage' | 'stand'

export type Voice = 'pistol' | 'heavy' | 'magnum' | 'shotgun' | 'rifle' | 'sharp' | 'cannon' | 'thump' | 'rocket'

interface Shot {
  label: string
  price: number
  rack: 'Pistols' | 'Submachine guns' | 'Shotguns' | 'Rifles' | 'Snipers' | 'Machine guns' | 'Launchers'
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
  pierce?: number
  scope?: number
  strip?: boolean
  launch?: { speed: number; drop: number; reach: number }
}

export const SHOTS: Record<Gun, Shot> = {
  m1911: { label: 'Colt M1911', price: 250, rack: 'Pistols', voice: 'heavy', damage: 110, reach: 70, wait: 0.16, pellets: 1, spread: 0.014, clip: 7, spare: 84, reload: 1.5, feed: 'mag', racks: null, auto: false, kick: 0.028 },
  glock: { label: 'Glock 17', price: 550, rack: 'Pistols', voice: 'pistol', damage: 70, reach: 70, wait: 0.13, pellets: 1, spread: 0.013, clip: 17, spare: 170, reload: 1.45, feed: 'mag', racks: null, auto: false, kick: 0.016 },
  beretta: { label: 'Beretta 93R', price: 800, rack: 'Pistols', voice: 'pistol', damage: 50, reach: 70, wait: 0.34, pellets: 1, spread: 0.016, clip: 20, spare: 160, reload: 1.55, feed: 'mag', racks: null, auto: false, kick: 0.011, burst: 3 },
  python: { label: 'Colt Python .357', price: 1000, rack: 'Pistols', voice: 'magnum', damage: 300, reach: 90, wait: 0.42, pellets: 1, spread: 0.01, clip: 6, spare: 60, reload: 2.8, feed: 'cylinder', racks: null, auto: false, kick: 0.05 },
  eagle: { label: 'Desert Eagle .50', price: 1500, rack: 'Pistols', voice: 'magnum', damage: 260, reach: 90, wait: 0.32, pellets: 1, spread: 0.016, clip: 7, spare: 63, reload: 1.7, feed: 'mag', racks: null, auto: false, kick: 0.06, pierce: 2 },
  uzi: { label: 'Uzi', price: 1700, rack: 'Submachine guns', voice: 'pistol', damage: 62, reach: 55, wait: 0.1, pellets: 1, spread: 0.03, clip: 32, spare: 256, reload: 1.9, feed: 'mag', racks: 'L', auto: true, kick: 0.0065 },
  mp40: { label: 'MP 40', price: 2100, rack: 'Submachine guns', voice: 'pistol', damage: 85, reach: 65, wait: 0.12, pellets: 1, spread: 0.022, clip: 32, spare: 256, reload: 2.0, feed: 'mag', racks: 'L', auto: true, kick: 0.007 },
  thompson: { label: 'Thompson M1A1', price: 2500, rack: 'Submachine guns', voice: 'heavy', damage: 95, reach: 65, wait: 0.086, pellets: 1, spread: 0.027, clip: 30, spare: 240, reload: 2.0, feed: 'mag', racks: 'R', auto: true, kick: 0.0095 },
  mp5: { label: 'MP5', price: 2800, rack: 'Submachine guns', voice: 'pistol', damage: 92, reach: 75, wait: 0.075, pellets: 1, spread: 0.018, clip: 30, spare: 240, reload: 2.1, feed: 'mag', racks: 'L', auto: true, kick: 0.0055 },
  ppsh: { label: 'PPSh-41', price: 3400, rack: 'Submachine guns', voice: 'pistol', damage: 66, reach: 60, wait: 0.062, pellets: 1, spread: 0.034, clip: 71, spare: 355, reload: 2.7, feed: 'mag', racks: 'R', auto: true, kick: 0.007 },
  coach: { label: 'Double barrel', price: 900, rack: 'Shotguns', voice: 'shotgun', damage: 62, reach: 22, wait: 0.28, pellets: 10, spread: 0.095, clip: 2, spare: 40, reload: 2.0, feed: 'break', racks: null, auto: false, kick: 0.078 },
  trench: { label: 'M1897 Trench Gun', price: 1800, rack: 'Shotguns', voice: 'shotgun', damage: 64, reach: 28, wait: 0.78, pellets: 9, spread: 0.065, clip: 6, spare: 54, reload: 0.44, feed: 'shell', racks: 'L', auto: false, kick: 0.055 },
  aa12: { label: 'AA-12', price: 5200, rack: 'Shotguns', voice: 'shotgun', damage: 56, reach: 26, wait: 0.2, pellets: 8, spread: 0.058, clip: 20, spare: 100, reload: 2.5, feed: 'mag', racks: 'L', auto: true, kick: 0.028 },
  kar98: { label: 'Kar98k', price: 600, rack: 'Rifles', voice: 'rifle', damage: 420, reach: 180, wait: 1.2, pellets: 1, spread: 0.018, clip: 5, spare: 60, reload: 0.6, feed: 'top', racks: 'R', auto: false, kick: 0.048, strip: true },
  winchester: { label: 'Winchester 1894', price: 1250, rack: 'Rifles', voice: 'rifle', damage: 400, reach: 130, wait: 0.62, pellets: 1, spread: 0.018, clip: 7, spare: 70, reload: 0.42, feed: 'shell', racks: 'R', auto: false, kick: 0.04 },
  garand: { label: 'M1 Garand', price: 2300, rack: 'Rifles', voice: 'rifle', damage: 230, reach: 150, wait: 0.17, pellets: 1, spread: 0.016, clip: 8, spare: 96, reload: 1.75, feed: 'clip', racks: null, auto: false, kick: 0.032 },
  stg44: { label: 'StG 44', price: 3700, rack: 'Rifles', voice: 'rifle', damage: 132, reach: 110, wait: 0.11, pellets: 1, spread: 0.022, clip: 30, spare: 240, reload: 2.3, feed: 'mag', racks: 'L', auto: true, kick: 0.01 },
  ak47: { label: 'AK-47', price: 4300, rack: 'Rifles', voice: 'rifle', damage: 145, reach: 110, wait: 0.1, pellets: 1, spread: 0.026, clip: 30, spare: 240, reload: 2.2, feed: 'mag', racks: 'R', auto: true, kick: 0.0125 },
  m4: { label: 'M4A1', price: 4700, rack: 'Rifles', voice: 'sharp', damage: 112, reach: 115, wait: 0.075, pellets: 1, spread: 0.02, clip: 30, spare: 240, reload: 2.2, feed: 'mag', racks: null, auto: true, kick: 0.0072 },
  aug: { label: 'Steyr AUG', price: 6000, rack: 'Rifles', voice: 'sharp', damage: 158, reach: 125, wait: 0.086, pellets: 1, spread: 0.016, clip: 30, spare: 270, reload: 2.4, feed: 'mag', racks: 'L', auto: true, kick: 0.0075 },
  remington: { label: 'Remington 700', price: 3000, rack: 'Snipers', voice: 'rifle', damage: 800, reach: 240, wait: 1.25, pellets: 1, spread: 0.024, clip: 5, spare: 50, reload: 0.6, feed: 'top', racks: 'R', auto: false, kick: 0.056, pierce: 2, scope: 14 },
  barrett: { label: 'Barrett M82', price: 9000, rack: 'Snipers', voice: 'cannon', damage: 1500, reach: 280, wait: 0.6, pellets: 1, spread: 0.03, clip: 10, spare: 50, reload: 3.0, feed: 'mag', racks: 'R', auto: false, kick: 0.088, pierce: 5, scope: 9 },
  bar1918: { label: 'BAR M1918', price: 5500, rack: 'Machine guns', voice: 'rifle', damage: 225, reach: 130, wait: 0.12, pellets: 1, spread: 0.024, clip: 20, spare: 200, reload: 2.3, feed: 'mag', racks: 'L', auto: true, kick: 0.015 },
  mg42: { label: 'MG 42', price: 7500, rack: 'Machine guns', voice: 'rifle', damage: 150, reach: 120, wait: 0.05, pellets: 1, spread: 0.03, clip: 100, spare: 400, reload: 4.4, feed: 'belt', racks: 'R', auto: true, kick: 0.0095 },
  m60: { label: 'M60', price: 8200, rack: 'Machine guns', voice: 'rifle', damage: 210, reach: 130, wait: 0.109, pellets: 1, spread: 0.03, clip: 100, spare: 400, reload: 5.4, feed: 'belt', racks: 'R', auto: true, kick: 0.012 },
  m79: { label: 'M79 Thumper', price: 6500, rack: 'Launchers', voice: 'thump', damage: 900, reach: 0, wait: 0.3, pellets: 1, spread: 0.012, clip: 1, spare: 18, reload: 2.0, feed: 'break', racks: null, auto: false, kick: 0.06, launch: { speed: 46, drop: 9.8, reach: 6.5 } },
  bazooka: { label: 'M1A1 Bazooka', price: 8600, rack: 'Launchers', voice: 'rocket', damage: 1700, reach: 0, wait: 0.5, pellets: 1, spread: 0.012, clip: 1, spare: 8, reload: 3.3, feed: 'rear', racks: null, auto: false, kick: 0.05, launch: { speed: 62, drop: 3, reach: 9 } },
  rpg7: { label: 'RPG-7', price: 9800, rack: 'Launchers', voice: 'rocket', damage: 2200, reach: 0, wait: 0.5, pellets: 1, spread: 0.012, clip: 1, spare: 8, reload: 3.1, feed: 'front', racks: null, auto: false, kick: 0.055, launch: { speed: 80, drop: 1.6, reach: 10 } },
}

export const BLOWS: Record<Melee, { label: string; damage: number; reach: number }> = {
  knife: { label: 'Knife', damage: 160, reach: 2.1 },
  bat: { label: 'Bat', damage: 360, reach: 2.5 },
  crowbar: { label: 'Crowbar', damage: 700, reach: 2.4 },
}

export type Thrown = 'frag' | 'flash'
export const THROWN: Record<Thrown, string> = { frag: 'Grenade', flash: 'Flashbang' }
export const CARRY = 4
export const DISGUISE = 45

export const PERKS: Record<Perk, string> = { tough: 'Double health', quick: 'Fast reload', rapid: 'Rapid fire', wind: 'Long sprint', numb: 'A third less damage' }

export const REWARD = { hit: 10, kill: 60, head: 100, melee: 130 }
export const BOX = 950

export interface Good {
  label: string
  price: number
  detail: string
  gun?: Gun
  melee?: Melee
  perk?: Perk
  thrown?: Thrown
  revive?: boolean
  heal?: number
  boards?: number
  tune?: boolean
  disguise?: boolean
}

const power = ({ damage, pellets, burst, launch, pierce, auto, scope }: Shot) => [
  launch ? `Blast, ${launch.reach} m` : `${burst || pellets > 1 ? `${burst ?? pellets} × ` : ''}${damage.toLocaleString('en-US')} damage`,
  auto ? 'automatic' : '',
  scope ? 'scope' : '',
  pierce ? `through ${pierce} cops` : '',
].filter(Boolean).join(', ')

const RACK: Good[] = GUNS.map((gun) => ({ label: SHOTS[gun].label, price: SHOTS[gun].price, detail: `${power(SHOTS[gun])}, ${SHOTS[gun].clip} round${SHOTS[gun].clip > 1 ? 's' : ''}`, gun }))
const FRAG: Good = { label: 'Grenade', price: 250, detail: 'Blast, 7 m', thrown: 'frag' }
const FLASH: Good = { label: 'Flashbang', price: 200, detail: 'Blinds cops 6 s', thrown: 'flash' }
const TUNE: Good = { label: 'Gunsmith', price: 5000, detail: 'Double damage, gun in hand', tune: true }

const BAT: Good = { label: 'Bat', price: 750, detail: '360 damage', melee: 'bat' }
const SHOES: Good = { label: 'Running shoes', price: 2000, detail: PERKS.wind, perk: 'wind' }
const LUMBER: Good = { label: 'Lumber', price: 150, detail: 'One barricade', boards: 1 }

const SOLD: Record<Trade, Good[]> = {
  guns: [FRAG, FLASH, { label: 'Speed loader', price: 2000, detail: PERKS.rapid, perk: 'rapid' }],
  sport: [BAT, SHOES],
  tools: [LUMBER, { label: 'Crowbar', price: 2000, detail: '700 damage', melee: 'crowbar' }],
  furniture: [{ label: 'Table and shelves', price: 250, detail: 'Two barricades', boards: 2 }],
  pawn: [FLASH, BAT],
  medicine: [
    { label: 'Bandages', price: 150, detail: 'Full health', heal: 200 },
    { label: 'First aid kit', price: 1500, detail: 'One revive', revive: true },
  ],
  meals: [
    { label: 'Meal', price: 100, detail: 'Full health', heal: 200 },
    { label: 'Big meal', price: 2500, detail: PERKS.tough, perk: 'tough' },
  ],
  coffee: [
    { label: 'Pastry', price: 50, detail: '+50 health', heal: 50 },
    { label: 'Coffee', price: 3000, detail: PERKS.quick, perk: 'quick' },
  ],
  bar: [{ label: 'Stiff drink', price: 2000, detail: PERKS.numb, perk: 'numb' }],
  food: [
    { label: 'Snack', price: 50, detail: '+50 health', heal: 50 },
    { label: 'Energy drink', price: 2000, detail: PERKS.wind, perk: 'wind' },
  ],
  clothes: [{ label: 'New outfit', price: 400, detail: `Disguise, ${DISGUISE} s, until you attack`, disguise: true }],
  garage: [{ ...LUMBER, label: 'Old door' }, BAT],
  stand: [{ label: 'Lemonade', price: 40, detail: '+50 health', heal: 50 }],
}

export const TRADES: Record<Trade, { label: string; color: string; gear: boolean }> = {
  guns: { label: 'Guns', color: '#17507f', gear: true },
  sport: { label: 'Sports and shoes', color: '#4f93c9', gear: true },
  pawn: { label: 'Secondhand', color: '#111417', gear: true },
  tools: { label: 'Hardware', color: '#b4581c', gear: true },
  furniture: { label: 'Furniture', color: '#e0a13a', gear: true },
  medicine: { label: 'Pharmacy', color: '#1c7a55', gear: true },
  meals: { label: 'Restaurant', color: '#7a5b2b', gear: false },
  coffee: { label: 'Coffee', color: '#a8763e', gear: false },
  bar: { label: 'Bar', color: '#8a2f3c', gear: false },
  food: { label: 'Groceries', color: '#c2447c', gear: false },
  clothes: { label: 'Clothes', color: '#5b4a9c', gear: false },
  garage: { label: 'Garage sale', color: '#c97a4a', gear: false },
  stand: { label: 'Lemonade', color: '#d9c22e', gear: false },
}

const listed = (trades: Partial<Record<Trade, string>>) => new Map(Object.entries(trades).flatMap(([trade, kinds]) => kinds.split(' ').map((kind) => [kind, trade as Trade] as const)))

const EXACT = listed({
  guns: 'gun_and_ammo_store hunting_and_fishing_store gun_store',
  sport: 'sporting_goods_store outdoor_store shoe_store bike_store ski_and_snowboard_store skate_store',
  tools: 'hardware_store building_supply_store auto_parts_store tire_shop',
  furniture: 'furniture_store home_goods_store mattress_store appliance_store',
  pawn: 'pawn_shop second_hand_store antique_store flea_market auction_house',
  medicine: 'pharmacy drug_store medical_supply_store',
  bar: 'liquor_store beer_wine_spirits_store',
  food: 'grocery_store asian_grocery_store international_grocery_store health_food_store specialty_foods_store produce_store butcher_shop seafood_market',
  clothes: 'clothing_store womens_clothing_store mens_clothing_store fashion_boutique second_hand_clothing_store hat_store fashion_and_apparel_store',
})

const BROAD = listed({
  tools: 'vehicle_parts_store',
  medicine: 'pharmacy_and_drug_store',
  food: 'gas_station fueling_station convenience_store market farmers_market',
  meals: 'restaurant casual_eatery fast_food_restaurant food_truck_stand',
  coffee: 'cafe coffee_shop',
  bar: 'bar brewery',
})

export function tradeOf(kind: string | null, what: string | null = null) {
  return EXACT.get(what ?? '') ?? BROAD.get(kind ?? '') ?? null
}

const NEARBY = 26
const SELLERS = 14
const CHEAP = 1500
const LIKELY: Trade[] = ['guns', 'pawn', 'sport', 'tools', 'garage', 'furniture']

interface Stocked {
  trade: Trade
  door: [number, number]
  goods: Good[]
}

export function shuffled<T>(items: readonly T[], luck: () => number) {
  const all = [...items]
  for (let i = all.length - 1; i > 0; i--) {
    const k = Math.floor(luck() * (i + 1))
    ;[all[i], all[k]] = [all[k], all[i]]
  }
  return all
}

export function shelve(shops: Stocked[], from: [number, number], reached: (door: [number, number]) => boolean = () => true, luck: () => number = Math.random) {
  const away = ({ door }: Stocked) => Math.hypot(door[0] - from[0], door[1] - from[1])
  for (const shop of shops) shop.goods = [...SOLD[shop.trade]]
  const open = shops.filter(({ door }) => reached(door))
  const near = [...(open.length ? open : shops)].sort((a, b) => away(a) - away(b))
  if (!near.length) return
  const likely = near.filter(({ trade }) => LIKELY.includes(trade)).slice(0, NEARBY)
  const others = near.filter(({ trade }) => !LIKELY.includes(trade)).slice(0, NEARBY)
  const sellers = [...shuffled(likely, luck), ...shuffled(others, luck)].slice(0, SELLERS)
  const deal = (good: Good, to: Stocked[]) => {
    const missing = to.filter(({ goods }) => !goods.includes(good))
    const count = ({ goods, trade }: Stocked) => goods.filter(({ gun }) => gun).length / (trade === 'guns' ? 3 : 1)
    const least = Math.min(...missing.map(count))
    shuffled(missing.filter((shop) => count(shop) === least), luck)[0]?.goods.push(good)
  }
  const first = [...sellers].sort((a, b) => away(a) - away(b)).slice(0, 2)
  deal(RACK[0], first)
  for (const good of shuffled(RACK.slice(1), luck)) deal(good, sellers)
  for (const good of shuffled(RACK.filter(({ price }) => price < CHEAP), luck)) deal(good, sellers)
  for (const good of [...SOLD.guns, TUNE]) if (!near.some(({ goods }) => goods.includes(good))) deal(good, sellers)
  const order = (good: Good) => (good.gun ? RACK.indexOf(good) : RACK.length)
  for (const { goods } of sellers) goods.sort((a, b) => order(a) - order(b))
}

export function stock(goods: Good[], carried: Gun[]) {
  if (!goods.some(({ gun }) => gun)) return goods
  return [...goods, ...RACK.filter((good) => carried.includes(good.gun!) && !goods.includes(good))]
}

const odds = (gun: Gun) => (gun === 'm1911' ? 0 : SHOTS[gun].launch ? 2 : SHOTS[gun].price > 7000 ? 3 : 5)

const zero = () => Object.fromEntries(GUNS.map((gun) => [gun, 0])) as Record<Gun, number>

export class Pockets {
  money = 500
  health = 100
  guns: Gun[] = []
  held: Gun | null = null
  melee: Melee = 'knife'
  thrown: Record<Thrown, number> = { frag: 0, flash: 0 }
  loaded = zero()
  spare = zero()
  tuned = new Set<Gun>()
  perks = new Set<Perk>()
  revive = false
  boards = 1
  disguise = 0

  get most() {
    return this.perks.has('tough') ? 200 : 100
  }

  take(gun: Gun) {
    if (!this.guns.includes(gun)) {
      if (this.guns.length < 2) this.guns.push(gun)
      else {
        const old = this.held ?? this.guns[0]
        this.tuned.delete(old)
        this.guns[this.guns.indexOf(old)] = gun
      }
    }
    this.held = gun
    this.loaded[gun] = SHOTS[gun].clip
    this.spare[gun] = SHOTS[gun].spare
  }

  refill() {
    for (const gun of this.guns) this.spare[gun] = SHOTS[gun].spare
  }

  offer(good: Good): { label: string; price: number; detail: string; blocked: string | null } {
    const ammo = good.gun && this.guns.includes(good.gun)
    const price = ammo ? good.price / 2 : good.price
    const owned = (good.tune && this.held && this.tuned.has(this.held)) || (good.melee && BLOWS[this.melee].damage >= BLOWS[good.melee].damage) || (good.perk && this.perks.has(good.perk)) || (good.revive && this.revive) || (good.disguise && this.disguise > 0)
    const full = (ammo && this.spare[good.gun!] >= SHOTS[good.gun!].spare) || (good.thrown && this.thrown[good.thrown] >= CARRY)
    return {
      label: ammo ? `${good.label} ammo` : good.label,
      price,
      detail: ammo ? `${SHOTS[good.gun!].spare} rounds` : good.detail,
      blocked: good.tune && !this.held ? 'No gun' : owned ? 'Owned' : good.heal && this.health >= this.most ? 'Full health' : full ? 'Full' : price > this.money ? 'Not enough' : null,
    }
  }

  buy(good: Good) {
    const { price, blocked } = this.offer(good)
    if (blocked) return false
    this.money -= price
    if (good.gun && this.guns.includes(good.gun)) this.spare[good.gun] = SHOTS[good.gun].spare
    else if (good.gun) this.take(good.gun)
    if (good.thrown) this.thrown[good.thrown]++
    if (good.tune && this.held) this.tuned.add(this.held)
    if (good.melee) this.melee = good.melee
    if (good.perk) this.perks.add(good.perk)
    if (good.perk === 'tough') this.health = this.most
    if (good.revive) this.revive = true
    if (good.heal) this.health = Math.min(this.most, this.health + good.heal)
    if (good.boards) this.boards += good.boards
    if (good.disguise) this.disguise = DISGUISE
    return true
  }

  mystery(luck = Math.random()): Gun | null {
    if (this.money < BOX) return null
    this.money -= BOX
    const fresh = GUNS.filter((gun) => !this.guns.includes(gun))
    let left = luck * fresh.reduce((sum, gun) => sum + odds(gun), 0)
    return fresh.find((gun) => (left -= odds(gun)) < 0) ?? 'thompson'
  }

  reload(gun: Gun, most = Infinity) {
    const moved = Math.min(most, SHOTS[gun].clip - this.loaded[gun], this.spare[gun])
    this.loaded[gun] += moved
    this.spare[gun] -= moved
    return moved
  }

  rise() {
    if (!this.revive) return false
    this.revive = false
    this.perks.clear()
    this.health = this.most
    return true
  }
}
