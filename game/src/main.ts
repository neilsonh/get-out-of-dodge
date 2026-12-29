import * as THREE from 'three'
import { addBacks } from './backs'
import { breathe, onward } from './breath'
import { addBuildings } from './buildings'
import { lighten, print, sending } from './darkroom'
import { Faraway, read } from './faraway'
import { Fixed } from './fixed'
import { grained } from './grain'
import { addRoads, addTerrain } from './landscape'
import { addHorizon, loadHorizon } from './horizon'
import { Bustle } from './bustle'
import { riding } from './garage/riders'
import { loadCast } from './cast'
import { CHARACTERS, known as playable, untaken } from './characters'
import { portrait } from './faces'
import { deliver, stamp } from './delivery'
import { Group } from './group'
import { membership, quit } from './membership'
import { SEATS } from './party'
import { answer, meeting, wire } from './meeting'
import { network } from './routes'
import { pavement, raised, strolls } from './strolls'
import { addSignals } from './signals'
import { addTrees } from './trees'
import { TownMap } from './map'
import { Lamplight } from './lamplight'
import { Look } from './look'
import { Player, Walls } from './player'
import { addCars, carBody, DESIGNED, PAINTS } from './cars'
import { stock } from './garage/forge'
import { addLamps, parkingSpots, RoadIndex, STREETS } from './streets'
import { tread } from './tread'
import { coats } from './coats'
import { matchPlaces, Signs } from './signs'
import { loadMaterials, setPaint } from './materials'
import { Person } from './person'
import { addProps, sortObjects, updateProps } from './props'
import { loadTones, loadWallPhotos, WallPhotos, type Tones } from './wallphotos'
import { roadside } from './roadside'
import type { Friends } from './friends'
import { gather, steady } from './gather'
import { readDeed, type Deed } from './deeds'
import { readSelf } from './hunt'
import type { Pose } from './pose'
import { roam } from './roam'
import { CRAWL, spare } from './spare'
import { findShops, stationSpots } from './doors'
import { openness } from './echo'
import { Field, WALL } from './field'
import { wallColor } from './cladding'
import { icon, keycap } from './icons'
import { keep, settings } from './settings'
import { pixelsOf, surfaces } from './surface'
import { listen, sounds } from './sound'
import { openTalk } from './talk'
import { addRim } from './rim'
import { GUNS, shelve, TUNE, type Gun } from './goods'
import { forge, heavy, swatches } from './arsenal/forge'
import { CLAYMORE } from './claymores'
import { isPiece } from './gunsmith'
import { Showcase } from './showcase'
import { shipping } from './ship'
import { Supply } from './supply'
import { next, start as begin } from './turns'
import { advance, made } from './guns'
import { isHeavy } from './oddments'
import { Pumps } from './pumps'
import { Pace, sharpness } from './pace'
import { pictures, warm } from './warm'
import { standOff } from './gates'
import { addCanopies } from './canopies'
import { airy, drivable } from './roofs'
import { stumps } from './stumps'
import { addPosts } from './posts'
import { Storefronts } from './storefronts'
import { blades, Game, PATROL, RIOT, SWAT } from './game'
import { Hud } from './hud'
import { bounds, highway, roadAt } from './highway'
import { addVerge } from './verge'
import { along } from './routes'
import { spotsIn } from './stretch'
import { borderTown, nearest, stageOf, startOf } from './borders'
import { COUNTRIES, HIGHWAY, NEEDED, pressure, townsFor } from './run'
import { counter, hidden, holding } from './detours'
import { stops } from './stops'
import { fresh, luckOf } from './headlines'
import { places } from './pantry'
import type { Pack } from './trip'
import type { Place } from './places'
import { Pad, PAD_KEYS } from './pad'
import { hush, KEYS, LANDING, swoop } from './arrive'
import { inside, loadList, loadTown, nearestRoad, settle, type Front, type Lots, type PaintSheet, type Point, type Shape, type Street, type StreetObject, type WallPhoto } from './town'
import { seeded } from './tally'
import { bestStreet, seen, streets } from './view'

const [SETTING, TESTING] = [24, 120]

const query = new URLSearchParams(location.search)
const speed = query.has('speed')
const bench = speed || query.has('bench')
const room = query.get('party')
if (speed) Math.random = seeded(1)
const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = element<HTMLCanvasElement>('view')
const name = query.get('town') ?? 'sonora'
const ends = spotsIn(query.get('drive'))
const drawn = ends !== null || query.has('drawn') || query.has('hand')
const fill = (share: number) => {
  element('loading-bar').style.transform = `scaleX(${share})`
  element('loading-share').textContent = `${Math.round(share * 100)}%`
}
const loaded = (share: number) => {
  fill(share)
  return new Promise<void>((done) => {
    requestAnimationFrame(() => setTimeout(() => onward(done)))
    setTimeout(() => onward(done), 60)
  })
}
let furthest = 0
const counting = (from: number, to: number) => {
  THREE.DefaultLoadingManager.onProgress = (_, done, all) => {
    furthest = Math.max(furthest, from + ((to - from) * done) / Math.max(all, 60))
    fill(furthest)
  }
}

