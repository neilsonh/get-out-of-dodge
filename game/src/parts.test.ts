import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { FITTINGS, PARTS, PIECES, SLOT, type Part } from './fittings.ts'
import { isRare } from './rare.ts'
import { ARMED, GUNS, Pockets, shelve, SHOTS, stock, type Good, type Gun, type Trade } from './goods.ts'
import { counter, PART, QUIET, LOUD, fit, kindOf, sane, slots, stats, takes } from './parts.ts'

const town = (trades: Trade[], luck: () => number = Math.random) => {
  const shops = trades.map((trade, i) => ({ trade, door: [i * 10, 0] as [number, number], goods: [] as Good[] }))
  shelve(shops, [0, 0], undefined, luck)
  return shops
}

const shelf = (pockets: Pockets, goods: Good[]) => counter(stock(goods, pockets.guns), pockets.guns, pockets.held)

const armed = (...guns: Gun[]) => {
  const pockets = new Pockets()
  pockets.money = 50000
  for (const gun of guns) pockets.take(gun)
  return pockets
}

const row = (pockets: Pockets, part: string, on: Gun) => shelf(pockets, town(['army'], () => 0)[0].goods).find((good) => good.part === part && good.on === on)!

test('a gun only takes parts that suit it', () => {
  assert.deepEqual(takes('m4'), ['scope', 'suppressor', 'extended', 'taped'])
  assert.deepEqual(takes('aug'), ['suppressor', 'extended', 'taped'])
  for (const gun of ['python', 'colt', 'garand', 'coach', 'rpg7', 'm79', 'chainsaw', 'bow'] as Gun[]) assert.ok(takes(gun).includes('quick') && !takes(gun).includes('extended'), gun)
  for (const gun of GUNS.filter((gun) => !isRare(gun))) assert.ok(takes(gun).includes('quick') || takes(gun).includes('taped'), gun)
  for (const gun of GUNS) if (SHOTS[gun].scope) assert.ok(!takes(gun).includes('scope'), gun)
})

test('every part has a model and a sensible place on the gun', () => {
  for (const [gun, fittings] of Object.entries(FITTINGS)) {
    for (const [part, { piece, at: [x, y, z], lens, unseen }] of Object.entries(fittings)) {
      assert.ok(unseen || existsSync(new URL(`./arsenal/forged/${piece}.glb`, import.meta.url)), piece)
      if (SLOT[part as Part] !== 'magazine') assert.ok(Math.abs(x) < 40 && y > 30 && y < 140 && Math.abs(z) < 800, gun)
      assert.ok(lens === undefined || (lens < 42 && lens > 14), gun)
    }
  }
})

test('parts cost more than the cheap guns and less than Pack-a-Punch', () => {
  for (const { price } of Object.values(PART)) assert.ok(price > SHOTS.m1911.price && price < 5000)
})

test('a part is bought once, for one gun, and stays with it', () => {
  const pockets = armed('mp5', 'ak47')
  const good = row(pockets, 'suppressor', 'ak47')
  assert.equal(pockets.offer(good).blocked, null)
  assert.ok(pockets.buy(good))
  assert.equal(pockets.money, 50000 - PART.suppressor.price)
  assert.equal(pockets.offer(good).blocked, 'Fitted')
  assert.ok(!pockets.buy(good))
  assert.ok(pockets.fitted('ak47', 'suppressor') && !pockets.fitted('mp5', 'suppressor'))
  pockets.held = 'mp5'
  assert.ok(pockets.fitted('ak47', 'suppressor'))
  assert.equal(shelf(pockets, town(['army'], () => 0)[0].goods).indexOf(good) >= 0, true)
})

test('a part goes when its gun goes', () => {
  const sold = armed('mp5')
  const plain = sold.worth('mp5')
  sold.buy(row(sold, 'scope', 'mp5'))
  assert.equal(sold.worth('mp5'), plain + PART.scope.price / 4)
  sold.sell('mp5')
  sold.take('mp5')
  assert.ok(!sold.fitted('mp5', 'scope'))
  const swapped = armed('mp5', 'ak47')
  swapped.buy(row(swapped, 'scope', 'ak47'))
  swapped.take('m4')
  assert.deepEqual(swapped.parts, {})
})

