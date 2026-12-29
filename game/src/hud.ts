import { toughness } from './fleet'
import type { Game } from './game'
import { pieced, picture, profile } from './pictures'
import { fill, icon, keycap, type Icon } from './icons'
import { NEEDED } from './run'
import { label as keyLabel } from './pad'
import { BLOWS, kitchen, SHOTS, THROWN, TRADES, type Good } from './goods'
import { isOdd } from './oddments'
import { FITTINGS } from './fittings'
import { slots, stats, takes } from './parts'
import { TALL, WIDE, type Showcase } from './showcase'
import { LEAVE } from './trip'
import { Swipe } from './swipe'
import { SLOTS, type Slot } from './wheel'
import { bearing } from './harm'

const POINTS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖']
const WAIT = 700
const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const SHOWN = 7
const GLARE = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.3 : 0.95
const LOW = 40
const money = (amount: number) => `$${amount.toLocaleString('en-US')}`

export class Hud {
  private phase = element('phase')
  private clock = element('clock')
  private left = element('left')
  private round = element('round')
  private money = element('money')
  private health = element('health')
  private due = element('due')
  private vital = element('vital')
  private stamina = element('stamina')
  private arm = element('arm')
  private ammo = element('ammo')
  private loaded = element('loaded')
  private spare = element('spare')
  private pips = element('pips')
  private other = element('other')
  private low = element('low')
  private boards = element('boards')
  private perks = element('perks')
  private seen = element('seen')
  private prompt = element('prompt')
  private parts = element('parts')
  private notice = element('notice')
  private hurt = element('hurt')
  private hits = Array.from({ length: 4 }, () => element('hits').appendChild(document.createElement('i')))
  private aim = element('aim')
  private offer = element('offer')
  private scope = element('scope')
  private over = element<HTMLDialogElement>('over')
  private wheel = element('wheel')
  private white = element('white')
  private drawn = ''
  private turned = ''

  constructor(private game: Game, private showcase: Showcase) {
    this.over.addEventListener('cancel', (event) => event.preventDefault())
    element('elsewhere').addEventListener('click', () => location.assign('/'))
    element('again').addEventListener('click', () => location.reload())
    addEventListener('mousedown', (event) => {
      if (event.button === 0 && (document.pointerLockElement || (game.loose && !document.querySelector('dialog[open]')))) game.browsing ? game.use() : game.trigger(true)
    })
    addEventListener('mouseup', (event) => {
      if (event.button === 0) game.trigger(false)
    })
    addEventListener('keyup', (event) => event.code === 'Tab' && game.reach(false))
    addEventListener('blur', () => game.drop())
    const swipe = new Swipe()
    addEventListener('wheel', (event) => {
      if (game.stopped || document.querySelector('dialog[open]')) return
      event.preventDefault()
      if (game.slide(event)) return
      const step = swipe.read(Math.abs(event.deltaX) > Math.abs(event.deltaY) ? 0 : event.deltaY * (event.deltaMode ? 30 : 1), performance.now(), game.browsing)
      if (step) game.next(step)
    }, { passive: false })
    addEventListener('keydown', (event) => {
      if (game.stopped) return
      if (game.browsing) {
        if (event.code === 'Tab') event.preventDefault()
        if (event.code === 'KeyS' || event.code === 'ArrowDown') game.next(1)
        if (event.code === 'KeyW' || event.code === 'ArrowUp') game.next(-1)
        if (event.repeat) return
        if (event.code === 'Tab') game.skip()
        if (event.code === 'KeyE' || event.code === 'Enter') game.use()
        if (event.code === 'KeyQ') game.browse(false)
        return
      }
      if (event.repeat) return
      if (event.code === 'Tab') game.reach(true)
      if (game.wheel) return
      if (event.code === 'KeyE') game.use()
      if (event.code === 'KeyF') game.build()
      if (event.code === 'KeyH') game.heal()
      if (event.code === 'KeyV') game.punch()
      if (event.code === 'KeyG') game.toss('frag')
      if (event.code === 'KeyT') game.toss('flash')
      if (event.code === 'KeyB') game.toss('claymore')
      if (event.code === 'KeyQ') game.next(1)
      if (event.code === 'KeyR') game.driving && !game.fleet.passenger ? game.refuel() : game.reload()
      if (event.code === 'Enter') game.begin()
      if (event.code === 'Digit1' || event.code === 'Digit2') game.hold(Number(event.code.slice(-1)) - 1)
    })
  }

