import * as THREE from 'three'

export const SURFACES = ['brick', 'painted', 'stone', 'stucco', 'wood', 'metal', 'asphalt', 'concrete', 'shingle', 'flat', 'earth', 'grass'] as const
export type Surface = (typeof SURFACES)[number] | 'trim'
export type Materials = Record<Surface, THREE.MeshStandardMaterial>

const LEVEL = 0.35
const ROUGH: Partial<Record<Surface, number>> = { metal: 0.5, asphalt: 0.95, brick: 0.92 }
const BUMP: Partial<Record<Surface, number>> = { trim: 0.25, stucco: 0.7, painted: 0.8, shingle: 1.2 }

const SCALE: Partial<Record<Surface, number>> = { stone: 0.45 }

const PLAIN = new Set<Surface>(['shingle', 'painted'])

export const NOISE = `
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise2(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
`

const PLACE = `
vec3 flatNormal = normalize(normal);
vec2 placed = position.xz;
if (abs(flatNormal.y) < SLOPED) {
  vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), flatNormal));
  placed = vec2(dot(position, across), dot(position, cross(flatNormal, across)));
}
vPlace = placed;
vMapUv = placed / SIZE;
vNormalMapUv = vMapUv;
`

const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
blank.needsUpdate = true
const paint = { value: blank as THREE.Texture }

export function setPaint(texture: THREE.Texture) {
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = false
  texture.generateMipmaps = false
  texture.minFilter = texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  paint.value = texture
}

