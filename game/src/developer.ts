import { decode } from './decode'

export interface Order {
  id: number
  file: string
  flip: boolean
}

export interface Print {
  id: number
  image: ImageBitmap | null
}

const here = self as unknown as { postMessage: (print: Print, moved: Transferable[]) => void; onmessage: ((event: MessageEvent<Order>) => void) | null }

here.onmessage = async ({ data: { id, file, flip } }) => {
  const image = await decode(file, flip).catch(() => null)
  here.postMessage({ id, image }, image ? [image] : [])
}