const known: Place[] = await fetch('/desk/places').then((reply) => (reply.ok ? reply.json() : [])).catch(() => [])
const place = known.find(({ id }) => id === name) ?? null
const packed = sessionStorage.getItem('pack')
const pack = packed ? (JSON.parse(packed) as Pack) : null
const mine = room && membership()?.code === room ? membership() : null
const guest = mine?.hosting === false
const label = place?.label ?? name
const chance = Math.random
let own: () => [pose: Pose | null, self?: unknown, news?: () => unknown] = () => [null]
const party = room && !ends ? await gather(room, query.has('host'), name, pack?.seed ?? fresh(), () => own()) : null
if (room && !party) {
  location.assign('/')
  await new Promise(() => undefined)
}
const trip = guest ? (mine.trip ?? null) : pack
const group = mine?.hosting ? new Group(wire('lobby', mine.code, mine.id), true, () => settings.who, () => settings.name) : null
if (group) {
  deliver(group, name)
  const sealed = await stamp(name)
  steady(500, () => {
    group.stand = { at: 'town', town: name, label, full: party!.tracks.size >= SEATS - 1, stamp: sealed ?? undefined, trip: { here: pack?.here, promise: pack?.promise, start: pack?.start ?? pack?.from ?? undefined, stage: pack?.stage } }
    group.beat()
  })
}
const roll = (part: string) => {
  if (party) Math.random = luckOf(`${party.seed}|${part}`)
}
element('loading-name').textContent = label
await loaded(0.04)

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false })
renderer.debug.checkShaderErrors = import.meta.env.DEV && query.has('bench')
sending(renderer)
const extras = ends ? null : Promise.all([
  read<Street>(`/${name}/street.json`),
  read<Lots>(`/${name}/lots.json`),
  new THREE.TextureLoader().loadAsync(`/${name}/cover.png`).catch(() => null),
  print(`/${name}/tint.jpg`, { color: true }).catch(() => null),
  drawn ? [] : loadWallPhotos(name),
  drawn ? ({} as Tones) : loadTones(name),
])
const road = ends && (await highway(...ends, (share) => fill(0.04 + share * 0.3)))
const { data, ground } = road ?? (await loadTown(name))
fill(road ? 0.34 : 0.06)
counting(road ? 0.34 : 0.06, 0.42)
const [fronts, shapes, objects, materials, person, { locals, police, uniform, costumes }, photo] = await Promise.all([
  road || !drawn ? [] : loadList<Front>(name, query.has('hand') ? 'hand' : 'matched'),
  road ? [] : loadList<Shape>(name, 'shapes'),
  road ? [] : loadList<StreetObject>(name, 'objects'),
  loadMaterials(),
  Person.load(),
  loadCast(PATROL, RIOT, SWAT),
  road?.photo ?? print(`/${name}/ground.jpg`, { color: true, sharp: 8 }),
  stock(),
])
THREE.DefaultLoadingManager.onProgress = () => undefined
performance.mark('files')
await loaded(0.43)
const [laid, lots, cover, tint, photographed, tones] = (await extras) ?? [road!.laid, road!.lots, road!.cover, road!.tint, [], {} as Tones]
settle(data, shapes)
const sheet = road || query.has('flat') || !drawn ? null : await read<PaintSheet>(`/${name}/paint.json`)
if (sheet) setPaint(await print(`/${name}/paint.png`, { flip: false }, false))

const scene = new THREE.Scene()
const town = new Fixed()
scene.add(town)
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 3200)
const look = new Look(renderer, scene, camera)

