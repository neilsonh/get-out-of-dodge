import { CHARACTERS } from './characters'
import { portrait } from './faces'
import { steady } from './gather'
import { icon, keycap } from './icons'
import { keepMic, micKept } from './membership'
import { settings } from './settings'
import { Voice } from './voice'
import { windows } from './wire'

const BEAT = 150
const LABELS = { off: 'Mic off', on: 'Mic on', blocked: 'Mic blocked' }

export function openTalk(room: string, place: HTMLElement, key: string | null) {
  const voice = new Voice(windows(`voice:${room}`), () => settings.who)
  const button = document.createElement('button')
  const faces = document.createElement('span')
  const says = document.createElement('span')
  button.type = 'button'
  button.className = 'mic'
  faces.className = 'talking'
  if (key) button.append(keycap(key))
  button.append(icon('mic'), says)
  place.replaceChildren(button, faces)
  place.hidden = false
  let shown = ''
  const show = () => {
    const now = JSON.stringify([voice.mic, voice.talking])
    if (now === shown) return
    shown = now
    says.textContent = LABELS[voice.mic]
    button.dataset.mic = voice.mic
    button.setAttribute('aria-pressed', String(voice.mic === 'on'))
    faces.replaceChildren(...voice.talking.map((who) => Object.assign(document.createElement('img'), { src: portrait(who), alt: CHARACTERS[who].label })))
  }
  const flip = async () => {
    const on = voice.mic !== 'on'
    keepMic(on)
    await voice.turn(on)
    show()
  }
  button.addEventListener('click', () => void flip())
  if (micKept()) void voice.turn(true)
  steady(BEAT, () => {
    voice.beat()
    show()
  })
  addEventListener('pagehide', () => voice.leave())
  show()
  return { voice, flip }
}
