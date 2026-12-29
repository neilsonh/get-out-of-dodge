import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wave } from './rounds.ts'
import { arm, ARMED, BOX, CAN, GUNS, HEAVY, Pockets, RACK, REFILL, REWARD, ROOM, shelve, SHOTS, stock, TANK, tradeOf, TRADES, type Good, type Gun, type Headline, type Trade } from './goods.ts'
import { RARE } from './rare.ts'
import { isOdd } from './oddments.ts'
import { STORE_TOP } from './run.ts'

const RACKED = RACK.map(({ gun }) => gun!)
const LADDER = [...RACK].sort((a, b) => a.price - b.price).map(({ label }) => label)

const town = (...trades: Trade[]) => {
  const shops = trades.map((trade, i) => ({ trade, door: [i * 10, 0] as [number, number], goods: [] as Good[] }))
  shelve(shops, [0, 0])
  return shops
}
const guns = (shops: { goods: Good[] }[]) => new Set(shops.flatMap(({ goods }) => goods.flatMap(({ gun }) => gun ?? [])))
const find = (trade: Trade, label: string) => [...RACK, ...town(trade).flatMap(({ goods }) => goods)].find((good) => good.label === label)!

const LUCK = Array.from({ length: 20 }, (_, seed) => {
  let state = seed + 1
  return () => (state = (state * 16807) % 2147483647) / 2147483647
})

test('each store carries only guns it would really have', () => {
  for (const luck of LUCK) {
    const shops = town('guns', 'outdoors', 'mart', 'pawn', 'army', 'meals', 'gas', 'tools')
    shelve(shops, [0, 0], undefined, luck)
    const racks = (trade: Trade) => new Set(shops.find((shop) => shop.trade === trade)!.goods.flatMap(({ gun }) => (gun ? SHOTS[gun].rack : [])))
    assert.deepEqual([...racks('mart')].filter((rack) => !['Pistols', 'Shotguns', 'Rifles'].includes(rack)), [])
    assert.ok(racks('army').has('Launchers') || racks('army').has('Machine guns'))
    for (const trade of ['guns', 'outdoors', 'mart', 'pawn'] as Trade[]) assert.ok(!racks(trade).has('Launchers') && !racks(trade).has('Machine guns'))
    for (const trade of ['meals', 'gas'] as Trade[]) assert.equal(racks(trade).size, 0)
    assert.deepEqual([...racks('tools')], ['Tools'])
  }
})

test('no single town without an army post has everything', () => {
  const shops = town(...(Array(12).fill('guns') as Trade[]), ...(Array(12).fill('outdoors') as Trade[]))
  assert.ok(guns(shops).size < GUNS.length)
})

test('every town has the first pistol within reach', () => {
  for (const trades of [['meals', 'bar'], ['stand'], ['meals', 'used', 'guns'], ['mart']] as Trade[][]) {
    const shops = town('garage', ...trades)
    shelve(shops, [0, 0], ([x]) => x > 0)
    assert.ok(shops.slice(1).some(({ goods }) => goods.some(({ gun }) => gun === 'm1911')))
  }
})

test('any shop with guns sells ammo for the ones carried', () => {
  const few = RACK.filter(({ gun }) => gun === 'glock')
  assert.deepEqual(stock(few, ['glock', 'ak47']).map(({ gun }) => gun), ['glock', 'ak47'])
  assert.equal(stock([], ['glock']).length, 0)
})

test('a store sells what that exact kind of store would have', () => {
  assert.equal(tradeOf('hardware_home_and_garden_store', 'furniture_store'), 'furniture')
  assert.equal(tradeOf('hardware_home_and_garden_store', 'hardware_store'), 'tools')
  assert.equal(tradeOf('specialty_store', 'gun_and_ammo_store'), 'guns')
  assert.equal(tradeOf('fashion_and_apparel_store', 'jewelry_store'), null)
  assert.equal(tradeOf('restaurant', 'pizza_restaurant'), 'meals')
})