export function worn(material: THREE.MeshStandardMaterial, size: number, sloped: number, grime: number, plain = false) {
  material.defines = { ...material.defines, SIZE: size.toFixed(3), SLOPED: sloped.toFixed(3), GRIME: grime.toFixed(3) }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.paint = paint
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlace;\nattribute vec2 paint;\nvarying vec2 vPaint;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n${PLACE}\nvPaint = paint;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vPlace;\nvarying vec2 vPaint;\nuniform sampler2D paint;\n${NOISE}`)
      .replace(
        '#include <map_fragment>',
        `${plain ? '#ifdef USE_MAP\ndiffuseColor.rgb *= vec3(dot(texture2D(map, vMapUv).rgb, vec3(0.3333)));\n#endif' : '#include <map_fragment>'}
        float blotch = noise2(vPlace * 0.35) * 0.6 + noise2(vPlace * 1.7) * 0.4;
        float streak = noise2(vec2(vPlace.x * 3.1, vPlace.y * 0.22));
        diffuseColor.rgb *= texture2D(paint, vPaint).rgb * (1.0 - GRIME * (blotch * 0.65 + streak * 0.35));`,
      )
  }
  material.customProgramCacheKey = () => `worn-${size}-${sloped}-${grime}-${plain}`
  return material
}

export const VERGE = `
float shore(sampler2D cover, vec2 spot) { return (texture2D(cover, spot).b - 0.502) * 4.0; }
float unpaved(sampler2D cover, vec2 spot, float size) {
  vec2 near = vec2(1.5 / size, 0.0);
  vec2 away = vec2(shore(cover, spot + near.xy) - shore(cover, spot - near.xy), shore(cover, spot + near.yx) - shore(cover, spot - near.yx));
  vec2 beyond = spot + away / max(length(away), 0.001) * 2.5 / size;
  return 1.0 - smoothstep(0.3, 0.6, texture2D(cover, beyond).g);
}
float ragged(vec2 p) { return noise2(p * 0.7) * 0.5 + noise2(p * 3.1) * 0.3 + noise2(p * 11.0) * 0.2; }
vec3 grit(vec3 hue, float grain) {
  float level = clamp(dot(hue, vec3(0.3, 0.6, 0.1)), 0.12, 0.4);
  return mix(vec3(level), hue, 0.4) * vec3(1.04, 1.0, 0.88) * (0.45 + grain * 1.3);
}
`

export function frayed(material: THREE.MeshStandardMaterial, cover: THREE.Texture, tint: THREE.Texture, soil: THREE.Texture, size: number) {
  const before = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer)
    Object.assign(shader.uniforms, { cover: { value: cover }, tint: { value: tint }, soil: { value: soil } })
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform sampler2D cover;\nuniform sampler2D tint;\nuniform sampler2D soil;\n${VERGE}\nvoid main() {`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec2 town = vec2(vPlace.x, -vPlace.y) / ${size.toFixed(1)} + 0.5;
        float inward = -shore(cover, town);
        float worn = inward < 0.7 ? 1.0 - smoothstep(0.0, 0.12, inward - ragged(vPlace) * 0.7 + 0.2) : 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, grit(texture2D(tint, town).rgb, texture2D(soil, vPlace / 2.3).g), worn * unpaved(cover, town, ${size.toFixed(1)}));`,
      )
  }
  material.customProgramCacheKey = () => `${key}-frayed-${size}`
}

export async function loadMaterials(): Promise<Materials> {
  const loader = new THREE.TextureLoader()
  const sizes: Record<Surface, number> = await fetch('/shared/surfaces/sizes.json').then((reply) => reply.json())
  const load = async (file: string, color: boolean) => {
    const texture = await loader.loadAsync(`/shared/surfaces/${file}.webp`)
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.anisotropy = 8
    if (color) texture.colorSpace = THREE.SRGBColorSpace
    return texture
  }
  const entries = await Promise.all(
    ([...SURFACES, 'trim'] as Surface[]).map(async (name) => {
      const file = name === 'trim' ? 'stucco' : name
      const [map, normalMap] = await Promise.all([load(file, true), load(`${file}-normal`, false)])
      const bump = BUMP[name] ?? 1
      const material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map,
        normalMap,
        normalScale: new THREE.Vector2(bump, bump),
        roughness: ROUGH[name] ?? 0.9,
        metalness: name === 'metal' ? 0.25 : 0,
        side: THREE.DoubleSide,
      })
      material.color.setScalar(1 / LEVEL)
      const ground = name === 'asphalt' || name === 'concrete'
      return [name, worn(material, sizes[file as Surface] * (SCALE[name] ?? 1), ground ? 0.6 : 0.985, ground ? 0.42 : 0.3, PLAIN.has(name))] as const
    }),
  )
  return Object.fromEntries(entries) as Materials
}

export function roomGlass() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#1c2226', roughness: 0.05, metalness: 0.35, side: THREE.DoubleSide })
  const lit = { value: 0 }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lit = lit
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 paint;\nvarying vec2 vShade;\nvarying vec3 vSpot;\nvarying vec3 vOut;\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vOut = normal; vUp = uv.y; vShade = paint;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float lit;\nvarying vec2 vShade;\nvarying vec3 vSpot;\nvarying vec3 vOut;\nvarying float vUp;\n${NOISE}`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 outward = normalize(vOut);
        vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), outward));
        vec3 ray = normalize(vSpot - cameraPosition);
        vec3 look = vec3(dot(ray, across), ray.y, max(0.02, -dot(ray, outward)));
        vec3 room = vec3(4.2, 3.05, 4.5);
        vec2 cell = vec2(floor(dot(vSpot, across) / room.x), floor(vUp / room.y));
        vec3 from = vec3(mod(dot(vSpot, across), room.x), mod(vUp, room.y), 0.0);
        vec3 far = vec3(look.x > 0.0 ? room.x : 0.0, look.y > 0.0 ? room.y : 0.0, room.z);
        vec3 reach = (far - from) / (abs(look) + 1e-4) * sign(look) ;
        float hit = min(min(abs(reach.x), abs(reach.y)), abs(reach.z));
        vec3 at = from + look * hit;
        float kind = hash21(cell + floor(vSpot.xz / 30.0));
        vec3 paint = mix(vec3(0.44, 0.37, 0.28), vec3(0.42, 0.44, 0.42), kind);
        bool side = hit > abs(reach.x) - 1e-3;
        bool back = hit > abs(reach.z) - 1e-3;
        bool home = vShade.x > 0.5;
        if (home && (side || back)) paint = mix(vec3(0.5, 0.45, 0.37), vec3(0.4, 0.45, 0.46), kind);
        else if (side || back) {
          vec2 wall = back ? at.xy : vec2(at.z + 9.0, at.y);
          vec2 shelf = vec2(floor(wall.x / 0.24), floor(wall.y / 0.42));
          float goods = hash21(shelf + cell * 7.0);
          vec2 slot = fract(vec2(wall.x / 0.24, wall.y / 0.42));
          vec3 tint = mix(vec3(0.2 + 0.45 * hash21(shelf + 1.7)), 0.2 + 0.5 * vec3(hash21(shelf + 1.7), hash21(shelf + 5.1), hash21(shelf + 9.4)), 0.35) * vec3(1.0, 0.92, 0.8);
          if (wall.y < 2.2 && wall.y > 0.3 && slot.y > 0.08 && slot.y < 0.25 + goods * 0.6 && slot.x > 0.1) paint = tint * 0.8;
          else if (wall.y < 2.2 && slot.y <= 0.08) paint *= 0.45;
        } else if (look.y < 0.0) paint = vec3(0.23, 0.17, 0.12);
        else {
          vec2 panel = abs(fract(at.xz / vec2(2.1, 1.5)) - 0.5);
          paint = panel.x < 0.3 && panel.y < 0.08 ? vec3(2.4, 2.2, 1.8) : vec3(0.42);
        }
        float open = step(0.25, hash21(cell * 3.3 + 0.7));
        float fade = exp(-at.z * 0.16);
        if (home) {
          float habit = hash21(vec2(floor(vShade.x) * 1.37, 4.1));
          float drop = hash21(vec2(floor(vShade.x) * 2.11, 9.3));
          float across1 = abs(fract(vShade.x) - 0.5) * 2.0;
          bool blind = habit < 0.45 && vShade.y > 1.0 - (0.25 + drop * 0.6);
          bool drape = habit >= 0.45 && habit < 0.8 && across1 > 0.45 + drop * 0.2;
          if (blind || drape) {
            float fold = blind ? 0.9 + 0.1 * step(0.25, fract(vUp / 0.07)) : 0.8 + 0.2 * sin(across1 * 42.0);
            paint = mix(vec3(0.86, 0.82, 0.73), vec3(0.62, 0.6, 0.56), drop) * fold;
            fade = 1.0;
          }
          open = step(0.6, drop);
        }
        float glance = pow(1.0 - clamp(look.z, 0.0, 1.0), 3.0);
        totalEmissiveRadiance += paint * fade * (1.0 - glance * 0.8) * mix(0.3, mix(0.04, 1.25, open), lit) * mix(vec3(1.0), vec3(1.0, 0.82, 0.58), lit);`,
      )
  }
  return { material, lit }
}
