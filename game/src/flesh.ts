import * as THREE from 'three'
import { closeup } from './closeup'
import { pelt, RELIEF } from './grain'

const SPECKS = Array.from({ length: 14 }, (_, i) => {
  const angle = i * 2.3999632
  const far = Math.sqrt((i + 0.5) / 14)
  return `vec2(${(Math.cos(angle) * far).toFixed(4)}, ${(Math.sin(angle) * far).toFixed(4)})`
})

const PARTS = `
varying vec3 vStrand;
varying vec4 vClose;
varying vec3 vRound;
uniform sampler2D detailMap;
uniform sampler2D closeDepth;
uniform float closeOn, grown;
float fleshy = 0.0, thin = 0.0, hairy = 0.0, wet = 0.0, woven = 0.0, closeShade = 1.0;
vec3 roundNormal = vec3(0.0, 0.0, 1.0), strand = vec3(0.0, 1.0, 0.0);

float shadeClose() {
  if (closeOn < 0.5 || any(greaterThan(abs(vClose.xyz - 0.5), vec3(0.5)))) return 1.0;
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  mat2 spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
  vec2 specks[14] = vec2[14](${SPECKS.join(', ')});
  float here = vClose.z - 0.0005, gap = 0.0, hits = 0.0;
  for (int i = 0; i < 14; i++) {
    float there = texture2D(closeDepth, vClose.xy + spin * specks[i] * 0.006).x;
    if (there < here) { gap += here - there; hits += 1.0; }
  }
  if (hits < 0.5) return 1.0;
  float wide = clamp(gap / hits * 7.9 * 0.012, 0.0009, 0.007);
  float lit = 0.0;
  for (int i = 0; i < 14; i++) lit += step(here, texture2D(closeDepth, vClose.xy + spin * specks[i] * wide).x);
  return lit / 14.0;
}

float shine(vec3 along, vec3 half_, float power) {
  float across = dot(along, half_);
  return smoothstep(-1.0, 0.0, across) * pow(max(0.0, 1.0 - across * across), power * 0.5);
}

void RE_Direct_Life(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 toward = directLight.direction;
  vec3 color = directLight.color;
  float sunny = 0.0;
  #if NUM_DIR_LIGHTS > 0
    if (distance(toward, directionalLights[0].direction) < 0.001) {
      sunny = 1.0;
      color *= mix(vec3(closeShade), vec3(pow(closeShade, 0.55), closeShade, closeShade * closeShade * 0.2 + closeShade * 0.8), fleshy);
    }
  #endif
  float facing = dot(geometryNormal, toward);
  float rounded = dot(roundNormal, toward);
  vec3 spread = mix(vec3(0.1), vec3(0.34, 0.12, 0.06), sunny) * fleshy + 0.18 * hairy + 0.12 * woven;
  vec3 bent = mix(vec3(facing), vec3(rounded), mix(vec3(0.4), vec3(0.75, 0.4, 0.25), sunny) * fleshy + hairy * 0.5);
  vec3 lit = clamp((bent + spread) / ((1.0 + spread) * (1.0 + spread)), 0.0, 1.0);
  reflectedLight.directDiffuse += lit * color * BRDF_Lambert(material.diffuseContribution);
  vec3 half_ = normalize(toward + geometryViewDir);
  float glancing = saturate(facing);
  vec3 gloss = BRDF_GGX(toward, geometryViewDir, geometryNormal, material);
  if (fleshy > 0.0) {
    PhysicalMaterial broad = material;
    broad.roughness = min(1.0, material.roughness * 1.45);
    gloss = mix(gloss, gloss * 0.45 + BRDF_GGX(toward, geometryViewDir, geometryNormal, broad) * 0.7, fleshy);
  }
  reflectedLight.directSpecular += glancing * color * gloss * (1.0 - hairy * 0.85);
  if (hairy > 0.0) {
    float open = smoothstep(-0.15, 0.5, rounded);
    vec3 first = normalize(strand + geometryNormal * 0.08), second = normalize(strand - geometryNormal * 0.14);
    vec3 glint = vec3(0.011) * shine(first, half_, 90.0) + (material.diffuseContribution * 0.7 + 0.002) * shine(second, half_, 26.0);
    reflectedLight.directSpecular += glint * color * open * hairy * (1.0 - grown * 0.7);
  }
  float rim = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.5);
  reflectedLight.directDiffuse += color * material.diffuseContribution * RECIPROCAL_PI * rim * saturate(facing * 0.6 + 0.4) * (woven * 0.7 + fleshy * 0.25);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Life
`

