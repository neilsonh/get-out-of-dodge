import { leave } from './breath'
import { needKey } from './key'
import { follows, quit } from './membership'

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
  await needKey()
  await import('./atlas')
} else await import('./main')

export {}