test('real store names decide who sells guns', () => {
  const field = (name: string) => tradeOf('sporting_goods_store', 'hunting_and_fishing_store', name)
  assert.deepEqual(['Sonora Fly Company', 'The Next Eddy', 'Broadway Bait Rod & Gun', 'The Sportsman'].map(field), ['sport', 'sport', 'outdoors', 'outdoors'])
  assert.equal(tradeOf('specialty_store', 'gun_and_ammo_store', 'Combat Junkies Airsoft'), 'sport')
  assert.equal(tradeOf('department_store', 'department_store', 'Walmart Supercenter'), 'mart')
  assert.equal(tradeOf('shopping', 'shopping', 'Walmart'), null)
  assert.equal(tradeOf('sporting_goods_store', 'sporting_goods_store', "Cabela's"), 'outdoors')
  assert.equal(tradeOf('military_site', 'military_site', 'Montana National Guard Armory'), 'army')
  assert.equal(tradeOf('military_site', 'military_site', 'Army Reserve Recruiting'), null)
  assert.deepEqual(['Alameda Army Navy Surplus', 'Action Military Surplus'].map((name) => tradeOf('sporting_goods_store', 'sporting_goods_store', name)), ['surplus', 'surplus'])
  assert.equal(tradeOf('specialty_store', 'military_surplus_store', 'United Salvage Corporation'), null)
  assert.equal(tradeOf('gas_station', 'gas_station', 'Shell'), 'gas')
  assert.deepEqual(['Target', 'SuperTarget', "Macy's", "Dick's Sporting Goods"].map((name) => tradeOf('department_store', 'department_store', name)), ['mart', 'mart', 'clothes', 'outdoors'])
  assert.deepEqual(['Big 5 Sporting Goods', 'Academy Sports + Outdoors', 'Target Sports'].map((name) => tradeOf('sporting_goods_store', 'sporting_goods_store', name)), ['outdoors', 'outdoors', 'sport'])
})

test('gas costs money and stops when the car or the can is full or the money runs out', () => {
  const pockets = new Pockets()
  const car = { gas: TANK - 1.4 }
  assert.deepEqual([pockets.pump(car, 20), pockets.pump(car, 20)], [true, false])
  assert.equal(pockets.money, 480)
  assert.equal(pockets.pump(null, 20), false)
  Object.assign(pockets, { can: 0, money: 60 })
  while (pockets.pump(null, 20));
  assert.deepEqual([pockets.can, pockets.money], [3, 0])
  pockets.money = 5000
  while (pockets.pump(null, 20));
  assert.equal(pockets.can, CAN)
})

test('everything in the pack shares its room, and a bigger pack holds more', () => {
  const pockets = Object.assign(new Pockets(), { money: 99999, boards: 0 })
  const buy = (trade: Trade, label: string) => pockets.buy(find(trade, label))
  assert.ok(buy('gas', 'Gas can'))
  assert.equal(pockets.used, 2)
  assert.equal(pockets.offer(find('gas', 'Gas can')).blocked, 'Owned')
  for (let i = 0; i < 3; i++) assert.ok(buy('surplus', 'Grenade'))
  assert.ok(buy('furniture', 'Table and shelves'))
  assert.equal(pockets.used, ROOM - 1)
  assert.equal(pockets.offer(find('furniture', 'Table and shelves')).blocked, 'Full')
  assert.ok(buy('outdoors', 'Big pack'))
  assert.ok(buy('furniture', 'Table and shelves'))
})

test('ammo is priced by how much is missing, up to a limit', () => {
  const pockets = Object.assign(new Pockets(), { money: 99999 })
  pockets.take('rpg7')
  pockets.spare.rpg7 = 0
  assert.equal(pockets.offer(find('guns', 'RPG-7')).price, REFILL)
  pockets.spare.rpg7 = SHOTS.rpg7.spare / 2
  assert.equal(pockets.offer(find('guns', 'RPG-7')).price, REFILL / 2)
})

test('furniture becomes barricades', () => {
  const pockets = new Pockets()
  assert.equal(pockets.buy(find('furniture', 'Table and shelves')), true)
  assert.equal(pockets.boards, 3)
})

test('a gun already carried sells ammo by the share missing until it is full', () => {
  const pockets = new Pockets()
  const shotgun = find('guns', 'M1897 Trench Gun')
  pockets.money = 1800
  assert.equal(pockets.buy(shotgun), true)
  assert.deepEqual([pockets.money, pockets.held], [0, 'trench'])
  assert.equal(pockets.offer(shotgun).blocked, 'Full')
  pockets.money = 850
  pockets.spare.trench = 3
  assert.equal(pockets.buy(shotgun), true)
  assert.deepEqual([pockets.money, pockets.spare.trench], [0, SHOTS.trench.spare])
})

