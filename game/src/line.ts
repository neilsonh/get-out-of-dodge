type Heard = (data: never) => void

const REST = 500
const heard = new Map<string, Heard>()
const waiting: string[] = []
let line: WebSocket | null = null

function open() {
  line = new WebSocket(`ws://${location.host}/desk/line`)
  line.addEventListener('open', () => waiting.splice(0).forEach((letter) => line!.send(letter)))
  line.addEventListener('message', ({ data }) => {
    const letter = JSON.parse(data)
    heard.get(letter.name)?.(letter.data as never)
  })
  line.addEventListener('close', () => setTimeout(open, REST))
}

export function hear<T>(name: string, tell: (data: T) => void) {
  if (import.meta.hot) return import.meta.hot.on(name, tell)
  if (!line) open()
  heard.set(name, tell as Heard)
}

export function say(name: string, data: unknown) {
  if (import.meta.hot) return import.meta.hot.send(name, data)
  const letter = JSON.stringify({ name, data })
  if (line?.readyState === WebSocket.OPEN) line.send(letter)
  else waiting.push(letter)
}