const far = road?.far ?? (await loadHorizon(name))
look.horizon = far && addHorizon(town, far, data, Look.SUN)
await loaded(0.45)
const matches = matchPlaces(data)
const canopies = addCanopies(scene, data, ground)
const solid = data.buildings.filter((building) => !airy(building))
const roads = new RoadIndex(data.roads)
const earth = addTerrain(town, data, ground, photo, cover, tint, materials)
if (laid) ground.raised = raised([laid.walks, laid.medians, laid.lawns], data.size)
addRoads(town, data, ground, roads, materials, laid, earth, lots)
const rails = road ? addVerge(town, road, materials, label) : []
await loaded(0.48)
performance.mark('ground')
const updateTrees = addTrees(town, data, ground, laid?.trees ?? null, laid?.shrubs ?? [])
const { cars, update: updateCars } = addCars(town, parkingSpots(data, roads, lots), ground)
await loaded(0.5)
const props = sortObjects(laid?.objects ?? objects, data, roads)
const { glow: lamps, glows, lamps: poles } = addLamps(town, data, ground, roads, props.get('light') ?? [], laid?.lights ?? null)
await addProps(town, props, ground, data)
const backs = addBacks(town, data, matches, cars, roads, ground)
const walled = ({ building }: WallPhoto) => !airy(data.buildings[building])
const wallPhotos = photographed.filter(walled)
const colors = new Map(data.buildings.flatMap((building, number): [string, string][] => {
  const color = wallColor(building, tones[number]?.color)
  return color ? [[building.id, color]] : []
}))
await loaded(0.53)
performance.mark('streets')
const { glow, detail, hang, recolor } = addBuildings(town, data, ground, matches, colors, fronts, shapes, materials, sheet, wallPhotos)
await loaded(0.57)
performance.mark('buildings')
const faraway = new Faraway(renderer, (mesh) => {
  photoWalls.added(mesh)
  town.add(mesh)
})
const photoWalls = new WallPhotos(scene, name, data, faraway, wallPhotos)
photoWalls.arrived = hang
const signs = new Signs(scene, data, ground)
const blocks = [...stumps(laid?.trees ?? data.trees.map(([x, z, height]) => [x, z, height, 0, 0]), props, poles, (lots?.signals ?? []).map(([x, z]) => [x, z]), cars), ...canopies, ...rails]
const walls = new Walls([...blocks, ...cars, ...backs, ...solid])
const player = new Player(ground, walls, data.size, canvas, person)
const field = new Field(data.size, solid.map(({ points }) => points), [...cars, ...backs].map(({ points }) => points))
if (!road) addRim(scene, ground, data.size, (x, z) => field.solid(x, z))
const shops = findShops(data, matches, field)
for (const { points } of blocks) field.block(points)
const storefronts = new Storefronts(scene, shops, ground)
scene.add(player.body)

const streetsOnly = data.roads.filter(drivable)
const [startX, startZ] = data.start ?? [0, 0]
let start = nearestRoad(streetsOnly.length ? streetsOnly : data.roads, Number(query.get('x') ?? startX), Number(query.get('z') ?? startZ))
const finish = road && along(road.stretch, road.stretch.to)
if (road) start = roadAt(road.stretch, road.stretch.from, road.carriageways[0])
const reached = field.reachable(start.x, start.z)
roll('town')
const posts = addPosts(scene, data, ground, walls, field, roads, reached)
shops.push(...posts.shops)
if (!road && !query.has('x')) start = standOff(start, posts.shops.map(({ door }) => door), streetsOnly, reached)
player.position.set(start.x, ground.at(start.x, start.z), start.z)
const north = start.dz > 0 ? -1 : 1
if (!road && !shops.some(({ door }) => reached(door))) shops.push({ name: 'Garage sale', trade: 'garage', ...roadside(start, reached), goods: [], stand: true })
if (speed) Math.random = seeded(1)
const seed = party?.seed ?? pack?.seed ?? fresh()
const spots = places(shops)
const keeper = shelve(shops, [start.x, start.z], reached, Math.random, trip?.promise, (shop) => luckOf(`${seed}|${name}|${spots.get(shop)}`))
const offers = road ? [] : trip?.here ?? (place ? holding(place, hidden(seed, trip?.start ?? startOf(guest ? null : pack, place)!, await stops())) : [])
const punch = offers.includes('punch') ? counter(shops, reached, luckOf(`${seed}|punch|${name}`)) : null
punch?.goods.push(TUNE)
const pumps = new Pumps(scene, data, ground, walls, field, roads, reached)
const here: Point = [start.x, start.z]
const shown = seen(photoWalls.lines, here, (x, z) => data.buildings.some(({ points }) => inside(points, x, z)))
player.yaw = query.has('yaw') ? Number(query.get('yaw')) : bestStreet(Math.atan2(-start.dx * north, -start.dz * north), streets(streetsOnly, here), shown, here)
player.body.rotation.y = player.yaw + Math.PI

