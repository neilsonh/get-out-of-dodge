export type Renewal = { stage: 'none' } | { stage: 'ready' | 'whole' | 'done' | 'failed'; version: string } | { stage: 'loading'; version: string; share: number }

const PAGE = 'https://github.com/neilsonh/get-out-of-dodge#readme'
const [OFTEN, SELDOM, TIMES] = [400, 3000, 8]

export function wording(renewal: Renewal) {
  if (renewal.stage === 'none') return ''
  if (renewal.stage === 'loading') return `Updating ${Math.floor(renewal.share * 100)}%`
  if (renewal.stage === 'done') return 'Restart to update'
  return renewal.stage === 'failed' ? 'Update failed, try again' : `Update to ${renewal.version}`
}

export async function renew(button: HTMLButtonElement) {
  let now: Renewal = { stage: 'none' }
  const ask = async (method: string) => {
    const reply = await fetch('/desk/renewal', { method }).catch(() => null)
    if (reply?.ok) now = await reply.json()
    button.hidden = now.stage === 'none'
    button.disabled = now.stage === 'loading'
    button.textContent = wording(now)
  }
  const follow = async () => {
    while (now.stage === 'loading') {
      await new Promise((done) => setTimeout(done, OFTEN))
      await ask('GET')
    }
  }
  button.addEventListener('click', () => {
    if (now.stage === 'whole') open(PAGE, '_blank', 'noreferrer')
    else void ask('POST').then(follow)
  })
  for (let i = 0; i < TIMES && now.stage === 'none'; i++) {
    await ask('GET')
    if (now.stage === 'none') await new Promise((done) => setTimeout(done, SELDOM))
  }
  await follow()
}