  private tote() {
    const { pockets, primed } = this.game
    const { used, room } = pockets
    if (primed) return [[{ icon: primed, text: THROWN[primed] }]]
    return [[{ key: keyLabel('Tab'), icon: 'pack' as const, text: `${used} / ${room}` }]]
  }

  private sell() {
    const { near, pockets, pick, browsing, shelf } = this.game
    const open = browsing && near !== null
    this.offer.hidden = !open
    const rows = open ? shelf.map((good) => pockets.offer(good)) : []
    const bench = open && shelf.some(({ part }) => part) ? this.shown(shelf[pick]) : null
    const key = open ? JSON.stringify([near.name, pick, rows, keyLabel('Buy'), bench]) : ''
    if (key === this.drawn) return
    this.drawn = key
    if (!open) return
    const name = document.createElement('h2')
    name.textContent = near.name
    const list = document.createElement('ul')
    const first = Math.max(0, Math.min(pick - 4, rows.length - SHOWN))
    let rack = ''
    rows.forEach(({ label, detail, price, blocked }, i) => {
      if (i < first || i >= first + SHOWN) return
      const { gun, part, on } = shelf[i]
      const kind = on ? pockets.name(on) : rows.length > SHOWN ? (part ? 'Parts' : gun ? SHOTS[gun].rack : shelf[i].sold ? 'Sell' : 'Gear') : ''
      if (kind !== rack) list.append(Object.assign(document.createElement('li'), { textContent: (rack = kind), className: 'rack' }))
      const row = document.createElement('li')
      row.dataset.picked = String(i === pick)
      row.dataset.blocked = String(blocked !== null)
      row.dataset.sold = String(Boolean(shelf[i].sold))
      const span = (className: string, text = '') => Object.assign(document.createElement('span'), { className, textContent: text })
      const shape = span('shape')
      shape.append(picture(shelf[i]))
      row.append(shape, span('label', label), ...(gun || part ? [] : [span('detail', detail)]), span('price', shelf[i].sold ? `+${money(price)}` : blocked === null || blocked === 'Not enough' ? money(price) : blocked))
      list.append(row)
    })
    const trade = Object.assign(document.createElement('p'), { textContent: [near.stand ? '' : kitchen(near).label ?? TRADES[near.trade].label, rows.length > SHOWN ? `${pick + 1} / ${rows.length}` : ''].filter(Boolean).join(' · ') })
    const keys = document.createElement('footer')
    for (const [press, shape, does] of [['Choose', 'choose', 'Choose'], ...(rows.length > SHOWN ? [['Kind', 'next', 'Next kind']] : []), shelf[pick]?.sold ? ['Buy', 'cash', 'Sell'] : ['Buy', 'buy', 'Buy'], ['Close', 'close', 'Close']]) {
      const hint = document.createElement('span')
      hint.className = 'mark'
      hint.title = does
      hint.append(keycap(keyLabel(press)), icon(shape as Icon))
      keys.append(hint)
    }
    this.offer.dataset.bench = String(bench !== null)
    this.offer.replaceChildren(name, trade, list, keys, ...(bench?.name ? [this.bench(bench)] : []))
  }

  private shown(good?: Good) {
    const { pockets, armory } = this.game
    const gun = good?.on ?? good?.sold ?? good?.gun ?? pockets.held
    if (!gun) return { gun: null, still: null, name: '', parts: [], part: null, gold: false }
    const mine = pockets.guns.includes(gun)
    const ready = !isOdd(gun) && (mine || armory.fitted.includes(gun))
    return { gun: ready ? gun : null, still: ready ? null : gun, name: mine ? pockets.name(gun) : SHOTS[gun].label, parts: (mine && pockets.parts[gun]) || [], part: good?.part ?? null, gold: mine && pockets.tuned.has(gun) }
  }

