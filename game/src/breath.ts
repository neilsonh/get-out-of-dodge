const LONGEST = 40
let since = 0
let left = false

export function leave() {
  left = true
}

export function onward(next: () => void) {
  if (!left) next()
}

export async function pause() {
  await new Promise<void>((done) => setTimeout(() => onward(done)))
  since = performance.now()
}

export async function breathe() {
  if (performance.now() - since > LONGEST) await pause()
}
