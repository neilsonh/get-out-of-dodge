import type { Game } from './game'
import type { Player } from './player'
import { assist, keyName, kindOf, Presses, tilt, type Kind } from './stick'

const TURN = 3.3
const RISE = 2.1
const AGAIN = 190
const SOFT = 0.35

interface World {
  game: Game
  player: Player
  held: () => boolean
  pause: () => void
  map: { open: boolean; show: (open: boolean) => void; center: () => void; slide: (right: number, down: number, levels: number, delta: number) => void }
}

let kind: Kind = null

export const label = (key: string) => keyName(key, kind)

export const PAD_KEYS = () =>
  [
    ['L stick', 'Move'],
    ['R stick', 'Look'],
    ['L3', 'Sprint'],
    [kind === 'sony' ? '○' : 'B', 'Crouch'],
    [kind === 'sony' ? 'R2' : 'RT', 'Attack'],
    [kind === 'sony' ? 'L2' : 'LT', 'Aim'],
    [label('R'), 'Reload'],
    [label('Q'), 'Swap gun'],
    ['R3', 'Melee'],
    [label('G'), 'Grenade'],
    [label('Tab'), 'Pack, hold'],
    [kind === 'sony' ? '✕' : 'A', 'Use, jump'],
    [label('F'), 'Barricade'],
    [label('H'), 'Heal'],
    ['D-pad ←', 'Change view'],
    [kind === 'sony' ? 'Touchpad' : 'View', 'Town map'],
    [label('Enter'), 'Start round'],
    [kind === 'sony' ? 'Options' : 'Menu', 'Pause'],
  ] as const

function change(next: Kind) {
  if (kind === next) return
  kind = next
  document.body.dataset.pad = next ?? ''
  dispatchEvent(new Event('padchange'))
}

function rumble(pad: Gamepad, strong: number, weak: number, duration: number) {
  void pad.vibrationActuator?.playEffect?.('dual-rumble', { startDelay: 0, duration, strongMagnitude: strong, weakMagnitude: weak }).catch(() => undefined)
}

export class Pad {
  private presses = new Presses()
  private turned = 0
  private index: number | null = null
  private shots = 0
  private health = 0
  private gun: string | null = null

  constructor(private world: World) {
    const typed = () => change(null)
    addEventListener('keydown', typed, { capture: true })
    addEventListener('mousedown', typed, { capture: true })
    addEventListener('gamepaddisconnected', ({ gamepad }) => {
      if (gamepad.index !== this.index) return
      this.index = null
      this.let()
      change(null)
      world.pause()
    })
  }

  private let() {
    const { player, game } = this.world
    player.stick = [0, 0]
    player.keys.delete('Space')
    player.keys.delete('ShiftLeft')
    game.pedal = [0, 0]
  }

  update(delta: number) {
    const pad = navigator.getGamepads().find((one) => one?.connected && one.mapping === 'standard')
    if (!pad) {
      this.world.game.pedal = [0, 0]
      return
    }
    this.index = pad.index
    const now = performance.now()
    const { presses } = this
    presses.read(pad.buttons.map(({ value, pressed }) => (pressed ? Math.max(value, 1) : value)), now)
    const move = tilt(pad.axes[0], pad.axes[1])
    const look = tilt(pad.axes[2], pad.axes[3], 1.8)
    if (presses.fresh.size || Math.hypot(...move, ...look) > SOFT) change(kindOf(pad.id))
    const open = document.querySelector<HTMLDialogElement>('dialog[open]')
    if (open) {
      this.let()
      return this.choose(open)
    }
    const { game, player } = this.world
    if (this.world.held() || game.stopped) return this.let()
    this.feel(pad)
    if (presses.fresh.has('options')) return this.world.pause()
    if (presses.fresh.has('touchpad') || presses.fresh.has('share')) this.world.map.show(!this.world.map.open)
    const { map } = this.world
    if (map.open) {
      if (presses.fresh.has('circle')) map.show(false)
      if (presses.fresh.has('r3')) map.center()
      map.slide(look[0], look[1], Number(presses.has('up')) - Number(presses.has('down')), delta)
      player.stick = game.driving ? [0, 0] : [move[0], -move[1]]
      game.pedal = game.driving ? [(pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0), -move[0]] : [0, 0]
      return
    }
    if (game.driving) {
      player.stick = [0, 0]
      game.pedal = [(pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0), -move[0]]
      player.look(-look[0] * TURN * delta, look[1] * RISE * delta)
      if (presses.fresh.has('right')) game.heal()
      if (presses.fresh.has('square')) game.refuel()
      if (presses.fresh.has('cross') && game.fleet.slow) return game.use()
      return this.jump()
    }
    if (presses.freed.has('l1') && game.wheel) game.reach(false)
    if (game.wheel) {
      player.stick = [move[0], -move[1]]
      if (Math.hypot(...look) > SOFT) game.wheel = [look[0] * 70, look[1] * 70]
      return
    }
    if (game.browsing) return this.shop(now, move[1])
    player.stick = [move[0], -move[1]]
    this.aim(delta, move, look)
    this.act(move)
  }

