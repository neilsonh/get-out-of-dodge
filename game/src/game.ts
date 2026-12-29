import type { Icon } from './icons'
import * as THREE from 'three'
import { Cop, type Blow, type Kind, type Seen, type Target } from './cops'
import { EVERYONE } from './party'
import { MOST, type Deed, type Spot3 } from './deeds'
import { Hunt, quarry, type Self } from './hunt'
import type { Shop } from './doors'
import { WALL, type Field } from './field'
import { Barriers, type Fence } from './barriers'
import { BLOWS, BOX, CAN, GUNS, Pockets, REWARD, SHOTS, TANK, type Good, type Gun, type Melee, type Thrown, stock, foodNamed } from './goods'
import { clearance, outrun } from './flank'
import { dent, type Harm } from './harm'
import { type Told, LOOT, LootPile, type Loot } from './loot'
import { Armory, type Arm } from './armory'
import { bring, shaped, shed } from './arsenal/forge'
import { flipping } from './flip'
import { Handling } from './handling'
import { Gunsmith } from './gunsmith'
import { gone, places, sell, WARDROBE, type Sales } from './pantry'
import { chaseFor, CHEW, gasFor, JOLT } from './run'
import { counter, LOUD as HEARD, QUIET, sane } from './parts'
import { firm, free, LIFT, made, modelGun, modelKnife, modelThrown, OPEN, prepare, refit, type Model } from './guns'
import { basis, drawn, HUNG, resting, rounding, sheathed, slung, type Holder } from './carry'
import { BACK, dipped, drawing, DRAWN, returned, STOWED, stowing } from './draw'
import { bowed, closing, joining, letting, paced, Weight } from './weight'
import { clutch } from './grips'
import { eased, hold, stood, type Away } from './hold'
import { Passing } from './passing'
import { Reach } from './reach'
import { between, level, raised, Reload, STRIP, type Beat, type Spot } from './reload'
import { MysteryBox, type BoxSight } from './box'
import { BRASS, COPPER } from './arsenal/smith'
import { Effects, type Brass } from './effects'
import { draw as archery, pluck as plucked, strung } from './archer'
import { Darts, type Dart } from './darts'
import { heft } from './burden'
import { Spring } from './feel'
import { wield } from './heft'
import { ARCHER, blended, CORD, GUARD, listed, parted, SWINGS, swung, TROT, type Way, HELD, LUNGE, worked, type Feat, type Stop, type Tool } from './motions'
import { chambered } from './gate'
import { Glide } from './glide'
import { lazily } from './lazily'
import { prop, reforge, shotOf } from './mounts'
import { BLOW, FLIGHT, HEAVY, IDLING, isHeavy, isOdd, looses, NOISE, power, pulled, Saw, type Heavy, type Odd } from './oddments'
import { line, Raids } from './raid'
import { casting } from './arsenal/forge'
import { knee } from './toggle'
import { handle, reached, thingOf } from './tools'
import { Claymores } from './claymores'
import { BURST, faces, PLANT } from './mines'
import { FORMED } from './train'
import { Throws } from './thrown'
import type { Person } from './person'
import { Fleet, toughness, type Car, type CarSight, type Tour } from './fleet'
import { overlaps } from './crowd'
import { slotAt, steer, type Slot } from './wheel'
import { DESIGNED, POLICE, type Parked } from './cars'
import { Hunter } from './hunter'
import type { Pumps } from './pumps'
import { LEAVE, type Pack } from './trip'
import { HALT, Pedals } from './pedals'
import type { Player, Walls } from './player'
import { LEVEL } from './trail'
import { fresh } from './headlines'
import { scald, stoke, wake } from './heater'
import { isRare } from './rare'
import { Rounds } from './rounds'
import { lifePrice } from './wards'
import { Sentries, SQUAD } from './sentries'
import type { Bustle, StreetNews } from './bustle'
import type { Police } from './cast'
import type { Local } from './locals'
import { Mouths } from './mouth'
import { around } from './supply'
import { apart, type Mover } from './traffic'
import { sounds } from './sound'
import { cover, sight } from './spotted'
import { fateOf, type Fate } from './tumble'
import type { Surface } from './surface'
import type { Ground, Point, Road } from './town'

export interface Prompt {
  key?: 'E' | 'V' | 'R'
  icons: Icon[]
  note?: string
  label: string
  lacking?: boolean
}

const ASSISTED = 45
const CHEST = 1.3
const DOOR = 3.5
export const [PATROL, RIOT, SWAT] = [24, 4, 4]
const FORGET = 6
const TIP = 22
const [NEAREST, FARTHEST] = [28, 80]
const LOST = 100
const SHOVE = 4
const [LEAP, DRAG, AROUND, TRAIN] = [4, 0.07, 6, 3]
const MARKED = 1.4
const CAUSES: Record<Harm, Icon> = { baton: 'baton', blast: 'frag', crash: 'car' }
const STEADY = matchMedia('(prefers-reduced-motion: reduce)').matches
const SWING = 0.55
const ROLL = 1.9
const UNDER = 0.55
const STEPS = 22
const SCREAMS = 35
const POWERFUL = 45
const BRUISING = 8
const [RAMMED, BATTERED] = [0.7, 4]
const [SMOKING, SEEN] = [0.5, 90]
const PATROLS = { chance: 0.28, chased: 0.6, parked: 5 }
const [WARNED, LEAST] = [0.75, 6]
const OUT = 1
const TAP = 0.15
const CHOICES = 12
const EXPOSED = 45
const HEEL = 25
const FUSE = 3.5
const POWER = 30
const SUPPLIES: Loot[] = ['boards', 'cash', 'ammo', 'boards', 'cash', 'boards', 'cash', 'ammo']
const POWERS: Loot[] = ['maxammo', 'instant', 'double', 'clear']

export interface World {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  player: Player
  person: Person
  ground: Ground
  walls: Walls
  field: Field
  shops: Shop[]
  town: string
  roads: Road[]
  stations: Point[]
  pumps: Pumps
  trees: Point[]
  cars: Parked[]
  size: number
  bustle: Bustle
  under: (x: number, z: number) => Surface
  top: (x: number, z: number) => number
  police: Police
  tour?: Tour | null
}

const BULKY = new Set<Gun>(['mg42', 'm60', 'chainsaw'])
const cased = (name: string) => casting('melee')?.getObjectByName(name)?.clone()
const holders = () => Object.fromEntries((['sheath', 'scabbard', 'loop'] as const).flatMap((name) => (cased(name) ? [[name, new THREE.Group().add(cased(name)!)]] : []))) as { [holder in Holder]?: THREE.Group }

export function blades(): Record<Exclude<Melee, Heavy>, THREE.Object3D> {
  const wood = new THREE.MeshStandardMaterial({ color: '#a5773f', roughness: 0.6 })
  const red = new THREE.MeshStandardMaterial({ color: '#8c2119', roughness: 0.5, metalness: 0.3 })
  const long = (radius: number, thin: number, length: number, material: THREE.Material) => new THREE.Mesh(new THREE.CylinderGeometry(radius, thin, length, 10).rotateX(Math.PI / 2).translate(0, 0, length / 2 - 0.08), material)
  const forged = (name: string, plain: () => THREE.Object3D) => (cased(name) ? new THREE.Group().add(cased(name)!) : plain())
  return {
    knife: forged('knife', modelKnife),
    bat: forged('bat', () => new THREE.Group().add(long(0.033, 0.014, 0.84, wood))),
    crowbar: forged('crowbar', () => new THREE.Group().add(long(0.013, 0.013, 0.7, red), new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.025).translate(0, 0.035, 0.62), red))),
  }
}

function flare() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const pen = canvas.getContext('2d')!
  pen.globalCompositeOperation = 'lighter'
  const puff = (x: number, y: number, size: number, color: string, strength: number) => {
    const soft = pen.createRadialGradient(x, y, 0, x, y, size)
    soft.addColorStop(0, `rgba(${color}, ${strength})`)
    soft.addColorStop(0.45, `rgba(${color}, ${strength * 0.35})`)
    soft.addColorStop(1, `rgba(${color}, 0)`)
    pen.fillStyle = soft
    pen.fillRect(x - size, y - size, size * 2, size * 2)
  }
  puff(128, 128, 126, '255, 120, 40', 0.32)
  for (let i = 0; i < 70; i++) {
    const angle = Math.random() * Math.PI * 2
    const tongue = 0.55 + 0.45 * Math.cos(angle * 3 + 0.7) * Math.cos(angle * 2)
    const far = Math.random() * 78 * tongue
    puff(128 + Math.cos(angle) * far, 128 + Math.sin(angle) * far, 30 - far * 0.2, '255, 158, 70', 0.13)
  }
  puff(128, 128, 48, '255, 240, 205', 1)
  return new THREE.CanvasTexture(canvas)
}

const CUT = [
  { at: 0, out: 0, across: 0, high: 0, lean: 0, elbow: 0 },
  { at: 0.2, out: -0.25, across: -0.55, high: 0.75, lean: -1.8, elbow: 0.8 },
  { at: 0.42, out: 1, across: 0.3, high: 0.1, lean: 0.9, elbow: 1.3 },
  { at: 0.6, out: 0.65, across: 1, high: -0.45, lean: 3.2, elbow: 1.1 },
  { at: 1, out: 0, across: 0, high: 0, lean: 0, elbow: 0 },
]
const [STRIKE, FOLLOW] = [2, 3]

export function path(share: number) {
  const next = Math.max(1, CUT.findIndex(({ at }) => at >= share))
  const [from, to] = [CUT[next - 1], CUT[next]]
  const part = (share - from.at) / (to.at - from.at)
  const ease = next === STRIKE ? part * part : next === FOLLOW ? part * (2 - part) : part * part * (3 - 2 * part)
  const mix = (key: 'out' | 'across' | 'high' | 'lean' | 'elbow') => from[key] + (to[key] - from[key]) * ease
  return { out: mix('out'), across: mix('across'), high: mix('high'), lean: mix('lean'), elbow: mix('elbow') }
}

const BOLTED = {
  right: [[0, 'home'], [0.18, 'home'], [0.33, 'pull'], [0.37, 'pull'], [0.52, 'back'], [0.57, 'back'], [0.73, 'pull'], [0.77, 'pull'], [0.98, 'home']] as [number, Spot][],
  travel: [[0, 0], [0.37, 0], [0.52, 1], [0.57, 1], [0.73, 0]] as [number, number][],
}

const LEVERED = {
  right: [[0, 'home'], [0.05, 'home'], [0.2, 'pull'], [0.76, 'pull'], [0.9, 'home']] as [number, Spot][],
  travel: [[0, 0], [0.2, 0], [0.44, 1], [0.52, 1], [0.76, 0]] as [number, number][],
}
const LEVER = 1.02
const SPIN = Math.PI / 3
const SWUNG = 1.5
const GATED = -1.05

const casing = (gun: Gun): Brass => {
  const { voice, pellets } = SHOTS[gun]
  return pellets > 1 ? 'shell' : voice === 'cannon' ? 'big' : voice === 'thump' ? 'grenade' : voice === 'rifle' || voice === 'sharp' ? 'rifle' : 'pistol'
}

const BLAST = 7
const FLOW = 8
const TIPPED = 0.07
const LURE = 3
const PRY = 2.5
const [CALLED, FINE, EARSHOT, STEAL] = [8, 200, 45, 1.3]
const [WALKED, ROLLED, HOSE] = [2.7, 5.5, 7]
const PAID = 10
const NAIL = 0.8
const WALKS = 3
const [TRAILING, GLANCE] = [95, 2]
const FROM_STATION = 0.4
const BESIDE = 3
const THROW = 0.95
const PIN = 0.2
const HOOKED = 0.07
const TWIST = 0.55
const RELEASE = 0.58
const LETTING = 0.05
const LOB: [number, [ahead: number, left: number, up: number], [ahead: number, left: number, up: number]][] = [
  [0, [0.34, -0.14, -0.2], [0.36, 0.09, -0.15]],
  [0.27, [0.34, -0.14, -0.16], [0.36, 0.08, -0.12]],
  [0.46, [-0.06, 0.16, 0.24], [0.2, 0.27, 0.02]],
  [0.6, [0.5, -0.02, 0.22], [0.58, 0.1, 0.08]],
  [0.74, [0.42, -0.12, -0.2], [0.46, 0, -0.3]],
  [THROW, [0.34, -0.12, -0.24], [0.36, 0.04, -0.4]],
]
const DAZZLE = 13

const TIPPING = 0.06
const SLIPS = 0.09
const TOPPED = { low: 0.1, roll: -0.3 }
const LIDDED = new Set<Spot>(['lid'])
const COCKS = new Set<Spot>(['pull', 'back'])
const COCKED = { up: -0.075, ahead: 0.05, level: 0.6 }
const GRABS = new Set<Spot>(['mag', 'pressed', 'breech', 'pushed'])
const X = new THREE.Vector3(1, 0, 0)
const CHAMBER: { [gun in Gun]?: THREE.Vector3 } = { coach: new THREE.Vector3(0, -0.003, 0.044), m79: new THREE.Vector3(0, -0.002, 0.0405) }
const NEAR = 0.97
const HIP = { right: -0.01, up: -0.03, ahead: -0.015, dips: -0.09, turns: 0.07 }
const RUN = { ahead: 0.03, right: 0.085, up: -0.06, across: 0.5, inside: 0.12, lift: 0.2, roll: 0.1 }
const SETTLE = 15
const READY = 0.8
const BARE = 'bare'
const LEAD = 0.07
const SHORT = new Set(['pullback', 'backpull', 'underpushed', 'portpressed', 'breechpressed'])

const smooth = (share: number) => share * share * (3 - 2 * share)

function facing({ along, across }: { along: THREE.Vector3; across: THREE.Vector3 }) {
  const third = along.clone().cross(across).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along.clone().normalize(), third.clone().cross(along).normalize(), third))
}

export interface Mate {
  seat: number
  x: number
  y: number
  z: number
  facing: number
  speed: number
  self: Self
}

export interface Link {
  hosting: boolean
  seat: number
  mates: () => Mate[]
  tell: (deed: Deed, seat?: number) => void
}

interface News {
  rounds: Pick<Rounds, 'phase' | 'round' | 'left' | 'waiting' | 'stage' | 'arrived' | 'eased' | 'players'>
  cops: [number, Seen][]
  loot: Told[]
  street: StreetNews
  cars: CarSight[]
  fences: Fence[]
  box: BoxSight
}

const three = ({ x, y, z }: THREE.Vector3): Spot3 => [x, y, z]
const [BESIDES, REVIVES, UP] = [2, 3.5, 0.5]

const [LINGER, LEANING] = [1.6, 0.22]

export class Game {
  readonly rounds = new Rounds()
  readonly pockets = new Pockets()
  readonly cops: Cop[]
  readonly sentries: Sentries
  readonly loot: LootPile
  readonly barriers: Barriers
  readonly claymores: Claymores
  readonly powers = { instant: 0, double: 0 }
  downed = 0
  towns = 0
  border = false
  sales: Sales = {}
  seed = fresh()
  filling: { car: Car | null } | null = null
  forcing: { car: Car; left: number } | null = null
  wheel: [number, number] | null = null
  primed: Thrown | null = null
  private rebuilt = 0
  private nailing = 0
  private poured = 0
  private lured = 0
  near: Shop | null = null
  pick = 0
  browsing = false
  notice: { icons: Icon[]; label: string; left: number } = { icons: [], label: '', left: 0 }
  gains: number[] = []
  link: Link | null = null
  down = false
  private prowl = 0
  reviving = 0
  private hunts: Hunt[]
  private mine: Hunt
  hurt = 0
  wounds: { from: THREE.Vector3 | null; lost: number; left: number }[] = []
  change: { icon: Icon; amount: number; left: number } = { icon: 'food', amount: 0, left: 0 }
  meal: { good: Good; left: number } | null = null
  private grace = 0
  private dented = 0
  struck: { kind: 'hit' | 'head' | 'down'; left: number } = { kind: 'hit', left: 0 }
  loading: Reload | null = null
  locked = false
  private cleared = 0
  private calm = 0
  private safe = 0
  private swing = 0
  private powered = 0
  private wait = 0
  private think = 0
  private drift: Point = [0, 0]
  private passed: Point = [0, 0]
  private turned = 0
  private firing = false
  private blades = blades()
  private holders = holders()
  private brought = new THREE.Matrix4()
  private carried: { gun: Gun; frame: THREE.Matrix4 } | null = null
  private hafts = new Map<THREE.Object3D, { at: THREE.Vector3; turn: THREE.Quaternion; size: THREE.Vector3 }>()
  readonly arms = new Reach()
  readonly armory = new Armory({ has: shaped, bring: async (arm) => { const here = await bring(arm); if (!isHeavy(arm)) await Promise.all([here ? prepare(arm) : firm(arm), this.arms.prepare(arm)]); return here }, fit: (arm) => this.refit(arm), shed: (arm) => { shed(arm); this.refit(arm) } })
  private readonly rack = lazily(GUNS, (gun) => {
    const model = modelGun(gun)
    model.body.visible = false
    this.world.scene.add(model.body)
    this.racked(model.body)
    return model
  })
  readonly guns: Record<Gun, Model> = this.rack.made
  racked: (body: THREE.Object3D) => void = () => undefined
  unracked: (body: THREE.Object3D) => void = () => undefined
  readonly smith = new Gunsmith(this.guns)
  private readonly heavies = Object.fromEntries(HEAVY.map((melee) => [melee, prop(melee)])) as Record<Heavy, ReturnType<typeof prop>>
  private readonly darts: Darts<Cop | Local>
  readonly saw = new Saw()
  taut = 0
  private poise = 0
  private loosed = false
  private long = SWING
  private landing = 0
  private halted = 0
  private strokes = 0
  private readonly glide = new Glide(0.13)
  private readonly stringing = new Glide(0.2)
  private viewed = false
  private wielded: Heavy | Odd | null = null
  private thrust = 0
  private turn = 0
  private growl = 0
  private ready = 0
  private eager = 0
  private jolt = 0
  private lapse = 0
  private since = 9
  private queue = 0
  private spent = true
  private rush = 0
  private running = new Spring(15, 1)
  private sights = new Spring(24, 1)
  private hurry = 0
  private dash = 0
  private weight = new Weight()
  private handling = new Handling()
  private risen = 0
  private lowered = 1
  private get outside() {
    return this.world.player.eyes < 0.5
  }

  private get stowed() {
    return this.swing > 0 && this.long - this.swing < STOWED && this.pockets.held !== null
  }

  private get bared() {
    return this.outside ? this.swing > 0 : !this.stowed && this.swing > (this.pockets.held === null ? 0 : BACK)
  }

  private get shown() {
    if (this.stowed) return stowing(this.long - this.swing) * this.lowered
    if (this.risen === DRAWN) return this.outside ? 1 : returned(this.swing, this.raise)
    return Math.max(0, (this.raise - this.risen) / (1 - this.risen))
  }
  private raise = 1
  private drawn: Gun | null = null
  private throwing = 0
  private readonly mouths = new Mouths()
  private wail = 0
  private rolled = false
  private clock = 0
  private climbing: { car: Car; seat: number; left: number }[] = []
  private rammed = 0
  private fumes = 0
  private hurtCars = new Set<Car>()
  private readonly passing = { L: new Passing(), R: new Passing() }
  private gripped: Thrown | null = null
  private hand = { frag: modelThrown('frag'), flash: modelThrown('flash'), strike: modelThrown('strike') }
  private raids: Raids
  private gilt = new Set<Gun>()
  private fuse = 0
  white = 0
  readonly box: MysteryBox
  readonly fleet: Fleet
  onAway: (pack: Pack) => void = () => undefined
  readonly effects: Effects
  private throws: Throws
  onOutfit: () => void = () => undefined
  onUniform: (on: boolean) => void = () => undefined
  private burst = new THREE.Sprite(new THREE.SpriteMaterial({ map: flare(), blending: THREE.AdditiveBlending, depthWrite: false, color: '#ffd9a0' }))
  private street: Point[]
  private tracers: { line: THREE.Line; left: number }[] = []
  private flash = new THREE.PointLight('#ffd08a', 0, 14)
  private ray = new THREE.Vector3()
  private side = new THREE.Vector3()
  private rim = new THREE.Vector3()

  pedal: [throttle: number, steer: number] = [0, 0]
  readonly pedals = new Pedals()
  private leaving = false
  private stranded = 0
  private hunter: { mind: Hunter; mover: Mover } | null = null
  private outrun = false
  private places: Map<Shop, string>

