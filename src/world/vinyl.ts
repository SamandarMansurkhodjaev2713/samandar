import * as T from 'three';
import { BAND, loudness, STEPS, TURNS } from './groove.ts';

const [A, B, C] = BAND as [(typeof BAND)[0], (typeof BAND)[0], (typeof BAND)[0]];
const f = (n: number) => n.toFixed(5);

/** Общее для винила, волн и фигурок: карта записи и порядок спектра. Без розового и сиреневого. */
export const RECORD = /* glsl */ `
uniform sampler2D groove;
const float TAU = 6.28319;
float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** угол, под которым игла стоит на радиусе r */
float stylus(float r) { return .867 - asin(clamp((r * r - .00699) / (.4328 * r), -1., 1.)); }
/** дорожка: наружный край, ширина, номер; на пустых местах номер отрицательный */
vec3 band(float r) { return r > ${f((A[1] + B[0]) / 2)} ? vec3(${f(A[0])}, ${f(A[0] - A[1])}, 0.) : r > ${f((B[1] + C[0]) / 2)} ? vec3(${f(B[0])}, ${f(B[0] - B[1])}, 1.) : vec3(${f(C[0])}, ${f(C[0] - C[1])}, 2.); }
/** громкость записи в точке диска: r радиус, an местный угол. Дорожка это петля, поэтому у края номер витка заворачивается, и линия не рвётся */
float record(float r, float an) {
  vec3 b = band(r); float t = fract((stylus(r) - an) / TAU), j = mod(floor((b.x - r) / b.y * ${TURNS}. - t + .5), ${TURNS}.);
  return texture(groove, vec2(t, (b.z * ${TURNS}. + j + .5) / ${BAND.length * TURNS}.)).r;
}`;

let map: T.DataTexture | null = null;
export const grooveMap = () => {
  if (map) return map;
  map = new T.DataTexture(new Uint8Array(loudness.map((v) => v * 255)), STEPS, BAND.length * TURNS, T.RedFormat);
  map.wrapS = T.RepeatWrapping;
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
};

