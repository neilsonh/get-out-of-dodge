import { leave } from './breath'
import { needKey } from './key'
import { follows, membership, quit } from './membership'

const query = new URLSearchParams(location.search)
const loading = document.getElementById('loading')!

function turnBack() {
  leave()
  if (follows()) quit()
  loading.dataset.left = 'true'
  window.stop()
  location.assign('/')
}

document.getElementById('turn-back')!.addEventListener('click', turnBack)
addEventListener(
  'keydown',
  (event) => {
    if (event.key !== 'Escape' || loading.hidden) return
    event.preventDefault()
    event.stopImmediatePropagation()
    turnBack()
  },
  true,
)

loading.hidden = !['town', 'bench', 'eye', 'drive'].some((key) => query.has(key))
if (loading.hidden) {
  const keyed = follows() || (await needKey(!membership()))
  await import('./atlas')
  if (!keyed) {
    document.getElementById('together')!.click()
    document.getElementById('meet')!.addEventListener('close', () => location.reload())
  }
} else await import('./main')

export {}
