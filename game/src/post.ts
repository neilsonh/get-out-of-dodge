export interface Post {
  channel: string
  from: string
  to?: string
  letter: unknown
}

const HEAVIEST = 2 ** 20
const [writer, reader] = [new TextEncoder(), new TextDecoder()]

export function sealed({ letter, ...post }: Post): Uint8Array<ArrayBuffer> {
  const bytes = (letter as { bytes?: unknown } | null)?.bytes
  const cargo = bytes instanceof Uint8Array ? bytes : new Uint8Array(0)
  const head = writer.encode(JSON.stringify({ ...post, letter: cargo.length ? { ...(letter as object), bytes: undefined } : letter }))
  const whole = new Uint8Array(4 + head.length + cargo.length)
  new DataView(whole.buffer).setUint32(0, head.length, true)
  whole.set(head, 4)
  whole.set(cargo, 4 + head.length)
  return whole
}

export function opened(parcel: unknown): Post | null {
  if (!(parcel instanceof ArrayBuffer) || parcel.byteLength < 4 || parcel.byteLength > HEAVIEST) return null
  const long = new DataView(parcel).getUint32(0, true)
  if (4 + long > parcel.byteLength) return null
  try {
    const post = JSON.parse(reader.decode(new Uint8Array(parcel, 4, long)))
    if (typeof post?.channel !== 'string' || typeof post.from !== 'string' || (post.to !== undefined && typeof post.to !== 'string') || typeof post.letter !== 'object' || post.letter === null) return null
    if (4 + long < parcel.byteLength) post.letter.bytes = new Uint8Array(parcel.slice(4 + long))
    return post
  } catch {
    return null
  }
}
