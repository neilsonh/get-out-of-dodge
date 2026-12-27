import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { armsOnly, enliven } from './flesh'
import { fabric, sewn, tailor, without } from './jacket'
import { wrap, type Hold } from './fingers'
import { articulate, flex } from './joints'
import { smooth } from './smooth'

const FOLDER = '/shared/people'
const SHARP = 2048
const MOVES = ['idle', 'walk', 'run', 'sprint'] as const
type Point3 = [number, number, number]
export type Move = (typeof MOVES)[number]

const paces = new WeakMap<THREE.AnimationClip, number>()

function still(clip: THREE.AnimationClip) {
  clip.tracks = clip.tracks.filter((track) => !track.name.startsWith('MotionExtractionHelper'))
  for (const track of clip.tracks) {
    if (!track.name.endsWith('.position')) continue
    const [x, y, z] = track.values
    const drift = [0, 1, 2].map((axis) => track.values[track.values.length - 3 + axis] - [x, y, z][axis])
    const count = track.values.length / 3
    const gone = Math.hypot(...drift.map((far) => (Math.abs(far) > 20 ? far : 0)))
    if (gone) paces.set(clip, gone / 100 / clip.duration)
    for (let i = 0; i < count; i++) {
      for (let axis = 0; axis < 3; axis++) {
        if (Math.abs(drift[axis]) > 20) track.values[i * 3 + axis] -= (drift[axis] * i) / (count - 1)
      }
    }
  }
  return clip
}

interface Face {
  skin: string
  hair: string
  mustache: boolean
  shades: boolean
  tall: number
}

const FACES: Face[] = [
  { skin: '#ffffff', hair: '#000000', mustache: false, shades: true, tall: 1 },
  { skin: '#ffe9dd', hair: '#4a3018', mustache: true, shades: false, tall: 1.05 },
  { skin: '#8f7462', hair: '#000000', mustache: false, shades: false, tall: 1.03 },
  { skin: '#fff3ea', hair: '#6a5a44', mustache: true, shades: true, tall: 0.97 },
  { skin: '#cda890', hair: '#0a0604', mustache: true, shades: false, tall: 0.99 },
  { skin: '#75604f', hair: '#050505', mustache: false, shades: true, tall: 1.06 },
]

function drawn(from: THREE.Texture, paint: (pen: CanvasRenderingContext2D) => void, size = 1024) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const pen = canvas.getContext('2d')!
  pen.scale(size / 700, size / 700)
  pen.drawImage(from.image as HTMLImageElement, 0, 0, 700, 700)
  paint(pen)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = from.colorSpace
  texture.anisotropy = 8
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.flipY = from.flipY
  return texture
}

const PONYTAIL = [[366, 538], [392, 536], [474, 509], [524, 474], [547, 461], [597, 452], [700, 448], [700, 700], [366, 700]]

function faced(head: THREE.Texture, face: Face) {
  return drawn(head, (pen) => {
    pen.save()
    pen.beginPath()
    pen.rect(0, 0, 700, 540)
    pen.clip()
    pen.globalCompositeOperation = 'multiply'
    pen.fillStyle = face.skin
    pen.fillRect(0, 0, 700, 540)
    pen.globalCompositeOperation = 'screen'
    pen.fillStyle = face.hair
    for (const flip of [1, -1]) {
      pen.beginPath()
      for (const [x, y] of [[350, 84], [262, 104], [232, 190], [205, 226], [140, 214], [122, 292], [0, 340], [0, 0], [350, 0]]) pen.lineTo(flip > 0 ? x : 700 - x, y)
      pen.fill()
    }
    pen.restore()
    if (face.mustache) {
      const strands = 220
      pen.lineWidth = 1.3
      for (let i = 0; i < strands; i++) {
        const across = (i / strands) * 2 - 1
        const shade = 30 + ((i * 37) % 30)
        pen.strokeStyle = `rgb(${shade * 1.5},${shade * 1.05},${shade * 0.7})`
        pen.beginPath()
        pen.moveTo(349 + across * 32, 252 + Math.abs(across) * 7 + ((i * 13) % 5))
        pen.lineTo(349 + across * 41, 268 + Math.abs(across) * 9)
        pen.stroke()
      }
    }
    pen.globalCompositeOperation = 'destination-out'
    pen.beginPath()
    for (const [x, y] of PONYTAIL) pen.lineTo(x, y)
    pen.fill()
  })
}

interface Outfit {
  jacket: string
  shirt: string
  legs: string
  cap: string | null
  shades: boolean
}

const OUTFITS: Outfit[] = [
  { jacket: '#5c2620', shirt: '#6f6f6c', legs: '#6f7683', cap: '#23262b', shades: true },
  { jacket: '#3d4a5c', shirt: '#7d7a70', legs: '#a08a66', cap: null, shades: true },
  { jacket: '#26282c', shirt: '#8b8d8f', legs: '#3c4048', cap: '#5a2620', shades: false },
  { jacket: '#7a6a4c', shirt: '#23466b', legs: '#7c7260', cap: '#c9c2b0', shades: true },
  { jacket: '#6e4a26', shirt: '#4a4c50', legs: '#4a5568', cap: null, shades: false },
]
const USUAL: Outfit = { jacket: '#57513f', shirt: '#74736e', legs: '#c3c9d4', cap: null, shades: false }
const JEANS = [[0, 0, 212, 306], [488, 0, 212, 306]]
const SHIRT = [[212, 0, 276, 620], [0, 306, 216, 98], [486, 306, 214, 98]]

function fashioned(cloth: THREE.Texture, { shirt, legs }: Outfit) {
  return drawn(cloth, (pen) => {
    pen.fillStyle = '#25252b'
    pen.fillRect(306, 374, 106, 100)
    pen.fillRect(376, 548, 56, 36)
    for (const [mode, color, areas] of [['saturation', '#777', JEANS], ['multiply', legs, JEANS], ['screen', shirt, SHIRT]] as [GlobalCompositeOperation, string, number[][]][]) {
      pen.globalCompositeOperation = mode
      pen.fillStyle = color
      for (const [x, y, wide, tall] of areas) pen.fillRect(x, y, wide, tall)
    }
    pen.globalCompositeOperation = 'source-over'
  }, SHARP)
}

