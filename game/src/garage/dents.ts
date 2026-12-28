export const STAGES = [0.65, 0.3]

export const SPARED = 0.2

export const stage = (share: number) => STAGES.filter((least) => share < least).length

export const pierced = (force: number) => Math.min(20, 2 + force * 0.025)

export const rammed = (fast: number) => Math.max(36, fast * 5)

export const BENT = `uniform vec3 girth;
vec3 toss(float at) { return fract(sin(vec3(at, at + 1.7, at + 3.1) * vec3(12.9898, 78.233, 39.425)) * 43758.5453); }
float dented(inout vec3 where, inout vec3 way) {
  vec3 from = where, slope = vec3(0.0), moved = vec3(0.0);
  float side = fract(mark.x * 13.7) < 0.5 ? 1.0 : -1.0, bent = 0.0;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= mark.y * 4.0) break;
    vec3 luck = toss(mark.x * 97.0 + float(i) * 5.3);
    vec3 at = vec3(side * girth.y * 0.72, 0.62, girth.x), push = vec3(-side * 0.35, 0.0, -0.94);
    float wide = 0.42, deep = 0.13;
    if (i == 1) { at = vec3(side * girth.y, 0.66, mix(-0.9, 0.7, luck.x)); push = vec3(-side, 0.0, 0.0); deep = 0.075; wide = 0.36; }
    else if (i == 2) { at = vec3(mix(-0.35, 0.35, luck.x), girth.z * 0.72, girth.x * 0.72); push = vec3(0.0, -1.0, 0.0); deep = 0.06; wide = 0.4; }
    else if (i == 3) { at = vec3(-side * girth.y * 0.8, 0.6, -girth.x); push = vec3(side * 0.25, 0.0, 0.97); deep = 0.1; }
    else if (i == 4) { at = vec3(-side * girth.y * 0.75, 0.66, girth.x); push = vec3(side * 0.3, 0.0, -0.95); deep = 0.15; wide = 0.46; }
    else if (i == 5) { at = vec3(-side * girth.y, 0.68, mix(-1.0, 0.8, luck.y)); push = vec3(side, 0.0, 0.0); deep = 0.09; wide = 0.44; }
    else if (i == 6) { at = vec3(side * 0.3, girth.z * 0.74, girth.x * 0.62); push = vec3(0.0, -1.0, 0.0); deep = 0.09; wide = 0.38; }
    else if (i == 7) { at = vec3(side * girth.y, 0.7, -girth.x * 0.7); push = vec3(-side, 0.0, 0.0); deep = 0.08; }
    vec3 off = from - at;
    float near = exp(-3.0 * dot(off, off) / (wide * wide));
    vec3 wave = vec3(17.0, 23.0, 19.0);
    float rough = sin(dot(off, wave) + luck.z * 6.0);
    float much = deep * near * (0.8 + 0.2 * rough);
    slope += dot(push, way) * (deep * near * 0.2 * cos(dot(off, wave) + luck.z * 6.0) * wave - much * 6.0 * off / (wide * wide));
    moved += push * much;
    bent = max(bent, near * (push.y < 0.0 ? 0.45 : 1.0));
  }
  where = from + moved;
  way = normalize(way - slope);
  return bent;
}`

export const SCRAPED = `float scraped = 0.0;
if (vHurt > 0.0) {
  float streak = cloud(vec2(vWhere.z * 7.0 + vWhere.x * 3.0, vWhere.y * 70.0)) * 0.65 + cloud(vWhere.zy * 26.0 + vWhere.x * 11.0) * 0.35;
  scraped = smoothstep(0.62 - vHurt * 0.06, 0.7 - vHurt * 0.06, streak * (0.35 + 0.65 * smoothstep(0.15, 0.7, vBent))) * smoothstep(0.1, 0.4, vBent);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.155, 0.15) * (0.6 + 0.8 * cloud(vWhere.zy * 60.0)), scraped * 0.85);
  roughnessFactor = mix(roughnessFactor, 0.62, scraped);
}`

export const BROKEN = `if (vHurt > 0.0 && abs(vWhere.z) > girth.x - 0.55 && (abs(use.x - 0.16) + abs(use.y - 0.7) < 0.03 || (vUse.x < 0.25 && use.y < 0.01 && diffuseColor.r > 0.7))) {
  float side = fract(vSeed * 13.7) < 0.5 ? 1.0 : -1.0;
  if (vHurt > 1.5 || vWhere.x * side > 0.0) { diffuseColor.rgb *= 0.07; use = vec2(0.8, 0.0); }
}`

export const CRACKED = `float web(vec2 at, float seed, float size) {
  float away = length(at), thin = fwidth(away) + 0.0004;
  if (away > size) return 0.0;
  float count = 13.0 + floor(seed * 7.0);
  float turn = (atan(at.y, at.x) / 6.2831853 + 0.5) * count + (cloud(at * 11.0 + seed * 40.0) - 0.5) * 0.9;
  float spoke = floor(turn + 0.5), arm = abs(turn - spoke) / count * 6.2831853 * away;
  float far = size * (0.45 + 0.55 * grain(vec2(mod(spoke, count), seed)));
  float lines = (1.0 - smoothstep(0.0008, 0.0008 + thin, arm)) * (1.0 - smoothstep(far * 0.7, far, away));
  float ring = away * 17.0 + grain(vec2(floor(turn), seed)) * 1.3;
  float arcs = (1.0 - smoothstep(0.016, 0.016 + thin * 17.0, abs(fract(ring) - 0.5))) * (1.0 - smoothstep(size * 0.3, size * 0.55, away));
  return max(max(lines, arcs * 0.7), (1.0 - smoothstep(0.02, 0.05, away)) * 0.85) * min(1.0, 0.0035 / thin + 0.25);
}
float cracked(bool lens) {
  float side = fract(vSeed * 13.7) < 0.5 ? 1.0 : -1.0;
  if (lens) {
    if (vHurt > 1.5 || vWhere.x * side > 0.0) discard;
    return 0.0;
  }
  vec3 flat_ = normalize(cross(dFdx(vWhere), dFdy(vWhere)));
  float seed = fract(vSeed * 31.1);
  if (abs(flat_.x) > 0.6) {
    if (vHurt < 1.5 || vWhere.x * side < 0.0) return 0.0;
    if (vWhere.z > -0.1) discard;
    return web(vec2(vWhere.z + 0.55, vWhere.y - girth.z), seed, 0.6);
  }
  if (vWhere.z < 0.0) return vHurt > 1.5 ? web(vec2(vWhere.x + side * 0.25, (vWhere.y - girth.z) * 1.4), seed, 0.8) : 0.0;
  vec2 at = vec2(vWhere.x, (vWhere.y - girth.z) / max(0.35, sqrt(max(0.0, 1.0 - flat_.y * flat_.y))));
  float broken = web(at - vec2(side * 0.38, 0.03), seed, 0.6);
  if (vHurt > 1.5) broken = max(broken, max(web(at - vec2(-side * 0.3, -0.06), fract(seed + 0.37), 0.85), web(at - vec2(side * 0.1, 0.12), fract(seed + 0.71), 0.45)));
  return broken;
}`
