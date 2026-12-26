// Рабочий образец материала голограммы: линии по uv1.y постоянной толщины, тон, кант, отсвет наушников, круги бюста
import * as THREE from 'three'
const SKIN = '#include <common>\n#include <skinning_pars_vertex>\n'
const POS = '#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <defaultnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n#include <project_vertex>\n'
export const TONES = { holo: [[0.055, 0.085, 0.78], [0.085, 0.5, 1], [1, 0.95, 0.86]], silver: [[0.22, 0.4, 0.74], [0.76, 0.86, 1], [1, 0.985, 0.96]] }
export function holoMaterial({ perMetre = 100, thick = 0.2, fit = 0.3, tone = 'holo', rings = false, fill = 0.55, power = 1, key = [-0.62, 0.55, 0.55] } = {}) {
  const [low, mid, top] = TONES[tone]
  return new THREE.ShaderMaterial({
    transparent: true, defines: rings ? { RINGS: 1 } : {},
    uniforms: { uPer: { value: perMetre }, uThick: { value: thick }, uFit: { value: fit }, uFill: { value: fill }, uPower: { value: power }, uTime: { value: 0 }, uKey: { value: new THREE.Vector3(...key).normalize() }, uLow: { value: new THREE.Vector3(...low) }, uMid: { value: new THREE.Vector3(...mid) }, uTop: { value: new THREE.Vector3(...top) }, uCoral: { value: new THREE.Vector3(1, 0.085, 0.035) } },
    vertexShader: `attribute vec2 uv1; attribute vec2 uv2; attribute vec4 color; varying vec3 vN; varying vec3 vP; varying float vL; varying vec2 vM; varying vec2 vA;
${SKIN}void main() {
${POS} vN = transformedNormal; vP = mvPosition.xyz; vL = uv1.y; vM = uv2; vA = color.ra; }`,
    fragmentShader: `uniform float uPer, uFit, uThick, uFill, uPower, uTime; uniform vec3 uKey, uLow, uMid, uTop, uCoral; varying vec3 vN; varying vec3 vP; varying float vL; varying vec2 vM; varying vec2 vA;
void main() {
  vec3 N = normalize(vN), V = normalize(-vP); float nv = clamp(dot(N, V), 0., 1.), key = clamp(dot(N, uKey) * .85 + .15, 0., 1.) * vA.x, rim = pow(1. - nv, 4.);
  float c = vL * uPer;
  // сколько линий приходится на метр самой поверхности: так толщина одинакова и на стене, и на пологом плече
  vec3 px = dFdx(vP), py = dFdy(vP); vec2 g = vec2(dFdx(c), dFdy(c)); float a = dot(px, px), b = dot(px, py), e = dot(py, py), grad = sqrt(max(0., e * g.x * g.x - 2. * b * g.x * g.y + a * g.y * g.y) / max(a * e - b * b, 1e-14));
  // если линиям тесно (чаще одной на 1/uFit пикселя), каждая вторая плавно гаснет, потом снова каждая вторая: ни ряби, ни серых пятен
  float lod = log2(max(length(g) / uFit, 1.)), step_ = exp2(floor(lod)), n = floor(c / step_ + .5), d = abs(c - n * step_), odd = mod(n, 2.), keep = 1. - odd * smoothstep(.1, .9, fract(lod));
#ifdef RINGS
  // круги на пластинке: сначала гаснет каждая вторая линия, потом остаётся каждая четвёртая
  float m = mod(n * step_, 4.), f = vM.x; keep = min(keep, m < .5 ? 1. : abs(m - 2.) < .5 ? 1. - smoothstep(.66, .92, f) : 1. - smoothstep(.30, .62, f)) * vA.y;
#endif
  float w = length(g), half_ = .5 * uThick * exp2(lod) * min(1., grad / uPer), line = (1. - smoothstep(half_ - w * .5, half_ + w * .75, d)) * keep;
  float L = pow(key, 1.5) * 2.1 + rim * .8 * vA.x + .10, coral = vM.y; vec3 col = mix(uLow, uMid, smoothstep(.04, .62, L)); col = mix(col, uTop, smoothstep(.6, 1.7, L));
  vec3 lit = (col * L * (1. - coral * .85) + uCoral * coral * (.35 + key * 1.1)) * uPower, glass = mix(uLow, uMid, .3) * (rim * .28 + key * .035);
  float body = uFill;
#ifdef RINGS
  body *= 1. - smoothstep(.10, .55, f);
#endif
  float alpha = max(line, body); gl_FragColor = vec4((lit * line + glass * body) / max(alpha, 1e-3), alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` })
}
// сетка пишет только глубину: задняя рука не просвечивает сквозь грудь. Идёт последней среди непрозрачных, поэтому фон под голограммой уже нарисован
export function depthMaterial() { return new THREE.ShaderMaterial({ colorWrite: false, vertexShader: `${SKIN}void main() {
${POS} }`, fragmentShader: 'void main() { gl_FragColor = vec4(0.); }' }) }
export function dress(root, material) {
  const list = []; root.traverse((o) => { if (o.isMesh && o.material.name === 'holo') list.push(o) })
  root.traverse((o) => { if (o.isMesh && o.material.name !== 'holo') o.renderOrder = 11 }) // наушники и реквизит после глубины тела: дальняя чашка не видна сквозь лицо
  for (const o of list) { const p = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, depthMaterial()) : new THREE.Mesh(o.geometry, depthMaterial()); if (o.isSkinnedMesh) p.bind(o.skeleton, o.bindMatrix); p.position.copy(o.position); p.quaternion.copy(o.quaternion); p.scale.copy(o.scale); p.renderOrder = 10; p.frustumCulled = o.frustumCulled = false; o.parent.add(p); o.material = material }
}