interface Look extends Outfit {
  own: string | null
  skin: string
  hair: string
  mustache: boolean
  tall: number
  wide: number
}

const LOCALS: (Omit<Look, 'jacket'> & { jacket: string | null })[] = [
  { jacket: null, own: '#8f4a3f', shirt: '', legs: '#5a6b8c', cap: null, shades: false, skin: '#ffffff', hair: '#5a3c1c', mustache: false, tall: 0.98, wide: 1 },
  { jacket: '#565f50', own: null, shirt: '#b9b4a6', legs: '#a99672', cap: '#7d7a70', shades: false, skin: '#ffe9dd', hair: '#2a1a0c', mustache: true, tall: 1.03, wide: 1.06 },
  { jacket: null, own: '#e6e1d4', shirt: '', legs: '#7a6d58', cap: null, shades: true, skin: '#a98468', hair: '#000000', mustache: false, tall: 0.95, wide: 0.95 },
  { jacket: null, own: '#b8924e', shirt: '', legs: '#4c4f57', cap: null, shades: false, skin: '#8f7462', hair: '#000000', mustache: false, tall: 1.04, wide: 0.98 },
  { jacket: '#5e403b', own: null, shirt: '#8d8a84', legs: '#5d6d86', cap: null, shades: false, skin: '#fff3ea', hair: '#7d6a4e', mustache: false, tall: 0.94, wide: 0.93 },
  { jacket: null, own: '#6b8587', shirt: '', legs: '#b7a88a', cap: '#54403a', shades: false, skin: '#ffffff', hair: '#3a2614', mustache: true, tall: 1, wide: 1.12 },
  { jacket: '#82765c', own: null, shirt: '#6f7f8c', legs: '#6a7488', cap: null, shades: true, skin: '#cda890', hair: '#0a0604', mustache: true, tall: 1.01, wide: 1.02 },
  { jacket: null, own: '#a8848e', shirt: '', legs: '#606a80', cap: null, shades: false, skin: '#e8cdb8', hair: '#120a06', mustache: false, tall: 0.93, wide: 0.92 },
]

function clothed(cloth: THREE.Texture, look: (typeof LOCALS)[number]) {
  const base = drawn(cloth, (pen) => {
    pen.fillStyle = '#25252b'
    pen.fillRect(306, 374, 106, 100)
    pen.fillRect(376, 548, 56, 36)
    pen.fillStyle = '#d09f7c'
    pen.fillRect(60, 512, 32, 74)
    const wash = (mode: GlobalCompositeOperation, color: string, areas: number[][]) => {
      pen.globalCompositeOperation = mode
      pen.fillStyle = color
      for (const [x, y, wide, tall] of areas) pen.fillRect(x, y, wide, tall)
    }
    wash('saturation', '#777', JEANS)
    wash('multiply', look.legs, JEANS)
    if (look.own) {
      wash('screen', '#a8a8a8', SHIRT)
      wash('multiply', look.own, SHIRT)
    } else wash('screen', look.shirt, SHIRT)
    wash('multiply', look.skin, [[0, 405, 150, 295], [550, 405, 150, 295], [150, 405, 62, 85], [488, 405, 62, 85]])
    pen.globalCompositeOperation = 'source-over'
  })
  return base
}

function ballcap(color: string) {
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.9 })
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.112, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.94, 0.86, 1.08), cloth)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.007, 24, 1, false, -1.2, 2.4).scale(0.95, 1, 1.5).rotateX(0.14).translate(0, -0.002, 0.045), cloth)
  return new THREE.Group().add(crown, brim, new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6).translate(0, 0.097, 0), cloth))
}

function shades() {
  const lens = new THREE.MeshStandardMaterial({ color: '#0c0d0f', roughness: 0.08, metalness: 0.8 })
  const group = new THREE.Group()
  for (const side of [-1, 1]) {
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.031, 12, 8).scale(1, 0.82, 0.28).translate(side * 0.034, 0, 0), lens)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.1).translate(side * 0.069, 0.008, -0.05), lens)
    group.add(glass, arm)
  }
  group.add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.005, 0.006).translate(0, 0.008, 0.004), lens))
  return group
}

function fatigues(cloth: THREE.Texture, face: Face) {
  return drawn(cloth, (pen) => {
    const areas = [[0, 0, 700, 404], [212, 404, 276, 216]]
    const wash = (mode: GlobalCompositeOperation, color: string) => {
      pen.globalCompositeOperation = mode
      pen.fillStyle = color
      for (const [x, y, wide, tall] of areas) pen.fillRect(x, y, wide, tall)
    }
    pen.fillStyle = '#25252b'
    pen.fillRect(306, 374, 106, 100)
    pen.fillRect(376, 548, 56, 36)
    pen.fillStyle = '#d09f7c'
    pen.fillRect(60, 512, 32, 74)
    wash('saturation', '#777')
    wash('screen', '#3d3d32')
    wash('multiply', '#8c8a5e')
    pen.save()
    pen.beginPath()
    for (const [x, y, wide, tall] of areas) pen.rect(x, y, wide, tall)
    pen.clip()
    pen.globalCompositeOperation = 'multiply'
    for (let i = 0; i < 260; i++) {
      const spin = (step: number) => Math.abs(Math.sin(i * 12.9898 + step * 78.233) * 43758.5453) % 1
      pen.fillStyle = ['#7d7c5c', '#a08d68', '#5d6048'][i % 3]
      pen.beginPath()
      pen.ellipse(spin(1) * 700, spin(2) * 620, 9 + spin(3) * 17, 5 + spin(4) * 8, spin(5) * 3, 0, Math.PI * 2)
      pen.fill()
    }
    pen.restore()
    pen.globalCompositeOperation = 'multiply'
    pen.fillStyle = face.skin
    for (const [x, y, wide, tall] of [[0, 405, 150, 295], [550, 405, 150, 295], [150, 405, 62, 85], [488, 405, 62, 85]]) pen.fillRect(x, y, wide, tall)
    pen.globalCompositeOperation = 'source-over'
  })
}

