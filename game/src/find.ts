import { icon } from './icons'
import type { Found } from './search'

const PAUSE = 280

export function addFinder(pick: (found: Found) => void) {
  const form = document.getElementById('find') as HTMLFormElement
  const input = document.getElementById('find-text') as HTMLInputElement
  const list = document.getElementById('find-list') as HTMLUListElement
  let found: Found[] = []
  let at = 0
  let timer = 0
  let asked = new AbortController()
  let going = false
  form.prepend(icon('searching'))

  const open = (shown: boolean) => {
    list.hidden = !shown
    input.setAttribute('aria-expanded', String(shown))
  }
  const mark = (next: number) => {
    at = next
    ;[...list.children].forEach((row, i) => row.setAttribute('aria-selected', String(i === at)))
    if (found.length) input.setAttribute('aria-activedescendant', `find-${at}`)
    else input.removeAttribute('aria-activedescendant')
  }
  const take = (place: Found) => {
    going = false
    input.value = [place.name, place.where].filter(Boolean).join(', ')
    open(false)
    input.blur()
    pick(place)
  }
  const say = (text: string) => {
    found = []
    list.replaceChildren(Object.assign(document.createElement('li'), { className: 'none', textContent: text }))
    mark(0)
    open(true)
  }
  const show = () => {
    if (!found.length) return say('No matches')
    list.replaceChildren(
      ...found.map((place, i) => {
        const row = Object.assign(document.createElement('li'), { id: `find-${i}` })
        row.setAttribute('role', 'option')
        row.append(Object.assign(document.createElement('strong'), { textContent: place.name }), Object.assign(document.createElement('span'), { textContent: place.where }))
        row.addEventListener('pointerdown', (event) => event.preventDefault())
        row.addEventListener('pointermove', () => at !== i && mark(i))
        row.addEventListener('click', () => take(place))
        return row
      }),
    )
    mark(0)
    open(true)
  }
  const ask = async () => {
    clearTimeout(timer)
    asked.abort()
    const mine = (asked = new AbortController())
    const text = input.value.trim()
    if (text.length < 3) {
      found = []
      form.dataset.busy = 'false'
      return open(false)
    }
    form.dataset.busy = 'true'
    try {
      const reply = await fetch(`/desk/search?q=${encodeURIComponent(text)}`, { signal: mine.signal })
      if (!reply.ok) throw new Error('search unavailable')
      found = await reply.json()
      if (mine.signal.aborted) return
      if (going && found.length) take(found[0])
      else show()
    } catch {
      if (!mine.signal.aborted) say('Search unavailable')
    }
    if (mine === asked) form.dataset.busy = 'false'
    going = false
  }

  input.addEventListener('input', () => {
    going = false
    found = []
    clearTimeout(timer)
    timer = window.setTimeout(() => void ask(), PAUSE)
  })
  input.addEventListener('focus', () => {
    input.select()
    if (found.length) open(true)
  })
  input.addEventListener('blur', () => open(false))
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') return open(false)
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!step || !found.length) return
    event.preventDefault()
    if (list.hidden) open(true)
    else mark((at + step + found.length) % found.length)
  })
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    if (found.length) return take(found[at])
    going = true
    void ask()
  })
}
