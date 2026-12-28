import { halved, levels, squeeze, type Kind, type Level } from './squeeze'

export interface Ask {
  id: number
  image: ImageBitmap
  kind: Kind
  packed: boolean
  most: number
}

export interface Answer {
  id: number
  made: Level[]
}

const here = self as unknown as { postMessage: (answer: Answer, moved: Transferable[]) => void; onmessage: ((event: MessageEvent<Ask>) => void) | null }

here.onmessage = ({ data: { id, image, kind, packed, most } }) => {
  const { width, height } = image
  const pen = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!
  pen.drawImage(image, 0, 0)
  image.close()
  let whole: Level = { data: new Uint8Array(pen.getImageData(0, 0, width, height).data.buffer), width, height }
  while (whole.width > most) whole = halved(whole, kind === 'normal')
  const made = levels(whole, kind === 'normal').map((level) => (packed ? squeeze(level, kind) : level))
  here.postMessage({ id, made }, made.map(({ data }) => data.buffer))
}