function uniformed(cloth: THREE.Texture, face: Face) {
  return drawn(cloth, (pen) => {
  const wash = (mode: GlobalCompositeOperation, color: string, areas: number[][]) => {
    pen.globalCompositeOperation = mode
    pen.fillStyle = color
    for (const [x, y, wide, tall] of areas) pen.fillRect(x, y, wide, tall)
    pen.globalCompositeOperation = 'source-over'
  }
  const jeans = [[0, 0, 212, 306], [488, 0, 212, 306]]
  const shirt = [[212, 0, 276, 620], [0, 306, 216, 98], [486, 306, 214, 98]]
  pen.fillStyle = '#25252b'
  pen.fillRect(306, 374, 106, 100)
  pen.fillRect(376, 548, 56, 36)
  pen.fillStyle = '#d09f7c'
  pen.fillRect(60, 512, 32, 74)
  wash('saturation', '#777', jeans)
  wash('multiply', '#3c465e', jeans)
  wash('screen', '#0c1730', shirt)
  pen.strokeStyle = '#0a0f1c'
  pen.lineWidth = 2
  pen.beginPath()
  pen.moveTo(350, 356)
  pen.lineTo(350, 590)
  pen.stroke()
  for (const x of [276, 380]) pen.strokeRect(x, 402, 44, 44)
  pen.fillStyle = '#d9c27a'
  pen.beginPath()
  for (let i = 0; i < 14; i++) {
    const reach = i % 2 ? 7 : 13
    pen.lineTo(400 + Math.sin((i / 14) * Math.PI * 2) * reach, 388 - Math.cos((i / 14) * Math.PI * 2) * reach)
  }
  pen.fill()
  pen.save()
  pen.translate(350, 210)
  pen.rotate(Math.PI)
  pen.fillStyle = '#e8ebef'
  pen.font = '700 40px Arial, sans-serif'
  pen.textAlign = 'center'
  pen.fillText('POLICE', 0, 0)
  pen.restore()
  wash('multiply', face.skin, [[0, 405, 150, 295], [550, 405, 150, 295], [150, 405, 62, 85], [488, 405, 62, 85]])
  })
}

function nape() {
  return new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10).scale(0.021, 0.019, 0.009).rotateX(-0.5), new THREE.MeshStandardMaterial({ color: '#0d0b0a', roughness: 0.75 }))
}

function cap() {
  const cloth = new THREE.MeshStandardMaterial({ color: '#141b2c', roughness: 0.8 })
  const shine = new THREE.MeshStandardMaterial({ color: '#0a0c10', roughness: 0.25 })
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.11, 0.05, 20).translate(0, 0.045, 0), cloth)
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.108, 0.04, 20), shine)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 20, 1, false, -1.1, 2.2).translate(0, -0.012, 0.045), shine)
  const badge = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 8).rotateX(Math.PI / 2 - 0.4).translate(0, 0.036, 0.128), new THREE.MeshStandardMaterial({ color: '#d9c27a', metalness: 0.7, roughness: 0.35 }))
  return new THREE.Group().add(crown, band, brim, badge)
}

function helmet(color = '#17191c', visor = true) {
  const shell = new THREE.MeshStandardMaterial({ color, roughness: 0.7 })
  const glass = new THREE.MeshStandardMaterial({ color: '#0c1014', roughness: 0.12, metalness: 0.6 })
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.128, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(0.94, 0.95, 1.08), shell)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.007, 6, 28).rotateX(Math.PI / 2).scale(0.94, 1, 1.08), shell)
  const goggles = new THREE.Mesh(new THREE.CylinderGeometry(0.131, 0.131, 0.052, 18, 1, false, -0.95, 1.9).scale(0.94, 1, 1.08).translate(0, 0.034, 0.008), glass)
  const ears = [-1, 1].map((side) => new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.075).translate(side * 0.108, -0.035, -0.008), shell))
  return new THREE.Group().add(dome, rim, ...(visor ? [goggles] : []), ...ears)
}

function vest(color = '#1b1e21') {
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.92 })
  const front = (wide: number, tall: number, deep: number, x: number, y: number, z: number) => new THREE.Mesh(new THREE.BoxGeometry(wide, tall, deep).translate(x, y, z), cloth)
  return new THREE.Group().add(front(0.29, 0.33, 0.05, 0, -0.04, 0.125), front(0.3, 0.36, 0.05, 0, -0.03, -0.125), ...[-0.09, 0, 0.09].map((x) => front(0.075, 0.11, 0.035, x, -0.13, 0.163)), ...[-0.105, 0.105].map((x) => front(0.055, 0.035, 0.27, x, 0.15, 0)))
}

const spot = new THREE.Vector3()
const reach = new THREE.Vector3()
const turned = new THREE.Quaternion()
const parent = new THREE.Quaternion()
const goal = new THREE.Vector3()
const settled = new THREE.Vector3()
const settle = new THREE.Quaternion()
const SKY = new THREE.Vector3(0, 1, 0)

export interface Stance {
  aim: number
  pitch: number
  armed: number
  guard: number
  slash: number
  sighted: number
  squat: number
  wide: number
  shove: number
  dip: number
  lean: number
  breath: number
}

const SPRAWL: [from: string, to: string, start: Point3, end: Point3][] = [
  ['RThigh', 'RCalf', [-0.05, -1, 0.1], [-0.3, -0.75, 0.6]],
  ['RCalf', 'RFoot', [0, -1, -0.1], [-0.1, -0.75, -0.65]],
  ['LThigh', 'LCalf', [0.05, -1, 0.05], [0.25, -1, 0.08]],
  ['LCalf', 'LFoot', [0, -1, -0.3], [0.05, -1, -0.05]],
  ['RUpperArm', 'RForearm', [-0.4, -0.9, 0.3], [-1, 0.25, 0]],
  ['RForearm', 'RHand', [-0.2, -0.6, 0.8], [-0.6, 0.8, 0.02]],
  ['LUpperArm', 'LForearm', [0.4, -0.9, 0.3], [0.95, -0.5, 0]],
  ['LForearm', 'LHand', [0.2, -0.6, 0.8], [0.1, -0.7, 0.45]],
]

