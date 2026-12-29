import * as THREE from 'three'
import type { Ground } from './town'
import type { Tumble } from './tumble'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { bounded } from './bounded'
import { print } from './darkroom'
import { apart, jointed, swivel, type Bend, type Eye } from './elbow'
import { Visage, type Feeling } from './face'
import { armsOnly, grown, enliven, supple } from './flesh'
import { breathe } from './breath'
import { fabric, fitted, folded, reached, sewn, sleeved, snug, tailor, tucked, without } from './jacket'
import { wrap, type Hold } from './fingers'
import { bent, folded as closed } from './grips'
import { eased } from './hold'
import { cycle, pace as stride, wrap as around, type Gait } from './gait'
import { tressed } from './hair'
import { cap, shorn } from './shear'
import { hung, tied } from './tail'
import { ballcap as sewnCap, shades as glasses } from './hats'
import { wardrobe } from './wardrobe'
import { bending, flexing, hidden, refitted, rigged, type Pair } from './worn'
import { refine } from './hands'
import { leather } from './leather'
import { articulate, flex } from './joints'
import { staggered } from './weight'
import { smooth } from './smooth'
import type { Swing } from './swing'
import { CUFF, type Costume, type Uniform } from './uniform'
import { CHARACTERS, type Guise } from './characters'

export const FOLDER = '/shared/people'
const SHARP = 2048
const SWIVEL = 6
const MOVES = ['idle', 'walk', 'run', 'sprint'] as const
type Point3 = [number, number, number]
export type Move = (typeof MOVES)[number]

export const paces = new WeakMap<THREE.AnimationClip, number>()

export function still(clip: THREE.AnimationClip) {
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

export function handsfree(clip: THREE.AnimationClip) {
  const free = new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.filter(({ name }) => !/Finger/.test(name)))
  const pace = paces.get(clip)
  if (pace !== undefined) paces.set(free, pace)
  return free
}

export function quietly() {
  const quiet = new THREE.LoadingManager()
  quiet.setURLModifier((url) => (/\.tga$/i.test(url) ? 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=' : url))
  quiet.addHandler(/\.tga$/i, new THREE.TextureLoader(quiet))
  for (const step of ['itemStart', 'itemEnd'] as const) {
    const own = quiet[step]
    quiet[step] = (url) => {
      own(url)
      THREE.DefaultLoadingManager[step](url)
    }
  }
  return new FBXLoader(quiet)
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
  pen.save()
  if (!from.flipY) pen.transform(1, 0, 0, -1, 0, 700)
  pen.drawImage(from.image as CanvasImageSource, 0, 0, 700, 700)
  pen.restore()
  paint(pen)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = from.colorSpace
  texture.anisotropy = 8
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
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

function ballcap(color: string) {
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.9 })
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.112, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.94, 0.86, 1.08), cloth)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.007, 24, 1, false, -1.2, 2.4).scale(0.95, 1, 1.5).rotateX(0.14).translate(0, 0.009, 0.045), cloth)
  return new THREE.Group().add(crown, brim, new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6).translate(0, 0.097, 0), cloth))
}

function shades() {
  const lens = new THREE.MeshStandardMaterial({ color: '#0c0d0f', roughness: 0.08, metalness: 0.8 })
  const group = new THREE.Group()
  for (const side of [-1, 1]) {
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.031, 12, 8).scale(1, 0.82, 0.28).translate(side * 0.034, 0, 0), lens)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.124).translate(0, 0, -0.062).rotateY(side * -0.1).translate(side * 0.069, 0.008, 0), lens)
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

function nape() {
  return new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10).scale(0.021, 0.019, 0.009).rotateX(-0.5), new THREE.MeshStandardMaterial({ color: '#0d0b0a', roughness: 0.75 }))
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
const NONE = new THREE.Quaternion()

export interface Stance {
  aim: number
  pitch: number
  armed: number
  guard: number
  slash: number
  hips: number
  lunge: number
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

const placed = new THREE.Matrix4()
const TRUNK = 0.235
const TRAIL = 15
const BLEND = 0.26
const ROOTS = ['', 'Spine', 'LThigh', 'RThigh', 'LClavicle', 'RClavicle']
const TOE = -0.013
const LAG = 0.045
const TUCKED = 0.24
const ARMS = ['L', 'R'].flatMap((side) => ['Clavicle', 'UpperArm', 'Forearm', 'Hand'].map((name) => side + name))

function shown<Made extends THREE.Material>(material: Made, like: THREE.Material) {
  const [key, compile] = [like.customProgramCacheKey(), like.onBeforeCompile]
  material.customProgramCacheKey = () => key
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer)
    shader.uniforms.armsOnly = { value: 0 }
  }
  return material
}

export class Person {
  readonly body: THREE.Object3D
  private clips: THREE.AnimationClip[]
  private mixer: THREE.AnimationMixer
  private actions: Record<Move, THREE.AnimationAction>
  private move: Move = 'idle'
  private bones = new Map<string, THREE.Object3D>()
  private bent = new Map<THREE.Object3D, THREE.Quaternion>()

  gait: Gait | null = null
  private flat: Record<'L' | 'R', { turn: THREE.Quaternion; toe: THREE.Vector3 }> | null = null
  private blend = { age: BLEND, over: false, off: new Map<THREE.Object3D, THREE.Quaternion>(), shown: new Map<THREE.Object3D, THREE.Quaternion>(), roots: new Map<THREE.Object3D, { base: THREE.Vector3; at: THREE.Vector3; off: THREE.Vector3 }>() }