/** Чёрный винил: блик вытянут поперёк канавок, на пустых местах отражается свет павильона, запись видна глазами. */
export const vinyl = (center: T.IUniform<T.Vector3>) =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: `out vec3 vP, vW, vN; out vec2 vU; uniform vec3 center; void main() { vU = uv; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vP = w.xyz - center; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `in vec3 vP, vW, vN; in vec2 vU; out vec4 o; uniform float beat, needle, dir, wake; uniform vec4 hand, man, arm;
${RECORD}
vec3 order(float x) { float t = fract(x) * 1.7; vec3 c = clamp(1. - abs(vec3(t - 1.15, t - .90, t - .45)) * vec3(2., 1.6, 2.2), 0., 1.); c.g = max(c.g, c.b * .72); return c; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
/** свет на канавках: узкое ядро, широкий ореол и чуть спектра по краям */
vec3 lamp(vec3 L, vec3 T, vec3 V, vec3 N, float tight, vec3 col, float smoothy, float r) {
  vec3 H = normalize(L + V); float t = dot(T, H), s = max(1. - t * t, 0.), up = max(dot(N, L), 0.), core = pow(s, tight), wide = pow(s, 22.);
  float path = abs(dot(normalize(cross(N, T)), L + V)); vec3 rain = order(path * 1.15 + r * 3.2 + .12);
  return col * up * mix(core + wide * .13, 0., smoothy) + col * up * rain * (wide - core * .6) * .36 * (1. - smoothy) * smoothstep(.12, .55, path);
}
/** что отражается в гладком: окно софтбокса слева сзади, тёплая штора справа, слабый потолок */
vec3 room(vec3 d) {
  float a = atan(d.x, -d.z), e = d.y / max(length(d.xz), 1e-3);
  float box = smoothstep(.36, .30, abs(a + .62)) * smoothstep(.20, .16, abs(e - .50)), strip = smoothstep(.10, .05, abs(a - .78)) * smoothstep(.06, .12, e) * smoothstep(1.2, .5, e);
  return vec3(1., .93, .84) * box * (.8 + .2 * step(.02, abs(fract(a * 4.) - .5))) + vec3(1., .52, .22) * strip * .5 + vec3(.05, .07, .10) * smoothstep(.0, .9, e);
}
void main() {
  float r = (1. - vU.y) * .15, an = -vU.x * TAU; vec3 V = normalize(cameraPosition - vW), N = normalize(vN), rad = normalize(vP - N * dot(vP, N)), T0 = cross(rad, N);
  // винил чуть повело: на каждом обороте блики качаются
  N = normalize(N + rad * sin(an * 2. + .6) * .010 + T0 * cos(an * 2. + 1.1) * .014);
  float fw = fwidth(r), gap = max(max(smoothstep(.0013, .0008, abs(r - ${f((A[1] + B[0]) / 2)})), smoothstep(.0013, .0008, abs(r - ${f((B[1] + C[0]) / 2)}))), max(smoothstep(.1456, .1463 + fw, r), smoothstep(${f(C[1])}, ${f(C[1] - 0.0006)}, r)));
  // выводная канавка уходит к этикетке одним витком
  float tail = mix(${f(C[1])}, .0600, fract((stylus(r) - an) / TAU)), lead = smoothstep(.00035 + fw, .0001, abs(r - tail)) * step(.0585, r) * step(r, ${f(C[1])});
  float g = gap > .5 ? 0. : record(r, an), fine = sin(r * 31400.) * smoothstep(.00026, .00008, fw), ring = h1(floor(r * 900.)) * .5 + mix(.5, h1(floor(r * 2600.) + 9.), smoothstep(.0006, .0002, fw)) * .5;
  float wob = 0.; for (int i = 1; i < 4; i++) wob += sin(an * float(i) * 3. + r * 60. * float(i)) / float(i);
  vec3 T = normalize(T0 + rad * (wob * .010 + (ring - .5) * .045 + (g - .3) * .055));
  float shade = 1. - .82 * smoothstep(.016, .002, seg(vP.xz, arm.xy, arm.zw)) * smoothstep(.0, .02, r - .05);
  vec3 key = lamp(normalize(vec3(-.60, .50, -.62)), T, V, N, 190., vec3(1., .90, .78) * .95, gap, r), cool = lamp(normalize(vec3(.78, .46, -.42)), T, V, N, 260., vec3(.56, .78, 1.) * .42, gap, r), top = lamp(normalize(vec3(.22, .92, .32)), T, V, N, 120., vec3(1., .82, .62) * .045, gap, r);
  vec3 c = vec3(.0040, .0042, .0048) + (key + cool) * shade + top; c *= .70 + .22 * ring + .34 * g + fine * .15; c += vec3(.55, .62, .72) * g * g * .020 * (1. - gap);
  // стекло поверх канавок: у гладких мест зеркало чистое, на дорожках размазано
  vec3 R = reflect(-V, N); float nv = max(dot(N, V), 0.), F = .045 + .955 * pow(1. - nv, 5.); vec3 soft = room(normalize(R + rad * (ring - .5) * .10)); c += soft * F * mix(.55, 2.6, max(gap, lead * .4)) * shade;
  // бюст светит на канавки и отражается в них
  vec2 m = man.xy - vP.xz; vec3 G = normalize(vec3(m.x, .07, m.y)); float far = dot(m, m); vec3 Hg = normalize(G + V); float tg = dot(T, Hg), sg = max(1. - tg * tg, 0.);
  c += vec3(.34, .52, .80) * man.z * (pow(sg, 60.) * .16 + pow(sg, 8.) * .03) / (1. + far * 260.) * (1. + beat * .9) * (.6 + .6 * g);
  // игла: канавка под ней тёплая, по ходу она остывает
  float aw = atan(vP.z, vP.x), after = fract((aw - stylus(needle)) / TAU * dir), run = exp(-abs(r - needle) * 900.) * (.25 + .75 * exp(-after * 9.)); c += vec3(1., .40, .12) * run * (.12 + beat * .9) * hand.w;
  // под пальцем канавки теплеют, след уезжает вместе с диском
  if (hand.z > .002) { float tr = fract((aw - hand.y) / TAU * wake + .5) - .5, q = exp(-pow(abs(r - hand.x) / .0062, 2.)), lines = .35 + .65 * smoothstep(.35, .75, abs(fract(r * 700.) - .5) * 2.); c += mix(vec3(1., .33, .08), vec3(1., .86, .66), exp(-abs(tr) * 22.)) * q * lines * hand.z * exp(-abs(tr) * (tr < 0. ? 70. : 6.5)) * .8; }
  // пыль и волоски едут вместе с диском и видны только на свету
  float lit = .05 + 1.6 * max(key.r + cool.b, 0.) + soft.r * F * 2.; vec2 cell = vec2(floor(r * 1500.), floor(an * 200.)); float dust = step(.9990, h2(cell)); vec2 hc = vec2(r * 90., an * 5.), hi = floor(hc), hf = fract(hc) - .5; float pick = h2(hi + 40.), a2 = pick * 40.; vec2 hq = vec2(hf.x * cos(a2) - hf.y * sin(a2), hf.x * sin(a2) + hf.y * cos(a2)); float hair = step(.972, pick) * smoothstep(.025, .008, abs(hq.y + hq.x * hq.x * 1.6 - .1)) * step(abs(hq.x), .34); c += (dust * .16 + hair * .09) * lit * vec3(1., .96, .9) * smoothstep(.0010, .0004, fw);
  float edge = smoothstep(.1478, .1488, r); c += edge * (vec3(1., .9, .78) * pow(max(dot(N, normalize(normalize(vec3(-.6, .5, -.62)) + V)), 0.), 24.) * .55 + vec3(.012));
  o = vec4(pow(clamp(c, 0., 1.), vec3(.4545 * 1.04)), 1.);
}`,
    uniforms: {
      groove: { value: grooveMap() },
      beat: { value: 0 },
      needle: { value: 0.12 },
      dir: { value: 1 },
      wake: { value: 1 },
      hand: { value: new T.Vector4(0.1, 0, 0, 1) },
      man: { value: new T.Vector4(0, -0.078, 0, 0) },
      arm: { value: new T.Vector4() },
      center,
    },
  });

/** Край опорного диска: свет на нём запечён и стоит, а точки стробоскопа бегут каждая своим рядом. Под сетевой лампой ряд 33⅓ замирает. */
export const strobe = (m: T.ShaderMaterial, center: T.IUniform<T.Vector3>) => {
  m.uniforms.center = center;
  m.vertexShader = m.vertexShader
    .replace('void main() {', 'uniform vec3 center; uniform float time;\nvoid main() {')
    .replace(
      'vUv = uv; vec4 w = modelMatrix * vec4(position, 1.);',
      'vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); { vec3 q = w.xyz - center; float row = floor((-.0079 - q.y) / .0029 + .5); if (length(q.xz) > .15301 && row > -.5 && row < 3.5) { float n = 180. + row * 6., a = fract(time * (n * .55556 - 100.)) * 6.28319 / n; w.xz = center.xz + mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz; } }',
    );
  return m;
};
