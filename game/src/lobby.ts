import { CHARACTERS } from './characters'
import { portrait } from './faces'
import { Group, LONG, typed, type Stand, type State } from './group'
import { steady } from './gather'
import { enlist, membership, quit } from './membership'
import { SEATS } from './party'
import { settings } from './settings'
import { openTalk } from './talk'
import { windows } from './wire'

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const BEAT = 500
const TROUBLE: Record<Exclude<State, 'in'>, string> = { seeking: 'Connecting', missing: 'No game found', full: 'Game full', edition: 'Different version', lost: 'Host disconnected' }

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
  const enter = (hosting: boolean, code?: string) => {
    enlist({ hosting, code })
    if (!hosting) sessionStorage.removeItem('pack')
    location.reload()
  }
  door.addEventListener('click', () => dialog.showModal())
  dialog.addEventListener('keydown', (event) => event.stopPropagation())
  element('meet-host').addEventListener('click', () => enter(true))
  element('meet-back').addEventListener('click', () => dialog.close())
  const code = element<HTMLInputElement>('meet-code')
  const join = element<HTMLButtonElement>('meet-join')
  code.addEventListener('input', () => {
    code.value = typed(code.value)
    join.disabled = code.value.length < LONG
  })
  element('meet-form').addEventListener('submit', (event) => {
    event.preventDefault()
    if (typed(code.value).length === LONG) enter(false, typed(code.value))
  })
  if (!mine) return null

  const group = new Group(windows(`lobby:${mine.code}`, mine.id), mine.hosting, () => settings.who)
  element('lobby-code').textContent = mine.code
  element('lobby-copy').addEventListener('click', () => {
    void navigator.clipboard.writeText(mine.code).then(() => {
      element('lobby-copy').textContent = 'Copied'
      setTimeout(() => (element('lobby-copy').textContent = 'Copy'), 1500)
    })
  })
  element('lobby-leave').addEventListener('click', () => {
    group.leave()
    quit()
    if (!mine.hosting) sessionStorage.removeItem('pack')
    location.reload()
  })
  openTalk(mine.code, element('lobby-talk'), null)
  let drawn = ''
  let said: string | null = null
  const show = () => {
    const { state, members, stand } = group
    element('lobby-state').textContent = state === 'in' ? (said ?? doing(stand, mine.hosting)) : TROUBLE[state]
    element('lobby-state').dataset.ok = String(state === 'in' || state === 'seeking')
    const now = JSON.stringify(members)
    if (now !== drawn) {
      drawn = now
      element('lobby-players').replaceChildren(...Array.from({ length: SEATS }, (_, seat) => {
        const spot = document.createElement('li')
        const member = members[seat]
        if (member) spot.append(Object.assign(document.createElement('img'), { src: portrait(member.who), alt: CHARACTERS[member.who].label, draggable: false }))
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