  constructor(body: THREE.Object3D, clips: THREE.AnimationClip[]) {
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

  mates(count: number) {
    const pieces = ['jacket', 'sleeves', 'hands', 'belt'].flatMap((name) => this.body.getObjectByName(name) ?? []) as THREE.SkinnedMesh[]
    const homes = pieces.map((piece) => piece.parent!)
    for (const piece of pieces) piece.removeFromParent()
    const mates = Array.from({ length: count }, () => {
      const made = new Map<THREE.Material, THREE.Material>()
      const own = (material: THREE.Material) => {
        const copy = made.get(material) ?? shown(material.clone(), material)
        made.set(material, copy)
        return copy
      }
      const body = clone(this.body)
      body.traverse((node) => {
        if (node instanceof THREE.Mesh) node.material = Array.isArray(node.material) ? node.material.map(own) : own(node.material)
      })
      const mate = new Person(body, this.clips)
      const tailor = (material: THREE.Material | null) => (material ? ((made.get(material) ?? null) as THREE.MeshStandardMaterial | null) : null)
      Object.assign(mate, { costumes: this.costumes, dress: this.dress, plain: this.plain, hat: this.hat, pair: this.pair, cloth: tailor(this.cloth), head: tailor(this.head), hair: tailor(this.hair), tresses: body.getObjectByName('hair') ?? null, friend: true })
      const mesh = body.getObjectsByProperty('isSkinnedMesh', true)[0] as THREE.SkinnedMesh
      for (const piece of pieces) {
        if (piece.name === 'belt') continue
        const worn = refitted(piece, mesh.skeleton)
        const cut = this.cuts.get(piece.name)
        const made = cut?.(mesh, worn)
        worn.material = made ? shown(made, made) : own(piece.material as THREE.Material)
        if (piece.name === 'jacket') mate.jacket = worn.material as THREE.MeshStandardMaterial
        if (piece.name === 'sleeves') mate.sleeves = worn.material as THREE.MeshStandardMaterial
        mesh.parent!.add(worn)
      }
      return mate
    })
    pieces.forEach((piece, i) => homes[i].add(piece))
    return mates
  }

  soldiers(count: number) {
    const unseen = new THREE.MeshBasicMaterial({ visible: false })
    return Array.from({ length: count }, (_, i) => {
      const face = FACES[i % FACES.length]
      const cloth = this.cloth!.clone()
      cloth.map = fatigues(this.plain!, face)
      enliven(cloth, { detail: this.details.body, close: false, face: false })
      const head = this.head!.clone()
      head.map = faced(this.head!.map!, face)
      head.alphaTest = 0.5
      enliven(head, { detail: this.details.head, close: false, face: true })
      const dress = (material: THREE.Material) => (material === this.cloth ? cloth : material === this.head ? head : material === this.hair ? unseen : material)
      const body = clone(this.body)
      for (const name of ['jacket', 'hands', 'sleeves', 'hair', 'tail0']) body.getObjectByName(name)?.removeFromParent()
      body.traverse((node) => {
        if (node instanceof THREE.SkinnedMesh) node.geometry = this.bare!
        if (node instanceof THREE.Mesh) node.material = Array.isArray(node.material) ? node.material.map(dress) : dress(node.material)
      })
      const soldier = new Person(body, this.clips.map(handsfree))
      soldier.wear(nape(), 'Head', new THREE.Vector3(-0.0025, 0.025, -0.0925))
      soldier.wear(helmet('#565a3c', false), 'Head', new THREE.Vector3(0, 0.1, 0.012))
      soldier.wear(vest('#5a5a3e'), 'Spine2', new THREE.Vector3(0, 0, 0))
      if (face.shades) soldier.wear(shades(), 'MNose', new THREE.Vector3(0, 0.032, -0.012))
      body.scale.multiplyScalar(face.tall)
      bounded(body)
      return soldier
    })
  }

  private details!: Record<'body' | 'head', THREE.Texture>
  private worn = -1

  private face: Visage | null = null

  feel(delta: number, feeling: Feeling, toward: THREE.Vector3) {
    this.face?.show(delta, feeling, toward)
  }

  veil(on: boolean) {
    for (const material of [this.head, this.hair]) if (material) material.colorWrite = material.depthWrite = !on
    for (const extra of this.extras) extra.visible = !on && this.donned(extra)
    if (this.tresses) this.tresses.visible = !on && !this.costume
    for (const piece of this.kit) {
      const own = this.disguised.includes(piece)
      piece.visible = own || !on
      if (own) for (const material of piece.material as THREE.Material[]) material.colorWrite = material.depthWrite = !on
    }
    if (this.sleeves) this.sleeves.visible = on || !this.covered
    armsOnly.value = Number(on)
  }

  private extras: THREE.Object3D[] = []

  costumes: (Costume | null)[] = []
  dress: Uniform['dress'] | null = null
  private friend = false
  private who = 0
  private cop = false
  private covered = false
  private disguised: THREE.SkinnedMesh[] = []
  private brim: THREE.Object3D | null = null

  private get costume() {
    return this.costumes[this.who] ?? null
  }

  get guise(): Guise {
    return { who: this.who, worn: this.worn, cop: this.cop }
  }

  appear({ who, worn, cop }: Guise) {
    if (who === this.who && worn === this.worn && cop === this.cop) return false
    this.who = who
    this.cop = cop
    if (worn !== this.worn && worn >= 0) this.outfit(worn % OUTFITS.length)
    this.robe()
    return true
  }

  change() {
    this.outfit((this.worn + 1) % OUTFITS.length)
    this.robe()
  }

  private outfit(worn: number) {
    this.worn = worn
    const outfit = OUTFITS[this.worn]
    this.cloth!.map!.dispose()
    for (const cloth of [this.jacket, this.sleeves]) cloth?.color.set(outfit.jacket)
    this.cloth!.map = fashioned(this.plain!, outfit)
    for (const extra of this.extras) extra.removeFromParent()
    this.extras = []
    if (outfit.cap) {
      const hat = this.hat ? sewnCap(this.hat, outfit.cap) : ballcap(outfit.cap)
      if (this.hat) this.crown(hat)
      else this.wear(hat, 'Head', new THREE.Vector3(0, 0.138, 0.008))
      this.extras.push(hat)
      this.brim = hat
    }
    if (outfit.shades) {
      const pair = this.pair ? glasses(this.pair) : shades()
      if (this.pair) this.crown(pair)
      else this.wear(pair, 'MNose', new THREE.Vector3(0, 0.032, -0.012))
      this.extras.push(pair)
    }
  }

  private kit: THREE.SkinnedMesh[] = []

  suit(on: boolean) {
    this.cop = on
    this.robe()
  }

  private donned(extra: THREE.Object3D) {
    return !this.cop && !(extra === this.brim && CHARACTERS[this.who].capped)
  }

  private robe() {
    const { costume, cop } = this
    const mesh = this.body.getObjectsByProperty('isSkinnedMesh', true)[0] as THREE.SkinnedMesh
    for (const piece of this.kit) piece.removeFromParent()
    for (const piece of this.disguised) for (const material of piece.material as THREE.Material[]) material.dispose()
    const plain = costume !== null && this.worn < 0 && !cop
    this.disguised = costume ? [...costume.head(mesh), ...(plain ? costume.body(mesh) : [])] : []
    this.kit = [...this.disguised, ...(cop && this.dress ? this.dress(mesh) : [])]
    this.covered = cop || plain
    for (const own of [this.cloth, this.jacket, this.sleeves, this.belt?.mesh.material as THREE.Material | undefined]) if (own) own.visible = !this.covered
    for (const own of [this.head, this.hair]) if (own) own.visible = !costume
    if (this.tresses) this.tresses.visible = !costume
    for (const extra of this.extras) extra.visible = this.donned(extra)
    const outfit = OUTFITS[this.worn] ?? USUAL
    for (const cloth of [this.jacket, this.sleeves]) cloth?.color.set(cop ? CUFF : plain ? CHARACTERS[this.who].sleeve : outfit.jacket)
    if (!this.friend) cap(Boolean(cop || outfit.cap), !cop && Boolean(this.hat))
  }

  private crown(item: THREE.Object3D) {
    this.wear(item, 'Head', new THREE.Vector3())
    const { skeleton } = this.body.getObjectsByProperty('isSkinnedMesh', true)[0] as THREE.SkinnedMesh
    skeleton.boneInverses[skeleton.bones.indexOf(this.bone('Head') as THREE.Bone)].decompose(item.position, item.quaternion, item.scale)
  }

  weave: THREE.Texture | null = null
  private hat: Pair | undefined
  private pair: Pair | undefined
  private tresses: THREE.Mesh | null = null
  private belt: { mesh: THREE.SkinnedMesh; girt: number; thigh: THREE.Bone; rest: THREE.Matrix4 } | null = null
  private swish: ((delta: number) => void) | null = null
  private plain: THREE.Texture | null = null
  private jacket: THREE.MeshStandardMaterial | null = null
  private sleeves: THREE.MeshStandardMaterial | null = null
  private bare: THREE.BufferGeometry | null = null
  private cuts = new Map<string, (mesh: THREE.SkinnedMesh, piece: THREE.SkinnedMesh) => THREE.MeshStandardMaterial>()
  private cloth: THREE.MeshStandardMaterial | null = null
  private head: THREE.MeshStandardMaterial | null = null
  private hair: THREE.Material | null = null

  private async outfitted() {
    const mesh = this.body.getObjectsByProperty('isSkinnedMesh', true)[0] as THREE.SkinnedMesh
    const { color, normal, detail } = await fabric()
    this.weave = detail
    const armed = await this.armed(mesh, { color, normal, detail })
    const pair = armed ? (await wardrobe()).get('jacket') : undefined
    const frame = pair && rigged(pair.bones, mesh.skeleton)
    const cut = ({ skeleton }: THREE.SkinnedMesh) => {
      const cloth = new THREE.MeshStandardMaterial({ map: color, normalMap: normal, color: USUAL.jacket, vertexColors: !pair, side: THREE.DoubleSide, roughness: 0.85 })
      enliven(cloth, { detail, close: true, face: false })
      if (pair?.geometry.hasAttribute('trait')) folded(cloth, [pair.material.map!, pair.material.normalMap!], flexing(skeleton), true, true)
      else if (pair) folded(cloth, [pair.material.map!, pair.material.map!], [0, 0], true)
      else sewn(cloth)
      return cloth
    }
    this.cuts.set('jacket', cut)
    this.jacket = cut(mesh)
    const { geometry, covered } = await tailor(mesh, this.cloth!, armed, Boolean(pair))
    const jacket = new THREE.SkinnedMesh(geometry ?? fitted(pair!.geometry), this.jacket)
    jacket.name = 'jacket'
    jacket.castShadow = jacket.receiveShadow = true
    jacket.frustumCulled = false
    mesh.parent!.add(jacket)
    jacket.position.copy(mesh.position)
    jacket.quaternion.copy(mesh.quaternion)
    jacket.scale.copy(mesh.scale)
    jacket.bind(frame ?? mesh.skeleton, new THREE.Matrix4())
    this.bare = mesh.geometry
    this.face = this.bone('LEye') ? new Visage((name) => this.bone(name), mesh.skeleton, this.clips[0]) : null
    await breathe()
    mesh.geometry = without(mesh.geometry, covered)
    if (pair) mesh.geometry = snug(mesh.geometry, mesh.bindMatrix)
    if (!(await this.handed(mesh))) mesh.geometry = refine(mesh)
    await this.haired(mesh, jacket)
    await breathe()
    for (const { geometry, skeleton } of [mesh, jacket]) limbs(geometry, skeleton)
    await breathe()
    const kept = await wardrobe()
    this.girdled(mesh, kept.get('belt'))
    this.hat = kept.get('cap')
    this.pair = kept.get('shades')
    this.plain = this.cloth!.map
    this.cloth!.map = fashioned(this.plain!, USUAL)
  }

  private async armed(mesh: THREE.SkinnedMesh, { color, normal, detail }: Awaited<ReturnType<typeof fabric>>) {
    const pair = (await wardrobe()).get('sleeves')
    if (!pair) return false
    try {
      const sleeves = new THREE.SkinnedMesh(reached(sleeved(pair.geometry), mesh.skeleton))
      sleeves.name = 'sleeves'
      sleeves.castShadow = sleeves.receiveShadow = true
      sleeves.frustumCulled = false
      sleeves.position.copy(mesh.position)
      sleeves.quaternion.copy(mesh.quaternion)
      sleeves.scale.copy(mesh.scale)
      sleeves.bind(rigged(pair.bones, mesh.skeleton), new THREE.Matrix4())
      limbs(sleeves.geometry, sleeves.skeleton)
      const cut = (_: THREE.SkinnedMesh, piece: THREE.SkinnedMesh) => {
        const cloth = new THREE.MeshStandardMaterial({ map: color, normalMap: normal, color: USUAL.jacket, side: THREE.DoubleSide, roughness: 0.85 })
        enliven(cloth, { detail, close: true, face: false })
        folded(cloth, [pair.material.map!, pair.material.normalMap!], bending(piece, pair.bend))
        return cloth
      }
      this.cuts.set('sleeves', cut)
      const cloth = cut(mesh, sleeves)
      sleeves.material = cloth
      mesh.parent!.add(sleeves)
      this.sleeves = cloth
      return true
    } catch (error) {
      console.warn('sleeves', error)
      return false
    }
  }

  private girdled(mesh: THREE.SkinnedMesh, pair: Pair | undefined) {
    if (!pair?.rest) return
    const belt = new THREE.SkinnedMesh(pair.geometry, pair.material)
    pair.material.roughness = 0.62
    belt.name = 'belt'
    belt.castShadow = belt.receiveShadow = true
    belt.frustumCulled = belt.visible = false
    belt.position.copy(mesh.position)
    belt.quaternion.copy(mesh.quaternion)
    belt.scale.copy(mesh.scale)
    belt.bind(rigged(pair.bones, mesh.skeleton), new THREE.Matrix4())
    mesh.parent!.add(belt)
    const thigh = this.bone('RThigh') as THREE.Bone
    this.belt = { mesh: belt, girt: pair.girt ? pair.girt * 3 : Infinity, thigh, rest: mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(thigh)].clone().multiply(new THREE.Matrix4().fromArray(pair.rest)) }
  }