function limbs(geometry: THREE.BufferGeometry, skeleton: THREE.Skeleton) {
  const arms = skeleton.bones.map(({ name }) => /Arm|Forearm|Hand|Finger|Elbow|Twist/.test(name))
  const [bones, weights] = ['skinIndex', 'skinWeight'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute)
  const amount = new Float32Array(bones.count).map((_, i) => [0, 1, 2, 3].reduce((sum, k) => sum + (arms[bones.getComponent(i, k)] ? weights.getComponent(i, k) : 0), 0))
  geometry.setAttribute('arm', new THREE.BufferAttribute(amount, 1))
}

export class Person {
  readonly body: THREE.Object3D
  private clips: THREE.AnimationClip[]
  private mixer: THREE.AnimationMixer
  private actions: Record<Move, THREE.AnimationAction>
  private move: Move = 'idle'
  private bones = new Map<string, THREE.Object3D>()
  private bent = new Map<THREE.Object3D, THREE.Quaternion>()

  private constructor(body: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.body = body
    this.clips = clips
    this.mixer = new THREE.AnimationMixer(body)
    this.actions = Object.fromEntries(MOVES.map((move, i) => [move, this.mixer.clipAction(clips[i])])) as Record<Move, THREE.AnimationAction>
    this.actions.idle.play()
    body.traverse((node) => {
      if (node instanceof THREE.SkinnedMesh) flex(node)
      if (node instanceof THREE.Bone) this.bones.set(node.name.replace(/[^A-Za-z0-9]/g, ''), node)
    })
  }

  bone(name: string) {
    return this.bones.get(`Bip01${name}`)!
  }

  officers(count: number, special = 0, army = false) {
    const unseen = new THREE.MeshBasicMaterial({ visible: false })
    let black: THREE.MeshStandardMaterial | null = null
    const outfits = FACES.slice(0, count).map((face) => {
      const cloth = this.cloth!.clone()
      cloth.map = (army ? fatigues : uniformed)(this.plain!, face)
      enliven(cloth, { detail: this.details.body, close: false, face: false })
      const head = this.head!.clone()
      head.map = faced(this.head!.map!, face)
      head.alphaTest = 0.5
      enliven(head, { detail: this.details.head, close: false, face: true })
      return { cloth, head }
    })
    return Array.from({ length: count }, (_, i) => {
      const face = FACES[i % FACES.length]
      const { cloth: blue, head } = outfits[i % FACES.length]
      const cloth = i >= count - special ? (black ??= this.darkened(blue)) : blue
      const dress = (material: THREE.Material) => (material === this.cloth ? cloth : material === this.head ? head : material === this.hair ? unseen : material)
      const body = clone(this.body)
      body.getObjectByName('jacket')?.removeFromParent()
      body.traverse((node) => {
        if (node instanceof THREE.SkinnedMesh) node.geometry = this.bare!
        if (node instanceof THREE.Mesh) node.material = Array.isArray(node.material) ? node.material.map(dress) : dress(node.material)
      })
      const officer = new Person(body, this.clips)
      const swat = i >= count - special
      officer.wear(nape(), 'Head', new THREE.Vector3(-0.0025, 0.025, -0.0925))
      if (army) {
        officer.wear(helmet('#565a3c', false), 'Head', new THREE.Vector3(0, 0.1, 0.012))
        officer.wear(vest('#5a5a3e'), 'Spine2', new THREE.Vector3(0, 0, 0))
      } else if (swat) {
        officer.wear(helmet(), 'Head', new THREE.Vector3(0, 0.1, 0.012))
        officer.wear(vest(), 'Spine2', new THREE.Vector3(0, 0, 0))
      } else officer.wear(cap(), 'Head', new THREE.Vector3(0, 0.14, 0.02))
      if (face.shades && !swat) officer.wear(shades(), 'MNose', new THREE.Vector3(0, 0.032, 0.006))
      body.scale.multiplyScalar(face.tall)
      return officer
    })
  }

  townsfolk(count: number) {
    const looks = LOCALS.slice(0, count).map((look) => {
      const cloth = this.cloth!.clone()
      cloth.map = clothed(this.plain!, look)
      enliven(cloth, { detail: this.details.body, close: false, face: false })
      const head = this.head!.clone()
      head.map = faced(this.head!.map!, { skin: look.skin, hair: look.hair, mustache: look.mustache, shades: false, tall: 1 })
      head.alphaTest = 0.5
      enliven(head, { detail: this.details.head, close: false, face: true })
      const jacket = this.jacket!.clone()
      jacket.color.set(look.jacket ?? '#ffffff')
      enliven(jacket, { detail: this.weave!, close: false, face: false })
      sewn(jacket)
      return { cloth, head, jacket }
    })
    const unseen = new THREE.MeshBasicMaterial({ visible: false })
    return Array.from({ length: count }, (_, i) => {
      const look = LOCALS[i % LOCALS.length]
      const { cloth, head, jacket } = looks[i % LOCALS.length]
      const dress = (material: THREE.Material) => (material === this.cloth ? cloth : material === this.head ? head : material === this.jacket ? jacket : material === this.hair ? unseen : material)
      const body = clone(this.body)
      if (!look.jacket) body.getObjectByName('jacket')?.removeFromParent()
      body.traverse((node) => {
        if (node instanceof THREE.SkinnedMesh && !look.jacket) node.geometry = this.bare!
        if (node instanceof THREE.Mesh) node.material = Array.isArray(node.material) ? node.material.map(dress) : dress(node.material)
      })
      const local = new Person(body, this.clips)
      local.wear(nape(), 'Head', new THREE.Vector3(-0.0025, 0.025, -0.0925))
      if (look.cap) local.wear(ballcap(look.cap), 'Head', new THREE.Vector3(0, 0.138, 0.008))
      if (look.shades) local.wear(shades(), 'MNose', new THREE.Vector3(0, 0.032, 0.006))
      body.scale.multiply(new THREE.Vector3(look.tall * look.wide, look.tall, look.tall * look.wide))
      return local
    })
  }

