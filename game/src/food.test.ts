import assert from 'node:assert/strict'
import { test } from 'node:test'
import { foodNamed, kitchen, menuOf, MENUS, PACKED, Pockets, ROOM, serve, shelve, TRADES, type Good, type Menu, type Trade } from './goods.ts'
import { luckOf } from './headlines.ts'
import { ICONS } from './icons.ts'
import { DISHES, KITCHENS } from './run.ts'

const seeded = (seed: number) => {
  let state = seed + 1
  return () => (state = (state * 16807) % 2147483647) / 2147483647
}
const food = (label: string) => foodNamed(label)!
const all = [...new Set(Object.values(MENUS).flatMap(({ foods, always = [] }: { foods: string[]; always?: string[] }) => [...foods, ...always]))].map(food)
const packed = ({ label }: Good) => label in PACKED
const rich = (health: number, ...bag: string[]) => Object.assign(new Pockets(), { money: 9999, health, bag: bag.map(food) })

test('food that costs more heals more', () => {
  const plain = all.filter(({ least, stops }) => !least && !stops)
  for (const kept of [true, false]) {
    const row = plain.filter((good) => packed(good) === kept).sort((a, b) => a.price - b.price || a.heal! - b.heal!)
    row.slice(1).forEach((good, i) => assert.ok(good.price === row[i].price ? good.heal === row[i].heal : good.heal! > row[i].heal!, `${row[i].label}, ${good.label}`))
  }
})

test('packaged food costs more than the same healing off a plate', () => {
  for (const kept of all.filter((good) => packed(good) && !good.stops)) for (const hot of all.filter((good) => !packed(good) && !good.least && good.heal === kept.heal)) assert.ok(kept.price > hot.price, kept.label)
})

test('every food has a picture', () => {
  for (const { icon, label } of all) assert.ok(icon && ICONS[icon], label)
})

test('every shelf has something cheap, differs between games, and never repeats an item', () => {
  for (const menu of Object.keys(MENUS) as Menu[]) {
    const shelves = Array.from({ length: 12 }, (_, seed) => serve(menu, seeded(seed * 977)))
    for (const goods of shelves) {
      assert.ok(goods.some(({ price }) => price <= 50), menu)
      assert.equal(new Set(goods).size, goods.length)
    }
    assert.ok(new Set(shelves.map((goods) => goods.map(({ label }) => label).join())).size > 2, menu)
  }
})

test('restaurants cook what they are, by category and then by name', () => {
  const cooks = (what: string, name = '') => menuOf('meals', what, name)
  assert.deepEqual(['mexican_restaurant', 'sushi_restaurant', 'dim_sum_restaurant', 'thai_restaurant', 'pizza_restaurant', 'steakhouse', 'cheesesteak_restaurant', 'southern_american_restaurant', 'american_restaurant', 'bakery', 'ice_cream_shop', 'diner', 'delicatessen', 'indian_restaurant'].map((what) => cooks(what)), ['mexican', 'japanese', 'chinese', 'thai', 'pizza', 'steak', 'deli', 'barbecue', 'grill', 'bakery', 'dessert', 'breakfast', 'deli', 'indian'])
  assert.deepEqual(['vietnamese_restaurant', 'korean_restaurant', 'poke_restaurant', 'peruvian_restaurant', 'german_restaurant', 'basque_restaurant', 'argentine_restaurant', 'pan_asian_restaurant'].map((what) => cooks(what)), ['vietnamese', 'korean', 'hawaiian', 'latin', 'german', 'spanish', 'latin', 'asian'])
  assert.equal(cooks('restaurant', 'El Taco Loco'), 'mexican')
  assert.equal(cooks('italian_restaurant', 'Pizza Palace'), 'italian')
  assert.equal(cooks('restaurant', 'The Diggins'), 'house')
  assert.equal(menuOf('food', 'convenience_store'), 'corner')
  assert.equal(menuOf('gas', 'gas_station'), null)
  assert.equal(menuOf('food', 'grocery_store'), 'grocery')
  assert.equal(menuOf('bar', 'liquor_store'), 'liquor')
  assert.equal(menuOf('clothes', 'clothing_store'), null)
})

test('each kind of restaurant has its own name and its own giant meal', () => {
  const kinds = ['thai_restaurant', 'chinese_restaurant', 'american_restaurant', 'restaurant'].map((what) => kitchen({ trade: 'meals', what, name: 'Moon' }))
  assert.deepEqual(kinds.map(({ label }) => label), ['Thai', 'Chinese', 'Burgers', 'American'])
  assert.equal(new Set(kinds.map(({ feast }) => feast)).size, 4)
  const shop = { trade: 'meals' as Trade, what: 'thai_restaurant', name: 'Moon', door: [0, 0] as [number, number], goods: [] as Good[] }
  shelve([shop], [0, 0], undefined, seeded(3))
  assert.equal(shop.goods.filter(({ perk }) => perk === 'tough').length, 1)
})

test('what stops bleeding is only at the pharmacy, urgent care and hospital, and a second life only at the hospital', () => {
  const shops = (Object.keys(TRADES) as Trade[]).map((trade, i) => ({ trade, door: [i, 0] as [number, number], goods: [] as Good[] }))
  shelve(shops, [0, 0], undefined, seeded(4))
  const sellers = (sells: (good: Good) => unknown) => shops.filter(({ goods }) => goods.some(sells)).map(({ trade }) => trade)
  assert.deepEqual(sellers(({ stops }) => stops).sort(), ['clinic', 'hospital', 'medicine'])
  assert.deepEqual(sellers(({ revive }) => revive), ['hospital'])
})