test('a suppressor takes a little damage and a scope brings the aim closer', () => {
  const pockets = armed('ak47')
  const [force, lens] = [pockets.force('ak47'), pockets.lens('ak47')]
  assert.equal(lens, undefined)
  pockets.buy(row(pockets, 'suppressor', 'ak47'))
  pockets.buy(row(pockets, 'scope', 'ak47'))
  assert.equal(pockets.force('ak47'), force * 0.9)
  assert.ok(pockets.lens('ak47')! < 42)
  pockets.tuned.add('ak47')
  assert.equal(pockets.force('ak47'), force * 1.8)
  assert.equal(pockets.lens('remington'), SHOTS.remington.scope)
  assert.ok(QUIET < LOUD / 3)
})

test('only shops that sell guns sell parts, and a town with a gun shop has every part', () => {
  for (let i = 0; i < 200; i++) {
    const shops = town(['meals', 'mart', 'guns', 'garage', 'outdoors', 'pawn'])
    for (const { trade, goods } of shops) if (goods.some(({ part }) => part)) assert.ok(ARMED[trade], trade)
    for (const part of PARTS) assert.ok(shops.some(({ goods }) => goods.some((good) => good.part === part)), part)
  }
  assert.deepEqual(town(['meals', 'coffee']).map(({ goods }) => goods.some(({ part }) => part)), [true, false])
  const [meals, used] = town(['meals', 'used'])
  assert.ok(meals.goods.every(({ part }) => !part))
  assert.equal(used.goods.filter(({ part }) => part).length, PARTS.length)
})

test('the counter lists parts for the guns carried, the held one first', () => {
  const [{ goods }] = town(['army'], () => 0)
  const pockets = armed('ak47', 'mp5')
  assert.deepEqual(shelf(pockets, goods).filter(({ part }) => part).map(({ part, on }) => `${on} ${part}`), (['mp5', 'ak47'] as Gun[]).flatMap((gun) => takes(gun).map((part) => `${gun} ${part}`)))
  const bare = armed('python')
  const rows = shelf(bare, goods).filter(({ part }) => part)
  assert.deepEqual(rows.map((good) => [good.part, bare.offer(good).blocked]), [['quick', null], ['scope', 'No gun'], ['suppressor', 'No gun']])
  assert.deepEqual(counter([], ['ak47'], 'ak47'), [])
})

test('saved parts that no longer suit a gun are left out', () => {
  assert.deepEqual(sane('ak47', ['suppressor', 'wings']), ['suppressor'])
  assert.deepEqual(sane('python', ['scope', 'quick']), ['quick'])
  assert.deepEqual(sane('ak47'), [])
})

test('the numbers show what a part changes', () => {
  const [aim, damage, heard, rounds, reload] = stats('ak47', [], 'suppressor', SHOTS.ak47, 1)
  assert.deepEqual([rounds.now, reload.now, reload.then], ['30', '2.2 s', null])
  const changed = (now: Part[], next: Part, punch = 1) => stats('ak47', now, next, SHOTS.ak47, punch, true).slice(3).map(({ now, then, better }) => [now, then, better])
  assert.deepEqual(changed([], 'extended'), [['30', '40', true], ['2.2 s', '2.5 s', false]])
  assert.deepEqual(changed([], 'taped'), [['30', null, false], ['2.2 s', '1.5 / 2.2 s', true]])
  assert.deepEqual(changed(['taped'], 'extended', 2), [['45', '60', true], ['1.5 / 2.2 s', '2.5 s', false]])
  assert.deepEqual(stats('m4', [], 'taped', SHOTS.m4, 1, true)[4].then, '1.8 / 2.2 s')
  assert.equal(aim.then, null)
  assert.ok(damage.then !== null && !damage.better)
  assert.deepEqual([heard.now, heard.then, heard.better], ['60 m', '16 m', true])
  assert.ok(stats('ak47', ['scope'], 'scope', SHOTS.ak47, 1).every(({ then }) => then === null))
})

test('a slot holds one part, and the screen shows each slot a gun has', () => {
  for (const part of PARTS) assert.deepEqual(fit([part], part), [part])
  const all = PARTS.reduce(fit, [] as (typeof PARTS)[number][])
  assert.equal(all.length, new Set(all.map((part) => SLOT[part])).size)
  assert.deepEqual(slots('ak47', ['scope'], 'suppressor').map(({ slot, state }) => `${slot} ${state}`), ['top worn', 'muzzle fresh', 'magazine bare'])
  assert.deepEqual(slots('ak47', [], null).map(({ state }) => state), ['bare', 'bare', 'bare'])
  assert.deepEqual(slots('python', [], null).map(({ slot }) => slot), ['magazine'])
})

test('every part has a picture', () => {
  for (const piece of PIECES) assert.ok(existsSync(new URL(`./arsenal/forged/${piece}.webp`, import.meta.url)), piece)
  for (const part of PARTS) assert.ok(FITTINGS[kindOf(part)]![part])
})