  constructor(private world: World) {
    this.places = places(world.shops)
    const { person, scene, player, roads } = world
    const gates = world.shops.filter(({ trade }) => trade === 'army')
    const squad = gates.length ? person.soldiers(SQUAD).map((officer) => new Cop(officer)) : []
    this.sentries = new Sentries(squad, gates, world.ground, world.walls, world.field)
    this.cops = [...[world.police.patrol, world.police.riot, world.police.swat].flat().map((officer) => new Cop(officer)), ...squad]
    for (const { person: officer, shield, sign } of this.cops) scene.add(officer.body, shield, sign)
    for (const item of Object.values(this.blades)) {
      person.wield(item)
      item.visible = false
    }
    this.claymores = new Claymores(scene, world.field, world.walls, world.ground, world.top, roads)
    for (const item of Object.values(this.hand)) scene.add(Object.assign(item, { visible: false }))
    for (const { body } of Object.values(this.heavies)) scene.add(Object.assign(body, { visible: false }))
    for (const holder of Object.values(this.holders)) scene.add(Object.assign(holder, { visible: false }))
    this.darts = new Darts<Cop | Local>(scene, { solid: (x, z) => world.field.solid(x, z, WALL), beside: (x, z) => !world.walls.clear(x, z, 0.05), floor: (x, z) => world.ground.at(x, z), car: (from, way, reach) => {
      const { away, local } = world.bustle.along(from, way, 0, reach)
      return local ? Infinity : away
    } }, shotOf)
    this.burst.visible = false
    scene.add(this.flash, this.burst, this.arms.group)
    this.effects = new Effects(scene, world.ground)
    this.throws = new Throws(scene, world.ground, world.field)
    this.raids = new Raids(world.scene, (x, z) => world.ground.floor(x, z))
    this.box = new MysteryBox(scene, world.ground, world.walls, world.field, roads, world.trees, [player.position.x, player.position.z], (gun) => made().includes(gun))
    this.loot = new LootPile(scene, world.ground)
    this.fleet = new Fleet(scene, world.ground, world.walls, world.field, roads, world.size, world.cars, world.tour)
    this.mine = new Hunt(0, world.field, player.position, FORGET)
    this.hunts = [this.mine]
    world.bustle.traffic.heel = () => (this.train.size >= FORMED ? this.train.behind(HEEL) : null)
    this.barriers = new Barriers(scene, world.field, world.walls, world.ground)
    world.bustle.onButt = (mover) => ++mover.chase!.hits >= BATTERED && this.unload(mover)
    world.bustle.onBail = (mover) => this.fleet.adopt(mover)
    world.bustle.onTow = (car) => {
      if (car === this.fleet.mine) return
      this.hurtCars.delete(car)
      this.fleet.tow(car)
    }
    world.bustle.traffic.onStop = ({ x, z }) => sounds.screech({ x, y: world.ground.at(x, z), z })
    world.bustle.traffic.onArrive = (mover) => this.unload(mover)
    world.bustle.traffic.onLost = (crew) => (this.rounds.waiting += this.rounds.phase === 'round' ? crew : 0)
    this.street = roads.flatMap(({ points }) =>
      points.slice(1).flatMap((b, i) => {
        const a = points[i]
        const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12))
        return Array.from({ length: count }, (_, k): Point => [a[0] + ((b[0] - a[0]) * k) / count, a[1] + ((b[1] - a[1]) * k) / count])
      }),
    )
    if (world.tour) {
      this.box.body.visible = false
      this.fleet.met = (x, z) => {
        const mover = world.bustle.traffic.nearest(x, z, 0.8)
        return mover ? mover.speed * Math.cos(mover.angle - this.fleet.turn) : 0
      }
    } else this.supply()
  }

  get touring() {
    return Boolean(this.world.tour)
  }

  depart(at: Point, angle: number, speed: number) {
    const car = this.fleet.mine ?? this.fleet.adopt({ design: 0, color: '#8d1f1c', x: at[0], z: at[1], angle, ...DESIGNED[0] })
    car.gas = Math.max(1, car.gas)
    this.board(car)
    this.fleet.place(at, angle, speed)
    this.world.player.yaw = angle + Math.PI
  }

  get runner() {
    return this.world.player
  }

  get standing() {
    return this.cops.filter((cop) => cop.standing && !cop.post).length
  }

  private get aboard() {
    return this.climbing.length + this.world.bustle.traffic.chasing.reduce((sum, { chase }) => sum + chase!.crew, 0)
  }

  get watched() {
    return this.cops.some((cop) => cop.standing && cop.post && cop.position.distanceTo(this.world.player.position) < HEARD)
  }

  get driving() {
    return this.fleet.driving !== null
  }

  get seated() {
    return this.driving && !this.hang
  }

  hang = 0
  private poised = 0
  private bearing = 0

  private get mark() {
    const { x, z } = this.world.player.position
    const [dx, dz] = [-Math.sin(this.world.player.yaw), -Math.cos(this.world.player.yaw)]
    const { reach } = BLOWS[this.pockets.melee]
    return this.cops.find((cop) => {
      const [ox, oz] = [cop.position.x - x, cop.position.z - z]
      const away = Math.hypot(ox, oz)
      return cop.unaware && away < reach && ox * dx + oz * dz > away * 0.4 && cop.behind(this.world.player.position)
    })
  }

  pack(night: boolean): Pack {
    const { money, melee, guns, held, loaded, spare, tuned, parts, perks, thrown, boards, bag, revive, can, room } = this.pockets
    const { driving } = this.fleet
    return { round: this.rounds.round, downed: this.downed, money, melee, guns: guns.map((gun) => ({ gun, loaded: loaded[gun], spare: spare[gun], tuned: tuned.has(gun), parts: parts[gun] })), held, thrown: { ...thrown }, boards, bag: bag.map(({ label }) => label), sales: this.sales, revive, perks: [...perks], can, room, gas: Math.floor(driving?.gas ?? 0), car: driving && { design: driving.design, color: driving.color, health: driving.health }, stayed: this.stayed, stage: this.rounds.stage, eased: this.rounds.eased, towns: this.towns, first: this.world.player.first, night, seed: this.seed }
  }

  unpack({ round, downed, money, melee, guns, held, thrown, boards, bag, sales, revive, perks, gas, car, can, room, stayed, eased, towns, first, seed }: Pack) {
    const { pockets } = this
    this.rounds.arrive(round, stayed, eased)
    this.downed = downed
    this.towns = towns
    this.seed = seed ?? this.seed
    this.sales = sales ?? {}
    Object.assign(pockets, { money, melee, perks: new Set(perks), thrown: { ...pockets.thrown, ...thrown }, boards, bag: (bag ?? []).flatMap((label) => foodNamed(label) ?? []), revive, can, room })
    if (car) this.fleet.arrive({ ...car, gas }, [this.world.player.position.x, this.world.player.position.z])
    pockets.health = pockets.most
    this.world.player.first = first
    for (const { gun, loaded, spare, tuned, parts } of guns) {
      pockets.take(gun)
      if (tuned) pockets.tuned.add(gun)
      if (parts?.length) pockets.parts[gun] = sane(gun, parts)
      pockets.loaded[gun] = loaded
      pockets.spare[gun] = spare
    }
    pockets.held = held
  }

  private get tactics() {
    return this.mine.tactics
  }

  private get train() {
    return this.mine.train
  }

  get unseen() {
    return this.mine.unseen
  }

  set unseen(time: number) {
    this.mine.unseen = time
  }

  private get known() {
    return this.mine.known
  }

  private set known(spot: Point) {
    this.mine.known = spot
  }

  private get guest() {
    return this.link !== null && !this.link.hosting
  }

  partner(link: Link) {
    this.link = link
    this.box.guest = !link.hosting
    this.claymores.onLaid = (id, at, turn) => link.tell({ do: 'laid', id, at: three(at), turn: [turn.x, turn.y, turn.z, turn.w] }, EVERYONE)
    this.fleet.seat = link.seat
    this.fleet.guest = !link.hosting
    this.fleet.onBoard = (car) => this.aboardCar(car)
    this.fleet.full = () => link.mates().every(({ seat, self }) => !self.alive || this.fleet.driving?.riders.includes(seat))
    if (link.hosting) return
    this.fleet.onHarm = (car, much) => link.tell({ do: 'dent', car: car.id, much })
    this.world.bustle.follow((act) => link.tell({ do: 'street', act }))
    for (const [cop, one] of this.cops.entries()) {
      one.leave()
      one.far = (act) => link.tell({ do: 'cop', cop, life: one.life, act })
    }
  }

  get self(): Self {
    const { player } = this.world
    const unknown = this.pockets.disguise > 0 || this.pockets.uniform
    const plain = this.pockets.perks.has('plain')
    return {
      yaw: player.yaw,
      pitch: player.pitch,
      sight: unknown ? 0 : sight(player.low, plain),
      cover: cover(plain),
      noise: unknown ? 0 : this.driving ? 30 : player.feel.pace < 0.5 ? 0 : player.low ? 0 : player.moving ? 15 : 5,
      low: player.low,
      driving: this.driving,
      riding: this.fleet.passenger,
      out: this.hang > 0,
      guise: this.world.person.guise,
      car: this.fleet.driving && !this.fleet.passenger ? { gas: this.fleet.driving.gas, health: this.fleet.driving.health, aimed: this.fleet.steering } : null,
      unknown,
      alive: !this.down,
      gun: this.pockets.held,
      melee: this.pockets.melee,
      armed: player.armed,
      sighted: player.sighting || player.aiming > 0,
      swing: this.swing > 0 ? 1 - this.swing / this.long : 0,
      vx: Math.round(player.drift[0] * 100) / 100,
      vz: Math.round(player.drift[1] * 100) / 100,
    }
  }

  news(): News {
    const { phase, round, left, waiting, stage, arrived, eased, players } = this.rounds
    return {
      rounds: { phase, round, left, waiting, stage, arrived, eased, players },
      cops: this.cops.flatMap((cop, i): [number, Seen][] => (cop.active ? [[i, cop.told()]] : [])),
      loot: this.loot.told(),
      street: this.world.bustle.told(),
      cars: this.fleet.told(),
      fences: this.barriers.told(),
      box: this.box.told(),
    }
  }

  hear(news: News, sent: number, now: number) {
    const { phase } = this.rounds
    Object.assign(this.rounds, news.rounds)
    const seen = new Map(news.cops)
    for (const [i, cop] of this.cops.entries()) {
      const one = seen.get(i)
      if (one) cop.mirror(one, sent, now)
      else if (cop.standing) cop.leave()
    }
    this.loot.mirror(news.loot)
    this.world.bustle.mirror(news.street, sent, now)
    this.fleet.mirror(news.cars)
    this.world.bustle.beacons = this.fleet.patrols
    this.box.mirror(news.box)
    this.barriers.mirror(news.fences, ([x, z]) => sounds.flop(new THREE.Vector3(x, this.world.ground.at(x, z) + 1, z), 0.6))
    if (phase === this.rounds.phase) return
    if (this.rounds.phase === 'round') this.start()
    if (this.rounds.phase === 'prep') this.rest()
    if (this.rounds.phase === 'over') this.lose()
  }

  private copOf(cop: number, life: number) {
    const one = this.cops[cop]
    return one?.active && one.life === life ? one : null
  }

  asked(deed: Deed, seat: number) {
    const { link } = this
    if (!link || this.rounds.phase === 'over') return
    if (deed.do === 'up') return this.getUp(UP)
    if (deed.do === 'bang') return this.bang(deed)
    if (deed.do === 'away') return this.skipTown()
    if (this.friendly(deed, seat) || !link.hosting) return
    if (deed.do === 'begin') this.begin()
    if (deed.do === 'call') this.rounds.call()
    if (deed.do === 'build') this.barriers.place(deed.x, deed.z, deed.yaw)
    if (deed.do === 'mend') {
      const fence = this.barriers.all.find(({ id }) => id === deed.fence)
      if (fence) this.barriers.mend(fence)
    }
    if (deed.do === 'spin' && (deed.prize === 'uniform' || Object.hasOwn(SHOTS, deed.prize))) {
      if (this.box.state === 'shut') this.box.spin(deed.prize, seat)
      else link.tell({ do: 'earn', much: BOX }, seat)
    }
    if (deed.do === 'claimed' && this.box.user === seat && this.box.state === 'offer') this.box.take()
    if (deed.do === 'board') this.fleet.claim(deed.car, seat)
    if (deed.do === 'alight') this.fleet.release(deed.car, seat, deed.at)
    if (deed.do === 'dent') this.fleet.bruise(deed.car, deed.much)
    if (deed.do === 'jack') {
      const mover = this.world.bustle.traffic.movers.find(({ id, chase }) => id === deed.mover && !chase)
      if (mover) {
        this.world.bustle.pull(mover)
        this.fleet.claim(this.fleet.adopt(mover).id, seat)
      }
    }
    if (deed.do === 'street') this.world.bustle.asked(deed.act)
    if (deed.do === 'nuke') link.tell({ do: 'earn', much: this.flatten(new THREE.Vector3(...deed.from)) }, seat)
    if (deed.do === 'grab') {
      const loot = this.loot.take(deed.piece)
      if (loot) this.deal(loot, seat)
    }
    if (deed.do === 'cop') this.copOf(deed.cop, deed.life)?.act(deed.act)
    if (deed.do !== 'hit') return
    const cop = this.copOf(deed.cop, deed.life)
    if (!cop?.standing) return
    const dead = this.land(cop, deed.damage >= MOST ? Infinity : deed.damage, deed.push && new THREE.Vector3(...deed.push), deed.spot && new THREE.Vector3(...deed.spot))
    link.tell({ do: 'paid', reward: deed.reward, dead }, seat)
    if (dead) this.spill(cop)
  }

  private bang({ gun, quiet, from, to }: Extract<Deed, { do: 'bang' }>) {
    if (!Object.hasOwn(SHOTS, gun)) return
    const [muzzle, end] = [new THREE.Vector3(...from), new THREE.Vector3(...to)]
    sounds.bang(gun as Gun, quiet, muzzle)
    this.effects.muzzle(muzzle, end.clone().sub(muzzle).normalize(), !quiet)
    if (!SHOTS[gun as Gun].launch) this.trace(muzzle, end)
  }

  private friendly(deed: Deed, seat: number) {
    if (deed.do === 'toss' && deed.kind in this.pockets.thrown) this.throws.toss(deed.kind, new THREE.Vector3(...deed.from), new THREE.Vector3(...deed.toward), false)
    else if (deed.do === 'launch' && Object.hasOwn(SHOTS, deed.gun) && SHOTS[deed.gun as Gun].launch) {
      const { speed, drop } = SHOTS[deed.gun as Gun].launch!
      this.throws.launch(deed.gun as Gun, new THREE.Vector3(...deed.from), new THREE.Vector3(...deed.toward), speed, drop, false)
    } else if (deed.do === 'raid') this.bomb(new THREE.Vector3(...deed.at), deed.from, false)
    else if (deed.do === 'boom') this.glow(new THREE.Vector3(...deed.from))
    else if (deed.do === 'laid') this.claymores.show(`${seat} ${deed.id}`, new THREE.Vector3(...deed.at), new THREE.Quaternion(...deed.turn))
    else if (deed.do === 'sprung') {
      this.claymores.clear(`${seat} ${deed.id}`)
      this.burstAt(new THREE.Vector3(...deed.at))
    } else return false
    return true
  }

  told(deed: Deed, by = 0) {
    if (this.friendly(deed, by)) return
    if (deed.do === 'bang') return this.bang(deed)
    if (deed.do === 'away') return this.skipTown()
    if (deed.do === 'up') return this.getUp(UP)
    if (deed.do === 'paid') this.credit(deed.reward, deed.dead)
    if (deed.do === 'struck' && !this.down) this.take(deed.harm, deed.share, new THREE.Vector3(...deed.from))
    if (deed.do === 'earn') this.earn(deed.much)
    if (deed.do === 'got') this.gather(deed.loot)
  }

  private deal(loot: Loot, seat: number) {
    const { link } = this
    if (link && LOOT[loot].power) link.tell({ do: 'got', loot })
    if (seat && !LOOT[loot].power) return link!.tell({ do: 'got', loot }, seat)
    this.gather(loot)
  }

  private muster() {
    const mates = this.link?.hosting ? this.link.mates() : []
    const { player } = this.world
    this.mine.heard(this.self)
    for (const { seat, x, y, z, self } of mates) {
      let hunt = this.hunts.find((one) => one.seat === seat)
      if (!hunt) this.hunts.push((hunt = new Hunt(seat, this.world.field.twin(), new THREE.Vector3(x, y, z), FORGET)))
      hunt.target.position.set(x, y, z)
      hunt.heard(self)
    }
    this.mine.target.position = player.position
    this.hunts = this.hunts.filter(({ seat }) => !seat || mates.some((mate) => mate.seat === seat))
    this.rounds.players = this.hunts.length
    this.fleet.keep([0, ...mates.map(({ seat }) => seat)])
    return this.hunts.filter(({ self }) => self.alive && !self.riding)
  }

  private assign(hunts: Hunt[]) {
    for (const cop of this.cops) {
      if (!cop.standing) continue
      const { seat } = quarry(hunts, cop.seat, cop.position.x, cop.position.z)
      if (seat === cop.seat) continue
      cop.seat = seat
      cop.order = cop.tail = null
      cop.sees = false
    }
  }

  private hurtMate(hunt: Hunt, blow: Blow) {
    const { strike } = this.rounds.wave
    hunt.grace = strike.grace
    this.link?.tell({ do: 'struck', harm: blow.harm, share: strike.share, from: three(blow.from) }, hunt.seat)
  }

  private fall() {
    const { player } = this.world
    this.down = true
    this.reviving = 0
    if (this.driving) this.fleet.speed = 0
    if (this.driving) this.alight()
    this.drop()
    this.stow()
    this.browse(false)
    player.keys.clear()
    player.sighting = false
    player.low = player.frozen = true
    this.say('Down', 'revive')
  }

  private getUp(share: number) {
    if (!this.down) return
    const { player } = this.world
    this.down = false
    this.pockets.health = Math.round(this.pockets.most * share)
    this.safe = 3
    player.low = player.frozen = false
    this.say('Revived', 'revive')
    sounds.rise()
  }

  private get fallen(): Mate | null {
    if (!this.link || this.down || this.driving) return null
    const { x, z } = this.world.player.position
    return this.link.mates().find((mate) => !mate.self.alive && Math.hypot(mate.x - x, mate.z - z) < BESIDES) ?? null
  }

  private raiseMate(delta: number) {
    const mate = this.world.player.keys.has('KeyE') ? this.fallen : null
    this.reviving = mate ? this.reviving + delta : 0
    if (!mate || this.reviving < REVIVES) return
    this.reviving = 0
    this.link!.tell({ do: 'up' }, mate.seat)
    this.say('Revived', 'revive')
  }

  get stopped() {
    return this.rounds.phase === 'over' || this.fleet.gone
  }

  get stayed() {
    return this.rounds.stayed
  }

  get hidden() {
    return this.unseen >= FORGET
  }

  private tapped = 0

  slide(event: WheelEvent) {
    return this.world.player.slide(event)
  }

  trigger(down: boolean) {
    if (down && this.primed && !this.wheel) return this.toss(this.primed)
    if (!down && this.taut > 0) this.loosed = true
    this.firing = down && !this.stopped && !this.browsing && !this.wheel
    if (!this.firing) return
    this.spit()
    this.tapped = TAP
  }

  get open() {
    const { player } = this.world
    const { held } = this.pockets
    if (!held) return 6
    const { spread } = SHOTS[held]
    return 4 + spread * 260 * this.steady + (player.moving ? 8 : 0) + this.jolt * 14
  }

  private get steady() {
    const { player } = this.world
    return (1 - player.zoom * 0.93) * (player.low ? 0.6 : 1)
  }

  get good(): Good | null {
    return this.shelf[this.pick] ?? null
  }

  get shelf() {
    if (!this.near) return []
    const { pockets, sales } = this
    const place = this.places.get(this.near)!
    const goods = this.near.goods.map((good) => {
      const ware = good.revive ? { ...good, price: lifePrice(this.rounds.stage) } : good
      return gone(sales, this.world.town, good.disguise ? WARDROBE : place, good.label, good.stock) ? { ...ware, gone: true } : ware
    })
    return [...counter(stock(goods, pockets.guns), pockets.guns, pockets.held), ...(this.near.trade === 'pawn' ? this.pockets.sales : [])]
  }

  browse(open: boolean) {
    const { player } = this.world
    if (this.browsing !== (open && this.near !== null)) sounds[this.browsing ? 'close' : 'open']()
    this.browsing = player.still = open && this.near !== null
    this.pick = 0
    if (!this.browsing) return
    this.firing = player.sighting = false
      this.tapped = 0
    this.queue = 0
  }

  get lead() {
    if (this.rounds.round || this.pockets.guns.length || this.driving) return null
    const { x, z } = this.world.player.position
    const { money } = this.pockets
    const near = this.world.shops
      .filter(({ goods, trade }) => trade !== 'surplus' && trade !== 'army' && goods.some(({ gun, price }) => gun && price <= money))
      .map(({ door }) => ({ x: door[0], z: door[1], away: Math.hypot(door[0] - x, door[1] - z) }))
      .sort((a, b) => a.away - b.away)[0]
    return near ?? null
  }

  get broken() {
    const { x, z } = this.world.player.position
    return this.barriers.near(x, z)
  }

  get scoped() {
    const { held } = this.pockets
    return Boolean(held && this.pockets.lens(held)) && this.world.player.zoom > 0.93 && !this.loading
  }

  private get shut() {
    return Boolean(this.near?.shut) || (this.near?.trade === 'army' && this.sentries.alerted > 0)
  }

  private get boxed() {
    const { x, z } = this.world.player.position
    return !this.near && this.box.near(x, z)
  }

  private get mile() {
    return gasFor(this.rounds.stage)
  }

  get prompt(): Prompt | null {
    if (this.stopped || this.browsing || this.wheel) return null
    const { x, z } = this.world.player.position
    const { driving } = this.fleet
    if (this.filling) {
      const { car } = this.filling
      return { key: driving ? 'R' : 'E', icons: [car ? 'gas' : 'can', 'close'], note: car ? `${Math.floor(car.gas)} / ${TANK} mi` : `${this.pockets.can} / ${CAN} mi`, label: 'Stop pumping' }
    }
    if (this.touring) return null
    if (this.fleet.passenger) return this.fleet.slow && !this.hang ? { key: 'E', icons: ['exit'], label: 'Get out' } : null
    if (driving) {
      if (this.fleet.waiting) return { icons: ['way', 'car'], label: 'Everyone has to be in the car', lacking: true }
      if (this.fleet.short) return { icons: ['way', 'gas'], note: `${LEAVE} mi`, label: 'Not enough gas to leave', lacking: true }
      const pump = this.fleet.slow && this.world.pumps.near(x, z, ROLLED)
      if (pump && driving.gas + 1 <= TANK) return { key: 'R', icons: ['gas'], note: `$${this.mile} / mi`, label: 'Pump gas', lacking: this.pockets.money < this.mile }
      if (driving.gas <= 0 && this.pockets.can) return { key: 'R', icons: ['can'], note: `+${this.pockets.can} mi`, label: 'Pour gas' }
      return this.fleet.slow ? { key: 'E', icons: ['exit'], label: 'Get out' } : null
    }
    if (this.fallen) return { key: 'E', icons: ['revive'], note: this.reviving > 0 ? (REVIVES - this.reviving).toFixed(1) : undefined, label: 'Revive, hold' }
    if (this.forcing) return { icons: ['lock'], note: this.forcing.left.toFixed(1), label: 'Breaking in' }
    if (this.world.pumps.near(x, z, WALKED)) {
      const target = this.thirsty
      if (target) return { key: 'E', icons: [target.car ? 'car' : 'can', 'gas'], note: `$${this.mile} / mi`, label: 'Pump gas', lacking: this.pockets.money < this.mile }
      if (!this.fleet.near(x, z)) return { icons: ['gas'], note: `$${this.mile} / mi`, label: 'Needs a car or gas can', lacking: true }
    }
    if (this.mark) return { key: 'V', icons: ['knife'], label: 'Takedown' }
    if (this.near?.shut) return { icons: [this.near.trade, 'lock'], label: `Closed, ${this.near.name}`, lacking: true }
    if (this.shut) return { icons: ['army', 'cops'], note: String(this.sentries.alerted), label: 'Guards alerted', lacking: true }
    if (this.near) return { key: 'E', icons: [this.near.trade], label: `Open shop, ${this.near.name}` }
    if (this.boxed && this.box.state === 'shut') return { key: 'E', icons: ['box'], note: `$${BOX}`, label: 'Mystery box' }
    if (this.boxed && this.box.state === 'offer' && this.box.user === (this.link?.seat ?? 0)) return this.box.prize === 'uniform' ? { key: 'E', icons: ['cops'], note: 'Police uniform', label: 'Take uniform' } : { key: 'E', icons: ['guns'], note: SHOTS[this.box.prize].label, label: 'Take gun' }
    if (this.broken) return { key: 'E', icons: ['mend'], note: this.rebuilt < PAID ? `+$${REWARD.hit}` : undefined, label: 'Rebuild barricade' }
    if (this.link && this.fleet.ridden(x, z)) return { key: 'E', icons: ['car'], label: 'Get in' }
    if (this.jackable) return { key: 'E', icons: ['car', 'cops'], label: 'Take car' }
    const car = this.fleet.near(x, z)
    if (car && car.health <= 0) return { icons: ['car', 'close'], label: 'Wrecked', lacking: true }
    if (car) return car.locked ? { key: 'E', icons: ['car', 'lock'], label: 'Break into car' } : { key: 'E', icons: ['car'], note: car.known ? `${Math.floor(car.gas)} mi` : undefined, label: 'Drive', lacking: car.known && car.gas < 1 }
    return Math.max(Math.abs(x), Math.abs(z)) > this.world.player.limit - BESIDE ? { icons: ['car', 'way'], label: 'Leave by car', lacking: true } : null
  }

  toss(kind: Thrown) {
    const { pockets } = this
    if (this.stopped || this.driving || this.throwing > 0 || this.meal || !pockets.thrown[kind]) return
    if (kind === 'claymore') return this.plant()
    pockets.thrown[kind]--
    this.unmask()
    this.primed = null
    this.throwing = THROW
    this.gripped = kind
    for (const item of Object.values(this.hand)) item.getObjectByName('ring')!.visible = true
    this.stow()
    this.world.player.face()
  }

  private plant() {
    if (this.browsing || this.forcing || this.filling || !this.claymores.start(this.world.player, this.flinger)) return sounds.empty()
    this.unmask()
    this.throwing = PLANT.long
    this.stow()
    this.world.player.face()
  }

  private planting(delta: number) {
    const { claymores, pockets } = this
    if (pockets.thrown.claymore) claymores.fetch()
    const beat = claymores.step(delta, this.world.player)
    if (beat === 'touch') sounds.thud()
    if (beat === 'set') {
      sounds.pin()
      pockets.thrown.claymore--
      this.primed = null
    }
    for (const mine of claymores.sprung(this.cops)) {
      this.link?.tell({ do: 'sprung', id: mine.id, at: [mine.x, mine.y, mine.z] }, EVERYONE)
      const caught = ({ x, z }: { x: number; z: number }) => faces(mine, x, z, BURST.far, BURST.half)
      const braced = this.cops.filter((cop) => caught(cop.position) && this.world.field.clear(mine.x, mine.z, cop.position.x, cop.position.z) && cop.braves(mine)).map(({ position }) => position)
      this.ruin(new THREE.Vector3(mine.x, mine.y, mine.z), BURST.far, BURST.most, false, (spot) => caught(spot) && !braced.includes(spot))
      this.tactics.heard([mine.x, mine.z], this.cops, this.rounds.level)
    }
  }

  private get flinger() {
    return this.pockets.held === 'bow' && this.swing <= 0 ? 'R' : 'L'
  }

  private unpin() {
    sounds.pin()
    const ring = this.gripped && this.gripped !== 'nuke' && this.gripped !== 'claymore' ? this.hand[this.gripped].getObjectByName('ring') : null
    if (!ring?.visible) return
    const { ahead, left } = this.world.person.chest()
    this.effects.discard(ring, left.multiplyScalar(this.flinger === 'L' ? 0.9 : -0.9).addScaledVector(ahead, 0.5).setY(1.7), 'pistol')
    ring.visible = false
  }

  private get plucked() {
    const now = THROW - this.throwing
    const ease = (part: number) => part * part * (3 - 2 * part)
    return this.throwing <= 0 ? 0 : now < PIN ? ease(Math.max(0, Math.min(1, (now - HOOKED) / (PIN - HOOKED)))) : 1 - ease(Math.min(1, (now - PIN) / 0.1))
  }

  private release(kind: Thrown) {
    const { camera, person } = this.world
    this.gripped = null
    camera.getWorldDirection(this.ray)
    const palm = person.palm(this.flinger)
    this.throws.toss(kind, palm, this.ray)
    this.link?.tell({ do: 'toss', kind, from: three(palm), toward: three(this.ray) }, EVERYONE)
    sounds.swing()
  }

  private burstAt(at: THREE.Vector3, big: boolean | 'heat' = false) {
    const { player } = this.world
    player.shake = Math.max(player.shake, 6 * Math.max(0, 1 - player.position.distanceTo(at) / 34))
    if (big === 'heat') scald(this.effects, at)
    else this.effects[big ? 'bomb' : 'blast'](at)
    this.effects.scorch(at)
    if (big === 'heat') sounds.scald()
    else sounds.blast()
    this.flash.position.copy(at).setY(at.y + 1)
    this.flash.intensity = 260
  }

  private bomb(at: THREE.Vector3, from: Point, mine = true) {
    const { turn, spots } = line([at.x, at.z], from, (x, z) => this.world.field.solid(x, z))
    this.raids.call(at, turn, spots, mine)
  }

  private ruin(at: THREE.Vector3, range: number, most: number, big: boolean | 'heat' = false, reaches: (spot: THREE.Vector3) => boolean = () => true) {
    const { player, field } = this.world
    const away = player.position.distanceTo(at)
    this.burstAt(at, big)
    if (this.world.bustle.scare(at.x, at.z, EARSHOT * 1.5)) this.call()
    for (const local of this.world.bustle.locals.people) if (local.standing && local.position.distanceTo(at) < range && reaches(local.position)) this.strike(local, local.position.clone().sub(at).setY(0).normalize())
    this.rouse(at, HEARD * 1.5)
    for (const cop of this.cops) {
      const gap = cop.position.distanceTo(at)
      if (!cop.standing || gap > range || !reaches(cop.position) || !field.clear(at.x, at.z, cop.position.x, cop.position.z)) continue
      const near = 1 - gap / range
      const push = cop.position.clone().sub(at).setY(0).normalize().multiplyScalar(2 + near * 6).setY(2.5 + near * 4)
      this.wound(cop, most * (0.25 + 0.75 * near), REWARD.kill, push)
    }
    if (away < range * 0.7 && reaches(player.position) && field.clear(at.x, at.z, player.position.x, player.position.z)) this.take('blast', 1 - away / (range * 0.7), at)
  }

  private explode(kind: Thrown, at: THREE.Vector3, mine = true) {
    const { player, field } = this.world
    if (!mine && kind === 'strike') return
    if (kind === 'frag') return mine ? this.ruin(at, BLAST, 1150) : this.burstAt(at)
    if (kind === 'strike') {
      const from: Point = [player.position.x, player.position.z]
      this.link?.tell({ do: 'raid', at: three(at), from }, EVERYONE)
      return this.bomb(at, from)
    }
    const reached = (spot: THREE.Vector3, range: number) => spot.distanceTo(at) < range && field.clear(at.x, at.z, spot.x, spot.z)
    player.shake = Math.max(player.shake, 5 * Math.max(0, 1 - player.position.distanceTo(at) / 30))
    this.effects.dazzle(at)
    sounds.flash()
    if (mine) for (const cop of this.cops) if (cop.standing && reached(cop.position, DAZZLE)) cop.stagger(6)
  }

  private siren(loud: number) {
    const { x, y, z } = this.world.player.position
    const turn = Math.random() * Math.PI * 2
    const [far, near] = loud > 2 ? [150, 40] : [220, 90]
    const [sx, sz] = [Math.sin(turn), Math.cos(turn)]
    this.wail = 22 + Math.random() * 25
    return sounds.approach({ x: x + sx * far, y, z: z + sz * far }, { x: x + sx * near + sz * 30, y, z: z + sz * near - sx * 30 }, loud)
  }

  private panic() {
    const { position } = this.world.player
    const [near] = this.world.bustle.locals.people.filter((local) => local.standing && local.scared > 0 && local.position.distanceTo(position) < SCREAMS).sort((a, b) => a.position.distanceTo(position) - b.position.distanceTo(position))
    if (near && this.mouths.speak('scream')) sounds.shout('scream', near.position, 1.05)
  }

  private nuke() {
    const { pockets } = this
    if (!pockets.thrown.nuke || this.fuse > 0) return sounds.empty()
    pockets.thrown.nuke--
    this.fuse = FUSE
    sounds.siren()
    this.say('Nuke', 'nuke')
  }

  private glow(far: THREE.Vector3) {
    this.effects.mushroom(far)
    this.white = 1
    this.world.player.shake = 9
    sounds.nuke()
  }

  private melt() {
    const { player, camera, bustle, ground } = this.world
    camera.getWorldDirection(this.ray).setY(0).normalize()
    const far = player.position.clone().addScaledVector(this.ray, 420).setY(ground.at(player.position.x, player.position.z))
    this.glow(far)
    this.link?.tell({ do: 'boom', from: three(far) }, EVERYONE)
    const push = (at: THREE.Vector3) => at.clone().sub(far).setY(0).normalize().multiplyScalar(6).setY(3)
    for (const local of bustle.locals.people) if (local.standing) this.strike(local, push(local.position).normalize())
    if (this.guest) return this.link!.tell({ do: 'nuke', from: three(far) })
    this.earn(this.flatten(far))
  }

  private flatten(far: THREE.Vector3) {
    let paid = this.rounds.phase === 'round' ? this.rounds.waiting : 0
    if (this.rounds.phase === 'round') this.rounds.waiting = 0
    for (const cop of this.cops) {
      if (!cop.standing) continue
      cop.hurt(Infinity, cop.position.clone().sub(far).setY(0).normalize().multiplyScalar(6).setY(3))
      paid++
    }
    this.downed += paid
    return paid * REWARD.kill
  }

  private rouse(at: THREE.Vector3, range: number) {
    for (const cop of this.cops) if (cop.standing && cop.post && cop.position.distanceTo(at) < range) cop.alert()
  }

  private board(car: Car) {
    if (car.health <= 0) return sounds.empty()
    if (car.locked) {
      this.forcing = { car, left: PRY }
      return sounds.crank()
    }
    if (this.link && !this.link.hosting) return this.link.tell({ do: 'board', car: car.id })
    if (this.link) return this.fleet.claim(car.id, this.link.seat)
    this.fleet.enter(car)
    this.aboardCar(car)
  }

  private aboardCar(car: Car) {
    this.drop()
    this.leaving = false
    this.world.player.yaw = this.fleet.turn + Math.PI
    this.world.player.pitch = LEVEL
    this.world.player.low = this.world.player.sighting = false
    this.world.player.seated = true
    this.primed = null
    this.stow()
    for (const { body } of Object.values(this.guns)) body.visible = false
    this.firing = false
    this.queue = 0
    if (car.gas > 0) sounds.engine(0)
    else sounds.crank()
  }

  private call() {
    const { rounds } = this
    if (this.guest) this.link!.tell({ do: 'call' })
    else if (rounds.phase === 'prep' && rounds.left > CALLED) rounds.left = CALLED
    else if (!rounds.call()) return
    this.say('Cops called', 'cops')
  }

  private get jackable() {
    const { x, z } = this.world.player.position
    const mover = this.world.bustle.stopped(x, z, STEAL)
    const parked = mover && this.fleet.near(x, z)
    return parked && this.fleet.away(parked, x, z) <= apart(mover, x, z) ? null : mover
  }

  private jack(mover: Mover) {
    sounds.thud()
    if (this.guest) this.link!.tell({ do: 'jack', mover: mover.id })
    else {
      this.world.bustle.pull(mover)
      this.board(this.fleet.adopt(mover))
    }
    this.call()
  }

  private strike(local: Local, push: THREE.Vector3) {
    local.drop(push)
    const { x, z } = local.position
    this.world.bustle.scare(x, z, EARSHOT)
    const lost = Math.min(FINE, this.pockets.money)
    this.pockets.money -= lost
    if (lost) this.gains.push(-lost)
    sounds.hit()
    this.call()
  }

  private mingle(delta: number) {
    const { player, camera, bustle } = this.world
    const { fleet } = this
    const { x, z } = player.position
    const cops = this.cops.filter(({ standing }) => standing).map(({ position }): Point => [position.x, position.z])
    bustle.update(delta, { x, z, calm: this.rounds.phase === 'prep' && !this.standing && !this.aboard, driven: fleet.driving && { car: fleet.driving, x: fleet.at.x, z: fleet.at.z, angle: fleet.turn, speed: fleet.speed }, cops, camera, mates: this.link?.mates().filter(({ self }) => !self.driving).map((mate): Point => [mate.x, mate.z]), rivals: this.link ? fleet.others : undefined, prey: this.link?.hosting ? (this.quarried() ?? undefined) : undefined })
    if (this.driving || !delta) return
    const struck = bustle.shove(player.position)
    if (!struck || this.dented > 0) return
    this.dented = 1
    sounds.thud()
    this.take('crash', dent(struck.speed + 5), struck.from)
  }

  private pry(delta: number) {
    if (!this.forcing) return
    const { car } = this.forcing
    const { position } = this.world.player
    if (this.fleet.near(position.x, position.z) !== car) {
      this.forcing = null
      return
    }
    if ((this.forcing.left -= delta) > 0) return
    this.forcing = null
    car.locked = false
    sounds.alarm()
    this.known = [position.x, position.z]
    this.unseen = 0
    this.rouse(position, HEARD)
    this.guest ? this.link!.tell({ do: 'call' }) : this.rounds.call()
    this.board(car)
  }

  private alight() {
    this.leaving = !this.fleet.slow
    if (this.leaving) return
    const { driving: car } = this.fleet
    const spot = this.fleet.leave()
    if (!spot) return sounds.empty()
    if (this.link && car) this.quit(car)
    const { player, ground } = this.world
    this.filling = null
    player.seated = false
    sounds.engine(null)
    sounds.thud()
    player.position.set(spot[0], ground.floor(...spot), spot[1])
    player.keys.clear()
    player.body.rotation.y = player.yaw + Math.PI
    this.think = 0
  }

  private quit(car: Car) {
    const { x, z, angle, gas, health, id } = car
    if (this.guest) return this.link!.tell({ do: 'alight', car: id, at: { x, z, angle, gas, health } })
    if (car.driver === null) car.driver = this.fleet.seat
    this.fleet.release(id, this.fleet.seat)
  }

  private skipTown() {
    if (this.fleet.gone) return
    const { player } = this.world
    this.fleet.gone = true
    sounds.engine(null)
    player.keys.clear()
    player.frozen = true
    this.towns++
    this.onAway(this.pack(false))
  }

  private wheelOf(seat: number) {
    const mate = this.link?.mates().find((one) => one.seat === seat)
    return mate?.self.car ? { ...mate.self.car, x: mate.x, z: mate.z, facing: mate.facing, speed: mate.speed } : null
  }

  private passage(delta: number) {
    const { fleet } = this
    const { player } = this.world
    const { held } = this.pockets
    sounds.engine(delta && fleet.driving!.gas > 0 && fleet.driving!.health > 0 ? Math.abs(fleet.speed) / fleet.fast : null)
    const able = held !== null && !isOdd(held) && !this.leaving
    if (!able) this.firing = false
    this.poised = able && (this.firing || this.tapped > 0 || this.queue > 0 || player.sighting || this.loading) ? LINGER : this.poised - delta
    const before = this.hang
    this.hang = Math.min(1, Math.max(0, before + ((able && this.poised > 0 ? 1 : -1) * delta) / LEANING))
    if (this.hang && this.hang < 1 && this.tapped > 0) this.tapped = TAP
    if (!before && this.hang) {
      this.bearing = fleet.turn
      fleet.lean(fleet.seat, true)
    }
    const sill = this.hang ? fleet.sill(fleet.seat) : null
    if (sill) player.perch(delta, sill, fleet.turn - this.bearing)
    else {
      if (before) this.duck()
      player.breathe(false, delta)
      player.position.copy(fleet.at)
      player.moving = false
    }
    this.bearing = fleet.turn
    if (this.leaving && fleet.slow) this.alight()
  }

  private duck() {
    this.hang = this.poised = 0
    this.fleet.lean(this.fleet.seat, false)
    if (!this.driving) return
    this.stow()
    for (const { body } of Object.values(this.guns)) body.visible = false
  }

  private ride(delta: number) {
    const { fleet } = this
    const { player } = this.world
    if (fleet.passenger) return this.passage(delta)
    this.firing = false
    player.breathe(false, delta)
    const dry = fleet.driving!.gas <= 0
    this.rammed = Math.max(0, this.rammed - delta)
    this.warn()
    if (!this.touring) this.ram()
    const crash = fleet.drive(delta, this.filling || this.leaving ? HALT : this.pedals.read(player.keys), this.pedal)
    if (!dry && fleet.driving!.gas <= 0) sounds.crank()
    if (crash > 3) {
      const nose: Point = [fleet.at.x + Math.sin(fleet.turn) * 2.6 * Math.sign(fleet.speed), fleet.at.z + Math.cos(fleet.turn) * 2.6 * Math.sign(fleet.speed)]
      if (this.touring) this.world.bustle.nudge(...nose, fleet.turn, crash)
      else this.world.bustle.bump(...nose)
      sounds.smash(Math.min(1, crash / 16))
      player.shake = 1
    }
    if (dent(crash) > 0 && this.dented <= 0) {
      this.dented = 0.8
      if (!this.touring) this.take('crash', dent(crash))
      this.damage(dent(crash) * 35)
    }
    sounds.engine(delta && fleet.driving!.gas > 0 && fleet.driving!.health > 0 ? Math.abs(fleet.speed) / fleet.fast : null)
    sounds.skid(delta ? fleet.slip : 0, this.world.under(fleet.at.x, fleet.at.z))
    player.position.copy(fleet.at)
    player.moving = Math.abs(fleet.speed) > 5
    if (Math.abs(fleet.speed) > 3) {
      const [fx, fz] = [Math.sin(fleet.turn), Math.cos(fleet.turn)].map((part) => part * Math.sign(fleet.speed))
      for (const cop of this.cops) {
        if (!cop.standing || !fleet.runs(cop.position.x, cop.position.z) || cop.tumble) continue
        const fast = Math.abs(fleet.speed)
        this.unmask()
        sounds.thud()
        const heavy = cop.kind !== 'patrol'
        const fate = fateOf(fast)
        if (fate === 'knock' && this.powers.instant <= 0) cop.bruise(fast * BRUISING)
        else this.wound(cop, fast * POWERFUL, REWARD.run, new THREE.Vector3(fx, 0, fz))
        cop.bowl(fate, fast, [fx, fz])
        this.bounce(fate)
        player.shake = Math.max(player.shake, 0.6)
        this.damage((fate === 'knock' ? 2.5 : 3 + fast * 0.35) * (heavy ? 1.6 : 1))
        fleet.speed *= fate === 'knock' ? 0.55 : heavy ? 0.6 : 0.8
      }
      for (const local of this.world.bustle.locals.people) {
        if (!local.standing || !fleet.runs(local.position.x, local.position.z)) continue
        this.unmask()
        sounds.thud()
        const fast = Math.abs(fleet.speed)
        const fate = fateOf(fast)
        if (fate === 'knock') {
          this.world.bustle.scare(local.position.x, local.position.z, EARSHOT)
          this.call()
          fleet.speed *= 0.7
        } else {
          this.strike(local, new THREE.Vector3(fx, 0, fz))
          this.damage(4)
        }
        local.bowl(fate, fast, [fx, fz])
        this.bounce(fate)
      }
    }
    if (this.world.tour) {
      this.hunt(this.world.tour, delta)
      this.tour(this.world.tour, delta)
    }
    if (!fleet.gone) return this.touring ? undefined : this.leaving && fleet.slow ? this.alight() : undefined
    sounds.engine(null)
    player.keys.clear()
    player.frozen = true
    if (this.link) this.link.tell({ do: 'away' }, EVERYONE)
    if (!this.touring) this.towns++
    this.onAway(this.pack(false))
  }

  private hunt({ path, room, start: from, threat }: Tour, delta: number) {
    const { hits, hurt, rest, after } = chaseFor(threat)
    const { fleet } = this
    const { traffic } = this.world.bustle
    const mine = path.track.near(fleet.at.x, fleet.at.z)
    if (!mine || !delta) return
    const size = DESIGNED[POLICE]
    if (!this.hunter && !this.outrun && mine.far > from + after) {
      const start = { far: Math.max(4, mine.far - TRAILING), off: room[1] - 3.5, speed: fleet.speed }
      this.outrun = true
      this.hunter = { mind: new Hunter(start, size, rest), mover: traffic.loose(POLICE, '#eceae4', size, path.at(start.far, start.off), start.speed) }
    }
    if (!this.hunter) return
    const { mind, mover } = this.hunter
    const others = traffic.movers.flatMap((other) => {
      if (other === mover || Math.hypot(other.x - mover.x, other.z - mover.z) > 60) return []
      const spot = path.track.near(other.x, other.z)
      return spot ? [{ far: spot.far, off: spot.off, speed: other.speed * Math.cos(other.angle - spot.angle) }] : []
    })
    const before = mind.speed
    mind.update({ delta, prey: { far: mine.far, off: mine.off, speed: fleet.speed * Math.cos(fleet.turn - mine.angle), half: fleet.driving!.half, long: fleet.driving!.long }, others, room })
    const at = path.at(mind.far, mind.off)
    Object.assign(mover, { x: at.x, z: at.z, angle: at.angle - mind.turn, speed: mind.speed, far: mover.far + mind.speed * delta, braking: before - mind.speed > 1.2 * delta })
    if (this.rammed > 0) return
    const { long, half } = fleet.driving!
    if (!overlaps({ x: fleet.at.x, z: fleet.at.z, angle: fleet.turn, long: long + 0.3, half: half + 0.12 }, mover)) return
    const side = Math.sign(mind.off - mine.off) || 1
    const [across, ahead] = [Math.max(0, -side * (mind.slide + Math.sin(fleet.turn - mine.angle) * fleet.speed)), Math.abs(mind.speed - fleet.speed) * 0.5]
    const hard = Math.max(across, ahead)
    if (hard < GLANCE) return
    this.rammed = RAMMED
    this.world.player.shake = Math.max(this.world.player.shake, Math.min(2, hard / 6))
    sounds.smash(Math.min(1, 0.35 + hard / 14))
    fleet.slam(side, hard)
    this.damage((3 + hard * 0.7) * hurt)
    mind.settle()
    if (++mover.chase!.hits < hits) return
    this.hunter = null
    const car = this.world.bustle.halt(mover)
    if (car) this.hurtCars.add(car)
  }

  private tour({ done }: Tour, delta: number) {
    const { fleet } = this
    if (fleet.driving!.health <= 0) this.stranded += delta
    fleet.gone = this.stranded > WALKS || done(fleet.at.x, fleet.at.z)
  }

  private bounce(fate: Fate) {
    if (fate !== 'under') return
    this.fleet.hop(1.5)
    this.world.player.shake = Math.max(this.world.player.shake, 1)
  }

  private bowled(delta: number) {
    const { ground, walls, bustle } = this.world
    const top = (x: number, z: number) => this.fleet.top(x, z)
    for (const body of [...this.cops, ...bustle.locals.people]) {
      if (!body.active || !body.tumble) continue
      const { fate } = body.tumble
      const event = body.tumbling(delta, ground, { top, out: (x, z) => this.fleet.aside(x, z), open: (x, z, high) => walls.clear(x, z, 0.35) && (high > 1.2 || !walls.beside(x, z, 0.3)) })
      if (event === 'land') sounds.flop(body.position, fate === 'over' ? 1 : 0.6)
      if (event === 'roof') sounds.thud()
    }
  }

  private damage(much: number) {
    const car = this.fleet.driving
    if (!car || car.health <= 0) return
    car.health = Math.max(0, car.health - much)
    if (car.health < toughness(car.design) * SMOKING) this.hurtCars.add(car)
    if (car.health > 0) return
    this.pedals.release()
    this.leaving = true
    sounds.engine(null)
    sounds.crank()
    this.effects.dazzle(this.nose(car))
    this.say('Car wrecked', 'car')
  }

  private nose({ x, z, angle, long }: Car) {
    return new THREE.Vector3(x + Math.sin(angle) * long * 0.36, this.world.ground.at(x, z) + 1.1, z + Math.cos(angle) * long * 0.36)
  }

  private smoke(delta: number) {
    if ((this.fumes -= delta) > 0) return
    this.fumes = 0.13
    const { x, z } = this.world.player.position
    for (const car of this.hurtCars) {
      const at = this.nose(car)
      if (Math.hypot(at.x - x, at.z - z) > SEEN) continue
      const share = car.health / (toughness(car.design) * SMOKING)
      this.effects.puff(at, { color: share > 0.5 ? '#b9b6b0' : share > 0 ? '#5d5a56' : '#24211f', from: 0.25, to: 1.5 + (1 - share), life: 1.5, strong: 0.25 + (1 - share) * 0.4, wild: 0.6, rise: 1.7 })
      if (share <= 0) this.effects.puff(at, { color: '#ff8a34', from: 0.5, to: 0.15, life: 0.35, strong: 0.8, wild: 0.7, rise: 1.4, hot: true })
    }
  }

  private warn() {
    const { fleet } = this
    if (Math.abs(fleet.speed) < LEAST) return
    const way = Math.sign(fleet.speed)
    const [fx, fz] = [Math.sin(fleet.turn) * way, Math.cos(fleet.turn) * way]
    const { long, half } = fleet.driving!
    for (const cop of this.cops) {
      if (!cop.standing || cop.post) continue
      const [dx, dz] = [cop.position.x - fleet.at.x, cop.position.z - fleet.at.z]
      const [ahead, aside] = [dx * fx + dz * fz, dx * fz - dz * fx]
      if (ahead < long / 2 || ahead > long / 2 + Math.abs(fleet.speed) * WARNED || Math.abs(aside) > half + 0.7) continue
      const side = Math.sign(aside) || 1
      cop.dodge(fz * side, -fx * side)
    }
  }

  private ram() {
    const { fleet } = this
    const { bustle, player } = this.world
    if (this.rammed > 0) return
    const { long, half } = fleet.driving!
    const mine = { x: fleet.at.x, z: fleet.at.z, angle: fleet.turn, long: long + 0.5, half: half + 0.25 }
    const hit = bustle.traffic.chasing.find((mover) => overlaps(mine, mover))
    if (!hit) return
    this.rammed = RAMMED
    const [vx, vz] = [Math.sin(hit.angle) * hit.speed - Math.sin(fleet.turn) * fleet.speed, Math.cos(hit.angle) * hit.speed - Math.cos(fleet.turn) * fleet.speed]
    const hard = Math.hypot(vx, vz)
    if (hard < 1.5) return
    fleet.speed += (vx * Math.sin(fleet.turn) + vz * Math.cos(fleet.turn)) * 0.4
    bustle.slow(hit, hit.speed * 0.6)
    player.shake = Math.max(player.shake, Math.min(2, hard / 8))
    sounds.smash(Math.min(1, 0.35 + hard / 18))
    this.damage(3 + hard * 0.7)
    bustle.butt(hit)
  }

  private unload(mover: Mover) {
    const crew = mover.chase!.crew
    const car = this.world.bustle.halt(mover)
    if (!car) return
    for (let seat = 0; seat < crew; seat++) this.climbing.push({ car, seat, left: 0.25 + seat * 0.3 })
  }

  private climb(delta: number) {
    for (const rider of this.climbing) rider.left -= delta
    const { field, ground, walls } = this.world
    for (const { car, seat } of this.climbing.filter(({ left }) => left <= 0)) {
      const { x, z, angle, half } = car
      const [fx, fz] = [Math.sin(angle), Math.cos(angle)]
      const at = (side: number, along: number, out: number): Point => [x + fz * side * out + fx * along, z - fx * side * out + fz * along]
      const side = seat % 2 ? -1 : 1
      const along = seat < 2 ? 0.35 : -0.6
      const way = [side, -side].find((one) => {
        const spot = at(one, along, half + OUT)
        return !field.solid(...spot, WALL) && walls.clear(...spot, 0.35) && field.distance(...spot) !== Infinity
      })
      const cop = way && this.enlist()
      if (!way || !cop) {
        if (this.rounds.phase === 'round') this.rounds.waiting++
        continue
      }
      const [from, to] = [at(way, along, half * 0.5), at(way, along, half + OUT)]
      cop.arrive(from[0], ground.floor(...from), from[1])
      cop.step(from, to)
      sounds.door({ x: to[0], y: ground.at(...to) + 1, z: to[1] })
    }
    this.climbing = this.climbing.filter(({ left }) => left > 0)
  }

  use() {
    if (this.touring || this.stopped || this.down || this.fallen || this.forcing || this.wheel || this.claymores.busy) return
    if (this.driving) return this.alight()
    if (this.browsing) return this.purchase()
    const { x, z } = this.world.player.position
    if (this.filling) return this.cap()
    if (this.world.pumps.near(x, z, WALKED) && (this.thirsty || !this.fleet.near(x, z))) return this.fuel(this.thirsty)
    if (this.shut) return sounds.empty()
    if (this.near) return this.browse(true)
    if (this.boxed) {
      if (this.box.state === 'offer') {
        if (this.box.user !== (this.link?.seat ?? 0)) return sounds.empty()
        if (this.guest) this.link!.tell({ do: 'claimed' })
        const prize = this.box.take()
        if (prize === 'uniform') this.enroll()
        else this.pockets.take(prize)
        this.stow()
      this.queue = 0
        sounds.buy()
      } else if (this.box.state === 'shut') {
        const prize = this.pockets.mystery(this.box.luck)
        if (!prize) return sounds.empty()
        this.unmask()
        this.box.spin(prize, this.link?.seat ?? 0)
        if (this.guest) this.link!.tell({ do: 'spin', prize })
        sounds.rise()
      }
      return
    }
    const barrier = this.broken
    if (!barrier) {
      const car = this.fleet.near(x, z)
      const ridden = this.link && this.fleet.ridden(x, z)
      if (ridden) return this.board(ridden)
      const { jackable } = this
      if (jackable) return this.jack(jackable)
      return car ? this.board(car) : undefined
    }
    if (this.nailing > 0) return
    this.nailing = NAIL
    this.undress()
    if (this.guest) this.link!.tell({ do: 'mend', fence: barrier.id })
    else this.barriers.mend(barrier)
    if (this.rebuilt++ < PAID) this.gain(REWARD.hit)
    sounds.thud()
  }

  private get thirsty(): { car: Car | null } | null {
    const { can } = this.pockets
    if (can !== null && can < CAN) return { car: null }
    const { mine } = this.fleet
    const { x, z } = this.world.player.position
    return mine && Math.hypot(mine.x - x, mine.z - z) < HOSE && mine.gas + 1 <= TANK ? { car: mine } : null
  }

  private cap() {
    this.filling = null
    this.pedals.release()
    sounds.clang()
  }

  private fuel(target: { car: Car | null } | null) {
    if (!target || this.pockets.money < this.mile) return sounds.empty()
    this.undress()
    this.filling = target
    this.poured = this.lured = 0
    sounds.clang()
    if (target.car && this.rounds.phase === 'prep') this.begin()
  }

  refuel() {
    const { driving } = this.fleet
    if (!driving || this.stopped) return
    if (this.filling) return this.cap()
    const { x, z } = this.world.player.position
    if (this.fleet.slow && this.world.pumps.near(x, z, ROLLED) && driving.gas + 1 <= TANK) return this.fuel({ car: driving })
    this.empty(driving)
  }

  private empty(car: Car | null) {
    const { can } = this.pockets
    if (!car || !can) return sounds.empty()
    const moved = Math.min(can, Math.floor(TANK - car.gas))
    car.gas += moved
    car.known = true
    this.pockets.can = can - moved
    sounds.gulp()
  }

  private pour(delta: number) {
    if (!this.filling) return
    const { x, z } = this.world.player.position
    const { car } = this.filling
    if (!this.world.pumps.near(x, z, this.driving ? ROLLED : WALKED)) {
      this.filling = null
      return
    }
    if (car) {
      this.known = [x, z]
      this.unseen = 0
      this.lured += delta
    }
    if (this.lured > LURE && this.rounds.phase === 'round') {
      this.lured = 0
      this.rounds.waiting++
    }
    for (this.poured += delta * FLOW; this.poured >= 1; this.poured--) {
      if (!this.pockets.pump(car, this.mile)) return this.cap()
      if (Math.floor(car ? car.gas : this.pockets.can!) % 4 === 0) sounds.tick()
    }
  }

  reach(open: boolean) {
    const { player } = this.world
    if (open) {
      if (this.wheel || this.stopped || this.browsing || this.driving) return
      this.wheel = [0, 0]
      this.firing = player.sighting = false
      this.tapped = 0
      this.queue = 0
      player.pointing = (x, y) => this.wheel && (this.wheel = steer(this.wheel, x, y))
      return
    }
    const slot = this.slot
    this.drop()
    if (slot) this.pull(slot)
  }

  drop() {
    this.taut = 0
    this.loosed = false
    this.wheel = this.world.player.pointing = null
  }

  get slot() {
    return this.wheel && slotAt(...this.wheel)
  }

  private pull(slot: Slot) {
    const { pockets } = this
    const { guns, thrown } = pockets
    if (slot === 'one') return this.hold(0)
    if (slot === 'two') return this.hold(1)
    if (slot === 'boards') return this.build()
    if (slot === 'food' || slot === 'aid') return this.heal(pockets.best(slot === 'aid'))
    if (slot === 'can') {
      const { x, z } = this.world.player.position
      return this.empty(this.fleet.near(x, z, WALKED))
    }
    if (slot === 'nuke') return this.nuke()
    if (!thrown[slot]) return sounds.empty()
    this.primed = slot
    if (guns.length) this.stow()
  }

  private purchase() {
    const { good } = this
    const { health } = this.pockets
    if (!good || !this.pockets.buy(good)) return sounds.empty()
    if (!good.sold) this.undress()
    if (good.sold) this.gains.push(good.price)
    if ((good.heal && !good.stops) || good.perk === 'tough' || good.stock) this.sales = sell(this.sales, this.world.town, this.places.get(this.near!)!, good.label, good.stock)
    if (this.pockets.health > health) this.mended(good, this.pockets.health - health)
    const at = this.shelf.indexOf(good)
    this.pick = at < 0 ? Math.min(this.pick, this.shelf.length - 1) : at
    this.stow()
    this.queue = 0
    this.since = 9
    if (good.disguise) {
      this.sales = sell(this.sales, this.world.town, WARDROBE, good.label)
      this.rounds.rest()
      this.vanish()
      this.onOutfit()
    }
    if (good.tune) {
      this.raise = 0
      sounds.pickup()
    } else sounds.buy()
  }

  private mended({ icon = 'meals' }: Good, amount: number) {
    this.change = { icon, amount, left: MARKED }
  }

  heal(chosen: Good | null = this.pockets.ration) {
    if (this.stopped || this.browsing || this.meal || this.swing > 0 || this.throwing > 0) return
    if (!chosen || (!chosen.stops && this.pockets.health >= this.pockets.most)) return sounds.empty()
    this.stow()
    this.queue = 0
    this.meal = { good: chosen, left: CHEW }
    if (chosen.stops) sounds.wrap()
    else sounds.chew()
  }

  private spit() {
    if (this.meal && !this.meal.good.stops) this.meal = null
  }

  private swallow(delta: number) {
    if (!this.meal || (this.meal.left -= delta) > 0) return
    const { good } = this.meal
    this.meal = null
    this.pockets.unwrap(good)
    this.mended(good, this.pockets.eat(good))
    sounds.gulp()
  }

  private vanish() {
    this.unseen = FORGET
    for (const cop of this.cops) cop.forget()
  }

  private enroll() {
    this.pockets.uniform = true
    this.vanish()
    this.onUniform(true)
  }

  private undress() {
    if (!this.pockets.uniform) return
    this.pockets.uniform = false
    this.onUniform(false)
  }

  private unmask() {
    this.pockets.disguise = 0
    this.undress()
  }

  build() {
    const { player } = this.world
    if (this.driving || this.stopped) return
    const spot = [player.position.x, player.position.z, player.yaw] as const
    if (!this.pockets.boards || !(this.guest ? this.barriers.fits(...spot) : this.barriers.place(...spot))) return
    if (this.guest) this.link!.tell({ do: 'build', x: spot[0], z: spot[1], yaw: spot[2] })
    this.pockets.boards--
    this.undress()
    this.think = 0
    sounds.thud()
  }

  next(step: number) {
    if (this.browsing) {
      this.pick = (this.pick + step + this.shelf.length) % this.shelf.length
      sounds.move()
      return
    }
    const { guns, held } = this.pockets
    if (guns.length && held) this.hold((guns.indexOf(held) + step + guns.length) % guns.length)
  }

  swap() {
    const { guns, held } = this.pockets
    if (guns.length && held) this.hold((guns.indexOf(held) + 1) % guns.length)
  }

  targets() {
    const { camera, field, player } = this.world
    const { x, y, z } = camera.position
    return this.cops
      .filter((cop) => cop.standing && cop.position.distanceTo(player.position) < ASSISTED && field.clear(player.position.x, player.position.z, cop.position.x, cop.position.z))
      .map(({ position }) => {
        const [dx, dy, dz] = [position.x - x, position.y + CHEST - y, position.z - z]
        const turn = Math.atan2(-dx, -dz) - player.yaw
        return { yaw: Math.atan2(Math.sin(turn), Math.cos(turn)), pitch: -Math.atan2(dy, Math.hypot(dx, dz)) - player.pitch }
      })
  }

  skip() {
    const goods = this.browsing ? this.shelf : []
    const kind = ({ gun, part, on }: Good) => on ?? (part ? 'Parts' : gun ? SHOTS[gun].rack : 'Gear')
    const next = goods.findIndex((good, i) => i > this.pick && kind(good) !== kind(goods[this.pick]))
    if (goods.length) this.pick = Math.max(0, next)
  }

  hold(slot: number) {
    const gun = this.pockets.guns[slot]
    if (!gun || gun === this.pockets.held || this.claymores.busy) return
    this.spit()
    this.pockets.held = gun
    sounds.swap()
    this.primed = null
    this.stow()
    this.queue = 0
    this.since = 9
    this.ready = this.eager = 0
    this.wait = 0.35
    this.taut = 0
    this.saw.stop()
  }

  reload() {
    const { pockets } = this
    const gun = pockets.held
    if ((this.driving && !this.fleet.passenger) || !gun || this.loading || this.meal || this.swing > 0 || this.throwing > 0 || !pockets.spare[gun] || pockets.loaded[gun] === pockets.clip(gun)) return
    const { feed: usual, strip, racks } = SHOTS[gun]
    const clip = pockets.clip(gun)
    this.queue = 0
    const count = Math.min(clip - pockets.loaded[gun], pockets.spare[gun])
    this.drawn = gun
    this.cleared = Math.min(this.cleared, clip - pockets.loaded[gun])
    this.loading = new Reload({ feed: strip && count > 0 && count % STRIP.holds === 0 ? 'strip' : usual, time: pockets.slow(gun), each: pockets.each(gun), racks, count, flip: pockets.flips(gun), empty: !pockets.loaded[gun], way: gun, spent: clip - pockets.loaded[gun] - this.cleared, live: pockets.loaded[gun] })
  }

  private stow() {
    const { held, loaded } = this.pockets
    this.loading = null
    this.locked = held !== null && !loaded[held] && this.locks(held)
    for (const { mag, lid, round, strip } of Object.values(this.guns)) {
      if (mag) {
        mag.position.set(0, 0, 0)
        mag.rotation.set(0, 0, 0)
        mag.visible = true
      }
      if (lid) lid.rotation.x = 0
      if (round) round.visible = false
      if (strip) strip.visible = false
    }
  }

  private locks(gun: Gun) {
    return ['slide', 'toggle'].includes(this.guns[gun].style) || ['m4', 'm16', 'fal', 'dragunov'].includes(gun) || SHOTS[gun].feed === 'clip'
  }

  private load(gun: Gun, beat: Beat) {
    const { player } = this.world
    const { body, mag, port } = this.guns[gun]
    const { clip, feed } = SHOTS[gun]
    if (beat === 'in') this.pockets.reload(gun, this.loading?.job.feed === 'strip' ? STRIP.holds : undefined)
    if (beat === 'load') this.pockets.reload(gun, this.loading?.handful ?? 1)
    if (feed === 'gate') this.cleared += Number(beat === 'eject') - Number(beat === 'load')
    if (beat === 'start') this.saw.start()
    if (beat === 'stop') this.saw.stop()
    if (beat === 'close') this.locked = false
    if (beat === 'drop' && mag && feed !== 'clip') {
      const [out, up, on] = this.loading?.plan.manner?.toss ?? [0, -0.6, 0]
      const ahead = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw))
      this.effects.discard(mag, ahead.clone().multiplyScalar(player.feel.pace * 0.7 + on).addScaledVector(new THREE.Vector3(ahead.z, 0, -ahead.x), out).setY(up))
    }
    if (beat === 'eject') {
      const used = feed === 'gate' ? 1 : clip - this.pockets.loaded[gun]
      for (let i = 0; i < used; i++) this.effects.eject(body.localToWorld(port.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.02, 0, 0))), new THREE.Vector3(feed === 'break' ? 0.3 + Math.random() * 0.4 : feed === 'cylinder' ? 0.4 : (Math.random() - 0.5) * 0.4, feed === 'cylinder' || feed === 'gate' ? -0.9 : 0.6, feed === 'break' ? -0.1 : -0.5).transformDirection(body.matrixWorld), casing(gun), feed === 'break' ? 0.5 : 1)
    }
    player.feel.knock({ in: 1, load: 0.4, open: 0.45, close: 0.7, out: 0.3, lift: 0.3 }[beat as string] ?? 0)
    sounds.load(beat, gun)
  }

  private earn(amount: number) {
    this.gain(Math.round(amount * this.rounds.bonus * (this.powers.double > 0 ? 2 : 1)))
  }

  private gain(paid: number) {
    this.pockets.money += paid
    this.gains.push(paid)
  }

  private say(label: string, ...icons: Icon[]) {
    this.notice = { icons, label, left: 2.5 }
  }

  private supply() {
    const { x, z } = this.world.player.position
    this.loot.clearSupplies()
    const near = this.street
      .filter(([sx, sz]) => Math.hypot(sx - x, sz - z) > 15 && Math.hypot(sx - x, sz - z) < 75 && !this.world.field.solid(sx, sz))
      .sort(() => Math.random() - 0.5)
    const spots: Point[] = []
    for (const spot of near) {
      if (spots.length === SUPPLIES.length) break
      if (spots.every((other) => Math.hypot(other[0] - spot[0], other[1] - spot[1]) > 14)) spots.push(spot)
    }
    spots.forEach((spot, i) => this.loot.drop(SUPPLIES[i], spot))
  }

  private gather(kind: Loot) {
    const { pockets, powers } = this
    if (kind === 'cash' || kind === 'clear') this.undress()
    if (kind === 'cash') this.earn(100)
    if (kind === 'boards') this.pockets.boards++
    if (kind === 'ammo') for (const gun of pockets.guns) if (!isRare(gun)) pockets.spare[gun] = Math.min(pockets.full(gun), pockets.spare[gun] + Math.max(6, pockets.clip(gun) * 2))
    if (kind === 'maxammo') pockets.refill()
    if (kind === 'clue') this.box.tip()
    if (kind === 'instant' || kind === 'double') powers[kind] = POWER
    if (kind === 'clear') {
      if (!this.guest) for (const cop of this.cops) if (cop.standing && !cop.post) cop.hurt(Infinity)
      this.earn(400)
    }
    if (LOOT[kind].power) sounds.pickup()
    else sounds.buy()
    this.say(LOOT[kind].label, ...LOOT[kind].icons)
  }

  begin() {
    if (this.touring || this.rounds.phase !== 'prep' || this.stopped) return
    if (this.guest) return this.link!.tell({ do: 'begin' })
    this.rounds.begin()
    this.start()
  }

  private start() {
    const { player } = this.world
    for (const hunt of this.hunts) hunt.spotted()
    this.think = 0
    player.stamina = 1
    this.powered = this.rebuilt = 0
    this.rolled = false
    this.loot.clearSupplies()
    if (!this.siren(2.2)) sounds.siren()
  }

  private lift() {
    if (this.world.player.eyes > 0.5) this.ready = this.eager = 1
  }

  update(delta: number) {
    this.lapse = delta
    this.arm(delta)
    this.clock += delta
    this.mouths.update(delta)
    this.climb(delta)
    if (!this.stopped) this.bowled(delta)
    this.smoke(delta)
    const { chasing } = this.world.bustle.traffic
    sounds.wails(delta && !this.stopped ? chasing.filter(({ chase }) => !chase!.stopping).slice(0, 3).map(({ id, x, z }) => ({ id, x, z, y: this.world.ground.at(x, z) + 1.5 })) : [])
    if (!this.driving || !delta) sounds.skid(0)
    if (this.driving || this.stopped) this.saw.stop()
    sounds.saw(delta && this.saw.running && this.swing <= 0 ? (this.saw.biting ? 1 : this.firing ? 0.7 : 0) : null)
    if (chasing.length) this.wail = Math.max(this.wail, 9)
    if (this.rounds.phase === 'round' && (this.wail -= delta) < 0) this.siren(1.1)
    const { player, person } = this.world
    this.hurt = Math.max(0, this.hurt - delta * 2)
    this.struck.left = Math.max(0, this.struck.left - delta)
    this.change.left = Math.max(0, this.change.left - delta)
    for (const wound of this.wounds) wound.left -= delta
    this.wounds = this.wounds.filter(({ left }) => left > 0)
    sounds.hum(delta && !this.stopped && !this.driving ? this.box.sense(player.position.x, player.position.z) : 0)
    if (this.stopped) return this.drop()
    player.chased = this.rounds.phase === 'round' || this.standing > 0
    player.wind = this.pockets.perks.has('wind') ? 2 : 1
    const near = this.driving ? null : this.shopNear()
    if (near !== this.near) {
      this.near = near
      this.browse(false)
    }
    const hunts = this.guest ? [] : this.muster()
    if (hunts.length) this.sentries.update(...hunts.reduce((a, b) => (this.sentries.gap(...b.at) < this.sentries.gap(...a.at) ? b : a)).at, this.rounds.level)
    if (this.browsing && this.shut) this.browse(false)
    this.safe = Math.max(0, this.safe - delta)
    this.grace = Math.max(0, this.grace - delta)
    this.dented = Math.max(0, this.dented - delta)
    this.swallow(delta)
    this.heaved(delta)
    this.stick(delta)
    const before = THROW - this.throwing
    this.throwing = Math.max(0, this.throwing - delta)
    this.planting(delta)
    if (this.gripped && before < PIN && THROW - this.throwing >= PIN) this.unpin()
    if (this.gripped && THROW - this.throwing >= RELEASE) this.release(this.gripped)
    this.since += delta
    this.notice.left -= delta
    if (player.chased || this.watched) this.pockets.disguise = Math.max(0, this.pockets.disguise - delta)
    const heard = this.box.update(delta, [player.position.x, player.position.z])
    if (heard === 'tick' && this.box.near(player.position.x, player.position.z)) sounds.tick()
    if (heard === 'offer') sounds.pickup()
    for (const { kind, at, mine } of this.throws.update(delta)) this.explode(kind, at, mine)
    const touches = (at: THREE.Vector3) => this.cops.some((cop) => cop.standing && Math.hypot(cop.position.x - at.x, cop.position.z - at.z) < 0.45 && at.y > cop.position.y && at.y < cop.position.y + 1.9)
    for (const { gun, at, mine } of this.throws.fly(delta, touches, (spot, kind) => (kind === 'heater' ? wake(this.effects, spot) : this.effects.trail(spot, kind !== 'm79')))) if (!mine) this.burstAt(at, gun === 'heater' && 'heat')
    else this.ruin(at, SHOTS[gun].launch!.reach, this.pockets.force(gun), gun === 'heater' && 'heat')
    for (const { at, mine } of this.raids.update(delta, (spot) => this.effects.flare(spot), sounds.jet)) mine ? this.ruin(at, 9, 1800, true) : this.burstAt(at, true)
    if (this.fuse > 0 && (this.fuse -= delta) <= 0) this.melt()
    this.white = Math.max(0, this.white - delta / 2.2)
    this.finish()
    this.effects.update(delta)
    this.powers.instant = Math.max(0, this.powers.instant - delta)
    this.powers.double = Math.max(0, this.powers.double - delta)
    this.calm += delta
    this.pockets.rest(delta, this.calm)
    for (const kind of this.loot.update(delta, player.position.x, player.position.z, (kind) => !this.down && (kind !== 'boards' || this.pockets.fits(1)), this.guest ? (piece) => this.link!.tell({ do: 'grab', piece }) : undefined)) this.deal(kind, 0)
    this.pour(delta)
    this.pry(delta)
    if (this.link) this.fleet.follow(delta, (seat) => this.wheelOf(seat))
    this.mingle(delta)
    this.barriers.update(delta)
    this.nailing -= delta
    this.raiseMate(delta)
    if (!this.fallen && this.nailing <= 0 && player.keys.has('KeyE') && !this.driving && this.broken && !this.near && !this.browsing) this.use()
    const event = this.touring || this.guest ? null : this.rounds.update(delta, this.standing + this.aboard)
    if (event === 'began') this.start()
    if (event === 'send' && !this.send()) this.rounds.waiting++
    if (event === 'survived') this.rest()

    if (this.guest) this.mimic(delta)
    else if (hunts.length) this.chase(delta, hunts)
    else if (this.link) return this.lose()
    if (this.hang && (!this.fleet.passenger || this.down)) this.duck()
    if (this.driving && !this.down) this.ride(delta)
    if (this.seated || this.down) return this.fade(delta)

    const { held } = this.pockets
    if (this.loading && held) {
      for (const beat of this.loading.update(delta * (this.pockets.perks.has('quick') ? 2 : 1))) this.load(held, beat)
      if (this.loading.done) this.stow()
    }
    this.wait -= delta
    if (!this.odd(delta) && (this.firing || this.tapped > 0 || this.queue > 0) && this.wait <= 0 && (!this.driving || this.hang === 1)) {
      this.tapped = 0
      this.attack()
    }
    this.tapped = Math.max(0, this.tapped - delta)
    this.cycle()
    const { player: runner } = this.world
    runner.lens = (held && this.pockets.lens(held)) || (held ? 42 : 60)
    const up = runner.aiming > 0 && !this.loading && !runner.moving
    const lifted = up || (this.since < 0.25 && !this.loading)
    const pace = 1 - Math.exp(-delta * (this.since < 0.25 ? 34 : up ? 22 : 14))
    this.eager += (Number(lifted) - this.eager) * pace
    this.ready += (this.eager - this.ready) * pace
    this.running.tune(17 - runner.feel.heft * 4, 1)
    this.rush = this.running.step(delta, Number(runner.moving && !this.loading))
    this.hurry += (Number(runner.moving && !this.loading) - this.hurry) * Math.min(1, delta * 12)
    this.dash += (this.hurry - this.dash) * Math.min(1, delta * 14)
    const [next, raise] = drawing({ raise: this.raise, change: this.drawn !== null && held !== null && this.drawn !== held, busy: this.meal !== null, delta })
    if (next || this.drawn === null || held === null) this.drawn = held
    this.raise = this.swing > 0 ? DRAWN : raise
    if (this.swing > 0) this.risen = DRAWN
    else if (this.raise <= 0 || this.raise >= 1) this.risen = 0
    runner.armed = held !== null && this.swing <= 0
    runner.slash = this.swing > 0 ? (isHeavy(this.pockets.melee) ? this.swept : path(1 - this.swing / SWING).across) : 0
    runner.hips = this.swing > 0 ? (isHeavy(this.pockets.melee) ? this.sweep(LEAD) : path(Math.min(1, 1 - this.swing / SWING + LEAD)).across) : 0
    runner.lunge = this.swing > 0 ? Math.sin(Math.PI * (1 - this.swing / this.long)) : 0
    runner.pain = this.hurt
    this.pose(person)
    this.fade(delta)
  }

  private mimic(delta: number) {
    const { ground, walls } = this.world
    const now = performance.now()
    this.unseen = this.cops.some((cop) => cop.standing && cop.sees) ? 0 : Math.min(FORGET, this.unseen + delta)
    for (const cop of this.cops) {
      if (!cop.active) continue
      cop.shadow(delta, now, walls, ground)
      this.voice(cop, delta)
    }
  }

  private voice(cop: Cop, delta: number) {
    const { player } = this.world
    const step = cop.steps(delta)
    if (step && cop.position.distanceTo(player.position) < STEPS) sounds.tread(cop.position, step, this.world.under(cop.position.x, cop.position.z))
    if (cop.winds()) {
      sounds.windup(cop.position)
      if (this.mouths.speak('effort')) sounds.shout('effort', cop.position, cop.voice)
    } else if (cop.charges(delta, cop.position.distanceTo(player.position)) && this.mouths.speak('charge')) {
      cop.hush()
      sounds.shout('charge', cop.position, cop.voice)
    }
  }

  private watch(hunt: Hunt, cops: Cop[]) {
    const { field, target } = hunt
    const [x, z] = hunt.at
    for (const cop of cops) {
      if (!cop.standing) continue
      const posted = cop.post !== null
      cop.look(target, field, this.world.walls)
      if (!posted || cop.post) continue
      hunt.spotted()
      sounds.spot()
      this.rouse(cop.position, 9)
    }
    if (cops.some((cop) => cop.standing && cop.sees)) hunt.unseen = 0
    for (const cop of cops) {
      if (this.rounds.phase !== 'round' || !cop.standing || cop.post) continue
      const away = Math.hypot(cop.position.x - x, cop.position.z - z)
      const over = cop.boxed && field.escape(cop.position.x, cop.position.z)
      if (over) cop.vault(over)
      const lost = cop.lost(0.25) && away > 3 && !field.clear(cop.position.x, cop.position.z, x, z)
      if (away < LOST && !lost) continue
      cop.leave()
      this.rounds.waiting++
    }
    const late = hunt === this.mine && this.behind(cops)
    if (late) {
      late.leave()
      this.rounds.waiting++
    }
    if (hunt.searched > TIP) hunt.searched = hunt.unseen = 0
    if (hunt.unseen < 1.5) hunt.known = hunt.at
    field.toward(...hunt.known, hunt.unseen < 1.5 ? hunt.train.seeds() : [])
  }

  private chase(delta: number, hunts: Hunt[]) {
    this.think -= delta
    const thinks = this.think <= 0
    const barriers = this.barriers.all.map(({ middle }) => middle)
    if (hunts.length > 1 || this.link) this.assign(hunts)
    for (const hunt of hunts) {
      const { self, target, train } = hunt
      const cops = this.link ? this.cops.filter(({ seat }) => seat === hunt.seat) : this.cops
      hunt.grace = Math.max(0, hunt.grace - delta)
      if (self.unknown) hunt.unseen = FORGET
      const hunted = this.rounds.phase === 'round' || this.standing > 0
      if (thinks && (hunted || this.watched || hunt !== this.mine)) {
        this.think = 0.25
        this.watch(hunt, cops)
      }
      if (hunted) {
        hunt.unseen = Math.min(train.hot && !self.low ? 1 : FORGET, hunt.unseen + delta)
        hunt.searched = hunt.unseen >= FORGET && !self.unknown ? hunt.searched + delta : 0
        hunt.tactics.update(delta, this.rounds.level, hunt.known, hunt.at, cops, barriers)
        if (self.driving) train.halt(cops)
        else train.update(delta, hunt.at, hunt.unseen < 1.5, cops)
      }
      for (const cop of cops) if (cop.active) this.command(cop, delta, hunt, target)
    }
  }

  private command(cop: Cop, delta: number, hunt: Hunt, target: Target) {
    const mine = hunt === this.mine
    const { position } = target
    if (mine && this.driving) {
      const [rx, rz] = this.fleet.rim(cop.position.x, cop.position.z)
      target.position = this.rim.set(rx, position.y, rz)
      if (cop.standing && !cop.tumble) this.fleet.shove(cop.position, SHOVE * delta)
    }
    const blow = cop.update(delta, target, hunt.unseen > 2.5, hunt.field, this.cops, this.world.walls, this.world.ground)
    target.position = position
    this.voice(cop, delta)
    if (!blow) return
    if (blow.board) {
      this.barriers.strike(blow.board)
      sounds.thud()
      return
    }
    const grace = mine ? this.grace : hunt.grace
    if (blow.harm === 'baton' && grace > 0) return cop.again(grace)
    if (!mine) return this.hurtMate(hunt, blow)
    if (this.driving) {
      this.damage(5)
      sounds.smash(0.35)
    }
    this.take(blow.harm, (this.driving ? 0.5 : 1) * this.rounds.wave.strike.share, blow.from)
  }

  private shopNear() {
    const { x, z } = this.world.player.position
    let best: Shop | null = null
    let distance = DOOR * DOOR
    for (const shop of this.world.shops) {
      const away = (shop.door[0] - x) ** 2 + (shop.door[1] - z) ** 2
      if (away < distance) {
        distance = away
        best = shop
      }
    }
    return best
  }

  private behind(cops: Cop[]) {
    const { position, yaw } = this.world.player
    const { drift, passed } = this
    const [mx, mz] = [position.x - passed[0], position.z - passed[1]]
    this.passed = [position.x, position.z]
    this.drift = Math.hypot(mx, mz) > LEAP ? [0, 0] : [drift[0] + (mx - drift[0]) * DRAG, drift[1] + (mz - drift[1]) * DRAG]
    if (this.rounds.phase !== 'round' || this.driving || (this.turned -= 1) > 0) return
    const late = cops.filter((cop) => cop.fresh && !cop.tail && outrun(this.drift, [-Math.sin(yaw), -Math.cos(yaw)], [cop.position.x - position.x, cop.position.z - position.z]))
    if (late.length < TRAIN) return
    this.turned = AROUND
    return late[0]
  }

  private rest() {
    this.world.player.stamina = 1
    this.unseen = FORGET
    this.getUp(1)
    if (!this.guest) this.supply()
    sounds.rise()
  }

  private enlist() {
    const { health, runners, walk, run, shield, swat, strike, tight } = this.rounds.wave
    const { due } = this.tactics
    const luck = due ? swat : Math.random()
    const free = (cops: Cop[]) => cops.find(({ active }) => !active)
    const heavy = luck < swat ? free(this.cops.slice(PATROL + RIOT, PATROL + RIOT + SWAT)) : undefined
    const riot = !heavy && luck < swat + shield ? free(this.cops.slice(PATROL, PATROL + RIOT)) : undefined
    const cop = heavy ?? riot ?? free(this.cops.slice(0, PATROL))
    if (!cop) return null
    const kind: Kind = heavy ? 'swat' : riot ? 'shield' : 'patrol'
    if (riot) this.tactics.due = false
    return {
      step: (from: Point, to: Point) => cop.step(from, to),
      arrive: (x: number, y: number, z: number, seat = 0) => {
        cop.seat = seat
        cop.arrive(x, y, z, health * (kind === 'swat' ? 1.7 : 1), (Math.random() < runners ? run : walk) * (kind === 'shield' ? 0.72 : 1), kind)
        cop.strike = strike
        cop.tight = tight
      },
    }
  }

  private quarried() {
    const living = this.hunts.filter(({ self }) => self.alive && !self.riding)
    if (!living.length) return null
    if (!living.some(({ seat }) => seat === this.prowl) || !this.world.bustle.traffic.chasing.length) this.prowl = living[Math.floor(Math.random() * living.length)].seat
    const { at: [x, z], seat, self } = living.find((hunt) => hunt.seat === this.prowl)!
    const { fleet } = this
    const car = seat ? fleet.others.find(({ driver }) => driver === seat) : fleet.driving
    return { x, z, driven: self.driving && car ? { x: car.x, z: car.z, angle: car.angle, long: car.long, half: car.half, speed: seat ? this.wheelOf(seat)?.speed : fleet.speed } : null }
  }

  private roll() {
    const { bustle, player } = this.world
    const { level, waiting } = this.rounds
    const { chasing } = bustle.traffic
    const prey = this.link && this.quarried()
    if (this.link && !prey) return false
    const { x, z } = prey || player.position
    if (chasing.length >= (level < 4 ? 1 : level < 8 ? 2 : 3) || (bustle.beacons.length >= PATROLS.parked && !bustle.retire(x, z, this.fleet.mine))) return false
    if (this.rolled && Math.random() > (this.driving ? PATROLS.chased : PATROLS.chance)) return false
    const crew = Math.min(1 + waiting, level < 5 ? 2 : 3)
    if (!bustle.dispatch(x, z, crew, prey ? null : this.tactics.doorway(this.street, this.cops, level))) return false
    this.rounds.waiting -= crew - 1
    this.rolled = true
    return true
  }

  private send() {
    if (this.roll()) return true
    const { ground, stations } = this.world
    const living = this.hunts.filter(({ self }) => self.alive)
    const hunt = living.length > 1 ? living[Math.floor(Math.random() * living.length)] : living[0]
    if (!hunt) return false
    const { field, train, tactics } = hunt
    const [x, z] = hunt.at
    const fair = ([sx, sz]: Point) => {
      const away = Math.hypot(sx - x, sz - z)
      return living.every(({ at }) => Math.hypot(sx - at[0], sz - at[1]) > NEAREST) && away < FARTHEST && !field.solid(sx, sz) && field.distance(sx, sz) < Infinity
    }
    let near = this.street.filter(fair)
    if (!near.length) near = Array.from({ length: 90 }, (): Point => {
      const [turn, far] = [Math.random() * Math.PI * 2, NEAREST + Math.random() * (FARTHEST - NEAREST)]
      return [x + Math.sin(turn) * far, z + Math.cos(turn) * far]
    }).filter(fair)
    if (!near.length) return false
    const shuffled = near.map((spot) => ({ spot, order: Math.random() })).sort((a, b) => a.order - b.order)
    const station = Math.random() < FROM_STATION ? stations.filter((at) => fair(at) && !field.clear(at[0], at[1], x, z) && !(train.size >= FORMED && train.ahead(at))) : []
    const others = this.cops.filter((other) => other.standing && !other.post).map(({ position }): Point => [position.x, position.z])
    const hidden = shuffled.filter(({ spot }) => Math.hypot(spot[0] - x, spot[1] - z) > EXPOSED || !field.clear(spot[0], spot[1], x, z))
    const open = hidden.length ? hidden : shuffled
    const back = train.size < FORMED ? [] : open.filter(({ spot }) => !train.ahead(spot))
    const [sx, sz] = station[0] ?? tactics.from(back.length ? back : open, this.cops, this.rounds.level).slice(0, CHOICES).map(({ spot }) => ({ spot, wide: clearance([x, z], spot, others) })).sort((a, b) => b.wide - a.wide)[0].spot
    const cop = this.enlist()
    if (!cop) return false
    cop.arrive(sx, ground.floor(sx, sz), sz, hunt.seat)
    return true
  }

  private take(harm: Harm, share = 1, from: THREE.Vector3 | null = null) {
    if (this.safe > 0 || this.down) return
    if (harm === 'baton') this.grace = this.rounds.wave.strike.grace
    this.calm = 0
    const lost = this.pockets.suffer(harm, share)
    if (lost >= JOLT) this.spit()
    this.hurt = Math.max(this.hurt, Math.min(1, 0.35 + lost / 50))
    this.wounds = [...this.wounds.slice(-3), { from: from && from.clone(), lost, left: MARKED }]
    this.change = { icon: CAUSES[harm], amount: -lost, left: MARKED }
    if (!STEADY) this.world.player.shake = Math.max(this.world.player.shake, lost / 18)
    const { gait, position } = this.world.player
    gait.struck(from ? position.x - from.x : 0, from ? position.z - from.z : 0, 0.25 + lost / 40)
    if (this.browsing) this.browse(false)
    sounds.hurt(harm)
    if (this.pockets.health > 0) return
    if (this.pockets.rise()) {
      this.safe = 3
      for (const cop of this.cops) if (cop.standing) cop.stagger(3)
      this.say('Revived', 'revive')
      sounds.rise()
      return
    }
    if (this.link) return this.fall()
    this.lose()
  }

  lose() {
    this.rounds.end()
    sounds.engine(null)
    sounds.over()
    this.firing = false
    this.world.player.keys.clear()
    this.world.player.frozen = true
  }

  get loose() {
    return this.world.player.loose
  }

  punch() {
    this.spit()
    if (this.stopped || this.down || this.driving || this.meal || this.swing > 0 || this.claymores.busy) return
    const { player } = this.world
    const { melee } = this.pockets
    const quiet = this.mark
    this.stow()
    this.queue = 0
    this.lowered = this.shown
    this.swing = this.long = SWING
    this.unmask()
    player.face()
    if (isHeavy(melee)) return this.heave(melee)
    sounds.swing()
    const facing = [-Math.sin(player.yaw), -Math.cos(player.yaw)]
    const hit = this.cops
      .filter((cop) => cop.standing)
      .map((cop) => ({ cop, dx: cop.position.x - player.position.x, dz: cop.position.z - player.position.z }))
      .map(({ cop, dx, dz }) => ({ cop, away: Math.hypot(dx, dz), ahead: dx * facing[0] + dz * facing[1] }))
      .filter(({ away, ahead }) => away < BLOWS[melee].reach && ahead > away * 0.4)
      .sort((a, b) => Number(b.cop === quiet) - Number(a.cop === quiet) || a.away - b.away)[0]
    if (!hit) return
    sounds.thud()
    this.effects.hit(hit.cop.position.clone().setY(hit.cop.position.y + 1.25))
    player.shake = 1.2
    if (hit.cop !== quiet && hit.cop.stops(new THREE.Vector3(facing[0], 0, facing[1]), 1.2, BLOWS[melee].damage)) {
      sounds.clang()
      return
    }
    if (hit.cop === quiet) this.say('Takedown', 'knife')
    this.wound(hit.cop, hit.cop === quiet ? Infinity : BLOWS[melee].damage, REWARD.melee, this.ray.clone().setY(0).normalize().multiplyScalar(0.7), hit.cop.position.clone().setY(hit.cop.position.y + 1.25))
  }

  private attack() {
    const { pockets } = this
    const { player, camera, scene } = this.world
    const gun = pockets.held
    if (!gun) {
      this.firing = false
      this.punch()
      return
    }
    const shot = SHOTS[gun]
    if (this.loading && pockets.loaded[gun]) this.loading.finish()
    if (this.loading || this.meal || this.swing > 0 || this.throwing > 0) return
    player.face()
    if (!shot.auto) this.firing = false
    if (!pockets.loaded[gun]) {
      this.queue = 0
      this.wait = 0.25
      sounds.empty()
      this.reload()
      return
    }
    if (shot.burst) this.queue = this.queue > 0 ? this.queue - 1 : shot.burst - 1
    this.wait = Math.max(this.wait, -0.02) + (this.queue > 0 ? shot.gap ?? 0.055 : shot.wait) * (pockets.perks.has('rapid') ? 0.67 : 1)
    pockets.loaded[gun]--
    if (isOdd(gun)) return this.shed(gun as Dart)
    this.unmask()
    const quiet = pockets.fitted(gun, 'suppressor')
    sounds.shot(gun, quiet)
    if (quiet) this.hush()
    else this.din(HEARD)
    camera.updateMatrixWorld()
    this.lift()
    this.drawn = gun
    this.since = 0
    this.spent = false
    this.pose(this.world.person)
    const model = this.guns[gun]
    model.body.updateMatrixWorld(true)
    const muzzle = model.body.localToWorld(this.smith.muzzle(gun, pockets.parts[gun]))
    camera.getWorldDirection(this.ray)
    this.effects.muzzle(muzzle, this.ray, shot.kick > 0.025 && !quiet)
    this.flash.position.copy(muzzle)
    this.flash.intensity = Math.min(34, (model.long ? 20 : 6) + shot.kick * 160) * (quiet ? 0.08 : 1)
    this.burst.position.copy(muzzle).addScaledVector(this.ray, 0.05)
    this.burst.material.rotation = Math.random() * 6
    this.burst.scale.setScalar((model.long ? 0.34 : 0.24) + shot.kick * 3)
    this.burst.scale.multiplyScalar((1 - player.zoom * 0.45) * (0.8 + Math.random() * 0.5) * (quiet ? 0.3 : 1))
    let rang = false
    const hits = new Map<Cop, { damage: number; head: boolean; spot: THREE.Vector3 }>()
    if (shot.launch) this.launch(gun, muzzle, shot.launch)
    for (let i = 0; i < (shot.launch ? 0 : shot.pellets); i++) {
      camera.getWorldDirection(this.ray)
      this.side.randomDirection().multiplyScalar(shot.spread * Math.random() * (shot.pellets > 1 ? 1 - player.zoom * 0.35 : this.steady))
      this.ray.add(this.side).normalize()
      const passed = new Set<Cop>()
      let end = 0
      for (let k = 0; k < (shot.pierce ?? 1); k++) {
        const { cop, away, head, wall, local } = this.along(camera.position, this.ray, shot.reach, passed)
        end = away
        const at = camera.position.clone().addScaledVector(this.ray, away)
        if (wall) this.effects.impact(at.addScaledVector(this.ray, -0.12))
        if (!k) this.fleet.shot(camera.position, this.ray, away, pockets.force(gun), this.world.bustle)
        if (local) {
          this.effects.hit(at)
          this.strike(local, this.ray)
        }
        if (!cop) break
        passed.add(cop)
        const force = pockets.force(gun)
        if (cop.stops(this.ray, at.y - cop.position.y, force) && (shot.pierce ?? 1) < 5) {
          this.effects.impact(at.addScaledVector(this.ray, -0.5))
          if (!rang) sounds.clang()
          rang = true
          break
        }
        this.effects.hit(at)
        const hit = hits.get(cop) ?? { damage: 0, head: false, spot: at.clone() }
        hits.set(cop, { damage: hit.damage + force * (head ? 2.5 : 1), head: hit.head || head, spot: head && !hit.head ? at.clone() : hit.spot })
      }
      if (i % 3 === 0) this.trace(muzzle, camera.position.clone().addScaledVector(this.ray, end), pockets.tuned.has(gun) ? '#ff9a1f' : '#ffe2a8')
    }
    camera.getWorldDirection(this.ray)
    this.link?.tell({ do: 'bang', gun, quiet, from: three(muzzle), to: three(camera.position.clone().addScaledVector(this.ray, Math.min(shot.reach, 60))) }, EVERYONE)
    for (const [cop, { damage, head, spot }] of hits) this.wound(cop, damage, head ? REWARD.head : REWARD.kill, this.ray.clone().setY(0).normalize().multiplyScalar(Math.min(4.5, 0.4 + damage / 260)).setY(shot.pellets > 1 && damage > 250 ? 1.6 : 0), spot)
    this.jolt = 1
    player.feel.fire(shot.kick, model.long)
    this.weight.jolt(shot.kick, model.long)
    player.pitch = Math.max(-0.6, player.pitch - shot.kick * 0.3)
    player.yaw += (Math.random() - 0.5) * shot.kick * 0.5
    player.shake = Math.max(player.shake, shot.kick * 7)
    if (!pockets.loaded[gun]) {
      this.queue = 0
      this.locked = this.locks(gun)
      if (shot.feed === 'clip') sounds.ping()
    }
    scene.updateMatrixWorld()
  }

  private odd(delta: number) {
    const { pockets, saw } = this
    const { held } = pockets
    const { player } = this.world
    const busy = Boolean(this.loading || this.meal) || this.swing > 0 || this.throwing > 0 || this.drawn !== held
    if (held === 'bow') {
      const ready = !busy && pockets.loaded.bow > 0
      if (!ready) {
        if (this.firing && !busy) this.reload()
        if (this.firing && !busy && !pockets.spare.bow) {
          this.firing = false
          sounds.empty()
        }
        this.taut = 0
        this.loosed = false
        return true
      }
      if (this.loosed && looses(this.taut)) {
        pockets.loaded.bow--
        this.shed('bow', this.taut)
        this.taut = 0
      } else if (this.firing && this.wait <= 0) {
        if (!this.taut) sounds.creak()
        player.face()
        this.drawn = held
        this.taut = pulled(this.taut, delta, pockets.perks.has('rapid'))
      } else this.taut = Math.max(0, this.taut - delta * 4)
      this.loosed = false
      return true
    }
    this.taut = 0
    if (held !== 'chainsaw') {
      saw.stop()
      return false
    }
    if (!busy && !saw.running && pockets.loaded.chainsaw && this.raise >= 1) this.loading = new Reload({ feed: 'cord', time: CORD, count: 0, empty: false, racks: null })
    if (this.firing && !busy && !pockets.loaded.chainsaw) {
      if (pockets.spare.chainsaw) this.reload()
      else {
        this.firing = false
        sounds.empty()
      }
      return true
    }
    if (this.firing && !busy) player.face()
    const { burnt, bites } = saw.cut(delta, this.firing && !busy, pockets.loaded.chainsaw, SHOTS.chainsaw.wait * (pockets.perks.has('rapid') ? 0.67 : 1))
    pockets.loaded.chainsaw -= burnt
    if (saw.running) this.roar(delta)
    const near = this.within(SHOTS.chainsaw.reach, 0.55)
    saw.biting &&= near.length > 0
    if (!saw.biting || !bites) return true
    const way = this.ray.clone().setY(0).normalize()
    for (const cop of near.slice(0, 2)) {
      const spot = cop.position.clone().setY(cop.position.y + 1.1 + Math.random() * 0.3)
      this.effects.hit(spot)
      if (cop.stops(way, 1.2, pockets.force('chainsaw') * bites)) {
        sounds.clang()
        continue
      }
      cop.stagger(0.22)
      this.wound(cop, pockets.force('chainsaw') * bites, REWARD.kill, way.clone().multiplyScalar(0.3), spot)
    }
    player.shake = Math.max(player.shake, 0.35)
    return true
  }

  private roar(delta: number) {
    const { player } = this.world
    this.growl -= delta
    if (this.growl > 0) return
    this.growl = 0.5
    if (!this.firing) return this.rouse(player.position, IDLING)
    this.din(NOISE.chainsaw)
  }

  private din(range: number) {
    const { player, bustle } = this.world
    this.unmask()
    this.unseen = Math.min(this.unseen, 1)
    this.known = [player.position.x, player.position.z]
    this.rouse(player.position, range)
    if (bustle.scare(player.position.x, player.position.z, Math.min(EARSHOT, range))) this.call()
    this.panic()
  }

  private hush() {
    const { player, bustle } = this.world
    if (this.cops.some((cop) => cop.standing && cop.position.distanceTo(player.position) < QUIET)) return this.din(QUIET)
    if (bustle.scare(player.position.x, player.position.z, QUIET)) this.call()
    this.panic()
  }

  private within(reach: number, cone: number) {
    const { position, yaw } = this.world.player
    const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)]
    return this.cops
      .filter((cop) => cop.standing)
      .map((cop) => ({ cop, dx: cop.position.x - position.x, dz: cop.position.z - position.z }))
      .map(({ cop, dx, dz }) => ({ cop, away: Math.hypot(dx, dz), ahead: dx * fx + dz * fz }))
      .filter(({ away, ahead }) => away < reach && ahead > away * cone)
      .sort((a, b) => a.away - b.away)
      .map(({ cop }) => cop)
  }

  private shed(gun: Dart, draw = 1) {
    this.undress()
    const { camera, player, person } = this.world
    const { pockets } = this
    const { speed } = FLIGHT[gun]
    const { spread, kick, wait } = SHOTS[gun]
    const push = gun === 'bow' ? power(draw) : { speed: 1, force: 1 }
    camera.updateMatrixWorld()
    this.lift()
    this.pose(person)
    const { body, muzzle, long } = this.guns[gun]
    body.updateMatrixWorld(true)
    const from = body.localToWorld(muzzle.clone())
    camera.getWorldDirection(this.ray)
    this.side.randomDirection().multiplyScalar(spread * Math.random() * this.steady)
    this.ray.add(this.side).normalize()
    const { away } = this.along(camera.position, this.ray, 120, new Set())
    const aim = camera.position.clone().addScaledVector(this.ray, Math.max(4, away)).sub(from)
    aim.y += (FLIGHT[gun].drop * (Math.min(28, aim.length()) / speed) ** 2) / 2
    this.darts.shoot(gun, from, aim, speed * push.speed, pockets.force(gun) * push.force)
    sounds.shot(gun)
    this.since = 0
    this.spent = true
    this.wait = Math.max(this.wait, gun === 'bow' ? wait : 0)
    player.feel.fire(kick, long)
    player.shake = Math.max(player.shake, kick * 9)
    if (NOISE[gun]) this.din(NOISE[gun])
  }

  private stick(delta: number) {
    const people = this.world.bustle.locals.people
    for (const { kind, who, at, way, force } of this.darts.update(delta, [...this.cops, ...people])) {
      const flat = way.clone().setY(0).normalize()
      if (!who) {
        sounds.lodge(at, kind)
        this.effects.impact(at.clone().addScaledVector(way, -0.08))
        continue
      }
      this.effects.hit(at)
      if (!(who instanceof Cop)) {
        this.strike(who, flat)
        continue
      }
      const high = at.y - who.position.y
      if (who.stops(way, high, force)) {
        this.darts.bounce(who)
        sounds.clang()
        continue
      }
      this.wound(who, force * (high > 1.52 ? 2.5 : 1), high > 1.52 ? REWARD.head : REWARD.kill, flat.multiplyScalar(kind === 'nailgun' ? 0.4 : 1.4), at)
    }
  }

  private heave(melee: Heavy) {
    const { long, lands } = BLOW[melee]
    this.swing = this.long = long
    this.landing = long - lands
    this.halted = 0
    this.strokes++
    sounds.heave(melee)
  }

  private heaved(delta: number) {
    const held = Math.min(this.halted, delta)
    this.halted -= held
    this.swing = Math.max(0, this.swing - delta + held)
    if (!this.landing || this.swing > this.landing) return
    this.landing = 0
    const { melee } = this.pockets
    if (this.stopped || this.driving || !isHeavy(melee)) return
    const { reach, cone, many, pause, shake, push, flings } = BLOW[melee]
    const { player } = this.world
    const quiet = this.mark
    const near = this.within(reach, cone)
    const struck = [...near.filter((cop) => cop === quiet), ...near.filter((cop) => cop !== quiet)].slice(0, many)
    if (!struck.length) return
    const { damage } = BLOWS[melee]
    const way = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw))
    this.halted = pause
    player.shake = Math.max(player.shake, shake)
    sounds.heavy(melee)
    for (const cop of struck) {
      const spot = cop.position.clone().setY(cop.position.y + (melee === 'guitar' ? 1.6 : 1.25))
      this.effects.hit(spot)
      if (cop !== quiet && cop.stops(way, 1.2, damage * 2)) {
        sounds.clang()
        continue
      }
      if (cop === quiet) this.say('Takedown', 'knife')
      this.wound(cop, cop === quiet ? Infinity : damage, REWARD.melee, way.clone().multiplyScalar(push), spot)
      if (flings) cop.bowl(melee === 'golf' ? 'over' : 'knock', flings, [way.x, way.z])
    }
  }

  private get stroke() {
    return this.stroked(0)
  }

  private stroked(early: number) {
    const { melee } = this.pockets
    if (!isHeavy(melee)) return null
    if (this.swing <= 0) return GUARD[melee]
    const kinds = SWINGS[melee]
    return swung(kinds[this.strokes % kinds.length], Math.min(1, 1 - this.swing / this.long + early))
  }

  private get swept() {
    return this.sweep(0)
  }

  private sweep(early: number) {
    const { melee } = this.pockets
    return isHeavy(melee) ? Math.max(-1, Math.min(1, (this.stroked(early)!.body[1] - GUARD[melee].body[1]) * 3)) : 0
  }

  private placed(person: Person, { body, eye }: { body: Way; eye: Way }, ahead: THREE.Vector3, left: THREE.Vector3) {
    const { camera, player } = this.world
    const up = new THREE.Vector3(0, 1, 0)
    const middle = person.shoulder('R', new THREE.Vector3()).lerp(person.shoulder('L', new THREE.Vector3()), 0.5)
    const at = middle.addScaledVector(ahead, body[0]).addScaledVector(left, body[1]).addScaledVector(up, body[2])
    if (player.eyes < 0.01) return at
    const side = new THREE.Vector3().crossVectors(up, this.ray).normalize()
    const over = new THREE.Vector3().crossVectors(this.ray, side)
    return at.lerp(camera.position.clone().addScaledVector(this.ray, eye[0]).addScaledVector(side, eye[1]).addScaledVector(over, eye[2]), player.eyes)
  }

  private aimed(way: Way, ahead: THREE.Vector3, left: THREE.Vector3, firm = this.world.player.eyes) {
    const front = ahead.clone().lerp(this.ray, firm).normalize()
    const side = left.clone().lerp(new THREE.Vector3(front.z, 0, -front.x).normalize(), firm).normalize()
    return front.clone().multiplyScalar(way[0]).addScaledVector(side, way[1]).addScaledVector(new THREE.Vector3().crossVectors(front, side), way[2]).normalize()
  }

  private get dip() {
    return this.pockets.held && this.swing > 0 ? dipped(this.long - this.swing, this.swing, isHeavy(this.pockets.melee) ? 0.15 : undefined) : 0
  }

  private get sheathing() {
    return this.pockets.held && this.swing > 0 ? sheathed(this.long - this.swing, this.swing) : 0
  }

  private sunk(at: THREE.Vector3) {
    const { camera, player } = this.world
    const over = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion)
    const deep = Math.max(0.08, at.clone().sub(camera.position).dot(over) + UNDER)
    return this.dip * deep * player.eyes
  }

  private hung(person: Person, melee: Melee) {
    const { left, ahead, at } = person.hips()
    const { at: [fore, side, high] } = HUNG[melee]
    return { at: at.addScaledVector(ahead, fore).addScaledVector(left, side).add(new THREE.Vector3(0, high, 0)), turn: resting(melee, ahead, left), ahead, left }
  }

  private stash(person: Person) {
    const { player } = this.world
    const { held, melee } = this.pockets
    for (const holder of Object.values(this.holders)) holder.visible = false
    if (!player.body.visible || player.eyes > 0.4) return
    const { at: grip, turn: rest } = this.hung(person, melee)
    const holder = this.holders[HUNG[melee].holder]
    if (holder) {
      holder.visible = true
      holder.position.copy(grip).add(new THREE.Vector3(0, HUNG[melee].along, 0).applyQuaternion(rest))
      const [way, { ahead }] = [new THREE.Vector3(0, 1, 0).applyQuaternion(rest), person.hips()]
      holder.quaternion.copy(basis(way, ahead))
    }
    if (!held) return
    const share = this.bared ? this.sheathing : 1
    if (isHeavy(melee)) {
      const { body, spot } = this.heavies[melee]
      body.visible = true
      if (!this.bared) body.quaternion.copy(rest)
      body.position.lerp(grip.sub(spot('rightGrip').position.clone().applyQuaternion(body.quaternion)), share)
      return
    }
    const item = this.blades[melee]
    const hand = item.parent!
    hand.updateWorldMatrix(true, false)
    item.updateMatrix()
    const [at, turn, size] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()]
    item.visible = true
    new THREE.Matrix4().multiplyMatrices(hand.matrixWorld, item.matrix).decompose(at, turn, size)
    const { ahead, left } = person.hips()
    const face = basis(new THREE.Vector3(0, 0, 1).applyQuaternion(turn), new THREE.Vector3(0, 1, 0).applyQuaternion(turn))
    const now = drawn(face, rest, ahead, left, share)
    const [blade, edge] = [new THREE.Vector3(0, 1, 0).applyQuaternion(now), new THREE.Vector3(0, 0, 1).applyQuaternion(now)]
    turn.setFromRotationMatrix(new THREE.Matrix4().makeBasis(edge.clone().cross(blade), edge, blade))
    new THREE.Matrix4().compose(at.lerp(grip, share), turn, size).premultiply(hand.matrixWorld.clone().invert()).decompose(item.position, item.quaternion, item.scale)
  }

  private rolling(blade: THREE.Vector3, ahead: THREE.Vector3, left: THREE.Vector3) {
    const leaving = this.long - this.swing > this.long / 2 && blade.dot(left) > 0
    return new THREE.Quaternion().setFromAxisAngle(ahead, this.dip * this.world.player.eyes * (leaving ? -ROLL : ROLL))
  }

  private swung(person: Person, melee: Heavy, ahead: THREE.Vector3, left: THREE.Vector3) {
    const { player } = this.world
    const { stride, breathing, pace } = player.feel
    const gait = Math.min(1, pace / 6)
    const busy = this.swing > 0
    const fresh = this.wielded !== melee
    if (fresh) this.glide.forget()
    this.wielded = melee
    const stroke = parted(this.glide.to(`${melee}${busy ? this.strokes : ''}`, listed(blended(this.stroke!, TROT[melee], busy ? 0 : this.rush)), this.lapse))
    const at = this.placed(person, stroke, ahead, left)
    at.addScaledVector(left, stride.side * (0.02 + this.rush * 0.03) * gait).y += stride.lift * (0.022 + this.rush * 0.03) * gait + breathing.lift * 0.003
    at.y -= this.sunk(at)
    at.addScaledVector(ahead, this.claymores.aside * -0.5).addScaledVector(left, this.claymores.aside * -0.5)
    const [blade, edge] = [this.aimed(stroke.blade, ahead, left), this.aimed(stroke.edge, ahead, left)]
    const roll = this.rolling(blade, ahead, left)
    for (const way of [blade, edge]) way.applyQuaternion(roll)
    const near = this.sheathing * (1 - player.eyes)
    if (near > 0) {
      const { at: grip, turn, ahead: fore, left: side } = this.hung(person, melee)
      at.lerp(grip, near)
      const now = drawn(basis(blade, edge), turn, fore, side, near)
      blade.set(0, 1, 0).applyQuaternion(now)
      edge.set(0, 0, 1).applyQuaternion(now)
    }
    wield(person, this.heavies[melee], { at, blade, edge, chest: person.chest(), steady: player.eyes > 0.5, delta: fresh ? null : this.lapse })
    if (this.throwing > 0) this.fling(person, 'L', ahead, left)
    person.settle(SETTLE * 4 * this.lapse)
    this.pass(person, melee, ahead, left, this.heavies[melee].body)
    this.clutch(person)
  }

  private handled(person: Person, held: Tool, ahead: THREE.Vector3, left: THREE.Vector3) {
    const { player, camera } = this.world
    const { eyes, feel } = player
    const zoom = this.sights.value
    const { loading, rush, since, clock, saw, pockets } = this
    const { tread: stride, breathing, pace } = feel
    const gait = Math.min(1, pace / 6)
    const hush = 1 - zoom * 0.85
    const fresh = this.wielded !== held
    if (fresh) this.glide.forget()
    this.wielded = held
    const drive = held !== 'chainsaw' || loading ? 0 : saw.biting ? 1 : this.firing ? 0.4 : 0
    this.thrust += (drive - this.thrust) * (1 - Math.exp(-this.lapse * (drive ? 11 : 6)))
    const { low, ready, aim, run } = HELD[held]
    const rest = blended(blended(blended(blended(low, ready, Math.max(eyes, this.ready)), aim, zoom), LUNGE, this.thrust), run, rush)
    const share = loading ? loading.clock / loading.plan.long : 0
    const work = loading ? worked(loading.job.feed as Feat, Math.min(1, share), rest) : null
    const wanted = this.glide.to(`${held}${Boolean(loading)}${eyes < 0.5 && this.ready > 0.5}`, [...listed(work?.stroke ?? rest), Math.max(eyes, this.ready)], this.lapse)
    const [stroke, firm] = [parted(wanted), wanted[12]]
    const up = new THREE.Vector3(0, 1, 0)
    const at = this.placed(person, stroke, ahead, left)
    const [blade, edge] = [this.aimed(stroke.blade, ahead, left, firm), this.aimed(stroke.edge, ahead, left, firm)]
    const kick = held === 'nailgun' ? Math.exp(-since * 26) : held === 'crossbow' ? Math.exp(-since * 11) * Math.min(1, since * 60) : 0
    const purr = saw.running ? (saw.biting ? 0.0042 : this.firing ? 0.0026 : 0.0013) : 0
    const lower = Math.max((1 - this.shown) ** 3, this.claymores.aside)
    at.addScaledVector(left, stride.side * (0.016 + rush * 0.02) * gait * hush + breathing.side * 0.002 * hush + Math.sin(clock * 151) * purr)
    at.y += stride.lift * (0.017 + rush * 0.02) * gait * hush + breathing.lift * 0.003 * hush - feel.dip * 0.15 + feel.sink * hush - lower * 0.42 + Math.sin(clock * 187 + 1) * purr
    at.addScaledVector(blade, -feel.back - kick * (held === 'nailgun' ? 0.02 : 0.03) + Math.sin(clock * 9) * 0.012 * this.thrust * Number(saw.biting))
    blade.addScaledVector(left, -feel.across * hush - feel.twist * 0.5 + Math.sin(clock * 131) * purr * 1.6).addScaledVector(up, feel.along * hush + feel.rise * (1 - zoom * 0.6) + kick * (held === 'nailgun' ? 0.035 : 0.03) * (1 - zoom * 0.5) - lower * 0.8)
    const pouch = (side: 'L' | 'R') => {
      const out = side === 'L' ? 1 : -1
      const spot = person.shoulder(side, new THREE.Vector3()).addScaledVector(ahead, 0.16).addScaledVector(left, out * 0.05).addScaledVector(up, -0.44)
      return spot.lerp(camera.position.clone().addScaledVector(this.ray, 0.26).addScaledVector(left, out * 0.2).addScaledVector(up, -0.46), eyes)
    }
    const hands = { L: between<Stop>(work?.L ?? [[0, 'home']], share), R: between<Stop>(work?.R ?? [[0, 'home']], share) }
    const model = prop(held)
    const things = [thingOf(hands.L), thingOf(hands.R)]
    for (const name of ['tool', 'round'] as const) model.part(name)?.traverse((piece) => (piece.visible = things.includes(name)))
    const load = model.part('load')
    if (load) load.visible = things.includes('load') || (held === 'nailgun' ? hands.L.from !== 'pouch' || hands.L.to !== 'pouch' : pockets.loaded[held] > 0)
    const handling = { at, blade, edge, chest: person.chest(), steady: eyes > 0.5, hands, pouch: { L: pouch('L'), R: pouch('R') } }
    const reaching = eyes > NEAR && this.arms.has(held, this.guns[held])
    if (reaching) {
      const away = { L: this.throwing > 0 ? this.lob(person, ahead, left) : null, R: null }
      reached(this.arms, held, model, handling, { model: this.guns[held], away, squeeze: this.squeezed(person, this.firing || since < 0.12, READY * player.zoom), busy: smooth(Math.min(1, 8 * share, 8 * (1 - share))), camera })
    } else {
      handle(person, held, model, handling)
      if (this.throwing > 0) this.fling(person, 'L', ahead, left)
      person.settle(SETTLE * 1.6 * this.lapse)
      this.pass(person, held, ahead, left, model.body)
    }
    this.clutch(person)
  }

  private squeezed(person: Person, pulled: boolean | number, rest: number) {
    person.squeeze += (Math.max(Number(pulled), rest) - person.squeeze) * (1 - Math.exp(-this.lapse * (pulled ? 38 : 9)))
    return person.squeeze
  }

  private get pulled() {
    return this.taut > 0 ? this.taut * (2 - this.taut) : 0
  }

  private nocked(person: Person, ahead: THREE.Vector3, left: THREE.Vector3) {
    const { player, camera } = this.world
    const { tread: stride, breathing, pace, across, along, back, rise, dip, sink } = player.feel
    const gait = Math.min(1, pace / 6)
    const model = this.guns.bow
    const { loading, since, rush } = this
    const { low, drawn, run, cheek, rest, quiver, arc } = ARCHER
    const empty = !this.pockets.loaded.bow && !this.taut
    const target = this.taut > 0 ? Math.min(1, this.taut * 2.4) : empty && since < 0.32 ? 1 : 0
    this.poise += (target - this.poise) * (1 - Math.exp(-this.lapse * (target ? 13 : 6)))
    const ease = this.poise
    const mix = (from: Way, to: Way, share: number) => from.map((value, axis) => value + (to[axis] - value) * share) as Way
    const tremble = this.taut >= 1 ? 0.0016 : 0
    const at = this.placed(person, { body: mix(mix(low.body, run.body, rush), drawn.body, ease), eye: mix(mix(low.eye, run.eye, rush), drawn.eye, ease) }, ahead, left)
    const lower = (1 - this.shown) ** 3
    at.addScaledVector(left, stride.side * (0.016 + rush * 0.02) * gait + Math.sin(this.clock * 31) * tremble).y += stride.lift * (0.018 + rush * 0.02) * gait * (1 - ease) + breathing.lift * 0.003 - lower * 0.6 - dip * 0.12 + sink + Math.sin(this.clock * 23) * tremble
    at.addScaledVector(this.ray, -back).addScaledVector(ahead, this.claymores.aside * -0.7).addScaledVector(left, this.claymores.aside * 0.4)
    const { spot, part } = prop('bow')
    const nock = spot('nockFree').position.clone().lerp(spot('nockDrawn').position, this.pulled)
    const load = part('load')!
    const cant = low.cant + (drawn.cant - low.cant) * ease + rush * run.cant * (1 - ease)
    const toward = this.ray.clone().lerp(ahead.clone().multiplyScalar(0.8).setY(-0.35), (1 - ease) * 0.4).addScaledVector(left, -across - rush * 0.3 * (1 - ease)).normalize()
    toward.y += along + rise * 0.6
    const up = new THREE.Vector3(0, 1, 0)
    const from = player.eyes > 0.5 ? camera.position : person.shoulder('R', new THREE.Vector3())
    const point = ({ body, eye }: { body: Way; eye: Way }) => {
      const way = player.eyes > 0.5 ? eye : body
      return ahead.clone().multiplyScalar(way[0]).addScaledVector(left, way[1]).addScaledVector(up, way[2]).add(from)
    }
    const string = archery(person, model, { at, toward: toward.normalize(), cant, steady: player.eyes > 0.5 }, nock)
    const loose = point(cheek).lerp(point(rest), smooth(Math.min(1, Math.max(0, (since - 0.16) / 0.5))))
    const { from: start, to: end, share } = loading?.job.feed === 'quiver' ? between(loading.plan.right, loading.clock) : { from: null, to: null, share: 0 }
    const reaching = start === 'home' && end === 'pouch'
    const spotted = start === 'home' && end === 'home' ? string : start === null ? (empty ? loose : string) : reaching ? loose.lerp(point(quiver), share) : point(quiver).lerp(string, end === 'home' ? share : 0)
    if (end === 'home' && start === 'pouch') spotted.add(point(arc).sub(from).multiplyScalar(Math.sin(share * Math.PI)))
    const gone = start === null ? Number(empty) : reaching || end === 'pouch' ? 1 : start === 'home' ? 0 : 1 - share
    const flat = spotted.clone().sub(from)
    const view = player.eyes > 0.5
    if (view !== this.viewed) this.stringing.forget()
    this.viewed = view
    const [ax, lx, ux, off] = this.stringing.to(start ?? (empty ? 'loose' : 'string'), [flat.dot(ahead), flat.dot(left), flat.y, gone], this.lapse)
    const hand = off < 0.001 ? string : ahead.clone().multiplyScalar(ax).addScaledVector(left, lx).addScaledVector(up, ux).add(from)
    const carrying = loading?.carrying === 'round'
    load.visible = !empty || carrying
    load.rotation.set(0, 0, 0)
    if (view && this.arms.has('bow', model)) {
      stood(model.body, at, toward, cant)
      const away = { L: null, R: this.throwing > 0 ? this.lob(person, ahead, left, 'R') : null }
      const carried = strung(this.arms, { model, away, squeeze: 0, camera }, hand, Math.max(0, Math.min(1, off)), carrying)
      if (carrying) {
        load.position.copy(carried.at)
        load.quaternion.copy(carried.turn)
      }
      this.clutch(person)
      return
    }
    plucked(person, model, hand, Math.max(0, Math.min(1, off)))
    if (this.throwing > 0) this.fling(person, 'R', ahead, left)
    if (carrying) {
      load.position.copy(model.body.worldToLocal(person.palm('R')))
      load.rotation.set(-0.9 * off, 0.35 * off, 0)
    }
    person.settle(SETTLE * this.lapse)
    this.clutch(person)
  }

  private bide(held: Odd | null) {
    const seconds = this.lapse
    this.turn += this.saw.running ? seconds * (this.firing ? 41 : 6) : 0
    if (!held) return
    const { loading, pockets, since } = this
    const travel = loading ? level(loading.plan.travel, loading.clock) : 0
    const hum = Math.exp(-since * 13) * Math.cos(since * 120) * 0.05
    const strung = held === 'bow' ? this.pulled || (pockets.loaded.bow ? 0 : hum) : loading?.job.feed === 'span' ? travel : pockets.loaded[held] ? 1 : since < 0.03 ? 1 - since / 0.03 : hum * 0.5
    this.guns[held].rig!({ draw: strung, cord: held === 'chainsaw' ? travel : 0, spin: this.turn, squeeze: Math.max(0, 1 - since / 0.25) })
  }

  private get prize() {
    const { box, pockets } = this
    const prize = box.state === 'shut' ? pockets.prize(box.luck) : box.prize
    return prize === 'uniform' ? [] : [prize]
  }

  needs() {
    const { box, pockets, world: { player, shops } } = this
    const { x, z } = player.position
    const { near, far } = around(shops, [x, z])
    const close = box.close(x, z) ? [...this.prize, ...box.hand] : []
    return { near: [...pockets.guns, ...near, ...close], far: [...this.prize, ...box.hand, ...far] }
  }

  retire(gun: Gun) {
    if (isOdd(gun) || this.armory.knows(gun) || this.pockets.guns.includes(gun)) return
    if (this.rack.has(gun)) {
      const { body } = this.guns[gun]
      this.smith.strip(gun)
      body.removeFromParent()
      this.unracked(body)
    }
    this.box.drop(gun)
    this.gilt.delete(gun)
    this.rack.drop(gun)
    free(gun)
    this.arms.free(gun)
  }

  arm(seconds = 0) {
    const { box, pockets } = this
    const wanted = new Set<Arm>([...pockets.guns, ...this.darts.out])
    if (isHeavy(pockets.melee)) wanted.add(pockets.melee)
    const { x, z } = this.world.player.position
    if (box.close(x, z)) for (const gun of this.prize) wanted.add(gun)
    for (const good of this.shelf) for (const arm of [good.gun, good.melee]) if (arm && ((this.browsing && good === this.good && arm === good.gun) || isOdd(arm) || isHeavy(arm))) wanted.add(arm as Arm)
    for (const { self } of this.link?.mates() ?? []) if (self.gun && Object.hasOwn(SHOTS, self.gun)) wanted.add(self.gun as Arm)
    for (const { on, part, thrown } of this.shelf) {
      if (on && part) this.smith.fetch(on, [part])
      if (thrown === 'claymore') this.claymores.fetch()
    }
    this.smith.dress(pockets.guns, pockets.parts, this.loading ? this.drawn : null).forEach((gun) => this.smith.gild(gun, pockets.tuned.has(gun)))
    this.armory.update(wanted, this.loading ? this.drawn : this.swing > 0 && isHeavy(pockets.melee) ? pockets.melee : null, seconds)
  }

  private refit(gun: Arm) {
    if (isHeavy(gun)) return reforge(gun)
    if (isOdd(gun) && gun !== 'chainsaw') this.darts.forget(gun)
    this.smith.strip(gun)
    const clean = refit(gun)
    const gold = this.pockets.tuned.has(gun)
    this.smith.gild(gun, gold)
    if (gold) this.gilt.add(gun)
    else this.gilt.delete(gun)
    this.box.renew(gun)
    clean()
  }

  private finish() {
    const { tuned } = this.pockets
    for (const gun of new Set([...tuned, ...this.gilt])) {
      if (tuned.has(gun) === this.gilt.has(gun)) continue
      this.smith.gild(gun, tuned.has(gun))
      if (tuned.has(gun)) this.gilt.add(gun)
      else this.gilt.delete(gun)
    }
  }

  private launch(gun: Gun, muzzle: THREE.Vector3, { speed, drop, reach }: { speed: number; drop: number; reach: number }) {
    const { camera } = this.world
    const { body } = this.guns[gun]
    const { away } = this.along(camera.position, this.ray, 120, new Set())
    const aim = camera.position.clone().addScaledVector(this.ray, Math.max(away, reach)).sub(muzzle)
    aim.y += (drop * (aim.length() / speed) ** 2) / 2
    this.throws.launch(gun, muzzle, aim.normalize(), speed, drop)
    this.link?.tell({ do: 'launch', gun, from: three(muzzle), toward: three(aim) }, EVERYONE)
    if (SHOTS[gun].voice !== 'rocket') return
    const rear = new THREE.Vector3(0, 0, -1).transformDirection(body.matrixWorld)
    this.effects.backblast(body.localToWorld(new THREE.Vector3(0, 0.086, gun === 'rpg7' ? -0.46 : -0.7)), rear)
  }

  private get worked() {
    const { held, perks } = this.pockets
    return held ? this.since / Math.min(1, SHOTS[held].wait * (perks.has('rapid') ? 0.62 : 0.92)) : 9
  }

  private get travel() {
    const { held } = this.pockets
    if (!held) return 0
    const { style } = this.guns[held]
    if (this.locked) return 1
    if (this.loading) return level(this.loading.plan.travel, this.loading.clock)
    if (style === 'slide' || style === 'gas' || style === 'toggle') return Math.max(0, 1 - this.since / 0.075)
    if (style === 'break' || style === 'revolver' || style === 'tube') return 0
    if (style === 'lever') return level(LEVERED.travel, this.worked)
    if (style === 'bolt') return level(BOLTED.travel, this.worked)
    const share = (this.since - 0.22) / Math.min(0.62, SHOTS[held].wait * 0.62)
    return share > 0 && share < 1 ? Math.sin(share * Math.PI) ** 0.7 : 0
  }

  private away(person: Person, side: 'L' | 'R', model: Model, ahead: THREE.Vector3, left: THREE.Vector3): Away | null {
    const track = this.loading ? this.loading.plan[side === 'L' ? 'left' : 'right'] : side === 'R' && model.style === 'bolt' ? BOLTED.right : side === 'R' && model.style === 'lever' ? LEVERED.right : null
    if (!track) return null
    const { from, to, raw } = between(track, this.loading ? this.loading.clock : this.worked)
    if (from === 'home' && to === 'home') return null
    const share = paced(from, to, raw)
    const { camera, player } = this.world
    const { body, poses, action } = model
    const reach = (spot: Spot, other: Spot) => {
      const found = poses[spot] ?? poses[other] ?? poses.pulled ?? poses.under ?? poses.port ?? poses.breech
      if (!found) return null
      const { at, along, across, rides } = found
      const frame = rides === 'action' && action ? action : body
      const local = at.clone()
      const lug = this.loading?.plan.manner?.lug
      if (lug && poses.mag && (spot === 'mag' || spot === 'pulled')) {
        const lean = level(this.loading!.plan.lean!, this.loading!.clock)
        const pivot = new THREE.Vector3(0, ...lug)
        local.sub(poses.mag.at).add(poses.mag.at.clone().sub(pivot).applyAxisAngle(X, lean)).add(pivot)
        return { at: body.localToWorld(local), along: along.clone().applyAxisAngle(X, lean).transformDirection(body.matrixWorld), across: across.clone().applyAxisAngle(X, lean).transformDirection(body.matrixWorld) }
      }
      if (rides === 'action' && action) local.sub(action.userData.rest as THREE.Vector3)
      const world = { at: frame.localToWorld(local), along: along.clone().transformDirection(frame.matrixWorld), across: across.clone().transformDirection(frame.matrixWorld) }
      if (spot !== 'pouch') return world
      const out = side === 'L' ? 1 : -1
      world.at.copy(person.shoulder(side, new THREE.Vector3())).addScaledVector(ahead, 0.16).addScaledVector(left, out * 0.05).setY(world.at.y - 0.02)
      world.at.y = person.shoulder(side, new THREE.Vector3()).y - 0.44
      const dive = this.loading?.dive ?? null
      const [deep, wide, down] = dive === null ? [0.3, 0.2, -0.5] : this.loading?.job.feed === 'belt' ? [0.46, 0.25, -0.21 - 0.33 * dive] : [0.44, 0.27, -0.31 - 0.2 * dive]
      if (player.eyes > 0) world.at.lerp(camera.position.clone().addScaledVector(this.ray, deep).addScaledVector(left, out * wide).add(new THREE.Vector3(0, down, 0)), player.eyes)
      return world
    }
    const [a, b] = [reach(from === 'home' ? to : from, to), reach(to === 'home' ? from : to, from)]
    if (!a || !b) return null
    const carrying = this.loading?.side === side ? this.loading.carrying : null
    const clasp = !this.loading ? 0 : carrying === 'mag' || carrying === 'round' ? 1 : GRABS.has(to) ? (GRABS.has(from) ? 1 : closing(raw)) : GRABS.has(from) ? letting(raw) : 0
    const turn = facing(a).slerp(facing(b), share)
    const fist = clutch(poses, from, to, raw, carrying === 'mag' ? poses.mag?.grip ?? null : carrying === 'round' ? model.clasp?.grip ?? null : null)
    const bow = from === 'home' || to === 'home' || from === to || SHORT.has(from + to) || (model.style === 'tube' && from === 'pulled') ? 0 : bowed(share, a.at.distanceTo(b.at))
    const over = Number(LIDDED.has(from === 'home' ? to : from)) * (1 - share) + Number(LIDDED.has(to === 'home' ? from : to)) * share
    const flipped = side === 'L' ? this.flipped : null
    const roll = flipped?.roll
    const found = { clasp, fist, over, roll, at: a.at.lerp(b.at, share).addScaledVector(left, side === 'L' ? bow : -bow).setY(a.at.y - bow * 0.5), along: new THREE.Vector3(1, 0, 0).applyQuaternion(turn), across: new THREE.Vector3(0, 1, 0).applyQuaternion(turn), share: from === 'home' ? share : to === 'home' ? 1 - share : 1 }
    if (flipped?.ahead || roll) this.smith.roll(this.pockets.held!, flipped!, found)
    return found
  }

  private get flipped() {
    return this.loading ? flipping(this.loading.job, this.loading.clock, this.loading.carrying !== 'mag') : { spin: 0, roll: 0, ahead: 0, above: 0 }
  }

  private cocking(gun: Gun, model: Model) {
    if (!this.loading || this.loading.plan.handled || !this.arms.has(gun, model)) return 0
    const { from, to, share } = between(this.loading.plan.left, this.loading.clock)
    return Number(COCKS.has(from)) * (1 - share) + Number(COCKS.has(to)) * share
  }

  private lidding({ plan, clock }: Reload) {
    const { from, to, share } = between(plan.left, clock)
    return Number(LIDDED.has(from)) * (1 - share) + Number(LIDDED.has(to)) * share
  }

  private join(person: Person, left: THREE.Vector3): Away | null {
    const share = this.drawn === this.pockets.held && !this.stowed ? joining(this.shown) : 0
    if (share <= 0) return null
    const { camera, player } = this.world
    const up = new THREE.Vector3(0, 1, 0)
    const low = person.shoulder('L', new THREE.Vector3()).addScaledVector(this.ray, 0.24).addScaledVector(up, -0.36)
    const near = camera.position.clone().addScaledVector(this.ray, 0.3).addScaledVector(left, 0.17).addScaledVector(up, -0.36)
    return { at: low.lerp(near, player.eyes), along: this.ray.clone().addScaledVector(up, 0.35).addScaledVector(left, -0.3).normalize(), across: up, share }
  }

  private carry(person: Person, gun: Gun) {
    const { body, mag, rounds, round, strip, poses, action, style, clasp, port, tips } = this.guns[gun]
    const carrying = this.loading?.carrying ?? null
    const past = (name: string) => this.loading !== null && this.loading.clock > (this.loading.plan.beats.find(([, beat]) => beat === name)?.[0] ?? Infinity)
    const { feed } = this.loading?.job ?? SHOTS[gun]
    const side = this.loading?.side ?? 'L'
    if (mag) {
      const shown = style === 'tube' || feed === 'clip' ? carrying === 'mag' || (this.pockets.loaded[gun] > 0 && carrying !== 'nothing') : carrying !== 'nothing'
      mag.visible = shown
      mag.position.set(0, 0, 0)
      mag.rotation.set(0, 0, 0)
      const plan = this.loading?.plan
      if (plan?.slide && carrying === null && !past('drop')) mag.position.set(...plan.manner!.falls).multiplyScalar(level(plan.slide, this.loading!.clock) * SLIPS)
      if (carrying === 'mag' && poses.mag) {
        const palm = body.worldToLocal(this.palm(person, side))
        if (plan?.manner?.lug) mag.rotation.x = level(plan.lean!, this.loading!.clock)
        if (tips) mag.rotation.x = tips * Math.min(1, palm.distanceTo(poses.mag.at) / TIPPING)
        if (!this.smith.swing(gun, palm, this.flipped)) mag.position.copy(palm).sub(poses.mag.at.clone().applyAxisAngle(X, mag.rotation.x))
      }
    }
    this.smith.refill(gun, !this.pockets.turned.has(gun) || past('fresh'))
    if (rounds) rounds.visible = this.pockets.loaded[gun] > 0 || past('fresh')
    for (const item of [round, strip]) {
      if (!item) continue
      const lean = feed === 'break' && action ? action.rotation.x : 0
      const chamber = CHAMBER[gun]
      const seated = chamber && action && past('in') && !past('close')
      item.visible = seated || (carrying === 'round' && item === (feed === 'strip' ? strip : round))
      if (!item.visible) continue
      if (seated) {
        const hinge = action.userData.rest as THREE.Vector3
        item.position.copy(port).add(chamber).sub(hinge).applyAxisAngle(X, lean).add(hinge)
        item.rotation.x = lean
        continue
      }
      const off = { top: [0.03, -0.008, 0.045], strip: [0.026, -0.02, 0.03], break: [-0.02, 0, 0.055], cylinder: [-0.03, 0.006, 0.02] }[feed as string] ?? [-0.012, 0.034, 0.03]
      item.position.copy(body.worldToLocal(this.palm(person, side))).add(clasp ? clasp.off.clone().applyAxisAngle(X, lean) : new THREE.Vector3(...off))
      item.rotation.x = lean
    }
  }

  private cycle() {
    const { held, loaded } = this.pockets
    if (!held) return
    const { style, body, port } = this.guns[held]
    const hand = style === 'bolt' || style === 'pump' || style === 'lever'
    if (!loaded[held] && this.since > (hand ? 0.95 : style === 'tube' ? 0.6 : 0.24) && this.wait <= 0.2) this.reload()
    if (this.spent) return
    if (hand && this.since < (style === 'lever' ? 0.24 : 0.42)) return
    this.spent = true
    if (style === 'break' || style === 'revolver' || style === 'tube' || held === 'heater') return
    if (hand) sounds.rack(style)
    body.updateMatrixWorld(true)
    const away = (port.y < 0 ? new THREE.Vector3(-0.1, -1, -0.1) : new THREE.Vector3(-1, 0.25, -0.2)).transformDirection(body.matrixWorld)
    this.effects.eject(body.localToWorld(port.clone()), away, casing(held))
  }

  private along(from: THREE.Vector3, ray: THREE.Vector3, reach: number, passed: Set<Cop>) {
    const { field, ground, player } = this.world
    const flat = Math.hypot(ray.x, ray.z) || 0.001
    const past = Math.hypot(player.position.x - from.x, player.position.z - from.z) * 0.7
    const shut = (t: number) => field.solid(from.x + ray.x * t, from.z + ray.z * t, 1) || ground.at(from.x + ray.x * t, from.z + ray.z * t) + 0.14 > from.y + ray.y * t
    let stop = reach + past
    let wall = false
    for (let t = past; t < stop; t += 0.5) {
      if (!shut(t)) continue
      wall = true
      stop = t
      for (let back = 0.4; back > 0; back -= 0.1) if (shut(t - back)) { stop = t - back; break }
      break
    }
    const met = this.world.bustle.along(from, ray, past, stop)
    let found: { cop: Cop | null; away: number; head: boolean; wall: boolean; local: Local | null } = { cop: null, away: met.away, head: false, wall: met.away < stop ? !met.local : wall, local: met.local }
    for (const cop of this.cops) {
      if (!cop.standing || passed.has(cop)) continue
      const [dx, dz] = [cop.position.x - from.x, cop.position.z - from.z]
      const t = (dx * ray.x + dz * ray.z) / (flat * flat)
      if (t < past || t > found.away) continue
      if (Math.hypot(from.x + ray.x * t - cop.position.x, from.z + ray.z * t - cop.position.z) > 0.38) continue
      const high = from.y + ray.y * t - cop.position.y
      if (high < 0 || high > 1.9) continue
      found = { cop, away: t, head: high > 1.52, wall: false, local: null }
    }
    return found
  }

  private wound(cop: Cop, damage: number, reward: number, push?: THREE.Vector3, spot?: THREE.Vector3) {
    if (cop.health <= 0) return
    const head = reward === REWARD.head
    if (this.down) return
    if (this.struck.kind !== 'down' || this.struck.left <= 0) this.struck = { kind: head ? 'head' : 'hit', left: 0.14 }
    sounds[head ? 'head' : 'hit']()
    const force = this.powers.instant > 0 ? Infinity : damage
    if (this.guest) return this.link!.tell({ do: 'hit', cop: this.cops.indexOf(cop), life: cop.life, damage: Math.min(MOST, force), reward, push: push && three(push), spot: spot && three(spot) })
    const dead = this.land(cop, force, push, spot)
    this.credit(reward, dead)
    if (dead) this.spill(cop)
  }

  private land(cop: Cop, damage: number, push?: THREE.Vector3, spot?: THREE.Vector3) {
    cop.sees = true
    if (cop.post) cop.alert()
    const dead = cop.hurt(damage, push, spot)
    if (Number.isFinite(damage) && this.mouths.speak(dead ? 'down' : 'pain')) sounds.shout(dead ? 'down' : 'pain', cop.position, cop.voice)
    return dead
  }

  private credit(reward: number, dead: boolean) {
    this.earn(dead ? reward : REWARD.hit)
    if (!dead) return
    this.downed++
    this.struck = { kind: 'down', left: 0.32 }
    sounds.down()
  }

  private spill(cop: Cop) {
    if (this.box.body.visible && !this.box.clue && !this.box.found && Math.random() < TIPPED) return this.loot.drop('clue', [cop.position.x, cop.position.z])
    if (this.powered >= 4 || Math.random() > 0.05) return
    this.powered++
    this.loot.drop(POWERS[Math.floor(Math.random() * POWERS.length)], [cop.position.x, cop.position.z])
  }

  private trace(from: THREE.Vector3, to: THREE.Vector3, color = '#ffe2a8') {
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7 }))
    this.world.scene.add(line)
    this.tracers.push({ line, left: 0.07 })
  }

  private fade(delta: number) {
    this.flash.intensity = Math.max(0, this.flash.intensity - delta * (this.flash.intensity > 40 ? 900 : 400))
    this.burst.visible = !this.scoped && this.since < 0.045 && this.flash.intensity > 0
    this.jolt = Math.max(0, this.jolt - delta * 9)
    this.tracers = this.tracers.filter((tracer) => {
      tracer.left -= delta
      if (tracer.left > 0) return true
      this.world.scene.remove(tracer.line)
      tracer.line.geometry.dispose()
      ;(tracer.line.material as THREE.Material).dispose()
      return false
    })
  }

  private pose(person: Person) {
    this.placing(person)
    this.stash(person)
    this.shoulder()
  }

  private shoulder() {
    const { player } = this.world
    const { held } = this.pockets
    if (!held || !player.body.visible || player.eyes > 0.4) return void (this.carried = null)
    const { body, long } = this.guns[held]
    const back = this.brought.copy(player.body.matrixWorld).invert()
    if (this.swing <= 0) {
      body.updateMatrix()
      this.carried = { gun: held, frame: back.multiply(body.matrix).clone() }
      return
    }
    if (!this.bared || !body.visible || this.carried?.gun !== held) return
    const share = 1 - slung(this.long - this.swing, this.swing)
    if (share >= 1) return
    const [from, to] = [0, 1].map(() => ({ at: new THREE.Vector3(), turn: new THREE.Quaternion() }))
    const size = new THREE.Vector3()
    body.updateMatrix()
    this.carried.frame.decompose(from.at, from.turn, size)
    back.multiply(body.matrix).decompose(to.at, to.turn, size)
    const now = rounding(from, to, long, share)
    this.brought.compose(now.at, now.turn, size).premultiply(player.body.matrixWorld).decompose(body.position, body.quaternion, size)
  }

  private palm(person: Person, side: 'L' | 'R') {
    return this.arms.group.visible ? this.arms.palm(side) : person.palm(side)
  }

  private placing(person: Person) {
    person.ready()
    this.arms.rest()
    const { player, camera } = this.world
    const { melee } = this.pockets
    const held = this.pockets.held && (this.drawn ?? this.pockets.held)
    player.feel.heft = heft(held)
    this.sights.tune(26 - player.feel.heft * 4, 1)
    this.sights.step(this.lapse, Number(player.sighting))
    const seen = player.body.visible
    const swinging = this.bared || !held
    for (const [name, item] of Object.entries(this.blades)) {
      item.visible = swinging && name === melee
      const kept = this.hafts.get(item) ?? { at: item.position.clone(), turn: item.quaternion.clone(), size: item.scale.clone() }
      this.hafts.set(item, kept)
      item.position.copy(kept.at)
      item.quaternion.copy(kept.turn)
      item.scale.copy(kept.size)
    }
    for (const { body } of Object.values(this.guns)) body.visible = false
    if (held) this.guns[held].body.visible = !swinging && seen && !this.scoped
    camera.getWorldDirection(this.ray)
    player.body.updateWorldMatrix(true, true)
    const up = new THREE.Vector3(0, 1, 0)
    const ahead = player.armed && !player.moving ? this.ray.clone().setY(0).normalize() : new THREE.Vector3(Math.sin(player.gait.aim), 0, Math.cos(player.gait.aim))
    const left = new THREE.Vector3(ahead.z, 0, -ahead.x)
    const eyes = player.eyes
    if (eyes * player.squat > 0.01) person.nudge(new THREE.Vector3(0, -0.13 * eyes * player.squat, 0))
    if (this.claymores.busy) this.claymores.bend(person, player, camera, ahead, left)
    const base = person.shoulder('R', new THREE.Vector3())
    const rush = this.dash + (this.rush - this.dash) * eyes
    person.eye = eyes > 0 ? { at: camera.position.clone(), share: eyes } : null
    this.sling(person, seen && eyes < 0.4, swinging ? null : held)
    for (const [name, { body }] of Object.entries(this.heavies)) body.visible = swinging && seen && name === melee
    if (swinging && isHeavy(melee)) return this.swung(person, melee, ahead, left)
    if (swinging || this.wielded !== held) this.wielded = null
    if (swinging) {
      const share = this.swing > 0 ? 1 - this.swing / SWING : 0
      const slash = path(share)
      const guard = player.guard
      const calm = base.clone().addScaledVector(ahead, 0.2).addScaledVector(left, 0.02).addScaledVector(up, -0.36)
      const raised = base.clone().addScaledVector(ahead, 0.27).addScaledVector(left, 0.07).addScaledVector(up, -0.17)
      const at = calm.lerp(raised, guard)
      at.addScaledVector(ahead, slash.out * 0.3).addScaledVector(left, slash.across * 0.34).addScaledVector(up, slash.high * 0.26)
      const { stride, breathing, pace } = player.feel
      const gait = Math.min(1, pace / 6)
      at.addScaledVector(ahead, stride.side * 0.1 * gait * (1 - guard)).addScaledVector(up, stride.lift * 0.03 * gait + breathing.lift * 0.004)
      const trot = player.gait.swinging * Math.max(0, 1 - guard * 2)
      const arm = person.loose('R')
      at.lerp(arm.at, trot)
      if (eyes > 0.01) {
        const near = camera.position.clone().addScaledVector(this.ray, 0.44 + slash.out * 0.16).addScaledVector(left, -0.2 + slash.across * 0.3 + stride.side * 0.012 * gait).addScaledVector(up, -0.19 + slash.high * 0.16 + stride.lift * 0.014 * gait + breathing.lift * 0.003)
        at.lerp(near, eyes)
      }
      at.addScaledVector(up, -this.sunk(at))
      at.addScaledVector(ahead, this.claymores.aside * -0.5).addScaledVector(left, this.claymores.aside * -0.5)
      if (this.sheathing > 0 && eyes < 1) at.lerp(this.hung(person, melee).at, this.sheathing * (1 - eyes))
      const far = at.distanceTo(base) - person.span('R') * 0.97
      if (eyes > 0.5 && far > 0) person.nudge(at.clone().sub(base).normalize().multiplyScalar(far))
      const { elbow, lean } = slash
      person.grasp('R', at, left.clone().multiplyScalar(-0.7 - elbow * 0.5).addScaledVector(up, elbow * 1.15 - 1).addScaledVector(ahead, elbow * 0.2 - 0.3).lerp(arm.elbow, trot))
      const tip = 0.62 - slash.high * 0.8 + slash.out * 0.6
      const wanted = ahead.clone().multiplyScalar(Math.cos(tip)).addScaledVector(up, -Math.sin(tip)).addScaledVector(left, 0.25 + slash.across * 0.5 + elbow * 0.5).lerp(arm.along, trot).normalize()
      const along = eased(person.forearm('R'), wanted, 0.62)
      const blade = up.clone().multiplyScalar(Math.cos(tip)).addScaledVector(ahead, Math.sin(tip)).addScaledVector(left, lean)
      blade.addScaledVector(along, -blade.dot(along)).normalize()
      person.orient('R', along, blade.applyQuaternion(this.rolling(blade, along, left)))
      person.curl('R', 1.25)
      if (guard > 0.05) {
        const other = person.shoulder('L', new THREE.Vector3())
        const cover = person.bone('LHand').getWorldPosition(new THREE.Vector3()).lerp(other.addScaledVector(ahead, 0.3 - slash.out * 0.16).addScaledVector(left, -0.06).addScaledVector(up, -0.02 - slash.out * 0.1), guard)
        const arm = ['Clavicle', 'UpperArm', 'Forearm'].map((name) => person.bone(`L${name}`)).map((bone) => ({ bone, was: bone.quaternion.clone() }))
        person.grasp('L', cover, left.clone().multiplyScalar(0.7).addScaledVector(up, -1))
        for (const { bone, was } of arm) bone.quaternion.copy(was.slerp(bone.quaternion, Math.min(1, (guard - 0.05) * 2.2)))
        arm[0].bone.updateWorldMatrix(false, true)
        person.curl('L', 0.55 * guard)
      }
      if (this.throwing > 0) {
        const { at: spot, along: point, across: thumb, share } = this.lob(person, ahead, left)
        const hand = person.bone('LHand')
        const wrist = hand.getWorldPosition(new THREE.Vector3())
        person.grasp('L', wrist.lerp(spot.addScaledVector(point, -0.08), share), left.clone().multiplyScalar(0.7).addScaledVector(up, -1))
        const loose = hand.quaternion.clone()
        const lean = eased(person.forearm('L'), point, 0.5)
        person.orient('L', lean, thumb.addScaledVector(lean, -thumb.dot(lean)).normalize())
        hand.quaternion.copy(loose.slerp(hand.quaternion, share))
        hand.updateWorldMatrix(false, true)
        person.curl('L', 0.55 * guard + (0.9 - 0.55 * guard) * share)
      }
      this.pass(person, BARE, ahead, left)
      this.clutch(person)
      return
    }
    const model = this.guns[held]
    const { long, style, tilt } = model
    const { sight, eye } = this.smith.sights(held, this.pockets.parts[held])
    const lidded = this.loading?.job.feed === 'belt' ? this.lidding(this.loading) * eyes : 0
    const travel = this.travel
    this.work(held, travel)
    if (held === 'heater') stoke(this.since, this.pockets.loaded.heater > 0)
    this.bide(isOdd(held) ? held : null)
    if (held === 'bow') return this.nocked(person, ahead, left)
    if (isOdd(held)) return this.handled(person, held as Tool, ahead, left)
    const busy = this.loading?.busy ?? 0
    const cocking = this.cocking(held, model)
    const shown = ['mag', 'shell', 'belt'].includes(this.loading?.job.feed ?? '') ? eyes : 0
    const low = model.tips ? TOPPED.low : this.loading?.job.feed === 'belt' ? 0.05 : this.loading?.job.feed === 'shell' ? -0.035 : 0
    const bare = (this.loading?.bare ?? 0) * shown
    const flat = ['top', 'strip', 'clip'].includes(this.loading?.job.feed ?? '')
    const { feel } = player
    const { side: stepSide, lift: stepLift } = feel.tread
    const { heft: load } = feel
    const sights = this.sights.value
    const { side: airSide, lift: airLift } = feel.breathing
    const gait = Math.min(1, feel.pace / 6)
    const hush = 1 - sights * 0.85
    const draw = Math.max((1 - this.shown) ** 3, this.claymores.aside)
    const { weight } = this
    const handled = this.loading ? between(this.loading.plan[this.loading.side === 'L' && this.loading.plan.left.length > 1 ? 'left' : 'right'], this.loading.clock) : null
    const racked = this.loading?.job.racks === 'R' ? between(this.loading.plan.right, this.loading.clock) : null
    weight.step(this.lapse, racked && racked.from !== 'home' ? racked : handled, sights)
    const { drift } = weight
    const sprint = rush * gait
    const pocket = base.clone().addScaledVector(ahead, 0.1).addScaledVector(left, 0.02)
    const right = new THREE.Vector3().crossVectors(this.ray, up).normalize()
    const over = new THREE.Vector3().crossVectors(right, this.ray)
    const { butt } = model
    const calm = this.ray.clone().addScaledVector(up, long ? -0.42 : -0.3).addScaledVector(right, long ? -0.3 : -0.12).normalize()
    const port = ahead.clone().multiplyScalar(0.5).addScaledVector(left, 0.75).addScaledVector(up, long ? 0.42 : 0.1).normalize()
    if (busy && tilt) calm.lerp(ahead.clone().multiplyScalar(tilt > 0 ? 0.42 : 0.36).addScaledVector(left, tilt > 0 ? 0.12 : -0.92).addScaledVector(up, tilt > 0 ? 0.9 : 0.1).normalize(), busy).normalize()
    else if (busy) calm.lerp(ahead.clone().addScaledVector(left, flat ? 0.05 : 0.3).addScaledVector(up, flat ? -0.1 : 0.2).normalize(), busy).normalize()
    const toward = calm.lerp(this.ray, this.ready).lerp(port, rush).normalize()
    toward.addScaledVector(up, -draw * 0.9).normalize()
    const chin = person.bone('Head').getWorldPosition(new THREE.Vector3())
    const shouldered = pocket.clone().addScaledVector(toward, butt).addScaledVector(up, long ? 0.045 * this.ready : 0)
    const pushed = chin.clone().addScaledVector(this.ray, 0.53).addScaledVector(up, -0.05 - sight).addScaledVector(right, 0.02)
    const tucked = base.clone().addScaledVector(ahead, 0.36).addScaledVector(left, 0.13).addScaledVector(up, -0.25)
    const at = long ? shouldered : tucked.lerp(pushed, this.ready)
    const across = base.clone().addScaledVector(ahead, 0.24).addScaledVector(left, 0.06).addScaledVector(up, -0.27)
    if (tilt) at.lerp(base.clone().addScaledVector(ahead, tilt > 0 ? 0.36 : 0.44).addScaledVector(left, tilt > 0 ? 0.12 : 0.02).addScaledVector(up, tilt > 0 ? -0.36 : -0.32), busy)
    at.lerp(across, rush)
    at.addScaledVector(right, stepSide * 0.014 * gait * hush + airSide * 0.002).addScaledVector(over, stepLift * 0.016 * gait * hush + airLift * 0.0025 - draw * 0.14)
    if (eyes > 0.01) {
      const zoom = sights * (1 - busy)
      const mix = (hip: number, eyed: number) => hip + (eyed - hip) * zoom
      const calmly = (1 - sights) * (1 - busy) * (1 - rush)
      const near = camera.position.clone()
        .addScaledVector(this.ray, mix(long ? 0.2 : 0.33, long ? 0.27 : 0.45) + rush * RUN.ahead + busy * (long ? 0.05 : 0.04) + lidded * 0.13 + calmly * HIP.ahead + cocking * COCKED.ahead)
        .addScaledVector(right, mix(long ? 0.088 : 0.105, eye) + (stepSide * 0.02 * gait + airSide * 0.003) * hush + rush * RUN.right + calmly * HIP.right)
        .addScaledVector(over, calmly * HIP.up + cocking * COCKED.up + mix(long ? -0.128 : -0.118, -sight) + (stepLift * 0.018 * gait + airLift * 0.003) * hush + busy * (long ? 0.022 : 0.04) + busy * shown * ((long ? 0.03 : 0.02) - low) - bare * 0.012 - draw * 0.22 + rush * RUN.up - lidded * 0.05 - feel.dip * (0.1 + load * 0.3))
      const turning = tilt < 0 ? 4 * busy * (1 - busy) : 0
      const reach = raised(model.holds.R.palm, this.loading?.job.feed === 'mag' ? model.poses.mag?.at : null, style === 'bolt' ? model.stroke : 0, model.mag?.name === 'extended' ? model.poses.pulled?.at.y : 0)
      near.addScaledVector(this.ray, busy * reach.out + zoom * raised(model.holds.R.palm).out).addScaledVector(over, busy * reach.up)
      if (tilt) near.addScaledVector(this.ray, busy * (tilt > 0 ? 0.2 : 0.3)).addScaledVector(right, busy * (tilt > 0 ? 0.07 : 0.36)).addScaledVector(over, busy * (tilt > 0 ? -0.03 : -0.1) - turning * 0.14)
      at.lerp(near, eyes)
      const facing = this.ray.clone().multiplyScalar(1 - busy * (tilt < 0 ? 1.12 : tilt > 0 ? 0.4 : 0)).addScaledVector(over, busy * (tilt < 0 ? -0.2 : 0) + turning * 0.5).addScaledVector(right, busy * (tilt < 0 ? 1.3 : tilt > 0 ? -0.42 : 0) - busy * 0.3 - rush * Math.min(RUN.across, RUN.inside / model.muzzle.z)).addScaledVector(over, busy * 0.25 * (1 - cocking * COCKED.level) - draw * 0.7 + rush * RUN.lift).normalize()
      toward.lerp(facing, eyes).addScaledVector(over, calmly * eyes * HIP.dips).addScaledVector(right, calmly * eyes * HIP.turns).normalize()
    }
    const loose = 1 - sights * 0.7
    const calmed = (1 - sights * 0.9) * (1 - rush) * (0.8 + load * 0.8)
    toward.addScaledVector(right, drift.side * 0.0055 * calmed + stepSide * (0.01 * gait * hush + 0.034 * sprint)).addScaledVector(over, drift.lift * 0.0045 * calmed + stepLift * 0.012 * gait * hush + weight.tip * loose)
    at.addScaledVector(right, drift.side * 0.0016 * calmed + stepSide * 0.016 * sprint).addScaledVector(over, drift.lift * 0.0014 * calmed + stepLift * 0.014 * sprint + weight.lift).addScaledVector(this.ray, -weight.shove)
    toward.addScaledVector(right, feel.twist * loose + feel.across * hush).addScaledVector(over, feel.rise * (1 - sights * 0.72) + feel.along * hush + (feel.sink * 0.9 - feel.dip * load * 0.5 + feel.heave) * hush).addScaledVector(right, feel.stray * hush).normalize()
    at.addScaledVector(toward, -feel.back - feel.heave * loose).addScaledVector(over, feel.rise * (long ? 0.05 : 0.12) * loose + (feel.sink - rush * load * 0.022) * hush)
    const { plan, clock = 0 } = this.loading ?? {}
    const swayed = this.handling.step(this.lapse, plan?.handled ?? null, clock, plan?.long ?? 1)
    at.addScaledVector(right, swayed.side * eyes).addScaledVector(over, swayed.lift * eyes).addScaledVector(this.ray, swayed.push * eyes)
    toward.addScaledVector(over, swayed.pitch * eyes).addScaledVector(right, swayed.yaw * eyes).normalize()
    model.body.updateMatrixWorld(true)
    const pulled = Number(this.firing || this.since < 0.28) * (1 - busy)
    this.squeezed(person, pulled, READY * player.zoom * (1 - busy))
    person.lapse = this.lapse
    const roll = (this.loading?.job.feed === 'gate' ? GATED : model.tips ? TOPPED.roll : flat ? 0.12 : -0.35 + shown * 0.85) * busy * (1 - cocking) + bare * 0.14 + feel.roll * loose + feel.lean * 0.8 * hush + feel.across * 0.6 * hush - rush * (0.25 + (RUN.roll - 0.25) * eyes) + weight.cant * loose + drift.roll * 0.009 * calmed + stepSide * (0.014 * gait * hush + 0.05 * sprint) + draw * 0.55 + swayed.roll * eyes
    const reaching = eyes > NEAR && this.arms.has(held, model)
    if (reaching) stood(model.body, at, toward, roll)
    const away = { L: this.throwing > 0 ? this.lob(person, ahead, left) : this.away(person, 'L', model, ahead, left) ?? this.join(person, left), R: this.away(person, 'R', model, ahead, left) }
    if (!reaching || this.throwing > 0) hold(person, model, { at, toward, roll, slip: style === 'pump' ? -travel * 0.065 : 0, away, steady: eyes > 0.5, loading: eyes * busy })
    if (reaching) {
      stood(model.body, at, toward, roll)
      this.arms.pose(held, { model, away, squeeze: person.squeeze, busy, camera, slip: { L: style === 'pump' ? new THREE.Vector3(0, 0, -travel * 0.065) : undefined } })
    } else person.settle(SETTLE * this.lapse, model.body)
    this.carry(person, held)
    if (!reaching) this.pass(person, held, ahead, left, model.body)
    this.clutch(person)
  }

  private pass(person: Person, mode: string, ahead: THREE.Vector3, left: THREE.Vector3, item: THREE.Object3D | null = null) {
    const { eyes } = this.world.player
    const armed = mode === BARE && this.swing > 0 && this.pockets.held !== null
    for (const [side, out] of [['R', -0.7], ['L', 0.7]] as const) {
      const passing = this.passing[side]
      const root = person.shoulder(side, new THREE.Vector3())
      const now = person.bone(`${side}Hand`).getWorldPosition(new THREE.Vector3())
      const off = now.clone().sub(root)
      const at = passing.mix(mode, new THREE.Vector3(off.dot(left), off.y, off.dot(ahead)), this.lapse, armed ? 0.3 * eyes : 0)
      const free = side === 'L' ? mode === BARE || passing.past === BARE : mode === BARE && !armed
      const share = free ? 1 : 1 - eyes
      if (!at || share <= 0) continue
      const goal = root.addScaledVector(left, at.x).addScaledVector(ahead, at.z).setY(root.y + at.y).lerp(now, 1 - share)
      if (side === 'R') item?.position.add(goal).sub(now)
      person.grasp(side, goal, left.clone().multiplyScalar(out).setY(-1))
    }
  }

  private work(gun: Gun, travel: number) {
    const { style, action, bolt, drum, link, trigger, hammer, lid, stroke } = this.guns[gun]
    const { since, loading } = this
    if (action) {
      action.position.copy(action.userData.rest as THREE.Vector3)
      action.rotation.set(0, 0, 0)
      if (style === 'break') action.rotation.x = travel * 0.62
      else if (style === 'revolver') action.rotation.z = -travel * OPEN
      else if (style === 'lever') action.rotation.x = -travel * LEVER
      else if (link) knee(action, link, travel, stroke)
      else if (!bolt || loading) action.position.z -= (bolt && loading ? level(loading.plan.travel, loading.clock) : travel) * stroke
      if (style === 'bolt') action.rotation.z = -1.1 * Math.min(1, travel * 5)
    }
    if (bolt) bolt.position.z = -travel * stroke
    if (drum) {
      const turned = Math.min(1, since / 0.09)
      const when = (beat: string) => loading?.plan.beats.find(([, name]) => name === beat)?.[0] ?? Infinity
      const bare = loading !== null && loading.job.feed !== 'gate' && loading.clock > when('eject') && loading.clock < when('in')
      for (const part of drum.children) if (part instanceof THREE.Mesh && (part.material === BRASS || part.material === COPPER || part.name === 'cases')) part.visible = !bare
      drum.rotation.z = (SHOTS[gun].clip - this.pockets.loaded[gun] - 1 + turned * turned * (3 - 2 * turned)) * SPIN
    }
    if (drum && SHOTS[gun].feed === 'gate') chambered(drum, loading, SHOTS[gun].clip, this.pockets.loaded[gun], this.cleared)
    if (trigger) trigger.rotation.x = 0.26 * Math.max(0, Math.min(1, 1.5 - since / 0.1), Number(this.firing && !loading))
    if (hammer) {
      const cocked = style === 'slide' ? since / 0.05 : style === 'tube' ? Number(this.pockets.loaded[gun] > 0) : style === 'revolver' ? (since - 0.1) / 0.16 : travel > 0.5 ? 9 : (since - 0.3) / 0.1
      hammer.rotation.x = 0.75 * (1 - Math.max(0, Math.min(1, cocked)))
    }
    const open = loading ? level(loading.plan.lid, loading.clock) : 0
    if (hammer && SHOTS[gun].feed === 'gate') hammer.rotation.x += 0.36 * open
    if (lid && SHOTS[gun].feed === 'gate') lid.rotation.z = open * SWUNG
    else if (lid) lid.rotation.x = open * (lid.position.z > 0 ? LIFT : -LIFT)
  }

  private sling(person: Person, seen: boolean, held: Gun | null) {
    const pistol = (gun: Gun) => !isOdd(gun) && !this.guns[gun].long
    const girt = person.gird(seen, this.pockets.guns.some(pistol))
    if (!seen) return
    const { ahead, left } = person.chest()
    const spares = this.pockets.guns.filter((gun) => gun !== held)
    const worn = girt ? spares.find(pistol) : undefined
    if (worn) {
      this.guns[worn].body.visible = true
      person.holster(this.guns[worn].body)
    }
    const middle = person.shoulder('R', new THREE.Vector3()).lerp(person.shoulder('L', new THREE.Vector3()), 0.5)
    spares.filter((gun) => gun !== worn && !(girt && pistol(gun))).sort((a, b) => Number(a === this.pockets.held) - Number(b === this.pockets.held)).forEach((gun, i) => {
      const { body, long } = this.guns[gun]
      const side = i ? 1 : -1
      const down = new THREE.Vector3(0, -1, 0).addScaledVector(left, long ? 0.36 * side : 0.1).normalize()
      body.visible = true
      body.position.copy(middle).addScaledVector(ahead, (long ? -0.17 : -0.13) - i * 0.075).addScaledVector(left, long ? -0.075 * side : -0.14).add(new THREE.Vector3(0, long ? -0.12 : -0.42, 0))
      const top = gun === 'crossbow' ? ahead.clone().negate() : left.clone().multiplyScalar(BULKY.has(gun) ? -side : side)
      body.up.copy(top).addScaledVector(down, -top.dot(down))
      body.lookAt(body.position.clone().add(down))
    })
  }

  private fling(person: Person, side: 'L' | 'R', ahead: THREE.Vector3, left: THREE.Vector3) {
    if (this.claymores.busy) return
    const { at, along, across, share } = this.lob(person, ahead, left, side)
    const hand = person.bone(`${side}Hand`)
    const wrist = hand.getWorldPosition(new THREE.Vector3())
    const held = hand.getWorldQuaternion(new THREE.Quaternion())
    person.grasp(side, wrist.lerp(at.addScaledVector(along, -0.08), share), left.clone().multiplyScalar(side === 'L' ? 0.7 : -0.7).setY(-1))
    person.orient(side, eased(person.forearm(side), along, 0.5), across)
    const turned = held.slerp(hand.getWorldQuaternion(new THREE.Quaternion()), share)
    hand.quaternion.copy(hand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(turned))
    hand.updateWorldMatrix(false, true)
    person.open(side, share, 0.9)
  }

  private lob(person: Person, ahead: THREE.Vector3, left: THREE.Vector3, side: 'L' | 'R' = 'L') {
    if (this.claymores.busy) return this.claymores.reach(person, this.world.player, this.world.camera, ahead, left)
    const out = side === 'L' ? 1 : -1
    const { camera, player } = this.world
    const now = THROW - this.throwing
    const next = Math.max(1, LOB.findIndex(([time]) => time > now))
    const [[start, ...from], [end, ...to]] = [LOB[next - 1], LOB[next]]
    const ease = (part: number) => part * part * (3 - 2 * part)
    const share = ease(Math.min(1, (now - start) / (end - start)))
    const [body, eye] = [0, 1].map((view) => from[view].map((value, axis) => value + (to[view][axis] - value) * share))
    const up = new THREE.Vector3(0, 1, 0)
    const at = person.shoulder(side, new THREE.Vector3()).addScaledVector(ahead, body[0]).addScaledVector(left, out * body[1]).addScaledVector(up, body[2])
    if (player.eyes > 0) {
      const look = camera.getWorldDirection(new THREE.Vector3())
      const beside = new THREE.Vector3().crossVectors(up, look).normalize()
      const over = new THREE.Vector3().crossVectors(look, beside)
      at.lerp(camera.position.clone().addScaledVector(look, eye[0]).addScaledVector(beside, out * eye[1]).addScaledVector(over, eye[2]), player.eyes)
    }
    const cocked = Math.max(0, 1 - Math.abs(now - 0.46) / 0.16)
    const along = ahead.clone().multiplyScalar(0.75 - cocked * 0.6).addScaledVector(up, 0.55 + cocked * 0.5).addScaledVector(left, -0.45 * out).normalize()
    const across = up.clone().addScaledVector(ahead, -0.5 - cocked)
    across.addScaledVector(along, -across.dot(along)).normalize().applyAxisAngle(along, out * TWIST * this.plucked)
    return { at, along, across, share: ease(Math.min(1, now / 0.18)) * ease(Math.min(1, this.throwing / 0.2)) }
  }

  private clutch(person: Person) {
    if (this.claymores.busy) return this.claymores.hold(person, this.world.player, this.world.camera)
    const gone = THROW - this.throwing - RELEASE
    if (this.throwing > 0 && gone > -LETTING) person.open(this.flinger, Math.min(1, (gone + LETTING) / (LETTING * 2), this.throwing / 0.2), 0.12)
    if (this.gripped) person.flick(this.flinger, this.plucked)
    for (const [kind, item] of Object.entries(this.hand)) {
      item.visible = kind === this.gripped
      if (!item.visible) continue
      const { ahead, left } = person.chest()
      const { along, across } = this.lob(person, ahead, left, this.flinger)
      item.position.copy(this.palm(person, this.flinger)).addScaledVector(along.clone().cross(across), this.flinger === 'L' ? 0.034 : -0.034)
      item.up.copy(across)
      item.lookAt(item.position.clone().add(along))
    }
  }
}