await loaded(0.61)
performance.mark('shops')
const under = surfaces({ size: data.size, side: cover?.image.width ?? 0, pixels: cover && pixelsOf(cover.image), paved: laid ? pavement([laid.walks, laid.corners, laid.paths], data.size) : () => false, lawn: pavement([laid?.lawns], data.size), road: (x, z) => roads.covers(x, z, 0) })
const walked = new RoadIndex(laid ? [] : data.roads.filter(({ kind }) => STREETS.has(kind)))
const top = tread({ raised: laid ? ground.raised : null, road: (x, z, margin) => roads.covers(x, z, margin), path: laid ? pavement([laid.paths, laid.corners, laid.trails], data.size) : () => false, street: (x, z, margin) => walked.covers(x, z, margin) })
const net = network(road?.carriageways ?? data.roads, lots, data.size, (x, z) => field.solid(x, z))
const signalTime = addSignals(scene, lots?.signals ?? [], ground, net.lamps)
const walks = road ? [] : strolls(data.roads, data.size, (x, z) => field.solid(x, z), laid ? pavement([laid.walks, laid.corners, laid.paths], data.size) : () => true)
person.costumes = costumes
person.dress = uniform.dress
const friendly = party ? person.mates(SEATS - 1) : []
if (playable(settings.who)) person.appear({ who: settings.who, worn: -1, cop: false })
const bustle = new Bustle(scene, net, walks, locals, police.patrol, shops, ground, field, walls, road !== null)
bustle.traffic.onHonk = ({ x, z }) => sounds.horn(Math.max(0.2, 1 - Math.hypot(x - player.position.x, z - player.position.z) / 14))

const eye = query.get('eye')?.split(',').map(Number)
if (eye) {
  const [x, z, heading, pitch = 0, fov = 75] = eye
  const turn = (heading * Math.PI) / 180
  const tilt = (pitch * Math.PI) / 180
  camera.fov = fov
  camera.position.set(x, ground.at(x, z) + 2.5, z)
  camera.lookAt(x + Math.sin(turn) * Math.cos(tilt), camera.position.y + Math.sin(tilt), z - Math.cos(turn) * Math.cos(tilt))
  player.body.visible = false
  player.position.set(x, ground.at(x, z), z)
}

await forge(renderer, (name) => GUNS.includes(name as Gun) || isHeavy(name) || isPiece(name) || name === CLAYMORE)
roll('game')
const game = new Game({ scene, camera, player, person, ground, walls, field, shops, roads: streetsOnly, town: name, stations: stationSpots(data), pumps, trees: (laid?.trees ?? data.trees).map(([x, z]) => [x, z]), cars, size: data.size, bustle, police, under, top, tour: road && finish && { finish: [finish.x, finish.z], fast: HIGHWAY, threat: pressure(pack?.stage ?? 1, Math.max(1, pack?.fled ?? 1)), ...bounds(road) } })
let seated = riding(person, undefined, true)
game.fleet.driver = () => seated
bustle.fill(player.position.x, player.position.z)
game.seed = seed
if (!offers.includes('box')) game.box.leave()
if (pack) game.unpack(guest ? { ...pack, car: null, gas: 0 } : pack)
if (road) game.depart(...road.lane(road.stretch.from), SETTING)
await game.arms.load(person)
look.closeup.casters = [player.body, game.arms.group, ...Object.values(game.guns).map(({ body }) => body)]
const hud = new Hud(game, new Showcase(renderer, game.smith))
const lamplight = new Lamplight([...glows, ...shops.map(({ door }) => ({ x: door[0], z: door[1], reach: 8, bright: 0.45 }))], data.size, ground)
lamplight.reach(scene)
photoWalls.added = (mesh) => lamplight.reach(mesh)
game.racked = (body) => {
  look.closeup.casters.push(body)
  lamplight.reach(body)
}
game.box.added = (copy) => lamplight.reach(copy)
game.unracked = (body) => (look.closeup.casters = look.closeup.casters.filter((one) => one !== body))
await photoWalls.spread()
const reseat = () => {
  seated.geometry.dispose()
  seated = riding(person, undefined, true)
}
game.onOutfit = () => {
  person.change()
  reseat()
}
game.box.outfit = uniform.hung
game.onUniform = (on) => {
  person.suit(on)
  reseat()
}
storefronts.added = (body) => lamplight.reach(body)
element('hud').hidden = !bench
if (road) document.body.dataset.tour = 'true'

