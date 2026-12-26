import * as THREE from 'three'
import { GUNS, type Good, type Gun } from './goods'
import { silhouette } from './guns'

type Mark = Good['mark']
type Line = [number, number][]

const ring = (x: number, y: number, size: number, tall = size): Line => Array.from({ length: 25 }, (_, i) => [x + Math.cos((i / 24) * Math.PI * 2) * size, y + Math.sin((i / 24) * Math.PI * 2) * tall])

const DRAWN: Record<Exclude<Mark, Gun>, Line[]> = {
  knife: [[[-0.2, -0.03], [-0.2, 0.03], [-0.02, 0.03], [-0.02, 0.05], [0, 0.05], [0, 0.03], [0.2, 0.03], [0.3, 0], [0.24, -0.03], [0, -0.03], [0, -0.06], [-0.02, -0.06], [-0.02, -0.03], [-0.2, -0.03]]],
  frag: [ring(0, -0.02, 0.11, 0.13), [[-0.11, -0.02], [0.11, -0.02]], [[-0.04, 0.1], [-0.04, 0.16], [0.05, 0.16], [0.13, 0.08], [0.15, -0.04]], ring(-0.09, 0.15, 0.035)],
  flash: [[[-0.07, -0.15], [-0.07, 0.1], [0.07, 0.1], [0.07, -0.15], [-0.07, -0.15]], [[-0.04, 0.1], [-0.04, 0.16], [0.05, 0.16], [0.12, 0.08], [0.12, -0.06]], ring(-0.08, 0.16, 0.03), ring(0, -0.08, 0.015), ring(0, 0.02, 0.015)],
  bat: [[[-0.4, -0.02], [-0.4, 0.02], [-0.05, 0.03], [0.3, 0.055], [0.4, 0.04], [0.42, 0], [0.4, -0.04], [0.3, -0.055], [-0.05, -0.03], [-0.4, -0.02]]],
  crowbar: [[[-0.42, -0.06], [-0.34, -0.015], [0.3, -0.015], [0.36, -0.03], [0.4, -0.1], [0.43, -0.09], [0.4, 0], [0.32, 0.02], [-0.36, 0.02], [-0.44, -0.035], [-0.42, -0.06]]],
  plate: [ring(0, 0, 0.17), ring(0, 0, 0.1), [[-0.27, -0.17], [-0.27, 0.17], [-0.24, 0.12], [-0.24, 0.02], [-0.27, 0.02]], [[0.27, -0.17], [0.27, 0.17], [0.23, 0.08], [0.24, 0], [0.27, 0]]],
  cup: [[[-0.15, 0.1], [-0.12, -0.15], [0.1, -0.15], [0.13, 0.1], [-0.15, 0.1]], ring(0.17, -0.02, 0.06, 0.07), [[-0.06, 0.15], [-0.03, 0.19], [-0.06, 0.23]], [[0.04, 0.15], [0.07, 0.19], [0.04, 0.23]]],
  glass: [[[-0.11, 0.17], [-0.08, -0.17], [0.08, -0.17], [0.11, 0.17], [-0.11, 0.17]], [[-0.1, 0.05], [0.1, 0.05]]],
  can: [[[-0.09, 0.16], [-0.09, -0.16], [0.09, -0.16], [0.09, 0.16], [-0.09, 0.16]], [[0.03, 0.1], [-0.04, 0], [0.03, 0], [-0.03, -0.1]]],
  cross: [[[-0.06, 0.18], [0.06, 0.18], [0.06, 0.06], [0.18, 0.06], [0.18, -0.06], [0.06, -0.06], [0.06, -0.18], [-0.06, -0.18], [-0.06, -0.06], [-0.18, -0.06], [-0.18, 0.06], [-0.06, 0.06], [-0.06, 0.18]]],
  shirt: [[[-0.08, 0.17], [-0.22, 0.1], [-0.17, 0], [-0.11, 0.03], [-0.11, -0.18], [0.11, -0.18], [0.11, 0.03], [0.17, 0], [0.22, 0.1], [0.08, 0.17], [0, 0.12], [-0.08, 0.17]]],
  boards: [-0.12, 0, 0.12].map((y): Line => [[-0.36, y - 0.04], [0.36, y - 0.02], [0.36, y + 0.05], [-0.36, y + 0.03], [-0.36, y - 0.04]]).concat([-0.22, 0.22].map((x): Line => [[x, -0.2], [x, 0.2]])),
  shoe: [[[-0.3, 0.14], [-0.31, -0.1], [0.3, -0.1], [0.31, -0.03], [0.22, 0.02], [0.06, 0.05], [-0.06, 0.15], [-0.14, 0.09], [-0.24, 0.1], [-0.3, 0.14]], [[-0.31, -0.05], [0.3, -0.05]], [[0, 0.09], [0.05, 0.12]], [[0.05, 0.06], [0.1, 0.09]]],
}