export interface Life {
  detail: THREE.Texture
  close: boolean
  face: boolean
  hands?: boolean
}

const EASE = 1.4 / 499

export const armsOnly = { value: 0 }
export const grown = { value: 0 }
const pores = { value: null as THREE.Texture | null }

const HANDS = `
varying vec3 vSide, vPalm, vNail;
varying vec4 vFinger;
uniform sampler2D poreMap;
${RELIEF}
float bump(float x, float wide) { return exp(-x * x / (wide * wide)); }
vec4 around(vec3 at, float size) {
  vec3 share = pow(abs(normalize(vSide)), vec3(5.0));
  share /= share.x + share.y + share.z;
  return texture2D(poreMap, at.zy * size) * share.x + texture2D(poreMap, at.xz * size) * share.y + texture2D(poreMap, at.xy * size + 0.4) * share.z;
}
float plate(vec3 nail) {
  vec2 half_ = vec2(0.62, 0.56);
  vec2 off = abs(vec2(nail.x - vFinger.z + 0.62, nail.z)) - half_ + 0.34;
  return length(max(off, 0.0)) - 0.34 + step(-0.05, nail.y) * 4.0;
}
float folds(vec3 nail, float back, float wander) {
  float x = nail.x + wander * 0.09, middle = -vFinger.x, sum = 0.0;
  float knit = smoothstep(0.95, 0.35, abs(nail.z)) * back;
  sum += (bump(x + 0.17, 0.035) + bump(x, 0.045) + bump(x - 0.15, 0.03) * 0.8) * knit * 0.7;
  x = nail.x + wander * 0.16;
  sum += (bump(x - middle + 0.42, 0.04) * 0.6 + bump(x - middle + 0.2, 0.05) + bump(x - middle, 0.055) + bump(x - middle - 0.2, 0.05) + bump(x - middle - 0.4, 0.04) * 0.6) * knit;
  float front = 1.0 - back;
  sum += (bump(nail.x + 0.05, 0.05) + bump(nail.x - middle + 0.12, 0.05) + bump(nail.x - middle - 0.13, 0.045) * 0.7) * front * 0.9;
  return sum;
}
float veins(vec3 palm, float back) {
  float net = texture2D(poreMap, palm.xz * vec2(0.045, 0.075) + 0.13).a;
  return smoothstep(0.075, 0.0, abs(net - 0.5)) * back * smoothstep(9.5, 7.0, palm.x);
}
float skinned(vec3 palm, vec3 nail) {
  float back = smoothstep(0.1, -0.6, vSide.y), digit = smoothstep(0.35, 0.8, abs(vFinger.w));
  float hard = smoothstep(0.03, -0.03, plate(nail)) * digit;
  vec4 fine = around(palm, 0.42);
  float high = fine.r * 0.00006 - fine.b * 0.00006 * back;
  high -= folds(nail, back, fine.g - 0.5) * 0.00042 * digit;
  high += veins(palm, back) * 0.0005 * (1.0 - digit);
  high += around(palm, 0.13).r * 0.00012 * (1.0 - digit * 0.6);
  high = mix(high, 0.00025, hard);
  return high - bump(plate(nail) - 0.02, 0.045) * 0.00045 * digit;
}
`