let night = pack?.night ?? (query.has('night') || settings.night)
const menu = element<HTMLDialogElement>('start')
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
let landing = 1
element('back').hidden = Boolean(road)
let escaping = false
const grab = () => (escaping ? player.free(true) : player.lock(canvas))
const picked = (name: string) => menu.querySelector<HTMLInputElement>(`[name=${name}]:checked`)!.value
menu.querySelector<HTMLInputElement>(`[name=time][value=${night ? 'night' : 'day'}]`)!.checked = true
if (pack?.first ?? settings.first) menu.querySelector<HTMLInputElement>('[name=view][value=first]')!.checked = true
menu.addEventListener('cancel', (event) => event.preventDefault())
const cast = element('cast')
cast.replaceChildren(...CHARACTERS.map(({ label }, who) => {
  const choice = document.createElement('label')
  const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'who', value: String(who), checked: who === person.guise.who })
  input.setAttribute('aria-label', label)
  choice.append(input, Object.assign(document.createElement('img'), { src: portrait(who), alt: '', width: 132, height: 176, draggable: false }))
  return choice
}))
const become = (who: number) => {
  if (person.appear({ ...person.guise, who })) reseat()
  cast.querySelector<HTMLInputElement>(`[value="${who}"]`)!.checked = true
}
const spread = () => {
  const lit = (party!.selves.get(0) as { night?: unknown } | undefined)?.night
  if (!party!.hosting && typeof lit === 'boolean' && lit !== night) {
    night = lit
    setLight()
  }
  if (!party!.hosting) for (const input of menu.querySelectorAll<HTMLInputElement>('[name=time]')) {
    input.disabled = true
    input.checked = (input.value === 'night') === night
  }
  const others = [...party!.tracks.keys()].map((seat) => ({ seat, who: readSelf(party!.selves.get(seat)).guise.who }))
  const taken = others.map(({ who }) => who)
  for (const input of cast.querySelectorAll('input')) input.disabled = taken.includes(Number(input.value))
  const { who } = person.guise
  if (others.some((other) => other.who === who && other.seat < party!.seat!)) become(untaken(who, taken))
}
menu.addEventListener('change', () => {
  if (!party || party.hosting) night = picked('time') === 'night'
  become(Number(picked('who')))
  setLight()
})
element('go').addEventListener('click', () => {
  sounds.renew()
  sessionStorage.removeItem('pack')
  player.first = picked('view') === 'first'
  keep({ night, first: player.first, who: person.guise.who })
  menu.close()
  grab()
  landing = still || road ? 1 : 0
  element('hud').hidden = landing < 1
})
element('start-name').textContent = label
const first = trip?.start ?? startOf(guest ? null : pack, place)
if (!road && first && place) game.rounds.stage = Math.max(trip?.stage ?? 1, stageOf(first, place))
if (!road && first && place) {
  const { crossing, miles } = nearest(first, place)
  game.border = Boolean(borderTown(first, place))
  const facts = [[COUNTRIES[crossing.country], `${crossing.name} ${Math.round(miles)} mi`], ...(pack ? [] : [['Towns', String(townsFor(miles))]]), ...(game.border ? [['Rounds to cross', String(NEEDED)]] : [])]
  element('start-goal').hidden = false
  element('start-goal').replaceChildren(...facts.flatMap(([term, fact]) => [Object.assign(document.createElement('dt'), { textContent: term }), Object.assign(document.createElement('dd'), { textContent: fact })]))
}
const FEW = ['Move', 'Sprint', 'Attack', 'Aim', 'Use', 'Pack, hold', 'Town map', 'Start round']
const listKeys = () => {
  const keys = document.body.dataset.pad ? PAD_KEYS() : KEYS
  for (const list of document.querySelectorAll<HTMLElement>('.keys')) list.replaceChildren(...keys.filter(([, does]) => !('few' in list.dataset) || FEW.includes(does)).flatMap(([key, does]) => [Object.assign(document.createElement('dt'), { textContent: key }), Object.assign(document.createElement('dd'), { textContent: does })]))
}
addEventListener('padchange', listKeys)
listKeys()

