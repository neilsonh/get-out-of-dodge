import type { Game } from './game'
import { picture } from './pictures'
import { fill, icon, keycap, type Icon } from './icons'
import { label as keyLabel } from './pad'
import { BLOWS, kitchen, SHOTS, TRADES, type Thrown } from './goods'
import { bearing } from './harm'

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const SHOWN = 7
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
  private drawn = ''

  constructor(private game: Game) {
    this.over.addEventListener('cancel', (event) => event.preventDefault())
    element('elsewhere').addEventListener('click', () => location.assign('/'))
    element('again').addEventListener('click', () => location.reload())
    addEventListener('mousedown', (event) => {
      if (event.button === 0 && document.pointerLockElement) game.browsing ? game.use() : game.trigger(true)
    })
    addEventListener('mouseup', (event) => {
      if (event.button === 0) game.trigger(false)
    })
    let turned = 0
    addEventListener('wheel', (event) => {
      if (game.stopped || performance.now() - turned < 140 || Math.abs(event.deltaY) < 2) return
      turned = performance.now()
      game.next(Math.sign(event.deltaY))
    })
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
      if (event.code === 'KeyE') game.use()
      if (event.code === 'KeyF') game.build()
      if (event.code === 'KeyH') game.heal()
      if (event.code === 'KeyV') game.punch()
      if (event.code === 'KeyG') game.toss('frag')
      if (event.code === 'KeyT') game.toss('flash')
      if (event.code === 'KeyQ') game.next(1)
      if (event.code === 'Tab') event.preventDefault()
      if (event.code === 'KeyR') game.reload()
      if (event.code === 'Enter') game.begin()
      if (event.code === 'Digit1' || event.code === 'Digit2') game.hold(Number(event.code.slice(-1)) - 1)
    })
  }

  private sell() {
    const { near, pockets, pick, browsing, shelf } = this.game
    const open = browsing && near !== null
    this.offer.hidden = !open
    const rows = open ? shelf.map((good) => pockets.offer(good)) : []
    const key = open ? JSON.stringify([near.name, pick, rows, keyLabel('Buy')]) : ''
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
      const { gun } = shelf[i]
      const kind = rows.length > SHOWN ? (gun ? SHOTS[gun].rack : 'Gear') : ''
      if (kind !== rack) list.append(Object.assign(document.createElement('li'), { textContent: (rack = kind), className: 'rack' }))
      const row = document.createElement('li')
      row.dataset.picked = String(i === pick)
      row.dataset.blocked = String(blocked !== null)
      const span = (className: string, text = '') => Object.assign(document.createElement('span'), { className, textContent: text })
      const shape = span('shape')
      shape.append(picture(shelf[i]))
      row.append(shape, span('label', label), ...(gun ? [] : [span('detail', detail)]), span('price', blocked === null || blocked === 'Not enough' || blocked === 'Full health' ? money(price) : blocked))
      list.append(row)
    })
    const trade = Object.assign(document.createElement('p'), { textContent: [near.stand ? '' : kitchen(near).label ?? TRADES[near.trade].label, rows.length > SHOWN ? `${pick + 1} / ${rows.length}` : ''].filter(Boolean).join(' · ') })
    const keys = document.createElement('footer')
    for (const [press, shape, does] of [['Choose', 'choose', 'Choose'], ...(rows.length > SHOWN ? [['Kind', 'next', 'Next kind']] : []), ['Buy', 'buy', 'Buy'], ['Close', 'close', 'Close']]) {
      const hint = document.createElement('span')
      hint.className = 'mark'
      hint.title = does
      hint.append(keycap(keyLabel(press)), icon(shape as Icon))
      keys.append(hint)
    }
    this.offer.replaceChildren(name, trade, list, keys)
  }

  private pay() {
    for (const gain of this.game.gains.splice(0)) {
      const pop = Object.assign(document.createElement('i'), { textContent: `+${gain}`, className: 'gain' })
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
    fill(this.other, 'Other gun', other ? [[{ key: keyLabel('Q'), text: `${SHOTS[other].label} ${loaded[other]} / ${spare[other]}` }]] : [])
    if (!held) {
      this.low.hidden = true
      return
    }
    const { clip } = SHOTS[held]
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
    const { getaway, runner } = this.game
    const { stage, parts, at, left, ways } = getaway
    const { x, z } = runner.position
    const far = (px: number, pz: number) => `${Math.round(Math.hypot(px - x, pz - z))} m`
    const rows: { icon?: Icon; text?: string; kind?: string }[][] = []
    if (stage === 'parts') for (const { part, got, at: spot } of parts) rows.push([{ icon: part, kind: String(got) }, got ? { icon: 'got' } : { text: far(...spot) }])
    if (stage === 'parts' || stage === 'ready') rows.push([{ icon: 'car', text: far(at.x, at.z), kind: 'car' }])
    if (stage === 'warming') rows.push([{ icon: 'engine', text: `${Math.floor(Math.ceil(left) / 60)}:${String(Math.ceil(left) % 60).padStart(2, '0')}`, kind: 'car' }])
    if (stage === 'driving') rows.push([{ icon: 'way', text: `${Math.min(...ways.map(([px, pz]) => Math.round(Math.hypot(px - x, pz - z))))} m`, kind: 'car' }])
    fill(this.parts, 'Getaway car', rows)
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
    const { bag, ration } = pockets
    if (!bag.length || meal) return []
    const first = ration ?? bag[0]
    const rest = bag.filter((_, i) => i !== bag.indexOf(first))
    return [[{ key: keyLabel('H'), icon: first.icon, text: `+${first.heal}` }, ...rest.map((good) => ({ icon: good.icon }))]]
  }

  update() {
    const { rounds, pockets, standing, powers, notice } = this.game
    const seconds = Math.ceil(rounds.left)
    const fighting = rounds.phase === 'round'
    fill(this.phase, fighting ? '' : 'Supply run', fighting ? [] : [[{ icon: 'supplies' }]])
    this.clock.textContent = fighting ? '' : `0:${String(seconds).padStart(2, '0')}`
    fill(this.left, fighting ? 'Cops left' : 'Start round', [[fighting ? { icon: 'cops', text: String(standing + rounds.waiting) } : { key: keyLabel('Enter'), icon: 'play' }]])
    this.round.textContent = String(Math.max(1, rounds.round))
    this.round.dataset.next = String(!fighting)
    this.money.textContent = money(pockets.money)
    this.pay()
    this.body()
    this.stamina.style.transform = `scaleX(${Math.max(0, this.game.runner.stamina)})`
    const { held } = pockets
    this.arm.textContent = held ? SHOTS[held].label + (pockets.tuned.has(held) ? ' +' : '') : BLOWS[pockets.melee].label
    this.count()
    this.scope.hidden = !this.game.scoped
    this.aim.hidden = this.game.driving || this.game.browsing || Boolean(held) && this.game.runner.zoom > 0.6
    const thrown = (['frag', 'flash'] as Thrown[]).filter((kind) => pockets.thrown[kind]).map((kind) => [{ key: keyLabel(kind === 'frag' ? 'G' : 'T'), icon: kind, text: String(pockets.thrown[kind]) }])
    fill(this.boards, 'Gear', [[{ icon: 'gas' as const, text: `${pockets.gas} mi` }], ...this.carried(), ...thrown, ...(pockets.boards ? [[{ key: keyLabel('F'), icon: 'boards' as const, text: String(pockets.boards) }]] : [])])
    const active: { icon: Icon; text?: string }[][] = [...pockets.perks].map((perk) => [{ icon: perk }])
    if (pockets.disguise > 0) active.push([{ icon: 'clothes', text: String(Math.ceil(pockets.disguise)) }])
    if (pockets.revive) active.push([{ icon: 'revive' }])
    if (powers.instant > 0) active.push([{ icon: 'instant', text: String(Math.ceil(powers.instant)) }])
    if (powers.double > 0) active.push([{ icon: 'double', text: String(Math.ceil(powers.double)) }])
    fill(this.perks, 'Active perks', active)
    this.trip()
    const state = fighting || standing || this.game.watched ? (this.game.hidden ? 'hidden' : this.game.unseen < 0.5 ? 'seen' : 'searching') : null
    fill(this.seen, state ?? '', state ? [[{ icon: state }]] : [])
    this.seen.dataset.state = state ?? ''
    this.sell()
    const { prompt } = this.game
    this.prompt.hidden = !prompt
    if (prompt) fill(this.prompt, prompt.label, [[...(prompt.key ? [{ key: keyLabel(prompt.key) }] : []), ...prompt.icons.map((shape) => ({ icon: shape })), { text: prompt.note, kind: prompt.lacking ? 'lacking' : undefined }]])
    fill(this.notice, notice.left > 0 ? notice.label : '', notice.left > 0 ? [notice.icons.map((shape) => ({ icon: shape }))] : [])
    this.aim.style.setProperty('--open', `${Math.round(this.game.open)}px`)
    this.aim.dataset.hit = String(this.game.struck > 0)
    if (rounds.phase === 'over' && !this.over.open) {
      document.exitPointerLock()
      element('over-round').textContent = String(rounds.round)
      element('over-downed').textContent = String(this.game.downed)
      element('over-money').textContent = money(pockets.money)
      this.over.showModal()
    }
  }
}
