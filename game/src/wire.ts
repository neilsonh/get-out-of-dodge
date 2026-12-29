export interface Wire {
  readonly id: string
  say(letter: unknown, to?: string): void
  hear(tell: (letter: unknown, from: string) => void): void
  close(): void
}

interface Post {
  from: string
  to?: string
  letter: unknown
}

export function windows(room: string, id: string = crypto.randomUUID()): Wire {
  const channel = new BroadcastChannel(`party:${room}`)
  return {
    id,
    say: (letter, to) => channel.postMessage({ from: id, to, letter } satisfies Post),
    hear: (tell) => {
      channel.onmessage = ({ data }: MessageEvent<Post>) => {
        if (data.from !== id && (!data.to || data.to === id)) tell(data.letter, data.from)
      }
    },
    close: () => channel.close(),
  }
}
