export type Surface = 'hard' | 'grass' | 'dirt'
type Covers = (x: number, z: number) => boolean

export function surfaces({ size, side, pixels, paved, lawn, road }: { size: number; side: number; pixels: ArrayLike<number> | null; paved: Covers; lawn: Covers; road: Covers }) {
  return (x: number, z: number): Surface => {
    if (lawn(x, z)) return 'grass'
    if (paved(x, z) || road(x, z)) return 'hard'
    if (!pixels) return 'dirt'
    const [column, row] = [x, z].map((at) => Math.min(side - 1, Math.max(0, Math.floor((at / size + 0.5) * side))))
    const at = (row * side + column) * 4
    return pixels[at] > 127 ? 'grass' : pixels[at + 1] > 127 ? 'hard' : 'dirt'
  }
}

export function pixelsOf(image: HTMLImageElement | HTMLCanvasElement) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = image.width
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.drawImage(image, 0, 0, image.width, image.width)
  return pen.getImageData(0, 0, image.width, image.width).data
}