const drawings = new Map<Gun, HTMLCanvasElement>()

function traced(gun: Gun) {
  const known = drawings.get(gun)
  if (known) return known
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const pen = canvas.getContext('2d')!
  const { path, middle, wide, tall } = silhouette(gun)
  const size = Math.min(440 / wide, 200 / tall)
  pen.translate(256, 128)
  pen.scale(size, size)
  pen.translate(-middle[0], -middle[1])
  pen.lineJoin = 'round'
  pen.strokeStyle = pen.fillStyle = 'rgb(246, 243, 232)'
  pen.lineWidth = 18 / size
  pen.stroke(path)
  pen.globalCompositeOperation = 'destination-out'
  pen.fill(path)
  pen.lineWidth = 5 / size
  pen.stroke(path)
  pen.setTransform(1, 0, 0, 1, 0, 0)
  for (let i = 0; i < 9000; i++) {
    pen.fillStyle = `rgba(0, 0, 0, ${Math.random() * 0.6})`
    pen.fillRect(Math.random() * 512, Math.random() * 256, 1 + Math.random() * 2, 1 + Math.random() * 2)
  }
  drawings.set(gun, canvas)
  return canvas
}

const isGun = (mark: Mark): mark is Gun => (GUNS as readonly string[]).includes(mark)

export function placard(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#b98f5e'
  pen.fillRect(0, 0, 512, 256)
  pen.fillStyle = '#9c754766'
  for (let x = 0; x < 512; x += 9) pen.fillRect(x, 0, 3, 256)
  pen.fillStyle = '#15110c'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.font = "700 92px 'Marker Felt', 'Comic Sans MS', sans-serif"
  text.toUpperCase().split(' ').forEach((word, i, words) => pen.fillText(word, 256, 128 + (i - (words.length - 1) / 2) * 104, 470))
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export function chalk(marks: Mark[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 256 * marks.length
  const pen = canvas.getContext('2d')!
  pen.lineCap = pen.lineJoin = 'round'
  marks.forEach((mark, row) => {
    const lines = isGun(mark) ? [] : DRAWN[mark]
    const reach = Math.max(...lines.flat().map(([x]) => Math.abs(x)), 0.3)
    const size = Math.min(210 / reach, 105 / Math.max(...lines.flat().map(([, y]) => Math.abs(y)), 0.1))
    const shade = pen.createRadialGradient(0, 0, 20, 0, 0, 250)
    shade.addColorStop(0, 'rgba(18, 20, 24, 0.72)')
    shade.addColorStop(0.55, 'rgba(18, 20, 24, 0.5)')
    shade.addColorStop(1, 'rgba(18, 20, 24, 0)')
    pen.save()
    pen.translate(256, row * 256 + 128)
    pen.scale(1, 0.5)
    pen.fillStyle = shade
    pen.fillRect(-256, -256, 512, 512)
    pen.restore()
    if (isGun(mark)) pen.drawImage(traced(mark), 0, row * 256)
    for (let pass = 0; pass < 5; pass++) {
      pen.strokeStyle = `rgba(246, 243, 232, ${pass ? 0.4 : 0.85})`
      pen.lineWidth = pass ? 4 : 9
      for (const line of lines) {
        pen.beginPath()
        for (const [x, y] of line) {
          const shake = pass ? 3.4 : 0
          pen.lineTo(256 + x * size + (Math.random() - 0.5) * shake * 2, row * 256 + 128 - y * size + (Math.random() - 0.5) * shake * 2)
        }
        pen.stroke()
      }
    }
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
