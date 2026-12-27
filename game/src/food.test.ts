import assert from 'node:assert/strict'
import { test } from 'node:test'
import { foodNamed, kitchen, menuOf, MENUS, Pockets, ROOM, serve, shelve, TRADES, type Good, type Menu, type Trade } from './goods.ts'
import { ICONS } from './icons.ts'

const seeded = (seed: number) => {
  let state = seed + 1
  return () => (state = (state * 16807) % 2147483647) / 2147483647
}
const food = (label: string) => foodNamed(label)!
const all = [...new Set(Object.values(MENUS).flatMap(({ foods, always = [] }: { foods: string[]; always?: string[] }) => [...foods, ...always]))].map(food)
const rich = (health: number, ...bag: string[]) => Object.assign(new Pockets(), { money: 9999, health, bag: bag.map(food) })

test('food that costs more heals more', () => {
  const plain = all.filter(({ least, stops }) => !least && !stops)
  for (const kept of [true, undefined]) {
    const row = plain.filter(({ bag }) => bag === kept).sort((a, b) => a.price - b.price || a.heal! - b.heal!)
    row.slice(1).forEach((good, i) => assert.ok(good.price === row[i].price ? good.heal === row[i].heal : good.heal! > row[i].heal!, `${row[i].label}, ${good.label}`))
  }
})

test('food to go costs more than the same healing eaten there', () => {
  for (const packed of all.filter(({ bag, stops }) => bag && !stops)) for (const hot of all.filter(({ bag, least, heal }) => !bag && !least && heal === packed.heal)) assert.ok(packed.price > hot.price, packed.label)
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
  assert.equal(menuOf('food', 'convenience_store'), menuOf('gas', 'gas_station'))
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

test('bandages are always at the places that would have them', () => {
  const shops = (Object.keys(TRADES) as Trade[]).map((trade, i) => ({ trade, door: [i, 0] as [number, number], goods: [] as Good[] }))
  shelve(shops, [0, 0], undefined, seeded(4))
  const aid = shops.filter(({ goods }) => goods.includes(food('Bandages'))).map(({ trade }) => trade)
  for (const trade of ['medicine', 'gas', 'food', 'mart', 'army', 'surplus', 'outdoors'] as Trade[]) assert.ok(aid.includes(trade), trade)
  assert.ok(!aid.includes('meals'))
})

test('hot food is eaten there and heals its amount, up to full health', () => {
  const pockets = rich(20)
  assert.equal(pockets.buy(food('Cheeseburger')), true)
  assert.deepEqual([pockets.health, pockets.money, pockets.bag.length], [80, 9999 - food('Cheeseburger').price, 0])
  pockets.buy(food('Ribeye'))
  assert.equal(pockets.health, 100)
  assert.equal(pockets.offer(food('Fries')).blocked, 'Full health')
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