const pause = element<HTMLDialogElement>('pause')
let ready = bench || eye !== null
let away = false
const held = () => !ready || menu.open || pause.open || landing < 1 || away
const halted = () => (party ? !ready || (menu.open && party.hosting) : held())
const rest = () => {
  player.sighting = false
  game.trigger(false)
  game.drop()
}
const hold = () => {
  if (held() || eye || bench || game.stopped) return
  leaving(false)
  rest()
  document.exitPointerLock()
  pause.showModal()
}
const back = () => {
  if (!away) return
  away = false
  grab()
}
listen()
addEventListener('focus', back)
for (const kind of ['keydown', 'mousedown', 'mousemove'] as const) addEventListener(kind, () => (kind !== 'mousemove' || document.pointerLockElement) && back(), { capture: true })
addEventListener('keydown', (event) => {
  if (!document.querySelector('dialog[open]') && !event.metaKey && !event.ctrlKey && !event.altKey && !/^F\d/.test(event.code)) event.preventDefault()
  if (event.code !== 'Escape') return
  escaping = true
  if (!pause.open) return
  event.preventDefault()
  event.stopImmediatePropagation()
  if (!event.repeat) pause.close()
}, { capture: true })
addEventListener('keyup', (event) => {
  if (event.code !== 'Escape' || !escaping) return
  event.preventDefault()
  escaping = false
  if (!held()) grab()
}, { capture: true })
hush(held)
const RECLAIM = 250
let locked = false
document.addEventListener('pointerlockchange', () => {
  const had = locked
  locked = Boolean(document.pointerLockElement)
  if (!had || locked || held() || map.open || game.stopped) return
  if (!document.hasFocus()) return
  grab()
  setTimeout(() => {
    if (!document.pointerLockElement && document.hasFocus()) hold()
  }, RECLAIM)
})
addEventListener('blur', () => {
  if (held() || eye || bench || game.stopped) return
  rest()
  away = true
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  away = false
  hold()
})
addEventListener('keydown', (event) => {
  if (event.code !== 'Escape' || held()) return
  event.preventDefault()
  if (map.open) map.show(false)
  else hold()
})
pause.addEventListener('close', grab)
element('resume').addEventListener('click', () => {
  sounds.renew()
  pause.close()
  grab()
})
element('back').addEventListener('click', () => location.assign('/'))
if (guest) {
  element('again').hidden = true
  element('elsewhere').textContent = 'Leave game'
  element('back').textContent = 'Leave game'
  for (const id of ['elsewhere', 'back']) element(id).addEventListener('click', quit, { capture: true })
}
const leave = element('leave')
let sure = false
const leaving = (now: boolean) => {
  sure = now
  leave.textContent = now ? 'Lose this run' : 'Quit'
}
leave.addEventListener('click', () => {
  if (!sure) return leaving(true)
  if (guest) quit()
  location.assign('/')
})
element('look').addEventListener('click', () => {
  map.show(true)
  pause.close()
})
const slide = (name: 'sound' | 'mouse', apply: (value: number) => void) => {
  const input = element<HTMLInputElement>(name)
  input.before(icon(name))
  input.value = String(settings[name])
  apply(settings[name])
  input.addEventListener('input', () => {
    keep({ [name]: input.valueAsNumber })
    apply(input.valueAsNumber)
  })
}
slide('sound', (value) => sounds.volume(value))
slide('mouse', (value) => (player.mouse = value))
player.strode = (kind, loud) => (kind === 'land' ? sounds.land() : sounds.step(loud, player.moving, under(player.position.x, player.position.z)))
function setLight() {
  look.set(night)
  lamplight.set(night)
  bustle.night = night
  game.effects.dim = night ? 0.3 : 1
  glow(night)
  lamps.emissiveIntensity = night ? 5 : 0
}
setLight()

game.onAway = (carried) => {
  if (road) {
    const { car } = carried
    const whole = (car?.health ?? 0) > 0
    const spare = pack ?? { from: place && { label: place.label, lon: place.lon, lat: place.lat }, start: first && { label: first.label, lon: first.lon, lat: first.lat }, gas: TESTING }
    sessionStorage.setItem('pack', JSON.stringify({ ...carried, ...spare, first: player.first, night, car: whole ? car : null, gas: whole ? spare.gas : 0 }))
    return location.assign(place ? `/?town=${encodeURIComponent(name)}` : '/')
  }
  sessionStorage.setItem('pack', JSON.stringify({ ...carried, night, here: offers, from: place && { label: place.label, lon: place.lon, lat: place.lat }, start: first && { label: first.label, lon: first.lon, lat: first.lat }, driven: pack?.driven ?? 0, leaving: true }))
  location.assign('/')
}

const map: TownMap = new TownMap(element('map'), data, shops.filter(({ shut }) => !shut), storefronts.found, pumps.spots, keeper, punch, still, (open) => {
  if (game.driving) game.pedals.release()
  player.read(open)
  if (open) rest()
  else if (!held() && !game.stopped) grab()
})
addEventListener('keydown', ({ code, repeat }) => game.pedals.press(code, repeat))
addEventListener('keyup', ({ code }) => game.pedals.lift(code))
const pad = new Pad({ game, player, held, pause: hold, map })
addEventListener('keydown', (event) => {
  if (game.stopped) return
  if (event.code === 'KeyM' && !event.repeat) map.show(!map.open)
  if (event.code === 'KeyN' && !event.repeat) {
    night = !night
    setLight()
  }
})

if (room && party) {
  const { flip } = openTalk(room, element('talk'), 'Y')
  const door = element('door')
  setInterval(() => {
    const [knock] = meeting()?.knocks ?? []
    if (door.dataset.name === (knock?.id ?? '')) return
    door.dataset.name = knock?.id ?? ''
    door.hidden = !knock
    if (knock) door.replaceChildren(keycap('J'), `Let in ${knock.name}`)
  }, 300)
  addEventListener('keydown', (event) => {
    const [knock] = meeting()?.knocks ?? []
    if (event.code === 'KeyJ' && !event.repeat && knock) answer(knock, true)
    if (event.code === 'KeyY' && !event.repeat && !(event.target instanceof HTMLInputElement)) void flip()
  })
}

const supply = new Supply({ made, advance, free: (gun) => game.retire(gun) })

const SLOWED = 0.25
const PAUSED = 250

function resize() {
  renderer.setPixelRatio(sharpness(innerWidth, innerHeight, devicePixelRatio))
  renderer.setSize(innerWidth, innerHeight, false)
  document.documentElement.style.setProperty('--size', String(Math.min(1.7, Math.max(0.85, innerHeight / 860))))
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  rendered = 0
}
let rendered = 0
addEventListener('resize', resize)
resize()