  private jump() {
    const { fresh, freed } = this.presses
    const { game, player } = this.world
    if (fresh.has('cross')) game.prompt?.key === 'E' ? game.use() : player.keys.add('Space')
    if (freed.has('cross')) player.keys.delete('Space')
  }

  private aim(delta: number, move: [number, number], look: [number, number]) {
    const { game, player } = this.world
    const { presses } = this
    const help = assist(game.targets(), delta, Math.hypot(...move, ...look) > 0.05, presses.length('l2', performance.now()) < 180 && presses.has('l2'))
    const fine = player.fine * help.slow
    player.look(-look[0] * TURN * fine * delta + help.yaw, look[1] * RISE * fine * delta + help.pitch)
  }

  private act(move: [number, number]) {
    const { game, player } = this.world
    const { presses } = this
    const { fresh, freed } = presses
    if (fresh.has('r2')) game.trigger(true)
    if (freed.has('r2')) game.trigger(false)
    if (fresh.has('l2')) player.sighting = true
    if (freed.has('l2')) player.sighting = false
    this.jump()
    if (fresh.has('l3')) player.keys.add('ShiftLeft')
    else if (kind && -move[1] < 0.4) player.keys.delete('ShiftLeft')
    if (fresh.has('circle')) player.low = !player.low
    if (fresh.has('r3')) game.punch()
    if (fresh.has('r1')) game.toss('frag')
    if (fresh.has('l1')) game.reach(true)
    if (fresh.has('triangle')) game.swap()
    if (fresh.has('square')) game.reload()
    if (fresh.has('left')) player.first = !player.first
    if (fresh.has('down')) game.build()
    if (fresh.has('right')) game.heal()
    if (fresh.has('up')) game.begin()
  }

  private shop(now: number, lean: number) {
    const { game } = this.world
    const { fresh } = this.presses
    this.let()
    const push = Math.abs(lean) > 0.5 && now - this.turned > AGAIN ? Math.sign(lean) : 0
    const step = Number(fresh.has('down')) - Number(fresh.has('up')) || push
    if (push) this.turned = now
    if (step) game.next(step)
    if (fresh.has('right')) game.skip()
    if (fresh.has('circle')) game.browse(false)
    else if (fresh.has('cross')) game.use()
  }

  private choose(open: HTMLDialogElement) {
    const { fresh } = this.presses
    const all = [...open.querySelectorAll<HTMLElement>('input, button')]
    const at = all.indexOf(document.activeElement as HTMLElement)
    const main = open.querySelector<HTMLElement>('button:not(.quiet)')
    const step = Number(fresh.has('down') || fresh.has('right')) - Number(fresh.has('up') || fresh.has('left'))
    if (step) all[at < 0 ? all.indexOf(main!) : (at + step + all.length) % all.length]?.focus()
    if (fresh.has('cross')) (at < 0 ? main : all[at])?.click()
    if (open.id === 'pause' && (fresh.has('circle') || fresh.has('options'))) open.close()
  }

  private feel(pad: Gamepad) {
    const { pockets } = this.world.game
    const { held, health } = pockets
    const left = held ? pockets.loaded[held] : 0
    if (held && held === this.gun && left < this.shots) rumble(pad, 0.35, 0.7, 70)
    if (health < this.health - 0.5) rumble(pad, Math.min(1, 0.3 + (this.health - health) / 40), 0.5, 180)
    this.gun = held
    this.shots = left
    this.health = health
  }
}
