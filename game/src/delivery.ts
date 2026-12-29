import { Courier, cut, type Piece } from './courier'
import type { Group } from './group'

const [BEAT, HELD] = [100, 60000]

const hex = async (bytes: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', bytes))].map((one) => one.toString(16).padStart(2, '0')).join('')

export const stamp = (town: string) => fetch(`/desk/stamp/${town}`).then((reply) => (reply.ok ? (reply.json() as Promise<string>) : null)).catch(() => null)

export function deliver(group: Group, town: string) {
  let parcel: Promise<{ bytes: Uint8Array; mark: string } | null> | null = null
  let last = 0
  const load = async () => {
    const reply = await fetch(`/desk/parcel/${town}`)
    if (!reply.ok) return null
    const bytes = new Uint8Array(await reply.arrayBuffer())
    return { bytes, mark: await hex(bytes) }
  }
  group.onWant = async (asked, part, to) => {
    if (asked !== town) return
    last = performance.now()
    parcel ??= load().catch(() => null)
    const whole = await parcel
    if (!whole) return void (parcel = null)
    const piece = cut(town, whole.mark, whole.bytes, part)
    if (piece) group.send(piece, to)
  }
  setInterval(() => {
    if (parcel && performance.now() - last > HELD) parcel = null
  }, HELD)
}

export async function fetchTown(group: Group, town: string, onShare: (share: number) => void) {
  const courier = new Courier(town, (part) => group.want(town, part))
  group.onPiece = (piece: Piece) => courier.take(piece, performance.now())
  try {
    while (group.state === 'in' && group.stand.at === 'town' && group.stand.town === town) {
      courier.want(performance.now())
      onShare(courier.share)
      const { whole } = courier
      if (whole) {
        if ((await hex(whole.parcel)) !== whole.mark) return false
        return (await fetch(`/desk/parcel/${town}`, { method: 'POST', body: whole.parcel })).ok
      }
      await new Promise((done) => setTimeout(done, BEAT))
    }
    return false
  } finally {
    group.onPiece = () => undefined
  }
}