test('each bigger magazine, tube or belt holds more, and only magazines come in pairs', () => {
  for (const [gun, { extended, taped }] of Object.entries(FITTINGS) as [Gun, (typeof FITTINGS)[Gun] & {}][]) {
    if (extended) assert.ok(extended.rounds! > SHOTS[gun].clip, gun)
    if (extended) assert.ok(extended.fixed ? ['shell', 'top'].includes(SHOTS[gun].feed) : ['mag', 'belt'].includes(SHOTS[gun].feed), gun)
    if (taped) assert.equal(SHOTS[gun].feed, 'mag', gun)
    if (taped) assert.notEqual(SHOTS[gun].rack, 'Pistols', gun)
  }
})

test('a long magazine holds more, reloads slower and counts with Pack-a-Punch', () => {
  const pockets = armed('ak47')
  assert.ok(pockets.buy(row(pockets, 'extended', 'ak47')))
  assert.deepEqual([pockets.clip('ak47'), pockets.loaded.ak47], [40, 30])
  assert.ok(pockets.slow('ak47') > SHOTS.ak47.reload)
  pockets.reload('ak47')
  assert.equal(pockets.loaded.ak47, 40)
  pockets.tuned.add('ak47')
  assert.equal(pockets.clip('ak47'), 60)
})

test('every gun with a longer magazine also has a faster reload, one or the other at a time', () => {
  for (const [gun, { extended, taped, quick }] of Object.entries(FITTINGS) as [Gun, (typeof FITTINGS)[Gun] & {}][]) {
    if (extended) assert.ok(Boolean(taped) !== Boolean(quick), gun)
    if (quick) assert.ok(quick.label, gun)
  }
  const pockets = armed('glock')
  const good = row(pockets, 'quick', 'glock')
  assert.equal(good.label, 'Magwell')
  assert.ok(pockets.buy(good))
  assert.ok(pockets.slow('glock') < SHOTS.glock.reload * 0.85)
  assert.ok(!pockets.flips('glock'))
  pockets.buy(row(pockets, 'extended', 'glock'))
  assert.deepEqual([pockets.parts.glock, pockets.clip('glock')], [['extended'], 33])
})

test('swapping a long magazine for a taped pair keeps the rounds', () => {
  const pockets = armed('ak47')
  pockets.buy(row(pockets, 'extended', 'ak47'))
  pockets.reload('ak47')
  const all = pockets.loaded.ak47 + pockets.spare.ak47
  assert.ok(pockets.buy(row(pockets, 'taped', 'ak47')))
  assert.deepEqual(pockets.parts.ak47, ['taped'])
  assert.equal(pockets.loaded.ak47, 30)
  assert.equal(pockets.loaded.ak47 + pockets.spare.ak47, all)
})

test('a taped pair flips every other reload', () => {
  const pockets = armed('ak47')
  assert.ok(!pockets.flips('ak47'))
  pockets.buy(row(pockets, 'taped', 'ak47'))
  const flips = Array.from({ length: 4 }, () => {
    const flip = pockets.flips('ak47')
    pockets.loaded.ak47 = 0
    pockets.reload('ak47')
    return flip
  })
  assert.deepEqual(flips, [true, false, true, false])
  assert.equal(pockets.slow('ak47'), SHOTS.ak47.reload)
})

test('without a gun store, a pawn shop, hardware or outdoors store sells parts before a clothes shop does', () => {
  const [used, tools, pawn] = town(['used', 'tools', 'pawn'], () => 0.99)
  assert.ok(pawn.goods.some(({ part }) => part === 'suppressor'))
  assert.ok(![...used.goods, ...tools.goods].some(({ part }) => part))
  const [clothes, hardware] = town(['used', 'tools'], () => 0.99)
  assert.ok(hardware.goods.some(({ part }) => part === 'suppressor'))
  assert.ok(!clothes.goods.some(({ part }) => part))
})

test('a side holder loads two at a time, and a longer tube loads as fast as before', () => {
  const pockets = armed('trench')
  assert.equal(pockets.each('trench'), 1)
  pockets.buy(row(pockets, 'quick', 'trench'))
  assert.equal(pockets.each('trench'), 2)
  assert.ok(pockets.slow('trench') > SHOTS.trench.reload && pockets.slow('trench') < SHOTS.trench.reload * 1.5)
  pockets.buy(row(pockets, 'extended', 'trench'))
  assert.deepEqual([pockets.each('trench'), pockets.slow('trench'), pockets.clip('trench')], [1, SHOTS.trench.reload, 9])
})