  gird(on: boolean, armed: boolean) {
    if (!this.belt) return false
    const { mesh, girt } = this.belt
    mesh.visible = on && (armed || girt < Infinity)
    mesh.geometry.setDrawRange(0, armed ? Infinity : girt)
    return on && armed
  }

  holster(item: THREE.Object3D) {
    const { thigh, rest } = this.belt!
    thigh.updateWorldMatrix(true, false)
    placed.multiplyMatrices(thigh.matrixWorld, rest).decompose(item.position, item.quaternion, spot)
  }

  private async haired(mesh: THREE.SkinnedMesh, coat: THREE.SkinnedMesh) {
    const pair = (await wardrobe()).get('hair')
    if (!pair) return
    const materials = mesh.material as THREE.Material[]
    mesh.geometry = without(mesh.geometry, shorn(mesh, materials.indexOf(this.hair!), materials.indexOf(this.head!)))
    const bone = this.bone('Head') as THREE.Bone
    const { skeleton, swing } = tied(hung(pair.geometry), bone, mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(bone)], coat)
    this.tresses = tressed(pair, skeleton)
    this.tresses.position.copy(mesh.position)
    this.tresses.quaternion.copy(mesh.quaternion)
    this.tresses.scale.copy(mesh.scale)
    mesh.parent!.add(this.tresses)
    this.swish = swing
    grown.value = 1
  }

  private async handed(mesh: THREE.SkinnedMesh) {
    const pair = (await wardrobe()).get('hands')
    if (!pair) return false
    try {
      const shape = this.sleeves ? tucked(pair.geometry, mesh.skeleton) : pair.geometry
      if (!shape.hasAttribute('arm')) shape.setAttribute('arm', new THREE.BufferAttribute(new Float32Array(shape.getAttribute('position').count).fill(1), 1))
      const hands = new THREE.SkinnedMesh(shape, await leather().catch(() => supple(pair.material)))
      hands.name = 'hands'
      hands.castShadow = hands.receiveShadow = true
      hands.frustumCulled = false
      hands.position.copy(mesh.position)
      hands.quaternion.copy(mesh.quaternion)
      hands.scale.copy(mesh.scale)
      hands.bind(rigged(pair.bones, mesh.skeleton), new THREE.Matrix4())
      mesh.parent!.add(hands)
      mesh.geometry = without(mesh.geometry, hidden(mesh))
      return true
    } catch (error) {
      console.warn('hands', error)
      return false
    }
  }

  squeeze = 1
  lapse = 0
  private trailed = new Map<string, THREE.Vector3>()

  trail(side: 'L' | 'R', at: THREE.Vector3) {
    const here = this.body.worldToLocal(at.clone())
    const last = this.trailed.get(side) ?? here.clone()
    last.lerp(here, 1 - Math.exp(-this.lapse * TRAIL))
    const off = last.clone().sub(here).clampLength(0, LAG / this.body.getWorldScale(spot).x)
    this.trailed.set(side, last.copy(here).add(off))
    return this.body.localToWorld(last.clone())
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

  private lean(from: string, to: string, toward: THREE.Vector3, share = 1) {
    const [upper, lower] = [this.bone(from), this.bone(to)]
    upper.updateWorldMatrix(true, false)
    lower.updateWorldMatrix(false, false)
    upper.getWorldPosition(spot)
    lower.getWorldPosition(reach).sub(spot).normalize()
    this.keep(upper)
    turned.setFromUnitVectors(reach, toward)
    if (share < 1) turned.slerp(NONE, 1 - share)
    upper.parent!.getWorldQuaternion(parent)
    upper.quaternion.premultiply(parent.clone().invert().multiply(turned).multiply(parent))
  }

  strike({ upper, fore, wrist, twist, tip, share }: Swing) {
    const facing = this.body.rotation.y
    const [ahead, right] = [new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing)), new THREE.Vector3(-Math.cos(facing), 0, Math.sin(facing))]
    const left = right.clone().negate()
    this.body.updateWorldMatrix(true, true)
    for (const name of ['Spine', 'Spine1', 'Spine2']) {
      this.swing(name, SKY, (twist * share) / 3)
      this.swing(name, left, (tip * share) / 3)
    }
    this.body.updateWorldMatrix(false, true)
    for (const [from, to, aim] of [['RUpperArm', 'RForearm', upper], ['RForearm', 'RHand', fore]] as const) {
      this.lean(from, to, ahead.clone().multiplyScalar(aim[0]).addScaledVector(right, aim[1]).addScaledVector(SKY, aim[2]).normalize(), share)
    }
    this.swing('RHand', left, wrist * share)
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

  stand({ aim, pitch, armed, guard, slash, hips, lunge, sighted, squat, wide, shove, dip, lean, breath }: Stance) {
    const { gait } = this
    this.stood = null
    this.body.position.set(0, 0, 0)
    if (gait) this.body.rotation.y = gait.lag
    this.body.updateWorldMatrix(true, true)
    const legs = this.body.parent!.rotation.y + (gait?.lag ?? 0)
    const feet = (['L', 'R'] as const).map((side) => ({
      side,
      at: this.bone(`${side}Foot`).getWorldPosition(new THREE.Vector3()),
      turn: this.bone(`${side}Foot`).getWorldQuaternion(new THREE.Quaternion()),
    }))
    const facing = new THREE.Vector3(Math.sin(legs), 0, Math.cos(legs))
    const beside = new THREE.Vector3(facing.z, 0, -facing.x)
    const ready = Math.max(armed, guard)
    if (gait && this.move === 'idle' && this.blend.age >= BLEND) this.flat ??= this.flatten(legs)
    const drop = -(gait?.rise ?? 0) + 0.05 * (gait?.aside ?? 0) + (0.035 * armed + 0.07 * guard) * wide + 0.4 * squat + (gait ? gait.sink * gait.own + Math.max(-0.05, dip) * (1 - gait.own) : Math.max(-0.05, dip))
    const turned = gait ? gait.counter(this.across('UpperArm') - legs, around(this.across('Thigh') - legs), armed) : 0
    const spread = Math.max(ready * wide, squat)
    feet[0].at.addScaledVector(facing, 0.15 * spread).addScaledVector(beside, 0.05 * spread)
    feet[1].at.addScaledVector(facing, -0.17 * spread).addScaledVector(beside, -0.07 * spread)
    feet[1].turn.premultiply(settle.setFromAxisAngle(SKY, -0.45 * spread))
    if (squat > 0.02) feet[1].at.y += 0.05 * squat
    const blade = -1.12 * armed - 0.3 * guard + slash * 0.6
    if (gait) {
      const base = this.body.parent!.position
      settle.setFromAxisAngle(SKY, ((-1.12 * armed - 0.3 * guard) / 3) * spread)
      for (const { at, turn } of feet) {
        at.sub(base).applyQuaternion(settle).add(base)
        turn.premultiply(settle)
      }
    }
    const still = gait ? gait.still * gait.own * (1 - gait.air) : 0
    feet[0].at.addScaledVector(facing, 0.2 * Number(lunge > 0.25) * still)
    const poles = gait ? this.tread(gait, feet, facing, beside, spread) : null
    this.body.position.set(0, -drop, 0)
    if (gait) this.weigh(gait, facing, beside)
    const swivel = hips * 0.42 * (gait?.own ?? 0)
    if (gait && still * lunge > 0.002) this.body.position.add(settled.copy(facing).multiplyScalar(0.09 * still * lunge).applyQuaternion(this.body.parent!.getWorldQuaternion(parent).invert()))
    if (swivel) {
      this.body.updateWorldMatrix(false, true)
      this.swing('Pelvis', SKY, swivel)
    }
    this.body.updateWorldMatrix(false, true)
    if (poles || drop > 0.001 || spread > 0.01) {
      this.planted = feet.map(({ side, at, turn }) => {
        const knee = facing.clone().addScaledVector(beside, side === 'L' ? 0.12 : -0.3)
        if (poles) knee.multiplyScalar(0.02 + 0.3 * spread).add(poles[side])
        return { side, at, turn, knee }
      })
      if (!gait) this.plant()
    }
    const ahead = new THREE.Vector3(Math.sin(aim), 0, Math.cos(aim))
    const left = new THREE.Vector3(ahead.z, 0, -ahead.x)
    const twist = Math.min(1.5, Math.max(-1.5, around(aim - legs) + blade)) + turned - swivel
    const tip = (0.1 * armed + 0.2 * guard + 0.3 * squat + pitch * 0.45 * armed - shove + breath * 0.006) / 3
    for (const name of ['Spine', 'Spine1', 'Spine2']) {
      this.swing(name, SKY, twist / 3)
      this.swing(name, left, tip)
      this.swing(name, ahead, lean / 3)
      if (gait) this.tilt(name, gait, 0.22)
    }
    if (gait) {
      this.body.updateWorldMatrix(false, true)
      this.plant()
    }
    const look = pitch * (1 - 0.45 * armed) - 0.1 * armed - 0.2 * guard - 0.3 * squat + shove * 0.7
    for (const name of ['Neck', 'Head']) {
      this.swing(name, SKY, -blade / 2 - turned / 2)
      this.swing(name, left, look / 2 + 0.05 * sighted)
      this.swing(name, ahead, 0.11 * sighted)
      if (gait) this.tilt(name, gait, -0.35)
      if (gait && Math.abs(gait.glance) > 0.002) this.swing(name, SKY, gait.glance / 2)
    }
    const tucked = gait ? TUCKED * gait.jog * (1 - ready) : 0
    if (tucked > 0.002) for (const [side, out] of [['L', 1], ['R', -1]] as const) this.swing(`${side}UpperArm`, ahead, -out * tucked)
    if (gait && gait.loose > 0.002) {
      this.swing('LUpperArm', ahead, gait.loose)
      this.swing('LForearm', left, -gait.loose * 1.3)
    }
    if (gait && Math.abs(gait.hit) > 0.002) this.flinch(new THREE.Vector3(gait.toward.x, 0, gait.toward.z), gait.hit, 1.3, 0.6)
    this.body.updateWorldMatrix(false, true)
  }

  private planted: { side: 'L' | 'R'; at: THREE.Vector3; turn: THREE.Quaternion; knee: THREE.Vector3 }[] = []

  private plant() {
    for (const { side, at, turn, knee } of this.planted) {
      this.reach([`${side}Thigh`, `${side}Calf`, `${side}Foot`], at, knee)
      const foot = this.bone(`${side}Foot`)
      this.keep(foot)
      foot.parent!.getWorldQuaternion(parent)
      foot.quaternion.copy(parent.invert().multiply(turn))
    }
  }

  private across(name: string) {
    const [l, r] = ['L', 'R'].map((side) => this.bone(side + name).getWorldPosition(new THREE.Vector3()))
    return Math.atan2(-(l.z - r.z), l.x - r.x)
  }

  private tilt(name: string, { lean: { x, z } }: Gait, share: number) {
    const far = Math.hypot(x, z)
    if (far > 1e-4) this.swing(name, new THREE.Vector3(z / far, 0, -x / far), far * share)
  }

  private weigh(gait: Gait, facing: THREE.Vector3, beside: THREE.Vector3) {
    const { lean, shift } = gait
    const by = new THREE.Vector3(lean.x, 0, lean.z).multiplyScalar(0.35).addScaledVector(beside, shift.side * 0.016).addScaledVector(facing, shift.ahead * 0.008)
    this.body.parent!.getWorldQuaternion(turned)
    this.body.position.add(by.applyQuaternion(turned.invert()))
    this.body.updateWorldMatrix(false, true)
    this.tilt('Pelvis', gait, 0.4)
    this.swing('Pelvis', facing, shift.side * 0.02)
    this.swing('Spine', facing, -shift.side * 0.026)
  }

  private flatten(legs: number) {
    const back = new THREE.Quaternion().setFromAxisAngle(SKY, -legs)
    const [L, R] = ['L', 'R'].map((side) => {
      const [foot, toe] = ['Foot', 'Toe0'].map((name) => this.bone(side + name))
      const at = foot.getWorldPosition(new THREE.Vector3())
      return { turn: back.clone().multiply(foot.getWorldQuaternion(new THREE.Quaternion())), toe: toe.getWorldPosition(new THREE.Vector3()).sub(at).applyQuaternion(back) }
    })
    return { L, R }
  }

  private sidle(gait: Gait, side: 'L' | 'R', facing: THREE.Vector3, beside: THREE.Vector3, legs: number) {
    const out = side === 'L' ? 1 : -1
    const { travel } = gait
    const way = new THREE.Vector3(travel.x, 0, travel.z)
    const [back, across] = [Math.max(0, -way.dot(facing)), way.dot(beside)]
    const { along, high, early } = stride(gait.phase + (side === 'L' ? 0 : 0.5), gait.speed)
    const toe = way.multiplyScalar(along)
      .addScaledVector(beside, out * (0.1 + 0.03 * back))
      .addScaledVector(facing, 0.12 - 0.06 * back - out * across * 0.07)
    const { x, y, z } = this.body.parent!.position
    toe.add(new THREE.Vector3(x, y + TOE + high * (0.1 + 0.06 * back), z))
    const planted = high ? 0 : 1
    const bent = back * (planted ? 0.55 * Math.max(0, early * 2 - 1) - 0.12 * Math.max(0, 1 - early * 2) : -0.12 + 0.67 * early + 0.25 * high) + (1 - back) * 0.3 * high
    const turn = new THREE.Quaternion().setFromAxisAngle(beside, bent).multiply(new THREE.Quaternion().setFromAxisAngle(SKY, legs))
    const step = this.flat![side].toe.clone().applyQuaternion(turn)
    return { at: toe.sub(step), step, turn: turn.multiply(this.flat![side].turn), pole: facing.clone().multiplyScalar(0.3).addScaledVector(beside, out * 0.05) }
  }

  private tread(gait: Gait, feet: { side: 'L' | 'R'; at: THREE.Vector3; turn: THREE.Quaternion }[], facing: THREE.Vector3, beside: THREE.Vector3, spread: number) {
    const { x, y, z } = this.body.parent!.position
    const poles = {} as Record<'L' | 'R', THREE.Vector3>
    const legs = Math.atan2(facing.x, facing.z)
    const goals = feet.map(({ side, at, turn }, i) => {
      const [hip, knee, foot, toe] = ['Thigh', 'Calf', 'Foot', 'Toe0'].map((name) => this.bone(side + name).getWorldPosition(new THREE.Vector3()))
      const line = foot.clone().sub(hip).normalize()
      poles[side] = knee.sub(hip).addScaledVector(line, -knee.dot(line))
      const step = toe.sub(foot)
      if (gait.aside > 0.001 && this.flat) {
        const plan = this.sidle(gait, side, facing, beside, legs)
        at.lerp(plan.at, gait.aside)
        turn.slerp(plan.turn, gait.aside)
        step.lerp(plan.step, gait.aside)
        poles[side].lerp(plan.pole, gait.aside)
      }
      const under = gait.ground(i, at.x + step.x, at.z + step.z, y)
      at.y += under
      const tuck = gait.tuck * (i ? 0.2 : 0.3) + gait.bent
      at.y += tuck
      at.addScaledVector(facing, gait.tuck * (i ? -0.16 : 0.14))
      poles[side].addScaledVector(facing, gait.air * gait.still * 0.3).addScaledVector(SKY, gait.air * gait.still * 0.1)
      toe.copy(step).add(at)
      return { x: toe.x - x, y: toe.y - y, z: toe.z - z, turn: legs, high: toe.y - y - TOE - under }
    }).map((goal) => ({ ...goal, x: goal.x + x, z: goal.z + z }))
    gait.settle()
    gait.footing.step(goals, gait.delta, gait).forEach((off, i) => {
      const { at, turn } = feet[i]
      at.x -= goals[i].x
      at.z -= goals[i].z
      at.applyAxisAngle(SKY, off.turn)
      at.x += goals[i].x + off.x
      at.z += goals[i].z + off.z
      at.y += off.y
      turn.premultiply(settle.setFromAxisAngle(SKY, off.turn))
      poles[feet[i].side].applyAxisAngle(SKY, off.turn * 0.5)
    })
    return poles
  }

  chest() {
    const left = this.shoulder('L', new THREE.Vector3()).sub(this.shoulder('R', new THREE.Vector3())).setY(0).normalize()
    return { left, ahead: new THREE.Vector3(-left.z, 0, left.x) }
  }

  hips() {
    const left = this.bone('LThigh').getWorldPosition(new THREE.Vector3()).sub(this.bone('RThigh').getWorldPosition(new THREE.Vector3())).setY(0).normalize()
    return { left, ahead: new THREE.Vector3(-left.z, 0, left.x), at: this.bone('Pelvis').getWorldPosition(new THREE.Vector3()) }
  }

  private fingers = new Map<THREE.Object3D, THREE.Quaternion>()

  private unbent(bone: THREE.Object3D) {
    const known = this.fingers.get(bone)
    if (known) return known
    const idle = this.clips[0].tracks.find(({ name }) => name === `${bone.name}.quaternion`)
    const rest = idle ? new THREE.Quaternion().fromArray(idle.values) : bone.quaternion.clone()
    this.fingers.set(bone, rest)
    return rest
  }

  private settled = new Map<THREE.Object3D, THREE.Quaternion>()
  private gripped = new Map<THREE.Object3D, THREE.Quaternion>()

  private stood: { at: THREE.Vector3; arms: [THREE.Object3D, THREE.Quaternion][] } | null = null

  ready() {
    if (this.stood) {
      this.body.position.copy(this.stood.at)
      for (const [bone, turn] of this.stood.arms) bone.quaternion.copy(turn)
      this.unslide()
      this.body.updateWorldMatrix(false, true)
      this.replant()
    } else this.stood = { at: this.body.position.clone(), arms: ARMS.map((name) => this.bone(name)).map((bone) => [bone, bone.quaternion.clone()]) }
  }

  nudge(by: THREE.Vector3) {
    this.body.parent!.getWorldQuaternion(turned)
    this.body.position.add(by.applyQuaternion(turned.invert()))
    this.body.updateWorldMatrix(false, true)
    this.replant()
  }

  private replant() {
    if (!this.gait || this.gait.own < 0.01) return
    this.plant()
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
        bone.quaternion.copy(this.unbent(bone)).multiply(turned.setFromAxisAngle(goal.set(0, 0, 1), ((finger === 1 ? index : amount) + fan * (finger - 2)) * (joint ? 1 : 0.7)))
      }
    }
  }

  settle(most: number, held?: THREE.Object3D) {
    const grip = held?.getWorldQuaternion(new THREE.Quaternion())
    for (const side of ['L', 'R']) {
      const hand = this.bone(`${side}Hand`)
      const joints = [0, 1, 2, 3, 4].flatMap((finger) => ['', '1', '2'].map((joint) => this.bone(`${side}Finger${finger}${joint}`)))
      const fore = hand.parent!.getWorldQuaternion(new THREE.Quaternion())
      const kept = grip && this.gripped.get(hand)
      if (kept) {
        const wanted = grip.clone().invert().multiply(hand.getWorldQuaternion(new THREE.Quaternion()))
        hand.quaternion.copy(fore.clone().invert().multiply(grip).multiply(kept.rotateTowards(wanted, most)))
        this.settled.set(hand, hand.quaternion.clone())
      }
      for (const bone of kept ? joints : [hand, ...joints]) {
        const last = this.settled.get(bone)
        if (last) bone.quaternion.copy(last.rotateTowards(bone.quaternion, most))
        else this.settled.set(bone, bone.quaternion.clone())
      }
      if (grip) this.gripped.set(hand, grip.clone().invert().multiply(fore).multiply(hand.quaternion))
      else this.gripped.delete(hand)
      hand.updateWorldMatrix(false, true)
    }
  }

  wrap(side: 'L' | 'R', body: { matrixWorld: THREE.Matrix4 }, held: Hold, settled: boolean) {
    if (held.grip) {
      closed(held.grip, side === 'R' ? this.squeeze : 1).forEach(([bend, spread, roll], i) => {
        const bone = this.bone(`${side}Finger${Math.floor(i / 3)}${['', '1', '2'][i % 3]}`)
        bent(this.unbent(bone), bone.quaternion, bend, spread, roll)
      })
      return
    }
    const chain = (finger: number) => ['', '1', '2'].map((joint) => {
      const bone = this.bone(`${side}Finger${finger}${joint}`)
      return { bone, rest: this.unbent(bone) }
    })
    wrap(this.bone(`${side}Hand`), [1, 2, 3, 4].map(chain), chain(0), body, held, settled)
  }

  open(side: 'L' | 'R', share: number, amount: number) {
    const held = [0, 1, 2, 3, 4].flatMap((finger) => ['', '1', '2'].map((joint) => this.bone(`${side}Finger${finger}${joint}`))).map((bone) => [bone, bone.quaternion.clone()] as const)
    this.curl(side, amount, amount, 0.13)
    for (const [bone, was] of held) {
      const finger = Number(/Finger(\d)/.exec(bone.name)![1])
      bone.quaternion.slerpQuaternions(was, finger ? bone.quaternion.clone() : this.fingers.get(bone)!, staggered(share, finger || 2))
    }
  }

  flick(side: 'L' | 'R', share: number) {
    for (const joint of ['', '1', '2']) {
      const bone = this.bone(`${side}Finger0${joint}`)
      const rest = this.fingers.get(bone)
      if (rest) bone.quaternion.slerp(rest, share)
    }
  }

  sit(hips: THREE.Vector3, helm: THREE.Vector3, wide: number, steer = 0) {
    const axle = new THREE.Vector3(0, 0.408, 0.913)
    const round = (from: THREE.Vector3, share = 1) => from.applyAxisAngle(axle, -steer * share)
    this.update(0, 'idle')
    this.body.updateWorldMatrix(true, true)
    const now = this.bone('Pelvis').getWorldPosition(new THREE.Vector3())
    this.body.position.add(hips).sub(now)
    this.body.updateWorldMatrix(false, true)
    for (const name of ['Spine', 'Spine1']) this.bend(name, -0.09)
    for (const name of ['Neck', 'Head']) this.bend(name, 0.09)
    this.body.updateWorldMatrix(false, true)
    for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
      this.lean(`${side}Thigh`, `${side}Calf`, goal.set(sign * 0.16, 0.12, 1).normalize())
      this.body.updateWorldMatrix(false, true)
      this.lean(`${side}Calf`, `${side}Foot`, goal.set(0, -0.8, 0.6).normalize())
      const grip = helm.clone().add(round(new THREE.Vector3(sign * wide, 0.03, 0.01)))
      this.grasp(side, grip.clone().add(round(new THREE.Vector3(sign * 0.035, -0.03, -0.085))), new THREE.Vector3(sign * 0.7, -1, -0.1))
      this.orient(side, round(new THREE.Vector3(-sign * 0.15, 0.35, 1), 0.8), round(new THREE.Vector3(-sign * 0.35, 1, -0.3), 0.8))
      this.curl(side, 1.15)
    }
    this.body.updateWorldMatrix(false, true)
  }

  shield(share = 1) {
    const face = this.bone('Head').getWorldPosition(new THREE.Vector3())
    this.body.getWorldQuaternion(turned)
    const ahead = new THREE.Vector3(0, 0.02, 0.17).applyQuaternion(turned)
    const wide = new THREE.Vector3(1, 0, 0).applyQuaternion(turned)
    for (const [side, sign] of [['L', 1], ['R', -1]] as const) this.grasp(side, face.clone().add(ahead).addScaledVector(wide, sign * 0.07), wide.clone().multiplyScalar(sign).add(new THREE.Vector3(0, -0.6, 0)))
    for (const side of ['L', 'R']) {
      for (const name of ['Clavicle', 'UpperArm', 'Forearm']) {
        const bone = this.bone(side + name)
        bone.quaternion.slerpQuaternions(this.bent.get(bone)!, bone.quaternion.clone(), share)
      }
    }
    this.bend('Head', 0.35 * share)
  }

  shoulder(side: 'L' | 'R', into: THREE.Vector3) {
    const bone = this.bone(`${side}UpperArm`)
    bone.updateWorldMatrix(true, false)
    return bone.getWorldPosition(into)
  }

  grasp(side: 'L' | 'R', target: THREE.Vector3, elbow: THREE.Vector3) {
    this.shrug(side, target)
    const from = this.shoulder(side, new THREE.Vector3())
    const turn = this.body.getWorldQuaternion(new THREE.Quaternion())
    const back = turn.clone().invert()
    const [before, now] = this.swung.get(side) ?? [null, null]
    const last = this.lapse ? (now && now.beat !== this.beat ? now : before) : null
    const bend = { from, to: target, ...this.arm(side) }
    const out = swivel(bend, this.gait && !this.eye ? this.freed(side, bend, elbow) : elbow, this.eye, last && this.beat - last.beat < 3 ? last.way.clone().applyQuaternion(turn) : null, SWIVEL * this.lapse)
    this.swung.set(side, [last, { beat: this.beat, way: out.clone().applyQuaternion(back) }])
    this.hinge([`${side}UpperArm`, `${side}Forearm`, `${side}Hand`], target, out)
  }

  private freed(side: 'L' | 'R', bend: Bend, elbow: THREE.Vector3) {
    const [low, high] = ['Pelvis', 'Neck'].map((name) => this.bone(name).getWorldPosition(new THREE.Vector3()))
    const { left, ahead } = this.chest()
    const line = bend.to.clone().sub(bend.from).normalize()
    const outward = left.multiplyScalar(side === 'L' ? 1 : -1).addScaledVector(ahead, 0.25)
    const way = elbow.clone().normalize()
    for (let i = 0; i < 8; i++) {
      const flat = way.clone().addScaledVector(line, -way.dot(line)).normalize()
      if (apart(jointed(bend, flat), low, high) > TRUNK) return way
      way.addScaledVector(outward, 0.3)
    }
    return way
  }

  loose(side: 'L' | 'R') {
    const [root, elbow, hand] = ['UpperArm', 'Forearm', 'Hand'].map((name) => this.bone(side + name).getWorldPosition(new THREE.Vector3()))
    return { at: hand, elbow: elbow.clone().sub(root).normalize(), along: hand.clone().sub(elbow).normalize() }
  }

  arm(side: 'L' | 'R') {
    const [a, b, c] = ['UpperArm', 'Forearm', 'Hand'].map((name) => this.bone(side + name).getWorldPosition(new THREE.Vector3()))
    return { upper: a.distanceTo(b), fore: b.distanceTo(c) }
  }

  eye: Eye | null = null
  private beat = 0
  private swung = new Map<string, [{ beat: number; way: THREE.Vector3 } | null, { beat: number; way: THREE.Vector3 }]>()
  private swayed = new Map<string, THREE.Vector3>()

  sway(name: string, way: THREE.Vector3, rate: number) {
    const turn = this.body.getWorldQuaternion(new THREE.Quaternion())
    const now = way.clone().applyQuaternion(turn.clone().invert())
    const last = this.swayed.get(name)
    if (last && this.lapse) now.copy(last.lerp(now, 1 - Math.exp(-this.lapse * rate)).normalize())
    this.swayed.set(name, now)
    return way.copy(now).applyQuaternion(turn)
  }

  swivel(side: 'L' | 'R', elbow: THREE.Vector3, wrist: THREE.Vector3, rate: number) {
    const line = wrist.clone().sub(this.shoulder(side, new THREE.Vector3())).normalize()
    const turn = this.body.getWorldQuaternion(new THREE.Quaternion())
    const level = (way: THREE.Vector3) => way.addScaledVector(line, -way.dot(line)).normalize()
    const last = this.swayed.get(`${side}swivel`)?.clone().applyQuaternion(turn)
    level(elbow)
    if (last && this.lapse) elbow.copy(eased(level(last), elbow, this.lapse * rate))
    this.swayed.set(`${side}swivel`, elbow.clone().applyQuaternion(turn.invert()))
    return elbow
  }

  private slid = new Map<THREE.Object3D, THREE.Vector3>()

  private unslide() {
    for (const [bone, at] of this.slid) bone.position.copy(at)
    this.slid.clear()
  }

  slide(side: 'L' | 'R', by: THREE.Vector3) {
    const bone = this.bone(`${side}UpperArm`)
    if (!this.slid.has(bone)) this.slid.set(bone, bone.position.clone())
    const at = this.shoulder(side, new THREE.Vector3()).add(by)
    bone.position.copy(bone.parent!.worldToLocal(at))
    bone.updateWorldMatrix(false, true)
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

  tumble(fall: Tumble, ground: Ground, sunk = 0) {
    const { x, z, yaw, pitch, roll, knees, limp } = fall
    const [fx, fz] = [Math.sin(yaw) * 0.9, Math.cos(yaw) * 0.9]
    const slope = fall.landed ? Math.atan2(ground.floor(x + fx, z + fz) - ground.floor(x - fx, z - fz), 1.8) * Math.abs(Math.sin(pitch)) : 0
    this.body.rotation.set(pitch - Math.max(-0.4, Math.min(0.4, slope)), yaw, roll, 'YXZ')
    this.body.position.set(0, -0.9, 0).applyEuler(this.body.rotation)
    this.body.position.x += x
    this.body.position.y += ground.floor(x, z) + fall.high - sunk
    this.body.position.z += z
    this.update(0, 'idle')
    this.body.updateWorldMatrix(true, true)
    this.crumple(Math.max(0, limp), { loose: Math.min(1, limp * 1.6), buckle: knees * 0.8, forward: fall.facedown })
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
    const loader = quietly()
    const skin = (name: string, color: boolean) => print(`${FOLDER}/m017_${name}.webp`, { color, sharp: 8, tiled: true })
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
    enliven(looks.body, { detail: person.details.body, close: true, face: false, hands: true })
    enliven(looks.head, { detail: headDetail, close: true, face: true })
    person.cloth = looks.body
    person.hair = looks.opacity
    person.head = looks.head
    await person.outfitted()
    return person
  }

  private meld(delta: number) {
    const { blend } = this
    blend.age = Math.min(BLEND, blend.age + delta)
    const share = 1 - blend.age / BLEND
    const left = share * share * (3 - 2 * share)
    for (const [bone, { base, at, off }] of blend.roots) {
      base.copy(bone.position)
      at.copy(bone.position.addScaledVector(off, left))
    }
    for (const [bone, off] of blend.off) {
      this.keep(bone)
      bone.quaternion.multiply(settle.identity().slerp(off, left))
      blend.shown.get(bone)!.copy(bone.quaternion)
    }
    blend.over = true
  }

  private shift(move: Move) {
    const { blend } = this
    const melding = blend.age < BLEND
    for (const bone of this.bones.values()) {
      if (!blend.shown.has(bone)) blend.shown.set(bone, new THREE.Quaternion())
      blend.off.set(bone, (melding ? blend.shown.get(bone)! : bone.quaternion).clone())
    }
    for (const bone of ROOTS.map((name) => this.bone(name))) {
      const root = blend.roots.get(bone) ?? { base: new THREE.Vector3(), at: new THREE.Vector3(), off: new THREE.Vector3() }
      root.off.copy(melding ? root.at : bone.position)
      blend.roots.set(bone, root)
    }
    blend.age = 0
    const [from, to] = [this.actions[this.move], this.actions[move]]
    const share = this.move === 'idle' ? 0 : from.time / from.getClip().duration
    to.reset().play()
    from.stop()
    if (move !== 'idle') to.time = share * to.getClip().duration
    this.move = move
    this.mixer.update(0)
    for (const [bone, was] of blend.off) was.premultiply(settle.copy(bone.quaternion).invert())
    for (const [bone, { off }] of blend.roots) off.sub(bone.position)
  }

  private restore() {
    for (const [bone, turn] of this.bent) bone.quaternion.copy(turn)
    this.bent.clear()
    if (this.blend.over) for (const [bone, { base }] of this.blend.roots) bone.position.copy(base)
    this.blend.over = false
    this.unslide()
    this.planted = []
    this.stood = null
  }

  update(delta: number, move: Move, speed?: number) {
    this.swish?.(delta)
    if (this.gait) {
      this.restore()
      this.body.rotation.y = 0
      if (move !== this.move) this.shift(move)
    }
    if (move !== this.move) {
      const [from, to] = [this.actions[this.move], this.actions[move]]
      const share = this.move === 'idle' ? 0 : from.time / from.getClip().duration
      to.reset().play().crossFadeFrom(from, 0.22, false)
      if (move !== 'idle') to.time = share * to.getClip().duration
      this.move = move
    }
    this.beat++
    const pace = paces.get(this.actions[move].getClip())
    const action = this.actions[move]
    action.timeScale = speed === undefined || !pace ? 1 : speed / pace
    if (this.gait && move !== 'idle' && speed) action.timeScale += (action.getClip().duration / cycle(speed) - action.timeScale) * this.gait.aside
    this.restore()
    this.mixer.update(delta)
    if (this.gait && move !== 'idle') this.gait.phase = action.time / action.getClip().duration
    if (!delta) this.blend.age = BLEND
    if (this.gait && this.blend.age < BLEND) this.meld(delta)
  }
}