  private bench({ gun, still, name, parts, part, gold }: ReturnType<Hud['shown']>) {
    const card = document.createElement('aside')
    const { canvas } = this.showcase
    canvas.style.aspectRatio = `${WIDE} / ${TALL}`
    canvas.hidden = !gun
    card.append(Object.assign(document.createElement('h3'), { textContent: name }), canvas)
    if (still) card.append(profile(still, [288, 96]))
    const shown = gun ?? still
    if (!shown || (still && !(isOdd(still) && takes(still).length))) return card
    if (gun) void this.showcase.show(gun, parts, part, gold)
    const row = document.createElement('div')
    row.className = 'slots'
    for (const { part: kind, state, out } of slots(shown, parts, part)) {
      const slot = document.createElement('span')
      slot.dataset.state = state
      slot.append(...(out ? [out, kind] : [kind]).map((one) => pieced(one, shown, [78, 26])))
      row.append(slot)
    }
    card.append(row)
    const list = document.createElement('dl')
    for (const { icon: shape, label, now, then, better } of stats(shown, parts, part, SHOTS[shown], gold ? 2 : 1, SHOTS[shown].feed === 'mag').slice(gun ? 0 : -1)) {
      const row = document.createElement('div')
      const [title, from, to] = ['dt', 'dd', 'dd'].map((tag) => document.createElement(tag))
      title.append(icon(shape), label)
      from.textContent = now
      to.textContent = then ?? ''
      to.dataset.better = String(better)
      row.dataset.changed = String(then !== null)
      row.append(title, from, to)
      list.append(row)
    }
    card.append(list)
    return card
  }

  private pay() {
    for (const gain of this.game.gains.splice(0)) {
      const pop = Object.assign(document.createElement('i'), { textContent: gain > 0 ? `+${gain}` : `−${-gain}`, className: 'gain' })
      pop.style.setProperty('--drift', `${Math.round(Math.random() * 50 - 25)}px`)
      pop.addEventListener('animationend', () => pop.remove())
      this.money.parentElement!.append(pop)
      setTimeout(() => pop.remove(), 1200)
    }
  }

  private count() {
    const { pockets, loading } = this.game
    const { held, loaded, spare, guns } = pockets
    this.ammo.hidden = this.pips.hidden = !held
    const other = guns.find((gun) => gun !== held)
    fill(this.other, 'Other gun', other ? [[{ key: keyLabel('Q'), text: `${pockets.name(other)} ${loaded[other]} / ${spare[other]}` }]] : [])
    if (!held) {
      this.low.hidden = true
      return
    }
    const clip = pockets.clip(held)
    const few = loaded[held] <= clip * 0.25 && loaded[held] < clip
    this.loaded.textContent = String(loaded[held])
    this.spare.textContent = `/ ${spare[held]}`
    this.ammo.dataset.low = String(few)
    const step = clip > 60 ? 2 : clip > 24 ? 5 : clip > 10 ? 7 : 12
    this.pips.style.setProperty('--step', `${step}px`)
    this.pips.style.setProperty('--tick', `${step > 10 ? 8 : step > 2 ? step - 2 : 1}px`)
    this.pips.style.setProperty('--all', String(clip))
    this.pips.style.setProperty('--in', String(loaded[held]))
    this.low.hidden = !few || loading !== null
    if (spare[held]) fill(this.low, 'Reload', [[{ key: keyLabel('R'), icon: 'reload' }]])
    else fill(this.low, 'Out of spare ammo', [[{ icon: 'ammo', text: String(loaded[held]) }]])
  }

  private trip() {
    const { fleet, runner } = this.game
    const { driving, mine, ways } = fleet
    const { x, z } = runner.position
    const way = (px: number, pz: number) => `${POINTS[(Math.round((bearing(runner.yaw, px - x, pz - z) / Math.PI) * 4) + 8) % 8]} ${Math.round(Math.hypot(px - x, pz - z))} m`
    const rows: { icon?: Icon; text?: string; kind?: string }[][] = []
    if (driving) {
      const whole = driving.health / toughness(driving.design)
      rows.push([{ icon: 'car', text: `${Math.ceil(whole * 100)}%`, kind: whole < 0.3 ? 'low' : 'car' }])
      rows.push([{ icon: 'gas', text: `${Math.floor(driving.gas)} mi`, kind: driving.gas < LEAVE ? 'low' : 'car' }])
      if (ways.length) rows.push([{ icon: 'way', text: way(...ways.reduce((a, b) => (Math.hypot(a[0] - x, a[1] - z) < Math.hypot(b[0] - x, b[1] - z) ? a : b))), kind: 'car' }])
    } else if (mine) rows.push([{ icon: 'car', text: way(mine.x, mine.z) }, { icon: 'gas', text: `${Math.floor(mine.gas)} mi`, kind: 'car' }])
    const { lead } = this.game
    if (lead) rows.push([{ icon: 'guns', text: way(lead.x, lead.z), kind: 'lead' }])
    fill(this.parts, 'Nearby', rows)
  }