test('only two guns are carried and a third replaces the one in hand', () => {
  const pockets = new Pockets()
  pockets.take('m1911')
  pockets.take('kar98')
  pockets.held = 'm1911'
  pockets.take('mp40')
  assert.deepEqual(pockets.guns, ['mp40', 'kar98'])
})

test('you start with a knife and no gun', () => {
  const pockets = new Pockets()
  assert.deepEqual([pockets.melee, pockets.held, pockets.guns.length], ['knife', null, 0])
  assert.equal(pockets.offer({ label: 'Pack-a-Punch', price: 0, detail: '', tune: true }).blocked, 'No gun')
})

test('any gun can be bought first, with money the only limit', () => {
  for (const label of LADDER) {
    const pockets = new Pockets()
    const good = find('guns', label)
    pockets.money = good.price - 1
    assert.equal(pockets.buy(good), false)
    pockets.money = good.price
    assert.equal(pockets.buy(good), true)
    assert.equal(pockets.held, good.gun)
  }
})

test('the mystery box costs money and never gives a gun already carried or the starter pistol', () => {
  for (let luck = 0; luck < 1; luck += 0.05) {
    const pockets = new Pockets()
    pockets.take('kar98')
    pockets.money = 950
    const expected = pockets.prize(luck)
    const prize = pockets.mystery(luck)
    assert.equal(prize, expected)
    assert.ok(prize && prize !== 'kar98' && prize !== 'm1911')
    assert.equal(pockets.money, 0)
    assert.equal(pockets.mystery(luck), null)
  }
})

test('army guns are a long shot from the mystery box', () => {
  const prizes = Array.from({ length: 1000 }, (_, i) => new Pockets().mystery(i / 1000))
  assert.equal(prizes[0], null)
  const drawn = Array.from({ length: 1000 }, (_, i) => Object.assign(new Pockets(), { money: 950 }).mystery(i / 1000)!)
  const heavy = drawn.filter((gun) => gun !== 'uniform' && ['Launchers', 'Machine guns'].includes(SHOTS[gun].rack)).length
  assert.ok(heavy > 20 && heavy < 80)
})

test('the space heater comes only from the mystery box, about three spins in a hundred', () => {
  const drawn = (pockets: () => Pockets) => Array.from({ length: 1000 }, (_, i) => pockets().prize(i / 1000)).filter((gun) => gun === 'heater').length
  assert.equal(drawn(() => new Pockets()), RARE.heater * 1000)
  const owner = new Pockets()
  owner.take('heater')
  assert.equal(drawn(() => owner), 0)
  assert.ok(!RACKED.includes('heater'))
  for (const trade of EVERY) for (const luck of LUCK) assert.ok(!arm(trade, () => luck).some(({ gun }) => gun === 'heater'), trade)
  assert.ok(!stock([...RACK], ['heater']).some(({ gun }) => gun === 'heater'))
  owner.tuned.add('heater')
  assert.ok(owner.worth('heater') < 5000)
  owner.tuned.clear()
  assert.ok(owner.worth('heater') < BOX)
})

test('the police uniform comes from the mystery box, about five spins in a hundred, and never twice at once', () => {
  const drawn = (pockets: Pockets) => Array.from({ length: 1000 }, (_, i) => pockets.prize(i / 1000)).filter((prize) => prize === 'uniform').length
  const pockets = new Pockets()
  assert.equal(drawn(pockets), RARE.uniform * 1000)
  pockets.uniform = true
  assert.equal(drawn(pockets), 0)
  for (const trade of EVERY) for (const luck of LUCK) assert.ok(!town(trade).some(({ goods }) => goods.some(({ label }) => /uniform/i.test(label))), trade + luck())
})

test('nothing refills the space heater', () => {
  const pockets = new Pockets()
  pockets.money = 1e6
  pockets.take('heater')
  assert.deepEqual([pockets.loaded.heater, pockets.spare.heater], [20, 40])
  pockets.loaded.heater = 1
  pockets.spare.heater = 2
  pockets.refill()
  pockets.take('heater')
  assert.ok(pockets.buy({ label: 'Pack-a-Punch', price: 5000, detail: '', tune: true }))
  assert.deepEqual([pockets.loaded.heater, pockets.spare.heater, pockets.clip('heater'), pockets.full('heater')], [1, 2, 20, 40])
})

