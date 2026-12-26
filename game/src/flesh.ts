import * as THREE from 'three'
import { closeup } from './closeup'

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
uniform float closeOn;
float fleshy = 0.0, hairy = 0.0, wet = 0.0, woven = 0.0, closeShade = 1.0;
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
    reflectedLight.directSpecular += glint * color * open * hairy;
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
}

const EASE = 1.4 / 499

export const armsOnly = { value: 0 }

export function enliven<T extends THREE.MeshStandardMaterial>(material: T, { detail, close, face }: Life) {
  const parted = close && !face
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, closeup, { detailMap: { value: detail }, closeOn: { value: close ? 1 : 0 }, armsOnly })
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
    if (parted) {
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float arm;\nvarying float vArm;\nvoid main() {\nvArm = arm;')
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'varying float vArm;\nuniform float armsOnly;\nvoid main() {\nif (armsOnly > 0.5 && vArm < 0.55) discard;')
    }
  }
  material.customProgramCacheKey = () => `alive-${close}-${face}`
  return material
}