  private choose() {
    const { wheel, slot, pockets } = this.game
    this.wheel.hidden = !wheel
    if (!wheel) return
    const { guns, thrown, boards, bag, can, used, room } = pockets
    const kept = (stops: boolean) => bag.filter((good) => Boolean(good.stops) === stops).length
    const gun = (i: number) => (guns[i] ? { shape: () => profile(guns[i]), name: pockets.name(guns[i]), count: '' } : { shape: () => icon('guns'), name: '', count: '0' })
    const [food, aid] = [pockets.best(false), pockets.best(true)]
    const all: Record<Slot, { shape: () => Node; name: string; count: string }> = {
      one: gun(0),
      two: gun(1),
      frag: { shape: () => icon('frag'), name: THROWN.frag, count: String(thrown.frag) },
      flash: { shape: () => icon('flash'), name: THROWN.flash, count: String(thrown.flash) },
      claymore: { shape: () => icon('claymore'), name: THROWN.claymore, count: String(thrown.claymore) },
      strike: { shape: () => icon('strike'), name: THROWN.strike, count: String(thrown.strike) },
      nuke: { shape: () => icon('nuke'), name: THROWN.nuke, count: String(thrown.nuke) },
      food: { shape: () => icon(food?.icon ?? 'meals'), name: food?.label ?? 'Food', count: String(kept(false)) },
      aid: { shape: () => icon(aid?.icon ?? 'bandage'), name: aid?.label ?? 'Bandages', count: String(kept(true)) },
      boards: { shape: () => icon('boards'), name: 'Barricade', count: String(boards) },
      can: { shape: () => icon('can'), name: 'Gas can', count: can === null ? '0' : `${can} mi` },
    }
    const key = JSON.stringify([slot, guns, thrown, boards, bag.map(({ label }) => label), can, food?.label, room])
    if (key === this.turned) return
    this.turned = key
    const ring = SLOTS.map((name, i) => {
      const { shape, count } = all[name]
      const item = Object.assign(document.createElement('span'), { className: 'slot' })
      item.style.setProperty('--at', `${i / SLOTS.length}turn`)
      item.dataset.empty = String(count === '0')
      item.append(shape(), count)
      return item
    })
    const wedge = Object.assign(document.createElement('i'), { hidden: !slot })
    if (slot) wedge.style.setProperty('--at', `${SLOTS.indexOf(slot) / SLOTS.length}turn`)
    const middle = document.createElement('div')
    const space = Object.assign(document.createElement('span'), { className: 'mark' })
    space.append(icon('pack'), `${used} / ${room}`)
    middle.append(Object.assign(document.createElement('strong'), { textContent: slot ? all[slot].name : '' }), space)
    this.wheel.replaceChildren(wedge, ...ring, middle)
  }

  private body() {
    const { pockets, wounds, change, meal, runner } = this.game
    const { health, most, bleeding } = pockets
    this.health.style.transform = `scaleX(${health / most})`
    this.due.style.transform = `scaleX(${meal ? Math.min(1, (health + meal.good.heal!) / most) : 0})`
    this.health.parentElement!.dataset.bleeding = String(bleeding > 0)
    const amount = Math.round(change.amount)
    fill(this.vital, 'Health', [
      [{ text: String(Math.ceil(health)) }],
      ...(bleeding > 0 ? [[{ icon: 'bleed' as const, text: String(Math.ceil(bleeding)), kind: 'bad' }]] : []),
      ...(change.left > 0 && (amount || change.icon === 'bandage') ? [[{ icon: change.icon, text: `${amount < 0 ? '−' : '+'}${Math.abs(amount)}`, kind: amount < 0 ? 'bad' : 'good' }]] : []),
    ])
    this.hits.forEach((mark, i) => {
      const wound = wounds[i]
      mark.style.opacity = String(wound?.from ? Math.min(1, wound.left / 0.25) : 0)
      if (!wound?.from) return
      mark.style.setProperty('--turn', `${bearing(runner.yaw, wound.from.x - runner.position.x, wound.from.z - runner.position.z)}rad`)
      mark.style.setProperty('--wide', `${Math.round(14 + Math.min(40, wound.lost) * 0.8)}deg`)
    })
    this.hurt.style.opacity = String(Math.max(this.game.hurt * 0.7, (1 - health / LOW) * 0.85, bleeding > 0 ? 0.18 : 0))
  }