const named = streetsOnly.filter((road) => road.name)
const street = element('street')
const stats = element('stats')
stats.hidden = !bench
let frames = 0
let since = performance.now()
let last = since
let warmed = false
const pace = new Pace()

const ahead = new THREE.Vector3()
let open = 1

function report(now: number) {
  open = openness((x, z) => field.solid(x, z, WALL), player.position.x, player.position.z)
  const near = nearestRoad(named, player.position.x, player.position.z)
  street.textContent = near.distance < 25 ? near.road.name : ''
  const rate = Math.round((frames * 1000) / (now - since))
  const feet = Math.round(player.position.y * 3.28084).toLocaleString()
  stats.textContent = `${road && !road.surveyed ? '' : `${feet} ft · `}${rate} fps`
  signs.update(player.position.x, player.position.z)
  updateTrees(player.position.x, player.position.z)
  updateCars(player.position.x, player.position.z)
  detail(player.position.x, player.position.z)
  updateProps(player.position.x, player.position.z)
  photoWalls.update(player.position.x, player.position.z)
  void photoWalls.trickle()
  storefronts.update(player.position.x, player.position.z)
  supply.want(game.needs(), (now - since) / 1000)
  frames = 0
  since = now
}

let parted = false
let friends: Friends | null = null
if (party) {
  const [{ Friends }, { besides }] = await Promise.all([import('./friends'), import('./pose')])
  friends = new Friends(scene, friendly, party, ground, blades, (gun) => (GUNS.some((one) => one === gun) ? game.guns[gun as Gun] : null))
  const [x, z] = besides([start.x, start.z], [start.dx, start.dz], party.seat!)
  if (party.seat && !field.solid(x, z)) player.position.set(x, ground.floor(x, z), z)
  const riders = friendly.map((mate) => riding(mate, undefined, true))
  friends.onGuise = (friend) => {
    riders[friend].geometry.dispose()
    riders[friend] = riding(friendly[friend], undefined, true)
  }
  friends.onLean = (seat, out) => game.fleet.lean(seat, out)
  friends.sill = (seat) => game.fleet.sill(seat)
  setInterval(spread, 250)
  game.fleet.riderOf = (seat) => riders[(seat > party.seat! ? seat - 1 : seat)] ?? null
  own = () => [{ x: player.position.x, y: player.position.y, z: player.position.z, facing: game.driving ? game.fleet.turn : player.body.rotation.y, speed: game.driving ? game.fleet.speed : player.pace }, { ...game.self, night }, () => game.news()]
  const mates = () => [...party.tracks].flatMap(([seat, track]) => {
    const pose = track.at(performance.now())
    return pose ? [{ seat, x: pose.x, y: pose.y, z: pose.z, facing: pose.facing, speed: pose.speed, self: readSelf(party.selves.get(seat)) }] : []
  })
  game.partner({ hosting: party.hosting, seat: party.seat!, mates, tell: (deed, seat) => party.tell(deed, seat) })
  party.onNews = (news, sent, now) => game.hear(news as ReturnType<typeof game.news>, sent, now)
  party.check = readDeed
  party.onDeed = (given, seat) => {
    const deed = given as Deed
    party.hosting ? game.asked(deed, seat) : game.told(deed, seat)
  }
  Math.random = chance
  if (bench) Object.assign(window, { party, friends })
}