test('grenades stop at the carry limit', () => {
  const pockets = new Pockets()
  pockets.money = 5000
  for (let i = 0; i < 4; i++) assert.equal(pockets.buy(find('surplus', 'Grenade')), true)
  assert.equal(pockets.offer(find('surplus', 'Grenade')).blocked, 'Full')
})

test('reloading never creates rounds', () => {
  const pockets = new Pockets()
  Object.assign(pockets.loaded, { glock: 15 })
  Object.assign(pockets.spare, { glock: 2 })
  pockets.reload('glock')
  assert.deepEqual([pockets.loaded.glock, pockets.spare.glock], [17, 0])
})

test('a second life revives once and costs the perks', () => {
  const pockets = new Pockets()
  pockets.perks.add('tough')
  pockets.revive = true
  pockets.health = 0
  assert.equal(pockets.rise(), true)
  assert.deepEqual([pockets.health, pockets.perks.size], [100, 0])
  assert.equal(pockets.rise(), false)
})

test('each better gun takes more rounds to afford, and the best takes many', () => {
  const saved = (round: number) => {
    let money = 500
    for (let i = 1; i <= round; i++) money += wave(i).count * (REWARD.kill + REWARD.hit * 3) + 200
    return money
  }
  const first = (label: string) => {
    const { price } = find('guns', label)
    let round = 0
    while (saved(round) < price) round++
    return round
  }
  const prices = LADDER.map((label) => find('guns', label).price)
  assert.deepEqual(prices, [...new Set(prices)].sort((a, b) => a - b))
  assert.deepEqual([first(LADDER[0]), first(LADDER[1])], [0, 1])
  assert.ok(first(LADDER.at(-1)!) >= 5 && first(LADDER.at(-1)!) <= 11)
})

test('there are several of every kind of gun, up to rocket launchers', () => {
  const racks = new Map<string, number>()
  for (const gun of GUNS) racks.set(SHOTS[gun].rack, (racks.get(SHOTS[gun].rack) ?? 0) + 1)
  assert.equal(racks.size, 9)
  for (const [rack, count] of racks) assert.ok(count >= 2, rack)
  assert.ok(GUNS.some((gun) => SHOTS[gun].voice === 'rocket'))
})

test('a punched gun hits twice as hard, holds more and goes back to normal once dropped', () => {
  const pockets = new Pockets()
  pockets.money = 5000
  pockets.take('glock')
  pockets.loaded.glock = pockets.spare.glock = 0
  assert.ok(pockets.buy({ label: 'Pack-a-Punch', price: 5000, detail: '', tune: true }))
  assert.deepEqual([pockets.force('glock'), pockets.loaded.glock], [SHOTS.glock.damage * 2, 26])
  assert.ok(pockets.spare.glock > SHOTS.glock.spare && pockets.name('glock') !== SHOTS.glock.label)
  pockets.take('ak47')
  pockets.held = 'glock'
  pockets.take('m4')
  assert.deepEqual([pockets.force('glock'), pockets.clip('glock')], [SHOTS.glock.damage, SHOTS.glock.clip])
})

test('every gun has its own punched name', () => {
  const pockets = new Pockets()
  for (const gun of GUNS) pockets.tuned.add(gun)
  assert.equal(new Set(GUNS.map((gun) => pockets.name(gun))).size, GUNS.length)
  for (const gun of GUNS) assert.equal(pockets.full(gun) % pockets.clip(gun), 0, gun)
})

test('only one nuke fits in the pack', () => {
  const pockets = new Pockets()
  pockets.money = 1e6
  const nuke = { label: 'Nuke', price: 15000, detail: '', thrown: 'nuke' as const }
  assert.deepEqual([pockets.buy(nuke), pockets.buy(nuke), pockets.thrown.nuke], [true, false, 1])
})

test('an outfit hides you for ten seconds at the same price', () => {
  const pockets = new Pockets()
  const outfit = town('clothes')[0].goods.find(({ disguise }) => disguise)!
  pockets.money = 400
  assert.ok(pockets.buy(outfit))
  assert.equal(pockets.disguise, 10)
  assert.equal(pockets.money, 0)
})

