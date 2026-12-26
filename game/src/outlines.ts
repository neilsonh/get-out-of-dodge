import * as THREE from 'three'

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
