import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const PAINT = `
varying vec2 vUv;
uniform vec3 top, high, low, rim, glow, cloud, shade;
uniform vec3 sun;
uniform float cover, stars;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float puff(vec2 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 8; i++) { sum += noise(p) * size; p = mat2(1.6, 1.2, -1.2, 1.6) * p; size *= 0.5; }
  return sum;
}
void main() {
  float around = (vUv.x - 0.5) * 6.2831853, up = (vUv.y - 0.5) * 3.14159265;
  vec3 ray = vec3(cos(around) * cos(up), sin(up), sin(around) * cos(up));
  float rise = clamp(ray.y, 0.0, 1.0);
  vec3 color = mix(rim, low, smoothstep(0.0, 0.1, rise));
  color = mix(color, high, smoothstep(0.06, 0.38, rise));
  color = mix(color, top, smoothstep(0.3, 0.95, rise));
  float near = max(0.0, dot(ray, sun));
  color += glow * (pow(near, 6.0) * 0.12 + pow(near, 60.0) * 0.3 + smoothstep(0.9995, 0.9998, near) * 6.0);
  if (stars > 0.0 && rise > 0.02) {
    vec2 grid = vUv * vec2(700.0 * max(0.2, cos(up)), 350.0), cell = floor(grid);
    vec2 off = fract(grid) - 0.3 - 0.4 * vec2(hash(cell + 3.0), hash(cell + 5.0));
    float size = hash(cell + 7.0);
    color += stars * step(0.985, hash(cell)) * size * size * 1.4 * exp(-dot(off, off) * 90.0) * smoothstep(0.02, 0.3, rise);
  }
  if (ray.y > 0.015) {
    vec2 flat2 = ray.xz / (ray.y + 0.11) * 1.7 + 3.7;
    vec2 bent = flat2 + 0.4 * vec2(puff(flat2 * 1.1 + 9.0), puff(flat2 * 1.1 + 31.0));
    float thick = puff(bent);
    float solid = smoothstep(cover, cover + 0.13, thick);
    float toward = puff(bent + normalize(sun.xz + 0.001) * 0.14);
    float lit = clamp(0.62 + (thick - toward) * 3.2 - (thick - cover) * 0.9, 0.0, 1.0);
    vec3 body = mix(shade, cloud, lit) + glow * pow(near, 8.0) * 0.12;
    color = mix(color, mix(rim, body, smoothstep(0.02, 0.22, rise)), solid * smoothstep(0.015, 0.14, rise) * 0.94);
    float wisp = smoothstep(0.5, 0.85, puff(flat2 * vec2(0.35, 1.7) + 50.0));
    color = mix(color, cloud, wisp * 0.22 * smoothstep(0.1, 0.4, rise));
  }
  gl_FragColor = vec4(color, 1.0);
}`

export interface Weather {
  top: string
  high: string
  low: string
  rim: string
  glow: string
  cloud: string
  shade: string
  cover: number
  stars: number
}

export function paintSky(renderer: THREE.WebGLRenderer, weather: Weather, sun: THREE.Vector3) {
  const { cover, stars, ...colors } = weather
  const material = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: PAINT,
    uniforms: {
      ...Object.fromEntries(Object.entries(colors).map(([name, color]) => [name, { value: new THREE.Color(color) }])),
      sun: { value: sun.clone().normalize() },
      cover: { value: cover },
      stars: { value: stars },
    },
    depthTest: false,
    depthWrite: false,
  })
  const target = new THREE.WebGLRenderTarget(4096, 2048, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false })
  target.texture.mapping = THREE.EquirectangularReflectionMapping
  target.texture.wrapS = THREE.RepeatWrapping
  const quad = new FullScreenQuad(material)
  renderer.setRenderTarget(target)
  quad.render(renderer)
  renderer.setRenderTarget(null)
  quad.dispose()
  material.dispose()
  return target.texture
}