  private weave: THREE.Texture | null = null

  private darkened(cloth: THREE.MeshStandardMaterial) {
    const dark = cloth.clone()
    dark.map = drawn(cloth.map!, (pen) => {
      for (const [mode, color] of [['saturation', '#777'], ['multiply', '#50555c']] as const) {
        pen.globalCompositeOperation = mode
        pen.fillStyle = color
        pen.fillRect(0, 0, 700, 700)
      }
    })
    enliven(dark, { detail: this.details.body, close: false, face: false })
    return dark
  }

  private details!: Record<'body' | 'head', THREE.Texture>
  private worn = -1

  veil(on: boolean) {
    for (const material of [this.head, this.hair]) if (material) material.colorWrite = material.depthWrite = !on
    for (const extra of this.extras) extra.visible = !on
    armsOnly.value = Number(on)
  }

  private extras: THREE.Object3D[] = []

  change() {
    this.worn = (this.worn + 1) % OUTFITS.length
    const outfit = OUTFITS[this.worn]
    this.cloth!.map!.dispose()
    this.jacket!.color.set(outfit.jacket)
    this.cloth!.map = fashioned(this.plain!, outfit)
    for (const extra of this.extras) extra.removeFromParent()
    this.extras = []
    if (outfit.cap) this.extras.push(ballcap(outfit.cap))
    if (outfit.cap) this.wear(this.extras[0], 'Head', new THREE.Vector3(0, 0.138, 0.008))
    if (outfit.shades) {
      const pair = shades()
      this.wear(pair, 'MNose', new THREE.Vector3(0, 0.032, 0.006))
      this.extras.push(pair)
    }
  }

  private plain: THREE.Texture | null = null
  private jacket: THREE.MeshStandardMaterial | null = null
  private bare: THREE.BufferGeometry | null = null
  private cloth: THREE.MeshStandardMaterial | null = null
  private head: THREE.MeshStandardMaterial | null = null
  private hair: THREE.Material | null = null

  private dress() {
    const mesh = this.body.getObjectsByProperty('isSkinnedMesh', true)[0] as THREE.SkinnedMesh
    const { color, normal, detail } = fabric()
    this.jacket = new THREE.MeshStandardMaterial({ map: color, normalMap: normal, color: USUAL.jacket, vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 })
    enliven(this.jacket, { detail, close: true, face: false })
    this.weave = detail
    sewn(this.jacket)
    const { geometry, covered } = tailor(mesh, this.cloth!)
    const jacket = new THREE.SkinnedMesh(geometry, this.jacket)
    jacket.name = 'jacket'
    jacket.castShadow = jacket.receiveShadow = true
    jacket.frustumCulled = false
    mesh.parent!.add(jacket)
    jacket.position.copy(mesh.position)
    jacket.quaternion.copy(mesh.quaternion)
    jacket.scale.copy(mesh.scale)
    jacket.bind(mesh.skeleton, new THREE.Matrix4())
    this.bare = mesh.geometry
    mesh.geometry = without(mesh.geometry, covered)
    for (const { geometry } of [mesh, jacket]) limbs(geometry, mesh.skeleton)
    this.plain = this.cloth!.map
    this.cloth!.map = fashioned(this.plain!, USUAL)
  }

  wear(item: THREE.Object3D, name: string, offset: THREE.Vector3) {
    const bone = this.bone(name)
    const { skeleton } = this.body.getObjectsByProperty('isSkinnedMesh', true)[0] as THREE.SkinnedMesh
    const inverse = skeleton.boneInverses[skeleton.bones.indexOf(bone as THREE.Bone)]
    const at = new THREE.Vector3().setFromMatrixPosition(inverse.clone().invert()).addScaledVector(offset, 100)
    new THREE.Matrix4().makeScale(100, 100, 100).setPosition(at).premultiply(inverse).decompose(item.position, item.quaternion, item.scale)
    bone.add(item)
    item.traverse((node) => {
      node.castShadow = true
    })
  }

  grip(item: THREE.Object3D) {
    this.body.updateWorldMatrix(true, true)
    const [arm, hand] = [this.bone('RForearm'), this.bone('RHand')]
    arm.getWorldPosition(spot)
    hand.getWorldPosition(reach)
    const along = reach.clone().sub(spot).normalize()
    item.position.copy(reach).addScaledVector(along, 0.08)
    item.up.set(0, 1, 0.001)
    item.lookAt(item.position.clone().add(along))
    item.updateMatrixWorld(true)
    hand.attach(item)
    item.traverse((node) => {
      node.castShadow = true
    })
  }

