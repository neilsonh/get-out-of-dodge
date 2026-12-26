import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wave } from './rounds.ts'
import { GUNS, Pockets, REWARD, shelve, SHOTS, stock, tradeOf, type Good, type Trade } from './goods.ts'

const LADDER = [...GUNS].sort((a, b) => SHOTS[a].price - SHOTS[b].price).map((gun) => SHOTS[gun].label)

const town = (...trades: Trade[]) => {
  const shops = trades.map((trade, i) => ({ trade, door: [i * 10, 0] as [number, number], goods: [] as Good[] }))
  shelve(shops, [0, 0])
  return shops
}
const guns = (shops: { goods: Good[] }[]) => new Set(shops.flatMap(({ goods }) => goods.flatMap(({ gun }) => gun ?? [])))
const find = (trade: Trade, label: string) => town(trade, trade, trade).flatMap(({ goods }) => goods).find((good) => good.label === label)!

const LUCK = Array.from({ length: 20 }, (_, seed) => {
  let state = seed + 1
  return () => (state = (state * 16807) % 2147483647) / 2147483647
})

test('every gun is sold somewhere you can walk to, whatever shops the town has', () => {
  for (const luck of LUCK) {
    for (const trades of [['guns', 'tools', 'guns'], ['guns'], ['meals', 'bar'], ['garage', 'stand', 'garage'], Array(60).fill('meals'), Array(60).fill('tools')] as Trade[][]) {
      const shops = town(...trades)
      shelve(shops, [0, 0], ([x]) => x !== 10, luck)
      const open = shops.filter(({ door }) => door[0] !== 10)
      assert.equal(guns(open).size, GUNS.length)
      assert.ok(shops.length < 2 || !shops[1].goods.some(({ gun }) => gun))
    }
  }
})

test('only some shops sell guns, each with a few, and which ones changes every game', () => {
  const shops = () => town(...(Array(40).fill('tools') as Trade[]))
  const [one, two] = [shops(), shops()]
  shelve(one, [0, 0], undefined, LUCK[3])
  shelve(two, [0, 0], undefined, LUCK[4])
  const stocked = one.filter(({ goods }) => goods.some(({ gun }) => gun))
  assert.ok(stocked.length <= 14 && stocked.every(({ goods }) => goods.filter(({ gun }) => gun).length <= 4))
  const where = (all: typeof one, gun: string) => all.findIndex(({ goods }) => goods.some((good) => good.gun === gun))
  assert.ok(GUNS.filter((gun) => where(one, gun) !== where(two, gun)).length > GUNS.length / 2)
})

test('the pistol you can afford at the start is at one of the two closest gun sellers', () => {
  for (const luck of LUCK) {
    const shops = town(...(Array(30).fill('pawn') as Trade[]))
    shelve(shops, [0, 0], undefined, luck)
    const sellers = shops.filter(({ goods }) => goods.some(({ gun }) => gun))
    assert.ok(sellers.slice(0, 2).some(({ goods }) => goods.some(({ gun }) => gun === 'm1911')))
  }
})

test('any shop with guns sells ammo for the ones carried', () => {
  const [shop] = town('guns')
  const few = shop.goods.filter(({ gun }) => gun === 'glock')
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

test('food heals and furniture becomes barricades', () => {
  const pockets = new Pockets()
  assert.equal(pockets.buy(find('meals', 'Meal')), false)
  pockets.health = 30
  assert.equal(pockets.buy(find('meals', 'Meal')), true)
  assert.equal(pockets.health, 100)
  pockets.money = 250
  assert.equal(pockets.buy(find('furniture', 'Table and shelves')), true)
  assert.equal(pockets.boards, 3)
})

test('a gun already carried sells ammo at half price until it is full', () => {
  const pockets = new Pockets()
  const shotgun = find('guns', 'M1897 Trench Gun')
  pockets.money = 1800
  assert.equal(pockets.buy(shotgun), true)
  assert.deepEqual([pockets.money, pockets.held], [0, 'trench'])
  assert.equal(pockets.offer(shotgun).blocked, 'Full')
  pockets.money = 900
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
  assert.equal(pockets.offer({ label: 'Gunsmith', price: 0, detail: '', tune: true }).blocked, 'No gun')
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
    const prize = pockets.mystery(luck)
    assert.ok(prize && prize !== 'kar98' && prize !== 'm1911')
    assert.equal(pockets.money, 0)
    assert.equal(pockets.mystery(luck), null)
  }
})

test('grenades stop at the carry limit', () => {
  const pockets = new Pockets()
  pockets.money = 5000
  for (let i = 0; i < 4; i++) assert.equal(pockets.buy(find('guns', 'Grenade')), true)
  assert.equal(pockets.offer(find('guns', 'Grenade')).blocked, 'Full')
})

test('reloading never creates rounds', () => {
  const pockets = new Pockets()
  Object.assign(pockets.loaded, { glock: 15 })
  Object.assign(pockets.spare, { glock: 2 })
  pockets.reload('glock')
  assert.deepEqual([pockets.loaded.glock, pockets.spare.glock], [17, 0])
})

test('a first aid kit revives once and costs the perks', () => {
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
  assert.equal(racks.size, 7)
  for (const [rack, count] of racks) assert.ok(count >= 2, rack)
  assert.ok(GUNS.some((gun) => SHOTS[gun].voice === 'rocket'))
})