  private carried() {
    const { pockets, meal } = this.game
    const { ration } = pockets
    return ration && !meal ? [[{ key: keyLabel('H'), icon: ration.icon, text: `+${ration.heal}` }]] : []
  }

  update() {
    const { rounds, pockets, standing, powers, notice } = this.game
    const seconds = Math.ceil(rounds.left)
    const fighting = rounds.phase === 'round'
    fill(this.phase, fighting ? '' : 'Supply run', fighting ? [] : [[{ icon: 'supplies' }]])
    this.clock.textContent = fighting ? '' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    fill(this.left, fighting ? 'Cops left' : 'Start round', [[fighting ? { icon: 'cops', text: String(standing + rounds.waiting) } : { key: keyLabel('Enter'), icon: 'play' }]])
    this.round.textContent = String(Math.max(1, rounds.round))
    this.round.dataset.next = String(!fighting)
    this.money.textContent = money(pockets.money)
    this.pay()
    this.body()
    this.stamina.style.transform = `scaleX(${Math.max(0, this.game.runner.stamina)})`
    this.stamina.dataset.spent = String(this.game.runner.spent)
    const { held } = pockets
    this.arm.textContent = held ? pockets.name(held) : BLOWS[pockets.melee].label
    this.count()
    this.scope.hidden = !this.game.scoped
    this.scope.dataset.glass = (held && pockets.fitted(held, 'scope') && FITTINGS[held]?.scope?.piece) || (held && SHOTS[held].glass) || 'glass'
    this.aim.hidden = this.game.seated || this.game.browsing || this.game.wheel !== null || Boolean(held) && this.game.runner.zoom > 0.6
    fill(this.boards, 'Pack', this.game.driving ? [] : [...this.carried(), ...this.tote()])
    const active: { icon: Icon; text?: string; kind?: string }[][] = [...pockets.perks].map((perk) => [{ icon: perk }])
    if (pockets.disguise > 0) active.unshift([{ icon: 'clothes', text: String(Math.ceil(pockets.disguise)), kind: 'timed' }])
    if (pockets.uniform) active.unshift([{ icon: 'cops' }])
    if (this.game.border) active.push([{ icon: 'way', text: `${Math.min(NEEDED, rounds.stayed)} / ${NEEDED}`, kind: rounds.stayed >= NEEDED ? 'open' : undefined }])
    if (rounds.bonus > 1) active.push([{ icon: 'cash', text: `×${rounds.bonus}` }])
    if (pockets.revive) active.push([{ icon: 'revive' }])
    if (powers.instant > 0) active.push([{ icon: 'instant', text: String(Math.ceil(powers.instant)) }])
    if (powers.double > 0) active.push([{ icon: 'double', text: String(Math.ceil(powers.double)) }])
    fill(this.perks, 'Active perks', active)
    this.trip()
    this.choose()
    const state = fighting || standing || this.game.watched ? (this.game.hidden ? 'hidden' : this.game.unseen < 0.5 ? 'seen' : 'searching') : null
    fill(this.seen, state ?? '', state ? [[{ icon: state }]] : [])
    this.seen.dataset.state = state ?? ''
    this.sell()
    this.white.style.opacity = String(this.game.white ** 1.5 * GLARE)
    const { prompt } = this.game
    this.prompt.hidden = !prompt
    if (prompt) fill(this.prompt, prompt.label, [[...(prompt.key ? [{ key: keyLabel(prompt.key) }] : []), ...prompt.icons.map((shape) => ({ icon: shape })), { text: prompt.note, kind: prompt.lacking ? 'lacking' : undefined }]])
    fill(this.notice, notice.left > 0 ? notice.label : '', notice.left > 0 ? [notice.icons.map((shape) => ({ icon: shape }))] : [])
    this.aim.style.setProperty('--open', `${Math.round(this.game.open)}px`)
    this.aim.dataset.hit = this.game.struck.left > 0 ? this.game.struck.kind : ''
    if (rounds.phase === 'over' && !this.over.open) {
      document.exitPointerLock()
      element('over-round').textContent = String(rounds.round)
      element('over-downed').textContent = String(this.game.downed)
      element('over-money').textContent = money(pockets.money)
      element('map').hidden = true
      const buttons = [...this.over.querySelectorAll('button')]
      for (const button of buttons) button.disabled = true
      setTimeout(() => {
        for (const button of buttons) button.disabled = false
        buttons[0].focus()
      }, WAIT)
      this.over.showModal()
    }
  }
}
