export type KeyState = 'saved' | 'wrong' | 'offline'

const SAYS: Record<KeyState | 'asking', string> = { asking: 'Checking', saved: 'Saved', wrong: 'Wrong key', offline: 'No connection' }

async function save(key: string): Promise<KeyState> {
  try {
    const reply = await fetch('/desk/key', { method: 'POST', body: key })
    return reply.ok ? (await reply.json()).state : 'offline'
  } catch {
    return 'offline'
  }
}

export function askKey(first: boolean, joins = false) {
  const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
  const dialog = element<HTMLDialogElement>('key')
  const form = element<HTMLFormElement>('key-form')
  const input = element<HTMLInputElement>('key-text')
  const button = element<HTMLButtonElement>('key-save')
  const says = element('key-state')
  const page = new AbortController()
  const on = { signal: page.signal }
  let asking = false
  const say = (state: KeyState | 'asking' | null) => {
    asking = state === 'asking'
    says.textContent = state && SAYS[state]
    says.dataset.state = state ?? ''
    button.disabled = asking || !input.value.trim()
    input.readOnly = asking
    input.setAttribute('aria-invalid', String(state === 'wrong'))
  }
  input.value = ''
  element('key-back').hidden = first
  element('key-join').hidden = !joins
  say(null)
  dialog.showModal()
  return new Promise<boolean>((done) => {
    const finish = (saved: boolean) => {
      page.abort()
      input.value = ''
      dialog.close()
      done(saved)
    }
    input.addEventListener('input', () => !asking && say(null), on)
    const leave = () => !first && !asking && finish(false)
    dialog.addEventListener('keydown', (event) => {
      event.stopPropagation()
      if (event.key !== 'Escape') return
      event.preventDefault()
      leave()
    }, on)
    dialog.addEventListener('cancel', (event) => event.preventDefault(), on)
    dialog.addEventListener('close', () => {
      if (page.signal.aborted) return
      dialog.showModal()
      leave()
    }, on)
    element('key-back').addEventListener('click', leave, on)
    element('key-join').addEventListener('click', () => !asking && finish(false), on)
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      if (asking || !input.value.trim()) return
      say('asking')
      const state = await save(input.value.trim())
      if (page.signal.aborted) return
      say(state)
      if (state === 'saved') return finish(true)
      input.focus()
      if (state === 'wrong') input.select()
    }, on)
  })
}

export async function needKey(joins: boolean) {
  const { set } = await fetch('/desk/key')
    .then((reply) => (reply.ok ? reply.json() : { set: true }))
    .catch(() => ({ set: true }))
  return set || (await askKey(true, joins))
}