const EVERY = Object.keys(TRADES) as Trade[]
const sellers = (sells: (good: Good) => unknown) => {
  const shops = EVERY.map((trade, i) => ({ trade, door: [i, 0] as [number, number], goods: [] as Good[] }))
  return new Set(LUCK.flatMap((luck) => {
    shelve(shops, [0, 0], undefined, luck)
    return shops.filter(({ goods }) => goods.some(sells)).map(({ trade }) => trade)
  }))
}

test('each kind of store has one job', () => {
  const jobs: [(good: Good) => unknown, Trade[]][] = [
    [({ perk }) => perk === 'rapid' || perk === 'quick', ['guns']],
    [({ tune }) => tune, []],
    [({ perk }) => perk === 'numb', ['army', 'surplus']],
    [({ thrown }) => thrown && !['nuke', 'claymore'].includes(thrown), ['army', 'surplus']],
    [({ thrown }) => thrown === 'claymore', ['army', 'surplus', 'guns']],
    [({ thrown }) => thrown === 'nuke', ['army']],
    [({ gun }) => gun && HEAVY.includes(SHOTS[gun].rack), ['army', 'surplus']],
    [({ perk }) => perk === 'wind', ['outdoors', 'sport']],
    [({ room }) => room, ['outdoors', 'sport', 'mart']],
    [({ boards }) => boards, ['mart', 'tools', 'furniture', 'used', 'garage']],
    [({ melee }) => melee === 'crowbar', ['tools']],
    [({ revive }) => revive, ['hospital']],
    [({ stops }) => stops, ['medicine', 'hospital', 'clinic']],
    [({ perk }) => perk === 'plain', ['mart', 'clothes']],
    [({ disguise }) => disguise, ['clothes']],
    [({ can }) => can, ['gas', 'garage']],
    [({ perk }) => perk === 'tough', ['meals']],
    [({ heal }) => heal, ['mart', 'used', 'medicine', 'hospital', 'clinic', 'meals', 'coffee', 'bar', 'food', 'stand']],
    [({ gun }) => gun && gun !== 'm1911' && !isOdd(gun), ['guns', 'outdoors', 'mart', 'army', 'surplus', 'pawn']],
  ]
  for (const [sells, trades] of jobs) assert.deepEqual([...sellers(sells)].sort(), [...trades].sort(), String(sells))
})

test('a department store sells the big pack, and other clothing stores do not', () => {
  const sells = (what: string) => {
    const shop = { trade: tradeOf(null, what, 'Moon')!, what, name: 'Moon', door: [0, 0] as [number, number], goods: [] as Good[] }
    shelve([shop], [0, 0])
    return shop.goods.some(({ room }) => room)
  }
  assert.deepEqual(['department_store', 'clothing_store', 'fashion_boutique'].map(sells), [true, false, false])
})

test('secondhand things are never better than the real store', () => {
  const [old, real] = [town('used', 'garage'), town('tools', 'gas')].map((shops) => shops.flatMap(({ goods }) => goods))
  const each = ({ price, boards }: Good) => price / boards!
  assert.ok(Math.min(...old.filter(({ boards }) => boards).map(each)) >= Math.min(...real.filter(({ boards }) => boards).map(each)))
  assert.ok(old.every(({ melee }) => !melee || melee === 'bat' || melee === 'sword'))
  assert.equal(old.find(({ can }) => can)!.price, real.find(({ can }) => can)!.price)
})

test('gun stores have personalities, and stop short of the best guns', () => {
  const rolls = Array.from({ length: 1500 }, () => arm('guns', LUCK[7]))
  const only = (rack: string) => rolls.filter((goods) => goods.every(({ gun }) => SHOTS[gun!].rack === rack)).length
  const share = (goods: Good[], racks: string[]) => goods.filter(({ gun }) => racks.includes(SHOTS[gun!].rack)).length / goods.length
  assert.ok(only('Pistols') > 200)
  assert.ok(rolls.filter((goods) => share(goods, ['Rifles', 'Snipers']) > 0.6).length > 200)
  assert.ok(rolls.filter((goods) => new Set(goods.map(({ gun }) => SHOTS[gun!].rack)).size > 3).length > 200)
  const top = (trade: Trade) => Math.max(...Array.from({ length: 300 }, () => arm(trade, LUCK[6])).flatMap((goods) => goods.map(({ price }) => price)))
  assert.deepEqual([top('guns'), top('outdoors')], [STORE_TOP, STORE_TOP])
  assert.ok(top('army') > STORE_TOP && top('surplus') > STORE_TOP)
  for (const trade of Object.keys(ARMED) as Trade[]) for (let i = 0; i < 40; i++) {
    const goods = arm(trade, LUCK[8])
    assert.ok(goods.length && new Set(goods).size === goods.length)
  }
})