  wield(item: THREE.Object3D) {
    const hand = this.bone('RHand')
    hand.updateWorldMatrix(true, false)
    const size = 1 / hand.getWorldScale(new THREE.Vector3()).x
    const blade = new THREE.Vector3(0.3, 0, 1).normalize()
    const back = new THREE.Vector3(-1, 0, 0.3).normalize()
    item.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(back.clone().cross(blade), back, blade))
    item.scale.setScalar(size)
    item.position.set(0.079, 0.021, -0.004).addScaledVector(blade, 0.004).multiplyScalar(size)
    hand.add(item)
    item.traverse((node) => {
      node.castShadow = true
    })
  }

  private lean(from: string, to: string, toward: THREE.Vector3) {
    const [upper, lower] = [this.bone(from), this.bone(to)]
    upper.updateWorldMatrix(true, false)
    lower.updateWorldMatrix(false, false)
    upper.getWorldPosition(spot)
    lower.getWorldPosition(reach).sub(spot).normalize()
    this.keep(upper)
    turned.setFromUnitVectors(reach, toward)
    upper.parent!.getWorldQuaternion(parent)
    upper.quaternion.premultiply(parent.clone().invert().multiply(turned).multiply(parent))
  }

  point(side: 'L' | 'R', toward: THREE.Vector3) {
    this.lean(`${side}UpperArm`, `${side}Forearm`, toward)
    this.lean(`${side}Forearm`, `${side}Hand`, toward)
  }

  private keep(bone: THREE.Object3D) {
    if (!this.bent.has(bone)) this.bent.set(bone, bone.quaternion.clone())
  }

  private swing(name: string, axis: THREE.Vector3, angle: number) {
    const bone = this.bone(name)
    this.keep(bone)
    bone.updateWorldMatrix(true, false)
    bone.parent!.getWorldQuaternion(parent)
    turned.setFromAxisAngle(axis, angle)
    bone.quaternion.premultiply(parent.clone().invert().multiply(turned).multiply(parent))
    bone.updateWorldMatrix(false, false)
  }

  private bend(name: string, angle: number) {
    this.body.getWorldQuaternion(turned)
    this.swing(name, new THREE.Vector3(1, 0, 0).applyQuaternion(turned), angle)
  }

  stand({ aim, pitch, armed, guard, slash, sighted, squat, wide, shove, dip, lean, breath }: Stance) {
    this.body.position.set(0, 0, 0)
    this.body.updateWorldMatrix(true, true)
    const legs = this.body.parent!.rotation.y
    const feet = (['L', 'R'] as const).map((side) => ({
      side,
      at: this.bone(`${side}Foot`).getWorldPosition(new THREE.Vector3()),
      turn: this.bone(`${side}Foot`).getWorldQuaternion(new THREE.Quaternion()),
    }))
    const facing = new THREE.Vector3(Math.sin(legs), 0, Math.cos(legs))
    const beside = new THREE.Vector3(facing.z, 0, -facing.x)
    const ready = Math.max(armed, guard)
    const drop = (0.035 * armed + 0.07 * guard) * wide + 0.4 * squat + Math.max(-0.05, dip)
    const spread = Math.max(ready * wide, squat)
    feet[0].at.addScaledVector(facing, 0.15 * spread).addScaledVector(beside, 0.05 * spread)
    feet[1].at.addScaledVector(facing, -0.17 * spread).addScaledVector(beside, -0.07 * spread)
    feet[1].turn.premultiply(settle.setFromAxisAngle(SKY, -0.45 * spread))
    if (squat > 0.02) feet[1].at.y += 0.05 * squat
    this.body.position.set(0, -drop, 0)
    this.body.updateWorldMatrix(false, true)
    if (drop > 0.001 || spread > 0.01) {
      for (const { side, at, turn } of feet) {
        const knee = facing.clone().addScaledVector(beside, side === 'L' ? 0.12 : -0.3)
        this.reach([`${side}Thigh`, `${side}Calf`, `${side}Foot`], at, knee)
        const foot = this.bone(`${side}Foot`)
        this.keep(foot)
        foot.parent!.getWorldQuaternion(parent)
        foot.quaternion.copy(parent.invert().multiply(turn))
      }
    }
    const ahead = new THREE.Vector3(Math.sin(aim), 0, Math.cos(aim))
    const left = new THREE.Vector3(ahead.z, 0, -ahead.x)
    const blade = -1.12 * armed - 0.3 * guard + slash * 0.6
    const twist = Math.min(1.5, Math.max(-1.5, Math.atan2(Math.sin(aim - legs), Math.cos(aim - legs)) + blade))
    const tip = (0.1 * armed + 0.2 * guard + 0.3 * squat + pitch * 0.45 * armed - shove + breath * 0.006) / 3
    for (const name of ['Spine', 'Spine1', 'Spine2']) {
      this.swing(name, SKY, twist / 3)
      this.swing(name, left, tip)
      this.swing(name, ahead, lean / 3)
    }
    const look = pitch * (1 - 0.45 * armed) - 0.1 * armed - 0.2 * guard - 0.3 * squat + shove * 0.7
    for (const name of ['Neck', 'Head']) {
      this.swing(name, SKY, -blade / 2)
      this.swing(name, left, look / 2 + 0.05 * sighted)
      this.swing(name, ahead, 0.11 * sighted)
    }
    this.body.updateWorldMatrix(false, true)
  }

  chest() {
    const left = this.shoulder('L', new THREE.Vector3()).sub(this.shoulder('R', new THREE.Vector3())).setY(0).normalize()
    return { left, ahead: new THREE.Vector3(-left.z, 0, left.x) }
  }

  private fingers = new Map<THREE.Object3D, THREE.Quaternion>()
  private settled = new Map<THREE.Object3D, THREE.Quaternion>()

  nudge(by: THREE.Vector3) {
    this.body.parent!.getWorldQuaternion(turned)
    this.body.position.add(by.applyQuaternion(turned.invert()))
    this.body.updateWorldMatrix(false, true)
  }

  span(side: 'L' | 'R') {
    const [a, b, c] = ['UpperArm', 'Forearm', 'Hand'].map((name) => this.bone(side + name).getWorldPosition(new THREE.Vector3()))
    return a.distanceTo(b) + b.distanceTo(c)
  }

  orient(side: 'L' | 'R', along: THREE.Vector3, across: THREE.Vector3) {
    const hand = this.bone(`${side}Hand`)
    this.keep(hand)
    hand.updateWorldMatrix(true, true)
    const [wrist, first, middle, last] = ['Hand', 'Finger1', 'Finger2', 'Finger4'].map((name) => this.bone(side + name).getWorldPosition(new THREE.Vector3()))
    const frame = (x: THREE.Vector3, y: THREE.Vector3) => {
      const z = x.clone().cross(y).normalize()
      return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z))
    }
    const now = frame(middle.sub(wrist).normalize(), first.sub(last).normalize())
    const turn = frame(along.clone().normalize(), across.clone().normalize()).multiply(now.invert())
    const goalTurn = turn.clone().multiply(hand.getWorldQuaternion(new THREE.Quaternion()))
    hand.parent!.getWorldQuaternion(parent)
    hand.quaternion.copy(parent.invert().multiply(goalTurn))
    hand.updateWorldMatrix(false, true)
  }

  curl(side: 'L' | 'R', amount: number, index = amount, fan = 0) {
    for (const finger of [1, 2, 3, 4]) {
      for (const joint of ['', '1', '2']) {
        const bone = this.bone(`${side}Finger${finger}${joint}`)
        if (!this.fingers.has(bone)) this.fingers.set(bone, bone.quaternion.clone())
        bone.quaternion.copy(this.fingers.get(bone)!).multiply(turned.setFromAxisAngle(goal.set(0, 0, 1), ((finger === 1 ? index : amount) + fan * (finger - 2)) * (joint ? 1 : 0.7)))
      }
    }
  }

  settle(most: number) {
    for (const side of ['L', 'R']) {
      const hand = this.bone(`${side}Hand`)
      const joints = [0, 1, 2, 3, 4].flatMap((finger) => ['', '1', '2'].map((joint) => this.bone(`${side}Finger${finger}${joint}`)))
      for (const bone of [hand, ...joints]) {
        const last = this.settled.get(bone)
        if (last) bone.quaternion.copy(last.rotateTowards(bone.quaternion, most))
        else this.settled.set(bone, bone.quaternion.clone())
      }
      hand.updateWorldMatrix(false, true)
    }
  }

  wrap(side: 'L' | 'R', body: { matrixWorld: THREE.Matrix4 }, held: Hold, settled: boolean) {
    const chain = (finger: number) => ['', '1', '2'].map((joint) => {
      const bone = this.bone(`${side}Finger${finger}${joint}`)
      if (!this.fingers.has(bone)) this.fingers.set(bone, bone.quaternion.clone())
      return { bone, rest: this.fingers.get(bone)! }
    })
    wrap(this.bone(`${side}Hand`), [1, 2, 3, 4].map(chain), chain(0), body, held, settled)
  }

  open(side: 'L' | 'R', share: number, amount: number) {
    const held = [0, 1, 2, 3, 4].flatMap((finger) => ['', '1', '2'].map((joint) => this.bone(`${side}Finger${finger}${joint}`))).map((bone) => [bone, bone.quaternion.clone()] as const)
    this.curl(side, amount, amount, 0.13)
    for (const [bone, was] of held) bone.quaternion.slerpQuaternions(was, /Finger0/.test(bone.name) ? this.fingers.get(bone)! : bone.quaternion.clone(), share)
  }

  shield() {
    const face = this.bone('Head').getWorldPosition(new THREE.Vector3())
    this.body.getWorldQuaternion(turned)
    const ahead = new THREE.Vector3(0, 0.02, 0.17).applyQuaternion(turned)
    const wide = new THREE.Vector3(1, 0, 0).applyQuaternion(turned)
    for (const [side, sign] of [['L', 1], ['R', -1]] as const) this.grasp(side, face.clone().add(ahead).addScaledVector(wide, sign * 0.07), wide.clone().multiplyScalar(sign).add(new THREE.Vector3(0, -0.6, 0)))
    this.bend('Head', 0.35)
  }

  shoulder(side: 'L' | 'R', into: THREE.Vector3) {
    const bone = this.bone(`${side}UpperArm`)
    bone.updateWorldMatrix(true, false)
    return bone.getWorldPosition(into)
  }

  grasp(side: 'L' | 'R', target: THREE.Vector3, elbow: THREE.Vector3) {
    this.shrug(side, target)
    this.hinge([`${side}UpperArm`, `${side}Forearm`, `${side}Hand`], target, elbow)
  }

  palm(side: 'L' | 'R') {
    const [hand, knuckle] = ['Hand', 'Finger2'].map((name) => this.bone(side + name).getWorldPosition(new THREE.Vector3()))
    return hand.addScaledVector(knuckle.sub(hand).normalize(), 0.08)
  }

  forearm(side: 'L' | 'R') {
    const [fore, hand] = ['Forearm', 'Hand'].map((name) => this.bone(side + name).getWorldPosition(new THREE.Vector3()))
    return hand.sub(fore).normalize()
  }

  private shrug(side: 'L' | 'R', target: THREE.Vector3) {
    const collar = this.bone(`${side}Clavicle`)
    const before = this.bent.get(collar)
    if (before) collar.quaternion.copy(before)
    else this.keep(collar)
    collar.updateWorldMatrix(true, true)
    const root = collar.getWorldPosition(new THREE.Vector3())
    const joint = this.shoulder(side, new THREE.Vector3())
    const rest = joint.clone().sub(root).normalize()
    const pull = target.clone().sub(joint)
    const need = Math.min(1, pull.length() / this.span(side))
    const wanted = rest.clone().multiplyScalar(1).addScaledVector(pull.normalize(), 0.12 + 0.3 * need * need).normalize()
    collar.parent!.getWorldQuaternion(parent)
    turned.setFromUnitVectors(rest, wanted)
    collar.quaternion.premultiply(parent.clone().invert().multiply(turned).multiply(parent))
    collar.updateWorldMatrix(false, true)
  }

  private hinge([top, mid, low]: [string, string, string], target: THREE.Vector3, elbow: THREE.Vector3) {
    const [upper, fore, hand] = [top, mid, low].map((name) => this.bone(name))
    for (const bone of [upper, fore]) this.keep(bone)
    upper.updateWorldMatrix(true, false)
    fore.updateWorldMatrix(false, false)
    hand.updateWorldMatrix(false, false)
    const [from, bend, end] = [upper, fore, hand].map((bone) => bone.getWorldPosition(new THREE.Vector3()))
    const [a, b] = [from.distanceTo(bend), bend.distanceTo(end)]
    const line = target.clone().sub(from)
    const away = Math.min((a + b) * 0.995, Math.max(Math.abs(a - b) + 0.02, line.length()))
    line.normalize()
    const along = (a * a - b * b + away * away) / (2 * away)
    const out = elbow.clone().addScaledVector(line, -elbow.dot(line)).normalize()
    const x = line.clone().multiplyScalar(along).addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along))).normalize()
    const y = out.addScaledVector(x, -out.dot(x)).normalize()
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)))
    upper.parent!.getWorldQuaternion(parent)
    upper.quaternion.copy(parent.invert().multiply(turn))
    fore.quaternion.setFromAxisAngle(goal.set(0, 0, 1), -Math.acos(Math.min(1, Math.max(-1, (away * away - a * a - b * b) / (2 * a * b)))))
    upper.updateWorldMatrix(false, true)
  }

  private reach([top, mid, low]: [string, string, string], target: THREE.Vector3, elbow: THREE.Vector3) {
    const [upper, fore, hand] = [top, mid, low].map((name) => this.bone(name))
    upper.updateWorldMatrix(true, false)
    fore.updateWorldMatrix(false, false)
    hand.updateWorldMatrix(false, false)
    const [from, bend, end] = [upper, fore, hand].map((bone) => bone.getWorldPosition(new THREE.Vector3()))
    const [a, b] = [from.distanceTo(bend), bend.distanceTo(end)]
    const line = target.clone().sub(from)
    const away = Math.min(line.length(), (a + b) * 0.998)
    line.normalize()
    const along = (a * a - b * b + away * away) / (2 * away)
    const out = elbow.clone().addScaledVector(line, -elbow.dot(line)).normalize()
    const joint = from.clone().addScaledVector(line, along).addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along)))
    this.lean(top, mid, joint.clone().sub(from).normalize())
    this.lean(mid, low, from.addScaledVector(line, away).sub(joint).normalize())
  }

  crumple(share: number, { loose = 1, buckle = 0, forward = false } = {}) {
    for (const [from, to, start, end] of SPRAWL) {
      goal.fromArray(start).lerp(settled.fromArray(end).setZ(forward ? Math.min(0, end[2]) * 0.15 : end[2]), share)
      if (buckle && /Thigh|Calf/.test(from)) goal.lerp(settled.set(goal.x, -0.7, from.includes('Thigh') ? 0.72 : -0.72), buckle)
      goal.normalize().applyQuaternion(this.body.quaternion)
      if (loose < 1) {
        const [a, b] = [from, to].map((name) => this.bone(name).getWorldPosition(new THREE.Vector3()))
        goal.lerp(b.sub(a).normalize(), 1 - loose).normalize()
      }
      this.lean(from, to, goal)
    }
  }

  flinch(toward: THREE.Vector3, amount: number, high: number, twist: number) {
    const over = new THREE.Vector3().crossVectors(SKY, toward)
    const [back, whip] = high > 1.5 ? [0.09, 0.36] : high < 0.95 ? [-0.15, 0.06] : [0.17, -0.13]
    for (const name of ['Spine', 'Spine1', 'Spine2']) {
      this.swing(name, over, amount * back)
      this.swing(name, SKY, amount * twist * 0.2)
    }
    for (const name of ['Neck', 'Head']) this.swing(name, over, amount * whip)
    this.body.updateWorldMatrix(false, true)
  }

  static async load() {
    const quiet = new THREE.LoadingManager()
    quiet.setURLModifier((url) => (/\.tga$/i.test(url) ? 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=' : url))
    quiet.addHandler(/\.tga$/i, new THREE.TextureLoader(quiet))
    const loader = new FBXLoader(quiet)
    const textures = new THREE.TextureLoader()
    const skin = async (name: string, color: boolean) => {
      const texture = await textures.loadAsync(`${FOLDER}/m017_${name}.webp`)
      if (color) texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 8
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      return texture
    }
    const [body, moves, bodyColor, bodyNormal, bodyDetail, headColor, headNormal, headDetail, hair] = await Promise.all([
      loader.loadAsync(`${FOLDER}/player.fbx`),
      Promise.all(MOVES.map((move) => loader.loadAsync(`${FOLDER}/${move}.fbx`))),
      skin('body_color', true),
      skin('body_normal', false),
      skin('body_detail', false),
      skin('head_color', true),
      skin('head_normal', false),
      skin('head_detail', false),
      skin('opacity_color', true),
    ])
    const looks: Record<string, THREE.MeshStandardMaterial> = {
      body: new THREE.MeshStandardMaterial({ map: bodyColor, normalMap: bodyNormal, roughness: 0.85 }),
      head: new THREE.MeshStandardMaterial({ map: headColor, normalMap: headNormal, roughness: 0.65 }),
      opacity: new THREE.MeshStandardMaterial({ map: hair, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 }),
    }
    const pick = (material: THREE.Material) => Object.entries(looks).find(([key]) => material.name.includes(key))?.[1] ?? looks.body
    body.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      node.geometry = smooth(node.geometry)
      if (node instanceof THREE.SkinnedMesh) articulate(node)
      node.material = Array.isArray(node.material) ? node.material.map(pick) : pick(node.material)
      node.castShadow = node.receiveShadow = true
      node.frustumCulled = false
    })
    for (const light of body.getObjectsByProperty('isLight', true)) light.removeFromParent()
    body.scale.setScalar(0.01)
    const person = new Person(body, moves.map((move) => still(move.animations[0])))
    const smoothed = drawn(bodyNormal, (pen) => {
      pen.fillStyle = 'rgb(128, 128, 255)'
      pen.fillRect(306, 374, 106, 100)
      pen.fillRect(376, 548, 56, 36)
    }, SHARP)
    looks.body.normalMap = smoothed
    person.details = { body: bodyDetail, head: headDetail }
    enliven(looks.body, { detail: person.details.body, close: true, face: false })
    enliven(looks.head, { detail: headDetail, close: true, face: true })
    person.cloth = looks.body
    person.hair = looks.opacity
    person.head = looks.head
    person.dress()
    return person
  }

  update(delta: number, move: Move, speed?: number) {
    if (move !== this.move) {
      const [from, to] = [this.actions[this.move], this.actions[move]]
      const share = this.move === 'idle' ? 0 : from.time / from.getClip().duration
      to.reset().play().crossFadeFrom(from, 0.22, false)
      if (move !== 'idle') to.time = share * to.getClip().duration
      this.move = move
    }
    const pace = paces.get(this.actions[move].getClip())
    this.actions[move].timeScale = speed === undefined || !pace ? 1 : speed / pace
    for (const [bone, turn] of this.bent) bone.quaternion.copy(turn)
    this.bent.clear()
    this.mixer.update(delta)
  }
}