export function enliven<T extends THREE.MeshStandardMaterial>(material: T, { detail, close, face, hands = false }: Life) {
  const parted = close && !face
  if (hands) pores.value ??= pelt()
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, closeup, { detailMap: { value: detail }, closeOn: { value: close ? 1 : 0 }, grown: close && face ? grown : { value: 0 }, armsOnly, poreMap: pores })
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'varying vec3 vStrand;\nvarying vec4 vClose;\nvarying vec3 vRound;\nuniform mat4 closeMatrix;\nvoid main() {')
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
        vec3 combed = position.y > 11.0 ? vec3(0.0, 0.25, -1.0) : normalize(vec3(0.0, 12.0, 166.0) - position);
        #ifdef USE_SKINNING
          combed = (skinMatrix * vec4(combed, 0.0)).xyz;
        #endif
        vStrand = normalMatrix * combed;
        vRound = transformedNormal;`,
      )
      .replace(
        '#include <shadowmap_vertex>',
        `#include <shadowmap_vertex>
        vec4 closeSpot = modelMatrix * vec4(transformed, 1.0);
        vClose = closeMatrix * (closeSpot + vec4(normalize(inverseTransformDirection(transformedNormal, viewMatrix)) * 0.004, 0.0));
        ${close ? `#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0\nvDirectionalShadowCoord[0].z -= ${EASE.toFixed(6)};\n#endif` : ''}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${PARTS}`)
      .replace(
        '#include <roughnessmap_fragment>',
        `vec3 kind = texture2D(detailMap, vMapUv).rgb;
        fleshy = kind.g;
        hairy = kind.b;
        wet = ${face ? '(1.0 - step(0.12, kind.r)) * (1.0 - fleshy)' : '0.0'};
        woven = ${face ? '0.0' : '1.0 - fleshy'};
        float roughnessFactor = kind.r;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.71, 0.65), fleshy);
        diffuseColor.rgb *= 1.0 - hairy * grown * 0.45;
        if (wet > 0.5) diffuseColor.rgb *= vec3(0.8, 0.77, 0.76);`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `roundNormal = normalize(vRound) * (gl_FrontFacing ? 1.0 : -1.0);
        strand = normalize(vStrand - normal * dot(vStrand, normal) + 0.0001);
        closeShade = shadeClose();
        #include <lights_physical_fragment>
        material.specularColorBlended *= mix(1.0, 0.7, fleshy);`,
      )
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectSpecular *= 1.0 - hairy * 0.72 - fleshy * 0.35 - woven * 0.4;')
    if (hands) {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec3 side, palm, nail;\nattribute vec4 finger;\nvarying vec3 vSide, vPalm, vNail;\nvarying vec4 vFinger;\nvoid main() {\nvSide = side;\nvPalm = palm;\nvNail = nail;\nvFinger = finger;')
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${HANDS}\nvoid main() {`)
        .replace(
          'vec3 kind = texture2D(detailMap, vMapUv).rgb;',
          `vec3 kind = texture2D(detailMap, vMapUv).rgb;
          bool handed = vFinger.z > 1.0;
          if (handed) {
            float back = smoothstep(0.1, -0.6, vSide.y), digit = smoothstep(0.35, 0.8, abs(vFinger.w));
            vec4 fine = around(vPalm, 0.42), blotch = around(vPalm, 0.11);
            float fold = folds(vNail, back, fine.g - 0.5) * digit;
            float knuckle = max(bump(vNail.x + vFinger.x, 0.55), max(bump(vNail.x, 0.35) * 0.7, bump(vNail.x + vFinger.x + vFinger.y, 0.8) * 0.8)) * back;
            float tip = smoothstep(0.6, 2.2, vNail.x) * digit;
            float shell = plate(vNail), hard = smoothstep(0.03, -0.03, shell) * digit;
            vec3 tone = diffuseColor.rgb;
            tone *= mix(vec3(1.0), mix(vec3(0.93, 0.98, 1.04), vec3(1.07, 0.92, 0.86), blotch.g), 0.8);
            tone *= mix(vec3(1.0), vec3(1.05, 0.8, 0.74), clamp(knuckle * 0.6 + tip * 0.55, 0.0, 1.0));
            tone *= mix(vec3(1.0, 0.95, 0.94), vec3(0.95, 0.94, 0.92), back);
            tone *= 1.0 - (1.0 - fine.r) * 0.1;
            tone = mix(tone, vec3(dot(tone, vec3(0.3, 0.55, 0.15))), 0.14);
            tone *= mix(vec3(1.0), vec3(0.72, 0.5, 0.42), clamp(fold * 0.42, 0.0, 0.7));
            tone *= mix(vec3(1.0), vec3(0.88, 0.97, 1.02), veins(vPalm, back) * 0.6 * (1.0 - digit));
            tone *= 1.0 - smoothstep(0.55, 0.9, fine.b) * smoothstep(0.6, 0.9, blotch.b) * 0.35;
            float moon = smoothstep(0.42, 0.34, length(vec2(vNail.x - vFinger.z + 1.32, vNail.z * 0.8)));
            float edge = smoothstep(-0.1, -0.06, vNail.x - vFinger.z);
            vec3 horn = mix(mix(vec3(0.68, 0.38, 0.3), vec3(0.74, 0.5, 0.42), moon * 0.8), vec3(0.74, 0.62, 0.5), edge) * (0.98 + 0.02 * sin(vNail.z * 40.0 + blotch.g * 6.0));
            tone = mix(tone, horn, hard * 0.85);
            tone *= mix(vec3(1.0), vec3(0.55, 0.36, 0.3), bump(shell - 0.02, 0.05) * digit * 0.5);
            diffuseColor.rgb = tone;
            kind.r = mix(clamp(kind.r + (0.5 - fine.r) * 0.12 + (blotch.g - 0.5) * 0.14 - tip * 0.05, 0.25, 1.0), 0.3, hard);
          }`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if (handed) {
            float base = skinned(vPalm, vNail);
            normal = lifted(normal, -vViewPosition, vec2(skinned(vPalm + dFdx(vPalm), vNail + dFdx(vNail)), skinned(vPalm + dFdy(vPalm), vNail + dFdy(vNail))) - base);
          }`,
        )
    }
    if (parted) {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float arm;\nvarying float vArm;\nvoid main() {\nvArm = arm;')
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vArm;\nuniform float armsOnly;\nvoid main() {\nif (armsOnly > 0.5 && vArm < 0.15) discard;')
    }
  }
  material.customProgramCacheKey = () => `alive-${close}-${face}-${hands}`
  return material
}

export function supple(material: THREE.MeshStandardMaterial) {
  const surface = material.roughnessMap!
  pores.value ??= pelt()
  for (const map of [material.map, material.normalMap, surface]) if (map) map.anisotropy = 8
  material.metalness = 0
  material.aoMapIntensity = 0.85
  enliven(material, { detail: surface, close: true, face: false })
  const alive = material.onBeforeCompile
  material.onBeforeCompile = (shader, renderer) => {
    alive.call(material, shader, renderer)
    shader.uniforms.poreMap = pores
    shader.vertexShader = shader.vertexShader.replace('attribute float arm;\nvarying float vArm;\nvoid main() {\nvArm = arm;', 'void main() {')
    shader.fragmentShader = shader.fragmentShader
      .replace('varying float vArm;\nuniform float armsOnly;\nvoid main() {\nif (armsOnly > 0.5 && vArm < 0.15) discard;', `uniform sampler2D poreMap;\n${RELIEF}\nvoid main() {`)
      .replace('fleshy = kind.g;\n        hairy = kind.b;', 'thin = kind.b;\n        kind = vec3(kind.g, 1.0, 0.0);\n        fleshy = 1.0;\n        hairy = 0.0;')
      .replace('diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.71, 0.65), fleshy);', 'vec4 fine = texture2D(poreMap, vMapUv * 13.0);\n        diffuseColor.rgb *= vec3(0.82, 0.8, 0.79) * (1.0 - (1.0 - fine.r) * 0.07);\n        roughnessFactor = clamp(roughnessFactor + (0.5 - fine.r) * 0.1, 0.2, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 dug = vMapUv * 13.0;
          float flat_ = texture2D(poreMap, dug).r;
          normal = lifted(normal, -vViewPosition, vec2(texture2D(poreMap, dug + dFdx(dug)).r, texture2D(poreMap, dug + dFdy(dug)).r) * 0.00004 - flat_ * 0.00004);`)
      .replace('vec3 half_ = normalize(toward + geometryViewDir);', 'reflectedLight.directDiffuse += color * vec3(0.5, 0.11, 0.05) * thin * 0.22 * smoothstep(0.35, -0.7, facing) * RECIPROCAL_PI;\n  vec3 half_ = normalize(toward + geometryViewDir);')
  }
  material.customProgramCacheKey = () => 'supple'
  return material
}
