export type State = 'checking' | 'ok' | 'failed'
export interface Health {
  builder: State
  photos: State
}

const WORDS = { builder: 'Town builder: not working', photos: 'Photo walls: not working' }
const AGAIN = 3000

export function troubles({ builder, photos }: Health) {
  if (builder === 'failed') return [WORDS.builder]
  return photos === 'failed' ? [WORDS.photos] : []
}

export async function watch(place: HTMLElement) {
  const health: Health | null = await fetch('/desk/health').then((reply) => (reply.ok ? reply.json() : null)).catch(() => null)
  if (!health) return
  const found = troubles(health)
  place.replaceChildren(...found.map((text) => Object.assign(document.createElement('li'), { textContent: text })))
  place.hidden = !found.length
  if (Object.values(health).includes('checking')) setTimeout(() => void watch(place), AGAIN)
}