test('hot food waits in the pack and heals its amount when eaten, up to full health', () => {
  const pockets = rich(20)
  pockets.boards = 0
  for (const label of ['Cheeseburger', 'Ribeye']) assert.equal(pockets.buy(food(label)), true)
  assert.deepEqual([pockets.health, pockets.bag.length], [20, 2])
  pockets.eat(pockets.unwrap(food('Cheeseburger'))!)
  assert.deepEqual([pockets.health, pockets.bag.map(({ label }) => label)], [75, ['Ribeye']])
  pockets.eat(pockets.unwrap()!)
  assert.deepEqual([pockets.health, pockets.bag.length], [100, 0])
})

test('with a full pack a hurt player eats on the spot, and first aid waits for room', () => {
  const pockets = rich(20)
  pockets.boards = ROOM
  assert.equal(pockets.offer(food('Bandages')).blocked, 'Full')
  assert.equal(pockets.buy(food('Cheeseburger')), true)
  assert.deepEqual([pockets.health, pockets.bag.length], [75, 0])
  pockets.health = 100
  assert.equal(pockets.offer(food('Fries')).blocked, 'Full')
})

test('a sold item cannot be bought', () => {
  const pockets = rich(20)
  const eaten = { ...food('Fries'), gone: true }
  assert.equal(pockets.offer(eaten).blocked, 'Sold')
  assert.equal(pockets.buy(eaten), false)
  assert.equal(pockets.money, 9999)
})

test('a place cooks the same menu every visit in a run', () => {
  const visit = (run: number) => {
    const shop = { trade: 'meals' as Trade, what: 'thai_restaurant', name: 'Moon', door: [0, 0] as [number, number], goods: [] as Good[] }
    shelve([shop], [0, 0], undefined, Math.random, null, ({ name }) => luckOf(`${run}|${name}`))
    return shop.goods.filter(({ heal }) => heal).map(({ label }) => label).join()
  }
  assert.equal(visit(1), visit(1))
  assert.ok(new Set([1, 2, 3, 4, 5, 6].map(visit)).size > 1)
})

test('a town feeds you at six places, two dishes each, the same ones all run', () => {
  const visit = (run: number, count: number) => {
    const shops = Array.from({ length: count }, (_, i) => ({ trade: (['meals', 'coffee', 'mart', 'food', 'bar'] as Trade[])[i % 5], name: `Place ${i}`, door: [i * 10, 0] as [number, number], goods: [] as Good[], shut: false }))
    shelve(shops, [0, 0], undefined, Math.random, null, ({ name }) => luckOf(`${run}|${name}`))
    return shops
  }
  const dishes = ({ goods }: { goods: Good[] }) => goods.filter(({ heal }) => heal).map(({ label }) => label)
  for (let run = 1; run < 20; run++) {
    const shops = visit(run, 40)
    const fed = shops.filter((shop) => dishes(shop).length)
    assert.equal(fed.length, KITCHENS)
    assert.ok(fed.includes(shops[0]) && fed.every((shop) => dishes(shop).length === DISHES))
    assert.ok(shops.every((shop) => !shop.shut || !shop.goods.length))
    assert.ok(shops.every(({ trade, shut }) => trade !== 'mart' || !shut))
    assert.deepEqual(visit(run, 40).map(dishes), shops.map(dishes))
  }
  assert.ok(visit(1, KITCHENS).every(({ shut }) => !shut))
})

test('packed food waits in the bag until it is eaten, and the bag has a limit', () => {
  const pockets = rich(100)
  pockets.boards = 0
  for (let i = 0; i < ROOM; i++) assert.equal(pockets.buy(food('Beef jerky')), true)
  assert.equal(pockets.offer(food('Beef jerky')).blocked, 'Full')
  assert.equal(pockets.unwrap(), null)
  pockets.health = 40
  pockets.eat(pockets.unwrap()!)
  assert.deepEqual([pockets.health, pockets.bag.length], [65, ROOM - 1])
})

test('one key picks the right thing: bandages when bleeding, else the food that fits', () => {
  const pockets = rich(60, 'Bandages', 'Field ration', 'Candy bar', 'Trail mix')
  assert.deepEqual([pockets.best(true)!.label, pockets.best(false)!.label], ['Bandages', 'Trail mix'])
  assert.equal(pockets.ration!.label, 'Trail mix')
  pockets.health = 95
  assert.equal(pockets.ration!.label, 'Candy bar')
  Object.assign(pockets, { health: 100, bleeding: 9 })
  assert.equal(pockets.ration!.label, 'Bandages')
  pockets.eat(pockets.unwrap()!)
  assert.deepEqual([pockets.bleeding, pockets.ration], [0, null])
  assert.equal(rich(50, 'Bandages').ration!.label, 'Bandages')
})

test('a gamble heals somewhere between its least and its most', () => {
  const sushi = food('Gas station sushi')
  assert.deepEqual([0, 1].map((luck) => rich(10).eat(sushi, luck)), [sushi.least, sushi.heal])
})

test('no food heals as much as the pharmacy kit, and the hospital drip heals most', () => {
  const strongest = Math.max(...all.filter(({ heal, stops }) => heal && !stops).map(({ heal }) => heal!))
  assert.ok(strongest < food('Trauma kit').heal!)
  assert.ok(food('Trauma kit').heal! < food('IV bag').heal!)
})