test('the same luck stocks the same store', () => {
  const luck = () => {
    let state = 77
    return () => (state = (state * 16807) % 2147483647) / 2147483647
  }
  assert.deepEqual(arm('guns', luck()), arm('guns', luck()))
})

test('a town with nowhere to buy a gas can gets one within reach', () => {
  const shops = town('gas', 'meals', 'bar')
  shelve(shops, [0, 0], ([x]) => x > 0)
  assert.ok(shops.slice(1).some(({ goods }) => goods.some(({ can }) => can)))
})

test('the promised gun is always there, in the best place that can be reached', () => {
  const promise = (gun: Gun, trade: Trade, name: string): Headline => ({ gun, trade, name, lon: 0, lat: 0 })
  const holder = (gun: Gun, trades: [Trade, string][], owed: Headline, reached?: (door: [number, number]) => boolean, luck = LUCK[3]) => {
    const shops = trades.map(([trade, name], i) => ({ trade, name, door: [i * 10, 0] as [number, number], goods: [] as Good[] }))
    const keeper = shelve(shops, [0, 0], reached, luck, owed)
    assert.ok(keeper?.goods.some((good) => good.gun === gun))
    return shops.filter(({ goods }) => goods.some((good) => good.gun === gun)).map(({ name }) => name)
  }
  const owed = promise('rpg7', 'guns', "Bob's Guns")
  assert.deepEqual(holder('rpg7', [['guns', 'Other'], ['guns', "Bob's Guns"]], owed), ["Bob's Guns"])
  assert.deepEqual(holder('rpg7', [['guns', "Bob's Guns"], ['meals', 'Diner'], ['pawn', 'Pawn']], owed, ([x]) => x > 0), ['Pawn'])
  assert.deepEqual(holder('rpg7', [['meals', 'Diner'], ['stand', 'Lemonade']], owed), ['Diner'])
  for (const gun of RACKED) for (const luck of LUCK) for (const trade of EVERY) assert.ok(holder(gun, [[trade, 'Only']], promise(gun, 'army', 'Fort'), undefined, luck).length)
})

test('a pawn shop buys carried guns for a share, and more once punched', () => {
  const pockets = Object.assign(new Pockets(), { money: 0 })
  pockets.take('ak47')
  pockets.take('glock')
  const plain = pockets.worth('ak47')
  pockets.tuned.add('ak47')
  assert.ok(plain > 0 && plain < SHOTS.ak47.price / 2 && pockets.worth('ak47') > plain)
  const [rifle, pistol] = pockets.sales
  assert.equal(pockets.offer(rifle).price, pockets.worth('ak47'))
  assert.equal(pockets.buy(rifle), true)
  assert.equal(pockets.money, rifle.price)
  assert.deepEqual([pockets.guns, pockets.held, pockets.tuned.size, pockets.loaded.ak47, pockets.spare.ak47], [['glock'], 'glock', 0, 0, 0])
  assert.equal(pockets.buy(rifle), false)
  assert.ok(pockets.buy(pistol))
  assert.deepEqual([pockets.guns, pockets.held, pockets.sales], [[], null, []])
})

test('mystery box guns are not worth pawning for profit', () => {
  const pockets = new Pockets()
  const prizes = Array.from({ length: 1000 }, (_, i) => Object.assign(new Pockets(), { money: BOX }).mystery(i / 1000)!)
  assert.ok(prizes.reduce((sum, prize) => sum + (prize === 'uniform' ? 0 : pockets.worth(prize)), 0) / prizes.length < BOX)
  for (const gun of GUNS) assert.ok(pockets.worth(gun) < SHOTS[gun].price)
})

test('plain clothes last, and are lost only like any other perk', () => {
  const pockets = Object.assign(new Pockets(), { money: 5000 })
  const clothes = find('clothes', 'Plain clothes')
  assert.ok(pockets.buy(clothes))
  assert.ok(pockets.perks.has('plain') && pockets.disguise === 0)
  assert.equal(pockets.offer(clothes).blocked, 'Owned')
})
