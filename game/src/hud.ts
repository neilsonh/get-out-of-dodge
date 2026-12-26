import type { Game } from './game'
import { PARTS } from './trip'
import { BLOWS, PERKS, SHOTS, THROWN, TRADES, type Thrown } from './goods'

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T

const SHOWN = 9
const money = (amount: number) => `$${amount.toLocaleString('en-US')}`

export class Hud {
  private phase = element('phase')
  private clock = element('clock')
  private left = element('left')
  private round = element('round')
  private money = element('money')
  private health = element('health')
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
      if (event.button === 0 && document.pointerLockElement) game.trigger(true)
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
      if (event.repeat || game.stopped) return
      if (event.code === 'KeyE') game.use()
      if (event.code === 'KeyF') game.build()
      if (event.code === 'KeyV') game.punch()
      if (event.code === 'KeyG') game.toss('frag')
      if (event.code === 'KeyT') game.toss('flash')
      if (event.code === 'KeyQ') game.next(1)
      if (event.code === 'Tab') {
        event.preventDefault()
        game.skip()
      }
      if (event.code === 'KeyR') game.reload()
      if (event.code === 'Enter') game.begin()
      if (event.code === 'Digit1' || event.code === 'Digit2') game.hold(Number(event.code.slice(-1)) - 1)
    })
  }

  private sell() {
    const { near, pockets, pick } = this.game
    this.offer.hidden = !near
    this.offer.classList.toggle('many', (near?.goods.length ?? 0) > 6)
    const rows = near?.goods.map((good) => pockets.offer(good)) ?? []
    const key = near ? JSON.stringify([near.name, pick, rows]) : ''
    if (key === this.drawn) return
    this.drawn = key
    if (!near) return
    const name = document.createElement('h2')
    name.textContent = near.name
    const list = document.createElement('ul')
    const first = Math.max(0, Math.min(pick - 4, rows.length - SHOWN))
    let rack = ''
    rows.forEach(({ label, detail, price, blocked }, i) => {
      if (i < first || i >= first + SHOWN) return
      const { gun } = near.goods[i]
      const kind = rows.length > SHOWN ? (gun ? SHOTS[gun].rack : 'Gear') : ''
      if (kind !== rack) list.append(Object.assign(document.createElement('li'), { textContent: (rack = kind), className: 'rack' }))
      const row = document.createElement('li')
      row.dataset.picked = String(i === pick)
      row.dataset.blocked = String(blocked !== null)
      const parts = [i === pick ? 'E' : '', label, detail, blocked === null ? money(price) : blocked === 'Not enough' ? money(price) : blocked]
      row.append(...parts.map((text) => Object.assign(document.createElement('span'), { textContent: text })))
      list.append(row)
    })
    const trade = Object.assign(document.createElement('p'), { textContent: [near.stand ? '' : TRADES[near.trade].label, rows.length > SHOWN ? `Q next · Tab next kind · ${pick + 1} / ${rows.length}` : rows.length > 1 ? 'Q next' : ''].filter(Boolean).join(' · ') })
    this.offer.replaceChildren(name, trade, list)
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
    this.other.textContent = other ? `Q ${SHOTS[other].label} ${loaded[other]} / ${spare[other]}` : ''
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
    this.low.textContent = spare[held] ? 'R  Reload' : loaded[held] ? 'Low ammo' : 'No ammo'
  }

  private trip() {
    const { getaway, runner } = this.game
    const { stage, parts, at, left, ways } = getaway
    const { x, z } = runner.position
    const far = (px: number, pz: number) => `${Math.round(Math.hypot(px - x, pz - z))} m`
    const rows: [string, string][] = []
    if (stage === 'parts') for (const part of parts) rows.push([String(part.got), part.got ? `${PARTS[part.part].label}  ✓` : `${PARTS[part.part].label}  ${part.name}  ${far(...part.at)}`])
    if (stage === 'parts' || stage === 'ready') rows.push(['car', `Car  ${far(at.x, at.z)}`])
    if (stage === 'warming') rows.push(['car', `Engine  0:${String(Math.ceil(left) % 60 || (left > 1 ? 60 : 0)).padStart(2, '0')}`])
    if (stage === 'driving') rows.push(['car', `Way out  ${Math.min(...ways.map(([px, pz]) => Math.round(Math.hypot(px - x, pz - z))))} m`])
    const key = JSON.stringify(rows)
    if (this.parts.dataset.key === key) return
    this.parts.dataset.key = key
    this.parts.replaceChildren(...rows.map(([got, text]) => {
      const row = Object.assign(document.createElement('span'), { textContent: text })
      row.dataset.got = got
      return row
    }))
  }

  update() {
    const { rounds, pockets, standing, powers, notice } = this.game
    const seconds = Math.ceil(rounds.left)
    const fighting = rounds.phase === 'round'
    this.phase.textContent = fighting ? '' : 'Supply run'
    this.clock.textContent = fighting ? '' : `0:${String(seconds).padStart(2, '0')}`
    this.left.textContent = fighting ? `${standing + rounds.waiting} cops` : 'Enter to start'
    this.round.textContent = String(Math.max(1, rounds.round))
    this.round.dataset.next = String(!fighting)
    this.money.textContent = money(pockets.money)
    this.pay()
    this.health.style.transform = `scaleX(${pockets.health / pockets.most})`
    this.stamina.style.transform = `scaleX(${Math.max(0, this.game.runner.stamina)})`
    const { held } = pockets
    this.arm.textContent = held ? SHOTS[held].label + (pockets.tuned.has(held) ? ' +' : '') : BLOWS[pockets.melee].label
    this.count()
    this.scope.hidden = !this.game.scoped
    this.aim.hidden = this.game.driving || Boolean(held) && this.game.runner.zoom > 0.6
    const thrown = (['frag', 'flash'] as Thrown[]).filter((kind) => pockets.thrown[kind]).map((kind) => `${kind === 'frag' ? 'G' : 'T'} ${THROWN[kind]} ${pockets.thrown[kind]}`)
    this.boards.textContent = [...thrown, ...(pockets.boards ? [`F Barricade ${pockets.boards}`] : [])].join('   ')
    const active = [...pockets.perks].map((perk) => PERKS[perk])
    if (pockets.disguise > 0) active.push(`Disguise ${Math.ceil(pockets.disguise)}`)
    if (pockets.revive) active.push('Revive')
    if (powers.instant > 0) active.push(`One-hit downs ${Math.ceil(powers.instant)}`)
    if (powers.double > 0) active.push(`Double money ${Math.ceil(powers.double)}`)
    this.perks.textContent = active.join('\n')
    this.trip()
    this.seen.textContent = fighting || standing || this.game.watched ? (this.game.hidden ? 'Hidden' : this.game.unseen < 0.5 ? 'Seen' : 'Searching') : ''
    this.seen.dataset.state = this.seen.textContent.toLowerCase()
    this.sell()
    const { prompt } = this.game
    this.prompt.hidden = !prompt
    this.prompt.textContent = prompt
    this.notice.textContent = notice.left > 0 ? notice.text : ''
    this.hurt.style.opacity = String(Math.max(this.game.hurt * 0.7, 1 - pockets.health / pockets.most))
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
