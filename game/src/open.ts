import { leave } from './breath'

const query = new URLSearchParams(location.search)
const loading = document.getElementById('loading')!

function turnBack() {
  leave()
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

loading.hidden = !['town', 'bench', 'eye'].some((key) => query.has(key))
if (loading.hidden) await import('./atlas')
else await import('./main')

export {}
