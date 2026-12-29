import * as THREE from 'three'
import { Closeup, closeup } from './closeup'
import { Finish } from './finish'
import { paintSky, type Weather } from './sky'
import type { Horizon } from './horizon'
import { Surroundings } from './surroundings'

const DAY: Weather = { top: '#566d84', high: '#8496a5', low: '#b4b7b4', rim: '#d3c6ad', glow: '#ffc787', cloud: '#e2d9c8', shade: '#8b8e94', cover: 0.47, stars: 0 }
const NIGHT: Weather = { top: '#070b16', high: '#0e1628', low: '#1d273e', rim: '#36394a', glow: '#8fa6d8', cloud: '#343d54', shade: '#141c30', cover: 0.52, stars: 1 }

const [SHADOWS, SMOOTH] = [[4096, 2048, 1024], [4, 2, 2]]

export class Look {
  private sky = new THREE.HemisphereLight()
  private sun = new THREE.DirectionalLight()
  private fill = new THREE.AmbientLight('#808080', 1)
  private offset = new THREE.Vector3()
  private scene: THREE.Scene
  private renderer: THREE.WebGLRenderer
  private camera: THREE.PerspectiveCamera
  private skies: (THREE.Texture | null)[] = [null, null]
  private finish = new Finish()
  horizon: Horizon | null = null
  driving = false
  easy = false
  private turn = 0
  static readonly SUN = new THREE.Vector3(-150, 124, 108)
  readonly closeup = new Closeup()
  private surroundings: Surroundings

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.scene = scene
    this.renderer = renderer
    this.surroundings = new Surroundings(renderer)
    this.camera = camera
    renderer.shadowMap.enabled = true
    renderer.shadowMap.autoUpdate = false
    renderer.toneMapping = THREE.NeutralToneMapping
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(4096, 4096)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.04
    this.sun.shadow.radius = 3
    Object.assign(this.sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 500 })
    scene.add(this.sky, this.sun, this.sun.target, this.fill)
  }

  set scale(share: number) {
    this.finish.scale = share
  }

  set lean(level: 0 | 1 | 2) {
    const { shadow } = this.sun
    const side = SHADOWS[level]
    if (shadow.mapSize.x === side) return
    shadow.mapSize.set(side, side)
    shadow.map?.dispose()
    shadow.map = null
    this.finish.smooth = SMOOTH[level]
  }

  set(night: boolean) {
    this.surroundings.stale()
    this.offset.set(-150, night ? 170 : 124, night ? -70 : 108)
    this.fill.intensity = night ? 1 : 0.95
    this.finish.grade(night ? 0.97 : 0.8, night ? 0.28 : 0.34)
    const sky = (this.skies[night ? 1 : 0] ??= paintSky(this.renderer, night ? NIGHT : DAY, this.offset))
    this.scene.background = this.scene.environment = sky
    this.finish.glow = night ? 0.6 : 0.42
    closeup.dusk.value = Number(night)
    this.scene.environmentIntensity = night ? 1.5 : 0.75
    this.scene.fog = new THREE.Fog(night ? '#222b40' : '#c6bca6', night ? 60 : 90, night ? 500 : this.horizon ? 4200 : 950)
    this.horizon?.set(night ? '#1c2336' : '#aeb2b0', night ? 0.8 : 0.16, night ? '#39435c' : '#ffe9cc')
    this.sky.color.set(night ? '#7d8cb0' : '#b7c1ca')
    this.sky.groundColor.set(night ? '#30303a' : '#8b7557')
    this.sky.intensity = night ? 1.5 : 1.6
    this.sun.color.set(night ? '#b3c2e2' : '#ffd3a0')
    this.sun.intensity = night ? 1.5 : 5.6
    this.renderer.toneMappingExposure = night ? 1.35 : 1.12
  }

  prepare() {
    return this.finish.prepare(this.renderer, this.scene, this.camera)
  }

  render(focus: THREE.Vector3) {
    this.sun.target.position.copy(focus)
    this.sun.position.copy(focus).add(this.offset)
    if (!this.driving) this.surroundings.render(this.renderer, this.scene, focus, this.closeup.casters)
    this.closeup.render(this.renderer, focus, this.offset.clone().normalize())
    this.renderer.shadowMap.needsUpdate = !this.easy || this.driving || this.turn++ % 2 === 0
    this.finish.render(this.renderer, this.scene, this.camera)
  }
}