const tick = (now: number) => {
  const passed = Math.max(0, (now - last) / 1000)
  const delta = Math.min(0.05, passed)
  last = now
  if (warmed) {
    next()
    supply.spend(passed * 1000, menu.open || pause.open || away)
  }
  if (!warmed || ((menu.open || pause.open || away) && !party && now - rendered < PAUSED)) return
  rendered = now
  if (!eye) {
    pad.update(delta)
    const step = halted() ? 0 : delta * (game.wheel && !party ? SLOWED : 1)
    if (!game.stopped && !game.driving) player.update(step)
    if (!game.driving) player.aim(camera)
    game.update(step)
    if (game.driving && game.hang < 1) game.fleet.chase(camera, player, game.hang ? 0 : step)
    if (game.hang) {
      const [from, turn, wide] = [camera.position.clone(), camera.quaternion.clone(), camera.fov]
      player.aim(camera)
      if (game.hang < 1) {
        const share = game.hang * game.hang * (3 - 2 * game.hang)
        camera.position.lerpVectors(from, camera.position, share)
        camera.quaternion.slerpQuaternions(turn, camera.quaternion, share)
        camera.fov = wide + (camera.fov - wide) * share
        camera.updateProjectionMatrix()
      }
    }
    signalTime.value = bustle.traffic.time
    posts.update(step, player.position.x, player.position.z, game.driving)
    player.body.visible = !game.scoped && !game.seated
    if (landing < 1 && !menu.open) {
      landing = Math.min(1, landing + Math.min(0.4, passed) / LANDING)
      swoop(camera, landing)
      if (landing === 1) element('hud').hidden = false
    }
    friends?.update(step, performance.now())
    if (party?.over && !game.fleet.gone && mine) {
      if (!parted) location.assign('/')
      parted = true
    } else if (party?.over && !game.stopped) game.lose()
    hud.update()
    storefronts.shrink(player.position.x, player.position.z)
    if (map.open) map.draw({ x: player.position.x, z: player.position.z, yaw: player.yaw, loot: game.loot.pieces, box: game.box, trip: game.fleet })
  }
  if (document.hidden && party) return
  camera.getWorldDirection(ahead)
  sounds.field(camera.position, ahead, open)
  sounds.air(night, game.driving ? Math.abs(game.fleet.speed) : 0, held() || game.stopped)
  updateCars(player.position.x, player.position.z)
  look.driving = game.seated
  pace.update(passed * 1000)
  look.scale = pace.scale
  look.easy = pace.easy
  look.lean = pace.lean
  look.render(player.position)
  frames++
  if (now - since > 400) report(now)
}
renderer.setAnimationLoop(tick)
if (party) steady(33, () => document.hidden && tick(performance.now()))
signs.update(player.position.x, player.position.z)
updateTrees(player.position.x, player.position.z)
updateCars(player.position.x, player.position.z)
detail(player.position.x, player.position.z)
updateProps(player.position.x, player.position.z)
photoWalls.update(player.position.x, player.position.z)
for (let i = 0; i <= game.pockets.guns.length; i++) {
  game.arm()
  await Promise.all([game.armory.settled(), game.smith.settled()])
  game.arm()
}
await loaded(0.73)
performance.mark('game')
await photoWalls.fill((share) => fill(0.73 + share * 0.04))
const sheets = pictures(scene)
for (const [i, sheet] of sheets.entries()) {
  renderer.initTexture(sheet)
  fill(0.77 + (0.13 * i) / sheets.length)
  await breathe()
}
await loaded(0.9)
performance.mark('pictures')
const rides = DESIGNED.map((_, design) => carBody(design, PAINTS[0]))
rides[0].seat(seated)
const samples = new THREE.Group().add(...swatches(), ...game.effects.samples())
samples.position.copy(player.position)
lamplight.reach(samples)
const worn = coats()
worn.position.copy(player.position)
lamplight.reach(worn)
look.closeup.casters.push(worn)
await grained()
await warm(look, renderer, scene, [...rides, samples, worn], () => look.render(player.position), (share) => fill(0.9 + share * 0.08))
look.closeup.casters = look.closeup.casters.filter((one) => one !== worn)
lighten()
shipping(renderer)
supply.want(game.needs(), 0)
begin()
warmed = true
await loaded(1)
performance.mark('shaders')
element('loading').hidden = true
if (!eye && !bench) menu.showModal()
ready = true
performance.mark('ready')
if (!eye && !road && !drawn && (!bench || query.has('paint'))) {
  roam(name, () => ({ x: player.position.x, z: player.position.z, room: spare({ stopped: game.stopped, slow: pace.easy, moving: Boolean(game.driving) && Math.abs(game.fleet.speed) > CRAWL }) }), ({ walls, tones }) => {
    for (const [building, { color }] of Object.entries(tones)) {
      const known = wallColor(data.buildings[Number(building)], color)
      if (known) recolor(Number(building), known)
    }
    photoWalls.hear(walls.filter(walled))
  })
}
if (query.has('bench')) {
  Object.assign(window, { dodge: { bustle, signalTime, THREE, scene, camera, renderer, look, player, report, game, hud, heavy, field, shops, map, road, warp: (far: number, speed = 0) => road && game.fleet.place(...road.lane(far), speed) } })
  const context = renderer.getContext()
  const pixels = new Uint8Array(4)
  const draw = () => {
    look.render(player.position)
    context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixels)
  }
  for (let i = 0; i < 5; i++) draw()
  const from = performance.now()
  for (let i = 0; i < 30; i++) draw()
  const each = (performance.now() - from) / 30
  const { triangles, calls } = renderer.info.render
  document.title = `bench ${each.toFixed(1)} ms, ${triangles} triangles, ${calls} calls, ${renderer.domElement.width}x${renderer.domElement.height}`
}
if (speed) {
  const { measure } = await import('./speed')
  renderer.setAnimationLoop(null)
  await measure({ town: name, renderer, game, player, look, supply, menu, shops, walks, ways: net.ways, tick, only: (query.get('speed') ?? '').split(',').filter(Boolean) })
}
