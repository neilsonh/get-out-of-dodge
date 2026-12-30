import { CHARACTERS } from './characters'
import { portrait } from './faces'
import { Group, spaced, typed, type Stand, type State } from './group'
import { steady } from './gather'
import { helperOf, inviteOf, readInvite } from './invite'
import { enlist, membership, quit } from './membership'
import { answer, meeting, wire } from './meeting'
import type { Status } from './net'
import { SEATS } from './party'
import { keep, settings } from './settings'
import { openTalk } from './talk'

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const BEAT = 500
const LOCAL = Boolean(import.meta.env.VITE_LOCAL)
const TROUBLE: Record<Exclude<State | Status | 'stuck', 'in'>, string> = { opening: 'Connecting', waiting: 'Waiting for host to let you in', denied: 'Host said no', closed: 'Game ended', offline: 'No connection', stuck: 'Could not connect', seeking: 'Connecting', missing: 'No game found', full: 'Game full', edition: 'Different version', lost: 'Host disconnected' }

function doing({ at, label, share }: Stand, hosting: boolean) {
  if (at === 'building') return `${label} ${Math.round((share ?? 0) * 100)}%`
  if (at === 'town') return label ?? ''
  return hosting ? 'Pick a town' : 'Host is picking a town'
}

export function openLobby(onStand: (stand: Stand, group: Group, say: (text: string | null) => void) => void): Group | null {
  const mine = membership()
  const [door, panel, dialog] = [element<HTMLButtonElement>('together'), element('lobby'), element<HTMLDialogElement>('meet')]
  door.hidden = mine !== null
  panel.hidden = mine === null
  const player = element<HTMLInputElement>('meet-player')
  const enter = (hosting: boolean, helper: string, code?: string) => {
    keep({ name: player.value.trim(), ...(hosting ? { helper } : { met: helper }) })
    enlist({ hosting, helper, code })
    if (!hosting) sessionStorage.removeItem('pack')
    location.reload()
  }
  door.addEventListener('click', () => dialog.showModal())
  dialog.addEventListener('keydown', (event) => event.stopPropagation())
  element('meet-back').addEventListener('click', () => dialog.close())
  const code = element<HTMLInputElement>('meet-code')
  const join = element<HTMLButtonElement>('meet-join')
  const host = element<HTMLButtonElement>('meet-host')
  const helper = element<HTMLInputElement>('meet-helper')
  const invite = () => readInvite(code.value, settings.met || settings.helper, LOCAL)
  host.addEventListener('click', () => {
    const own = helperOf(helper.value, LOCAL)
    if (own) enter(true, own)
  })
  const ready = () => {
    const named = Boolean(player.value.trim())
    host.disabled = !named || !helperOf(helper.value, LOCAL)
    join.disabled = !named || !invite()
  }
  player.value = settings.name
  helper.value = settings.helper
  player.addEventListener('input', ready)
  helper.addEventListener('input', ready)
  code.addEventListener('input', () => {
    if (!code.value.includes('@')) code.value = spaced(typed(code.value))
    ready()
  })
  ready()
  element('meet-form').addEventListener('submit', (event) => {
    event.preventDefault()
    const given = invite()
    if (!join.disabled && given) enter(false, given.helper, given.code)
  })
  if (!mine) return null

  const group = new Group(wire('lobby', mine.code, mine.id), mine.hosting, () => settings.who, () => settings.name)
  const net = meeting()!
  element('lobby-code').textContent = spaced(mine.code)
  element('lobby-copy').addEventListener('click', () => {
    void navigator.clipboard.writeText(inviteOf(mine.code, mine.helper)).then(() => {
      element('lobby-copy').textContent = 'Copied'
      setTimeout(() => (element('lobby-copy').textContent = 'Copy invite'), 1500)
    })
  })
  element('lobby-leave').addEventListener('click', async () => {
    element<HTMLButtonElement>('lobby-leave').disabled = true
    group.leave()
    await net.leave()
    quit()
    if (!mine.hosting) sessionStorage.removeItem('pack')
    location.reload()
  })
  openTalk(mine.code, element('lobby-talk'), null)
  let [drawn, waited] = ['', '']
  let said: string | null = null
  const show = () => {
    const { members, stand } = group
    const state = net.status !== 'in' ? net.status : net.stuck ? 'stuck' : group.state === 'missing' ? 'seeking' : group.state
    element('lobby-state').textContent = state === 'in' ? (said ?? doing(stand, mine.hosting)) : TROUBLE[state]
    element('lobby-state').dataset.ok = String(['in', 'seeking', 'opening', 'waiting'].includes(state))
    const waiting = net.knocks.map(({ id }) => id).join()
    if (waiting !== waited) {
      waited = waiting
      element('lobby-door').replaceChildren(...net.knocks.map((knock) => {
        const row = document.createElement('li')
        const choose = (text: string, yes: boolean) => {
          const button = Object.assign(document.createElement('button'), { type: 'button', textContent: text })
          button.setAttribute('aria-label', `${text} ${knock.name}`)
          button.addEventListener('click', () => {
            answer(knock, yes)
            show()
          })
          return button
        }
        row.append(Object.assign(document.createElement('span'), { textContent: knock.name }), choose('Let in', true), choose('No', false))
        return row
      }))
    }
    const now = JSON.stringify(members)
    if (now !== drawn) {
      drawn = now
      element('lobby-players').replaceChildren(...Array.from({ length: SEATS }, (_, seat) => {
        const spot = document.createElement('li')
        const member = members[seat]
        if (member) spot.append(Object.assign(document.createElement('img'), { src: portrait(member.who), alt: CHARACTERS[member.who].label, draggable: false }), Object.assign(document.createElement('span'), { textContent: member.name }))
        return spot
      }))
    }
    if (!mine.hosting && state === 'in') onStand(stand, group, (text) => {
      said = text
      show()
    })
  }
  const beat = () => {
    group.beat()
    show()
  }
  steady(BEAT, beat)
  beat()
  return group
}
