import * as T from 'three';
import { between, clamp, damp, frame, mix, ramp, smooth, type Pose } from './camera.ts';
import type { Ctx } from './film.ts';
import type { Actor } from './holo.ts';
import { chamfer, disc, glslChip, glslStudio, STUDIO } from './kit.ts';
import { glslLight, glslShow, lights, type Spot } from './light.ts';
import { FRONT, type Plan } from './plan.ts';

/** Цепочка стоит на мокром полу перед тёмным домом: линия вдоль x на глубине Z. */
export const Z = -18.4;
const WATT = 1 / (4 * Math.PI),
  DEG = Math.PI / 180,
  R = 0.17;

// ---------- расчёт: шар, домино и мёртвая петля считаются один раз, дальше сцена читает таблицу
const G = 9.81,
  S = 1 / 2000,
  STEP = 1 / 120,
  END = 5.6,
  N = 9,
  ROWS = Math.ceil(END / STEP),
  /** высота, толщина и левая грань каждой костяшки */
  H = Array.from({ length: N }, (_, i) => 0.2 * 1.3 ** i),
  TH = H.map((h) => 0.13 * h),
  X = H.reduce<number[]>((a, _, i) => (a.push(i ? a[i - 1]! + 0.48 * H[i - 1]! : -1.95), a), []);
const s3 = (t: number) => smooth(clamp(t));
/** Высота центра первого шара на рельсе. */
export const low = (x: number) => 0.42 - 0.25 * s3((x + 4.64) / 2.5);

const XB = 1.172,
  YB = 1.4,
  RHO = 0.47,
  XL = 3.6,
  YL = 0.27,
  XS = 6.05;
/** Путь второго шара: спуск, петля, прямая до рубильника. */
const P: [number, number, number][] = [];
for (let i = 0; i <= 200; i++) {
  const x = XB + ((XL - XB) * i) / 200;
  P.push([x, YL + (YB - YL) * (1 - s3((x - XB - 0.22) / 1.78)), -0.22 * s3((x - XB) / (XL - XB))]);
}
for (let i = 1; i <= 240; i++) {
  const f = (2 * Math.PI * i) / 240;
  P.push([XL + RHO * Math.sin(f), YL + RHO * (1 - Math.cos(f)), -0.22 + (0.44 * i) / 240]);
}
for (let i = 1; i <= 120; i++) {
  const x = XL + ((XS - XL) * i) / 120;
  P.push([x, YL, 0.22 - 0.22 * s3((x - XL) / 1.4)]);
}
const D = [0];
for (let i = 1; i < P.length; i++) D.push(D[i - 1]! + Math.hypot(P[i]![0] - P[i - 1]![0], P[i]![1] - P[i - 1]![1], P[i]![2] - P[i - 1]![2]));
export const LEN = D[D.length - 1]!;

export interface Sim {
  /** углы костяшек, место первого шара, путь второго: по строке на 1/120 с */
  A: Float32Array;
  B1: Float32Array;
  S2: Float32Array;
  /** моменты: удар, костяшки, толчок, петля, рубильник */
  ev: Record<string, number>;
}

/** Расчёт кусками: каждый next() считает одну строку таблицы. */
export function* run(): Generator<void, Sim> {
  const A = new Float32Array(ROWS * N),
    B1 = new Float32Array(ROWS),
    S2 = new Float32Array(ROWS),
    ev: Record<string, number> = {},
    clack = (Math.PI / 2) * Math.sqrt(1.05 / G),
    th = new Float64Array(N),
    om = new Float64Array(N),
    act = new Uint8Array(N);
  let x = -4.64,
    v = 0.95 * Math.sqrt(2 * G * 1.05 * (1 - Math.cos(48 * DEG))),
    on = false,
    s = 0,
    v2 = 0,
    k = 0,
    stop = 9;
  ev.clack = clack;
  const over = (i: number, a: number, b: number) => {
    const px = X[i + 1]! + TH[i + 1]!,
      cx = X[i]! + TH[i]! + H[i]! * Math.sin(a),
      cy = H[i]! * Math.cos(a),
      c = Math.cos(b),
      q = Math.sin(b);
    return c * (cx - px + TH[i + 1]! * c) - q * (cy - TH[i + 1]! * q);
  };
  for (let j = 0; j < ROWS; j++) {
    for (let q = 0; q < Math.round(STEP / S); q++) {
      const t = j * STEP + q * S;
      if (t > clack + 0.05 && !on) {
        const d = (low(x + 1e-4) - low(x - 1e-4)) / 2e-4,
          c = 1 / Math.hypot(1, d);
        v += (-(5 / 7) * G * d * c - 0.012 * G) * S;
        x += v * c * S;
        if (x + R >= X[0]!) {
          on = true;
          act[0] = 1;
          om[0] = 9;
          ev.d0 = t;
        }
      }
      for (let i = 0; i < N; i++)
        if (act[i]) {
          om[i]! += ((1.5 * G) / H[i]!) * Math.sin(th[i]!) * S;
          th[i]! += om[i]! * S;
        }
      for (let i = N - 2; i >= 0; i--)
        if (act[i] && over(i, th[i]!, th[i + 1]!) > 0) {
          if (!act[i + 1]) {
            act[i + 1] = 1;
            om[i + 1] = 0.62 * om[i]!;
            ev[`d${i + 1}`] = t;
          }
          let lo = 0,
            hi = th[i]!;
          for (let z = 0; z < 24; z++) {
            const m = (lo + hi) / 2;
            if (over(i, m, th[i + 1]!) > 0) hi = m;
            else lo = m;
          }
          th[i] = lo;
          om[i] = Math.min(om[i]!, ((om[i + 1]! * H[i + 1]!) / H[i]!) * 0.9);
        }
      const a = th[N - 1]!;
      if (!v2 && Math.cos(a) * (X[N - 1]! + TH[N - 1]! - XB) + Math.sin(a) * YB + R > 0) {
        v2 = 1.9;
        ev.push = t;
        stop = a + 0.105;
      }
      if (a > stop) {
        th[N - 1] = stop;
        om[N - 1] = 0;
      }
      if (v2 && k < P.length - 1) {
        while (k < P.length - 2 && D[k + 1]! < s) k++;
        if (k === 200) ev.loop ??= t;
        if (k === 320) {
          ev.top ??= t;
          ev.vtop ??= v2;
        }
        if (k === 440) ev.out ??= t;
        v2 += (-(5 / 7) * G * ((P[k + 1]![1] - P[k]![1]) / (D[k + 1]! - D[k]!)) - 0.012 * G) * S;
        s += v2 * S;
        if (s >= LEN) {
          s = LEN;
          ev.hit = t;
          k = P.length;
        }
      }
    }
    for (let i = 0; i < N; i++) A[j * N + i] = th[i]!;
    B1[j] = x;
    S2[j] = s;
    yield;
  }
  return { A, B1, S2, ev };
}

// ---------- время: прокрутка и толчок ведут одно число tau
const KEYS: [h: number, tau: number][] = [
  [0, -0.7],
  [0.125, 0.6],
  [0.25, 1.12],
  [0.375, 1.44],
  [0.625, 2.8],
  [0.75, 4.17],
  [0.875, 4.7],
  [1, 7.8],
];
const line = (x: number, a: 0 | 1, b: 0 | 1) => {
  let i = 1;
  while (i < KEYS.length - 1 && x > KEYS[i]![a]) i++;
  const p = KEYS[i - 1]!,
    q = KEYS[i]!;
  return mix(p[b], q[b], clamp((x - p[a]) / (q[a] - p[a])));
};
export const tauOf = (h: number) => line(h, 0, 1);
export const hOf = (tau: number) => line(tau, 1, 0);
const HIT = 5.198,
  LAMP = 7.15,
  SIGN = 7.4,
  FIN = 7.8;

/** Ход по толчку: комната, домино и верх петли идут чуть медленнее, чтобы их успели рассмотреть. */
const pace = (t: number) => 1 - 0.32 * bump(t, 0.85, 1.35) - 0.3 * bump(t, 1.55, 2.6) - 0.42 * bump(t, 3.85, 4.5);
const bump = (t: number, a: number, b: number) => smooth(ramp(t, a - 0.2, a + 0.05)) * (1 - smooth(ramp(t, b - 0.05, b + 0.2)));

/** Камера едет за шаром от метки к метке, потом поднимается к дому. */
export function chainPose(c: Ctx, raw: number): Pose {
  const h = clamp(c.chain ?? raw),
    ph = c.phone,
    area = ph ? { l: 0.03, r: 0.97, t: 0.11, b: 0.5 - 0.03 * clamp((c.aspect - 0.48) / 0.08) } : { l: 0.05, r: 0.95, t: 0.13, b: 0.63 },
    at = (x: number, y: number, w: number, hh: number, eye: number, yaw: number) => frame({ x, y, z: Z, w, h: hh, area, fov: ph ? 40 : 32, aspect: c.aspect, eye: [0, eye], yaw }),
    list: [number, () => Pose][] = ph
      ? [
          [0.11, () => at(-5.75, 1.05, 3.2, 2.5, 0.3, -10)],
          [0.23, () => at(-3.25, 1, 2.9, 2.3, 0.35, -16)],
          [0.41, () => at(-0.45, 1, 3.5, 2.4, 0.6, -34)],
          [0.56, () => at(-0.25, 1, 3.5, 2.4, 0.6, -32)],
          [0.75, () => at(3.3, 1, 3.2, 2.4, 0.3, -6)],
          [0.82, () => at(3.3, 1, 3.2, 2.4, 0.3, -6)],
          [0.9, () => at(5.7, 1.05, 3, 2.5, 0.35, 4)],
          [1, () => frame({ x: -1.5, y: 10.6, z: FRONT, w: 7.6, h: 8.4, area: { l: 0.02, r: 0.98, t: 0.11, b: 0.5 }, fov: 36, aspect: c.aspect, eye: [0.6, -4.2] })],
        ]
      : [
          [0.11, () => at(-5.55, 1, 5.4, 2.3, 0.35, -14)],
          [0.23, () => at(-3.1, 0.95, 5.6, 2.2, 0.4, -20)],
          [0.41, () => at(-0.35, 1, 6, 2.35, 0.55, -28)],
          [0.57, () => at(-0.15, 1, 6, 2.35, 0.52, -26)],
          [0.74, () => at(3.4, 1, 5.6, 2.2, 0.3, -8)],
          [0.82, () => at(3.4, 1, 5.6, 2.2, 0.3, -8)],
          [0.9, () => at(5.4, 1.05, 5.6, 2.4, 0.35, 6)],
          [1, () => frame({ x: 1.15, y: 4.95, z: FRONT, w: 7.4, h: 4.7, area: { l: 0.06, r: 0.94, t: 0.115, b: 0.65 }, fov: 34, aspect: c.aspect, eye: [0.4, -1.5] })],
        ];
  if (h <= list[0]![0]) return list[0]![1]();
  let i = 1;
  while (i < list.length - 1 && h > list[i]![0]) i++;
  const u = clamp((h - list[i - 1]![0]) / (list[i]![0] - list[i - 1]![0])),
    a = list[i - 1]![1]();
  return between(a, list[i]![1](), 0.5 * u + 0.5 * smooth(u), a);
}

// ---------- вид предметов
const vert = /* glsl */ `
in vec3 tint; in float kind, aux; out vec3 vN, vW, vL, vS, vC; out float vK, vA;
#ifdef CHIP
${glslChip}
#endif
void main() {
  vec3 P, N; vC = tint; vK = kind; vA = aux;
#ifdef CHIP
  chip(P, N, vS, vL);
#else
#ifdef BALL
  mat3 M = mat3(instanceMatrix); vL = position; vS = vec3(1.); N = normalize(M * position); P = M * position + instanceMatrix[3].xyz;
#else
  vL = position; vS = vec3(1.); N = normal; P = position;
#endif
#endif
  vN = mat3(modelMatrix) * N; vec4 w = modelMatrix * vec4(P, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;
const frag = /* glsl */ `
in vec3 vN, vW, vL, vS, vC; in float vK, vA; out vec4 o; uniform sampler2D art; uniform vec4 lamp;
${glslLight}
${glslShow}
${glslStudio}
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
// рисунки лежат в одном полотне 1152x512: сверху экраны костяшек, снизу картонные стены
vec4 tile(vec4 r, vec2 u) { u = clamp(u, 0., 1.); return texture(art, vec2(r.x + u.x * r.z, 512. - r.y - (1. - u.y) * r.w) / vec2(1152., 512.)); }
void main() {
  float fl = vW.y < 0. ? -1. : 1.; vec3 F = vec3(1., fl, 1.), W = vW * F, N = normalize(vN) * F, V = normalize(cameraPosition * F - W), col = vC, glow = vec3(0.);
  if (!gl_FrontFacing && vK > 2.5 && vK < 3.5) N = -N;
  float k = floor(vK + .5), rough = .5, metal = 0., ao = 1., gloss = .25, g = n(vL.xy * 7. + vL.z * 9. + vA * 5.) * .55 + n(vL.xy * 41. + vL.z * 57.) * .45;
  vec3 e = vS * .5 - abs(vL); float ed = max(min(e.x, e.y), min(max(e.x, e.y), e.z));
  if (k < .5) { // краска по металлу, на рёбрах стёрта
    float w = smoothstep(.007, .001, ed - .006 * (g - .45)) * step(.02, min(vS.x, min(vS.y, vS.z))); col = mix(col * (.75 + .5 * g), vec3(.42, .42, .43), w * .55); rough = mix(.36 + .22 * g, .34, w); metal = w * .6; gloss = .35;
  } else if (k < 1.5) { col *= .8 + .35 * g; rough = .30 + .16 * g; metal = 1.; gloss = 1.; }
  else if (k < 2.5) { // фанера: рисунок вдоль, слои на торце
    float y = vL.z * 18. + n(vec2(vL.x * 2.1, vL.z * 9.)) * 3.; col = mix(col, col * vec3(.62, .52, .42), smoothstep(.2, .9, n(vec2(vL.x * 5., y * 3.)))); if (e.y > .004) col *= .55 + .45 * step(.5, fract(vL.y * 190.)); rough = .62;
  } else if (k < 3.5) { // картон, по нему рисунок карандашом, дырка прорезана
    vec4 r = vA < .5 ? vec4(0., 256., 380., 256.) : vA < 1.5 ? vec4(380., 256., 316., 256.) : vA < 2.5 ? vec4(696., 256., 296., 256.) : vA < 3.5 ? vec4(992., 256., 160., 128.) : vec4(992., 384., 110., 128.); vec2 u = vL.xy / vS.xy + .5; vec4 a = tile(r, u);
    if (a.g < .5) discard; float w = n(vec2(vL.x * 260., vL.y * 6.)) * .5 + n(vL.xy * 23.) * .5; col *= .82 + .34 * w; col = mix(vec3(.035, .04, .07), col, .12 + .88 * a.r); if (e.z > .0015) col *= .5 + .5 * step(.45, fract((vL.x + vL.y) * 120.)); rough = .86; gloss = 0.; ao = .72 + .28 * smoothstep(0., .22, vL.y + vS.y * .5);
  } else if (k < 4.5) { // костяшка: лак, на передней грани экран
    rough = .26; gloss = .8; if (vL.x < -.5 * vS.x + .0012) { vec2 u = (vec2(vL.z, vL.y) / vS.zy + .5 - .5) / vec2(.86, .93) + .5; vec2 q = abs(u - .5); float in1 = smoothstep(.5, .49, max(q.x, q.y));
      vec4 a = tile(vec4(vA * 128., 0., 128., 232.), u); col = mix(col, vec3(.004, .006, .012), in1); glow = pow(a.rgb, vec3(2.2)) * in1 * .85; rough = mix(rough, .16, in1); }
  } else if (k < 5.5) { glow = mix(vC, vec3(1.), .25) * (vA < .5 ? lamp.x : vA < 1.5 ? lamp.y : .5); col = vC * .3; rough = .2; gloss = .8; }
  else { // шар под лаком, белый поясок показывает, что он катится
    float y = abs(vL.y), b = smoothstep(.052, .046, y) * step(.5, vA); col = mix(col, vec3(.74, .72, .66), b); rough = .16; gloss = 1.; }
  float nv = clamp(dot(N, V), 0., 1.), rim = pow(1. - nv, 5.); ao *= .45 + .55 * smoothstep(0., .22, W.y + max(N.y, 0.) * .2);
  vec3 c = shade(W, N, V, col, rough, metal, ao) + room(reflect(-V, N), rough * .5) * mix(vec3(.045 + .95 * rim), col, metal) * gloss * ao + glow;
  o = vec4(show(c), 1.);
}`;
const wireFrag = /* glsl */ `
in vec3 vN, vW; in vec2 vU; out vec4 o; uniform float head, trail;
${glslLight}
${glslShow}
void main() {
  float fl = vW.y < 0. ? -1. : 1.; vec3 F = vec3(1., fl, 1.), W = vW * F, N = normalize(vN) * F, V = normalize(cameraPosition * F - W); float d = head - vU.x, on = d > 0. ? exp(-d * 9.) + .16 * trail : exp(-d * d * 9000.);
  o = vec4(show(shade(W, N, V, vec3(.02), .5, 0., 1.) + vec3(1., .24, .05) * on * step(.0005, head) * 2.4), 1.);
}`;

type Block = [x: number, y: number, z: number, w: number, h: number, d: number, col: number[], kind: number, aux?: number, rz?: number, ry?: number, rx?: number];
const GRAPH = [0.04, 0.045, 0.055],
  STEEL = [0.5, 0.51, 0.53],
  COBALT = [0.006, 0.04, 0.2],
  CORAL = [0.72, 0.055, 0.026],
  ENAMEL = [0.66, 0.64, 0.58],
  PLY = [0.5, 0.33, 0.18],
  KRAFT = [0.5, 0.32, 0.17],
  COPPER = [0.72, 0.3, 0.14];

/** Картонная комната: лист лежит на полу, стенки встают, когда шар въезжает. */
const CARDS: [x: number, z: number, w: number, h: number, yaw: number, aux: number, when: number][] = [
  [-3.95, 0, 1.1, 0.72, 90, 1, -4.35],
  [-3.35, -0.55, 1.2, 0.92, 0, 0, -4],
  [-3.66, -0.33, 0.44, 0.36, 0, 3, -3.72],
  [-2.98, -0.34, 0.3, 0.42, 0, 4, -3.45],
  [-2.75, 0, 1.1, 0.72, -90, 1, -3.3],
];
/** Места на метках: кто стоит, где и с какого по какой миг. */
const POSTS: [who: 0 | 1, x: number, z: number, from: number, to: number][] = [
  [0, -4.3, -19.55, -9, 0.75],
  [1, -2.45, -19.65, -9, 1.7],
  [0, 2.95, -19.8, 0.8, 2.9],
  [1, 4.95, -19.5, 1.75, 4.9],
  [0, 7.4, -19.05, 2.95, 6.6],
  // последняя метка в доме: он ждёт в комнате и машет, когда зажёгся свет
  [1, 0, 0, 5, 99],
];

const DOTS = 6,
  q1 = new T.Quaternion(),
  q2 = new T.Quaternion(),
  e1 = new T.Euler(),
  p1 = new T.Vector3(),
  p2 = new T.Vector3(),
  s1 = new T.Vector3(),
  m1 = new T.Matrix4(),
  AX = new T.Vector3(1, 0, 0),
  AY = new T.Vector3(0, 1, 0),
  AZ = new T.Vector3(0, 0, 1);

/** Один толчок, пять меток: колыбель, картонная комната, домино, мёртвая петля, рубильник. */
export class Chain {
  readonly group = new T.Group();
  on = false;
  still = false;
  tau = -0.7;
  sound: (name: 'clack' | 'card' | 'domino' | 'whir' | 'switch' | 'lamp' | 'chord', power?: number, tone?: number) => void = () => {};
  /** цепочка дошла до конца: в доме зажглась комната */
  onDone: () => void = () => {};
  sim: Sim | null = null;
  /** место для камеры, 0..1 */
  h = 0;
  /** активный шар: за ним смотрят и светят */
  readonly ball = new T.Vector3(-6.34, 0.42, Z);
  /** рука гостя держит красный шар отведённым на столько */
  pull: number | null = null;
  running = false;
  done = false;
  private started = false;
  private gone = 9;
  private phi = 48 * DEG;
  private rewind = 0;
  private hung = 0;
  private bx = -6.34;
  private when: number[] = [];
  private clock = 0;
  private purr = 0;
  private mat!: Record<'chip' | 'disc' | 'ball' | 'raw' | 'wire', T.ShaderMaterial>;
  private blocks!: T.InstancedMesh;
  private discs!: T.InstancedMesh;
  private balls!: T.InstancedMesh;
  private cast: T.Object3D[] = [];
  /** первый номер подвижных брусков, дисков */
  private mb = 0;
  private md = 0;
  readonly name = new T.Group();
  private readonly plan: Plan;
  private readonly phone: boolean;

  constructor(plan: Plan, phone: boolean) {
    this.plan = plan;
    this.phone = phone;
    this.group.visible = false;
  }

  get ready() {
    return this.sim !== null && this.blocks !== undefined;
  }

  /** Считаем и строим понемногу, пока гость смотрит другую сцену. */
  async load() {
    if (this.ready) return;
    const g = run();
    let r = g.next();
    while (!r.done) {
      const t = performance.now();
      while (!r.done && performance.now() - t < 3) r = g.next();
      if (!r.done) await new Promise((f) => setTimeout(f, 6));
    }
    this.when = CARDS.map((c) => r.value.B1.findIndex((x) => x > c[6]) * STEP);
    this.sim = r.value;
    this.build();
  }

  private build() {
    const uniforms = { ...lights, studio: STUDIO, art: { value: atlas() }, lamp: { value: new T.Vector4(0, 0, 0, 0) } },
      make = (defines: Record<string, number>, wire = false) =>
        new T.ShaderMaterial({
          glslVersion: T.GLSL3,
          defines,
          vertexShader: wire ? `out vec3 vN, vW; out vec2 vU; void main() { vU = uv; vN = normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }` : vert,
          fragmentShader: wire ? wireFrag : frag,
          uniforms: wire ? { ...lights, head: { value: 0 }, trail: { value: 0 } } : uniforms,
          side: defines.CHIP && !defines.DISC ? T.DoubleSide : T.FrontSide,
        });
    this.mat = { chip: make({ CHIP: 1 }), disc: make({ CHIP: 1, DISC: 1 }), ball: make({ BALL: 1 }), raw: make({}), wire: make({}, true) };
    const B: Block[] = [],
      C: Block[] = [];
    this.stand(B, C);
    this.mb = B.length;
    for (const c of CARDS) B.push([c[0], 0, c[1], c[2], c[3], 0.012, KRAFT, 3, c[5]]);
    for (let i = 0; i < N; i++) B.push([X[i]!, 0, 0, TH[i]!, H[i]!, 0.55 * H[i]!, COBALT, 4, i]);
    B.push([0, 0, 0, 0.05, 1.12, 0.034, COPPER, 1], [0, 0, 0, 0.1, 0.12, 0.16, GRAPH, 0]);
    this.md = C.length;
    for (let i = 0; i < 10; i++) C.push([0, 0, 0, 0.011, 1, 0.011, ENAMEL, 1]);
    this.blocks = this.many(chamfer(), this.mat.chip, B);
    this.discs = this.many(disc(this.phone ? 14 : 22), this.mat.disc, C);
    const ball = new T.SphereGeometry(0.5, this.phone ? 24 : 36, this.phone ? 16 : 24);
    ball.rotateX(Math.PI / 2);
    this.balls = this.many(ball, this.mat.ball, [
      ...[CORAL, COBALT, ENAMEL, COBALT, ENAMEL, CORAL, CORAL, CORAL].map((c, i): Block => [0, 0, 0, 0, 0, 0, c, 6, i === 7 ? 0 : 1]),
      ...Array.from({ length: DOTS }, (): Block => [0, 0, 0, 0, 0, 0, [1, 0.42, 0.05], 5, 2]),
    ]);
    const rail = new T.Mesh(this.rails(), this.mat.raw);
    this.group.add(this.blocks, this.discs, this.balls, rail, this.wire());
    this.cast = [this.blocks, this.discs, this.balls, rail];
    this.paint();
    this.pose();
  }

  private many(g: T.BufferGeometry, mat: T.Material, list: Block[]) {
    const n = list.length,
      m = new T.InstancedMesh(g, mat, n),
      tint = new Float32Array(n * 3),
      kind = new Float32Array(n),
      aux = new Float32Array(n);
    list.forEach((b, i) => {
      m1.compose(p1.set(b[0], b[1], Z + b[2]), q1.setFromEuler(e1.set(b[11] ?? 0, b[10] ?? 0, b[9] ?? 0)), s1.set(b[3], b[4], b[5]));
      m.setMatrixAt(i, m1);
      tint.set(b[6], i * 3);
      kind[i] = b[7];
      aux[i] = b[8] ?? 0;
    });
    g.setAttribute('tint', new T.InstancedBufferAttribute(tint, 3));
    g.setAttribute('kind', new T.InstancedBufferAttribute(kind, 1));
    g.setAttribute('aux', new T.InstancedBufferAttribute(aux, 1));
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.frustumCulled = false;
    return m;
  }

  /** Всё, что стоит на месте: рама колыбели, стойки рельсов, площадка, держатель петли, шкаф рубильника. */
  private stand(B: Block[], C: Block[]) {
    const plate = (x: number, z: number, r = 0.07) => C.push([x, 0.006, z, r * 2, 0.012, r * 2, GRAPH, 0]),
      rod = (x: number, z: number, y0: number, y1: number, r = 0.014) => C.push([x, (y0 + y1) / 2, z, r * 2, y1 - y0, r * 2, STEEL, 1]),
      bolt = (x: number, y: number, z: number, axis: 'x' | 'z' = 'z') => C.push([x, y, z, 0.03, 0.016, 0.03, STEEL, 1, 0, axis === 'x' ? Math.PI / 2 : 0, 0, axis === 'z' ? Math.PI / 2 : 0]);
    // S1
    for (const z of [-0.36, 0.36]) {
      B.push([-5.77, 1.64, z, 1.8, 0.06, 0.05, GRAPH, 0], [-5.77, 0.035, z, 1.92, 0.05, 0.07, GRAPH, 0]);
      for (const x of [-6.64, -4.9]) {
        B.push([x, 0.84, z, 0.05, 1.6, 0.05, GRAPH, 0]);
        bolt(x, 1.64, z + 0.03 * Math.sign(z));
        bolt(x, 0.12, z + 0.03 * Math.sign(z));
      }
      for (let i = 0; i < 5; i++) C.push([-6.34 + 0.34 * i, 1.6, z, 0.022, 0.05, 0.022, STEEL, 1]);
    }
    for (const x of [-6.64, -4.9]) B.push([x, 1.64, 0, 0.05, 0.05, 0.7, GRAPH, 0], [x, 0.035, 0, 0.05, 0.04, 0.7, GRAPH, 0]);
    // первый рельс
    for (const x of [-4.58, -4.2, -3.55, -2.95, -2.3]) {
      const y = low(x) - 0.17;
      if (y > 0.05) rod(x, 0, 0.012, y - 0.01);
      plate(x, 0, 0.05);
    }
    for (let x = -4.72; x < -2.05; x += 0.32) B.push([x, low(x) - 0.168, 0, 0.022, 0.012, 0.19, STEEL, 1, 0, Math.atan((low(x + 0.01) - low(x)) / 0.01)]);
    // лист картона на полу
    B.push([-3.35, 0.007, 0, 1.2, 1.1, 0.01, KRAFT, 3, 2, 0, 0, -Math.PI / 2]);
    // площадка второго шара
    B.push([1.235, 1.212, 0, 0.36, 0.036, 0.46, PLY, 2]);
    for (const x of [1.085, 1.385]) for (const z of [-0.2, 0.2]) B.push([x, 0.597, z, 0.034, 1.194, 0.034, GRAPH, 0]);
    for (const z of [-0.2, 0.2]) B.push([1.235, 0.34, z, 0.27, 0.026, 0.02, GRAPH, 0]);
    for (const x of [1.085, 1.385]) B.push([x, 0.34, 0, 0.02, 0.026, 0.37, GRAPH, 0]);
    // стойки спуска и прямой
    const along = (s: number): [number, number, number, number, number] => {
      let k = 0;
      while (k < P.length - 2 && D[k + 1]! < s) k++;
      const a = P[k]!,
        b = P[k + 1]!,
        u = (s - D[k]!) / (D[k + 1]! - D[k]!),
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u), (b[0] - a[0]) / l, (b[1] - a[1]) / l];
    };
    for (let s = 0.12; s < LEN; s += 0.3) {
      const [x, y, z, tx, ty] = along(s);
      B.push([x + ty * 0.168, y - tx * 0.168, z, 0.022, 0.012, 0.18, STEEL, 1, 0, Math.atan2(ty, tx)]);
    }
    for (const x of [1.75, 2.2, 2.7, 3.2, 4.3, 4.9, 5.5, 6]) {
      const p = P.find((v, i) => v[0] >= x && (x < XL ? i < 200 : i > 440))!,
        y = p[1] - 0.18;
      rod(p[0], p[2], 0.012, Math.max(0.05, y));
      plate(p[0], p[2], 0.055);
    }
    // держатель петли стоит позади неё
    const zz = -0.46;
    B.push(
      [XL, 0.02, zz, 0.62, 0.035, 0.3, GRAPH, 0],
      [XL, 0.74, zz, 0.07, 1.44, 0.07, GRAPH, 0],
      [XL, 0.74, zz + 0.02, 1.36, 0.05, 0.05, GRAPH, 0],
      [XL, 1.395, zz / 2, 0.045, 0.045, -zz + 0.1, GRAPH, 0],
      [XL + 0.65, 0.74, (zz - 0.11) / 2, 0.045, 0.045, 0.4, GRAPH, 0],
      [XL - 0.65, 0.74, (zz + 0.11) / 2, 0.045, 0.045, 0.62, GRAPH, 0],
    );
    for (const x of [-0.2, 0.2]) B.push([XL + x * 0.62, 0.24, zz, 0.035, 0.5, 0.035, GRAPH, 0, 0, x * 2.6]);
    // S5: шкаф, ось рычага, медные губки, лампа
    const x5 = 6.45;
    B.push([x5, 0.5, -0.3, 0.52, 0.96, 0.22, [0.09, 0.1, 0.12], 0], [x5, 0.99, -0.29, 0.58, 0.03, 0.28, GRAPH, 0], [x5, 0.02, -0.12, 0.66, 0.035, 0.62, GRAPH, 0], [x5, 0.62, -0.17, 0.16, 0.16, 0.06, GRAPH, 0]);
    B.push([x5 - 0.42, 1.12, -0.17, 0.03, 0.16, 0.012, COPPER, 1, 0, 0.6], [x5 - 0.42, 1.12, -0.1, 0.03, 0.16, 0.012, COPPER, 1, 0, 0.6], [x5 - 0.3, 1.04, -0.2, 0.34, 0.05, 0.04, GRAPH, 0, 0, -0.55]);
    C.push([x5, 0.62, -0.07, 0.07, 0.24, 0.07, STEEL, 1, 0, 0, 0, Math.PI / 2], [x5 + 0.16, 0.86, -0.18, 0.07, 0.04, 0.07, [1, 0.42, 0.05], 5, 0, 0, 0, Math.PI / 2], [x5 - 0.16, 0.86, -0.18, 0.07, 0.04, 0.07, [1, 0.1, 0.03], 5, 1, 0, 0, Math.PI / 2]);
    for (const x of [-0.22, 0.22]) for (const y of [0.08, 0.92]) bolt(x5 + x, y, -0.185);
  }

  /** Две трубки под каждым шаром, на петле они снаружи. */
  private rails() {
    const pos: number[] = [],
      nor: number[] = [],
      ix: number[] = [],
      one = (L: [number, number, number][], side: number) => {
        const base = pos.length / 3;
        L.forEach((p, i) => {
          const a = L[Math.max(0, i - 1)]!,
            b = L[Math.min(L.length - 1, i + 1)]!,
            l = Math.hypot(b[0] - a[0], b[1] - a[1]),
            nx = (b[1] - a[1]) / l,
            ny = -(b[0] - a[0]) / l;
          for (let k = 0; k < 6; k++) {
            const f = (k / 6) * Math.PI * 2,
              c = Math.cos(f),
              s = Math.sin(f);
            pos.push(p[0] + nx * (0.15 + 0.012 * c), p[1] + ny * (0.15 + 0.012 * c), Z + p[2] + side + 0.012 * s);
            nor.push(nx * c, ny * c, s);
            if (i) {
              const u = base + (i - 1) * 6,
                v = base + i * 6,
                j = (k + 1) % 6;
              ix.push(u + k, v + k, u + j, u + j, v + k, v + j);
            }
          }
        });
      };
    const first: [number, number, number][] = Array.from({ length: 30 }, (_, i) => {
      const x = -4.8 + (2.78 * i) / 29;
      return [x, low(x), 0];
    });
    const second = P.filter((_, i) => i % 3 === 0 || i === P.length - 1);
    for (const s of [-0.075, 0.075]) {
      one(first, s);
      one(second, s);
    }
    const g = new T.BufferGeometry(),
      n = pos.length / 3;
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute(
      'tint',
      new T.Float32BufferAttribute(
        new Float32Array(n * 3).map((_, i) => STEEL[i % 3]!),
        3,
      ),
    );
    g.setAttribute('kind', new T.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
    g.setAttribute('aux', new T.Float32BufferAttribute(new Float32Array(n), 1));
    g.setIndex(ix);
    return g;
  }

  /** Кабель от рубильника по полу и по фасаду к пустой комнате. */
  private wire() {
    const c = this.plan.cells.empty,
      x = c.x + c.w * 0.5 + 0.1,
      v = (a: number, b: number, d: number) => new T.Vector3(a, b, d),
      curve = new T.CatmullRomCurve3(
        [
          v(6.45, 0.1, Z - 0.42),
          v(6.4, 0.02, Z - 0.9),
          v(6.1, 0.02, -20.6),
          v(6.9, 0.02, -22.2),
          v(5.6, 0.02, -23.8),
          v(x + 0.9, 0.02, -25),
          v(x + 0.05, 0.06, FRONT + 0.42),
          v(x, 0.6, FRONT + 0.34),
          v(x, c.y * 0.5, FRONT + 0.34),
          v(x, c.y - 0.1, FRONT + 0.34),
          v(x, c.y + 0.9, FRONT + 0.32),
          v(x - 0.12, c.y + 1.2, FRONT + 0.1),
        ],
        false,
        'centripetal',
        0.5,
      ),
      m = new T.Mesh(new T.TubeGeometry(curve, 110, 0.024, 6), this.mat.wire);
    m.frustumCulled = false;
    return m;
  }

  /** Имя гостя на стене пустой комнаты. */
  private nameMat: T.ShaderMaterial | null = null;
  private paint() {
    this.nameMat = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      transparent: true,
      depthWrite: false,
      vertexShader: 'out vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'in vec2 vU; out vec4 o; uniform sampler2D map; uniform float show; void main() { float a = texture(map, vU).a * smoothstep(0., .06, show * 1.06 - vU.x); o = vec4(.05, .045, .05, a * .92); }',
      uniforms: { map: { value: null }, show: { value: 0 } },
    });
    const m = new T.Mesh(new T.PlaneGeometry(2.9, 0.62), this.nameMat);
    m.renderOrder = 6;
    this.name.add(m);
    this.name.visible = false;
  }
  write(text: string) {
    if (!this.nameMat) return;
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 220;
    const x = c.getContext('2d')!,
      font = getComputedStyle(document.documentElement).getPropertyValue('--head') || 'sans-serif';
    let px = 190;
    x.font = `800 ${px}px ${font}`;
    px = Math.min(px, (px * 1000) / Math.max(1, x.measureText(text).width));
    x.font = `800 ${px}px ${font}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, 512, 118);
    const old = this.nameMat.uniforms.map!.value as T.Texture | null;
    this.nameMat.uniforms.map!.value = new T.CanvasTexture(c);
    old?.dispose();
  }

  casters() {
    return this.cast;
  }

  get mark() {
    const t = this.tau;
    return t < 0.6 ? 0 : t < 1.47 ? 1 : t < 2.8 ? 2 : t < HIT ? 3 : 4;
  }
  get lit() {
    return this.tau >= LAMP;
  }

  /** Толчок: шар отходит и бьёт. Угол приходит от руки гостя, без него шар отводит себя сам. */
  push(phi?: number) {
    if (!this.ready) return;
    if (this.still) {
      this.tau = FIN;
      this.done = true;
      this.hung = -1;
      this.onDone();
      return;
    }
    if (this.running && this.tau < HIT + 0.4) return;
    this.running = true;
    this.done = false;
    this.pull = null;
    if (phi === undefined) {
      this.phi = 48 * DEG;
      this.rewind = Math.max(0, this.tau + 0.7);
    } else {
      this.phi = clamp(phi, 6 * DEG, 62 * DEG);
      this.tau = 0;
      this.rewind = 0;
    }
  }

  /** Луч гостя у красного шара? */
  near(ray: T.Ray) {
    if (!this.on || !this.ready || this.tau > 0.35 || this.running) return false;
    return ray.distanceSqToPoint(p1.set(this.red.x, this.red.y, Z)) < (this.phone ? 0.16 : 0.09);
  }
  private readonly red = new T.Vector2(-6.34, 0.42);
  /** Угол красного шара по лучу гостя. */
  angle(ray: T.Ray) {
    const k = (Z - ray.origin.z) / ray.direction.z,
      x = ray.origin.x + ray.direction.x * k,
      y = ray.origin.y + ray.direction.y * k;
    return clamp(Math.atan2(-6.34 - x, Math.max(0.05, 1.47 - y)), 0, 60 * DEG);
  }

  update(dt: number, here: boolean, h: number) {
    this.gone = here ? 0 : this.gone + dt;
    if (!here || !this.ready) {
      if (this.gone > 0.4) this.started = this.running = this.done = false;
      return;
    }
    this.clock += dt;
    if (this.tau < LAMP) this.waved = false;
    const was = this.tau;
    let want = tauOf(h);
    if (this.still) want = tauOf([0.125, 0.25, 0.5, 0.75, 1].reduce((a, b) => (Math.abs(b - h) < Math.abs(a - h) ? b : a)));
    if (!this.started) {
      this.started = true;
      this.tau = want;
      this.h = hOf(want);
      this.hung = 0;
      this.pull = null;
    }
    if (this.running) {
      if (this.rewind > 0) {
        this.tau -= Math.max(2.5, this.rewind * 2.4) * dt;
        if (this.tau <= -0.7) {
          this.tau = -0.7;
          this.rewind = 0;
        }
      } else this.tau += dt * pace(this.tau);
      if (this.tau >= FIN) {
        this.running = false;
        this.done = true;
        this.hung = h;
        this.onDone();
      }
    } else if (this.done) {
      // досмотрел до конца: картинка стоит, пока гость сам не поедет назад
      if (this.hung < 0) this.hung = h;
      if (this.still ? Math.abs(h - this.hung) > 0.05 : h < this.hung - 0.02) this.done = false;
      if (!this.still) this.hung = Math.min(this.hung, h + 0.02);
      this.tau = damp(this.tau, FIN, 6, dt);
    } else if (this.still) this.tau = want;
    else if (this.pull === null) this.tau += clamp((want - this.tau) * 7, -9, 9) * dt;
    this.h = this.still ? hOf(this.tau) : damp(this.h, hOf(this.tau), this.running && this.rewind === 0 ? 6 : 12, dt);
    this.pose();
    if (!this.still) this.hear(was, dt);
  }

  /** Звуки цепочки: только когда она идёт вперёд своим ходом. */
  private hear(a: number, dt: number) {
    const b = this.tau,
      ev = this.sim!.ev,
      hit = (t: number | undefined) => t !== undefined && a < t && b >= t;
    if (b <= a || b - a > 0.2) return;
    if (hit(ev.clack)) this.sound('clack');
    this.when.forEach((t) => hit(t) && this.sound('card'));
    for (let i = 0; i < N; i++) if (hit(ev[`d${i}`])) this.sound('domino', 1, i);
    if (hit(ev.push)) this.sound('clack', 0.6);
    if (hit(ev.hit)) this.sound('switch');
    if (hit(LAMP)) this.sound('lamp', 0.9);
    if (hit(SIGN)) this.sound('chord');
    this.purr += dt;
    const roll = (b > ev.clack! + 0.05 && b < ev.d0!) || (b > ev.push! && b < ev.hit!);
    if (roll && this.purr > 0.13) {
      this.purr = 0;
      this.sound('whir', 1, this.speed);
    }
  }
  private speed = 0;
  private hint = 0;

  /** Расставляем всё по времени tau. */
  private pose() {
    const sim = this.sim!,
      t = this.tau + (this.running || this.still ? 0 : 0.02 * Math.sin(this.clock * 0.6)),
      f = clamp(t / STEP, 0, ROWS - 1.001),
      j = Math.floor(f),
      u = f - j,
      ev = sim.ev,
      clack = ev.clack!,
      at = (a: Float32Array) => mix(a[j]!, a[j + 1]!, u);
    // красный шар: сам отходит, бьёт, потом вся колыбель чуть дышит
    let phi = 0;
    const calm = t < -0.7 + 0.02 && this.pull === null;
    if (this.pull !== null) phi = this.pull;
    else if (t < 0) phi = this.phi * s3((t + 0.7) / 0.62);
    else if (t < clack) phi = this.phi * Math.cos((t / clack) * (Math.PI / 2));
    // зовёт: шар сам покачивается, пока его никто не трогает
    if (calm && !this.still) phi = 0.16 * Math.max(0, Math.sin(this.clock * 3.05)) * Math.exp(-3.2 * ((this.clock % 4.12) / 4.12)) * 1.6;
    const q = t - clack,
      sway = q > 0 ? 0.05 * Math.exp(-q * 0.7) * Math.sin(q * 3.05) : 0;
    for (let i = 0; i < 5; i++) {
      const a = i === 0 && q <= 0 ? phi : -sway * (1 - 0.1 * i),
        px = -6.34 + 0.34 * i,
        x = px - 1.05 * Math.sin(a),
        y = 1.47 - 1.05 * Math.cos(a);
      if (!i) this.red.set(x, y);
      this.put(this.balls, i, p1.set(x, y, Z), q1.setFromAxisAngle(AZ, -a), 2 * R, 2 * R, 2 * R);
      for (const s of [0, 1]) {
        p2.set(px, 1.6, Z + (s ? 0.36 : -0.36));
        s1.copy(p2).sub(p1);
        const l = s1.length();
        q2.setFromUnitVectors(AY, s1.divideScalar(l));
        this.put(this.discs, this.md + i * 2 + s, p2.add(p1).multiplyScalar(0.5), q2, 0.011, l, 0.011);
        p1.set(x, y, Z);
      }
    }
    // дуга из огоньков у красного шара: сюда его тянут
    this.hint = damp(this.hint, this.tau < -0.6 && !this.running && !this.still ? 1 : 0, 6, 0.016);
    for (let i = 0; i < DOTS; i++) {
      const w = (0.42 + 0.115 * i) * 1,
        r = this.hint * (0.02 + 0.016 * Math.max(0, Math.sin(this.clock * 3.6 - i * 0.75)) ** 3) * (w > phi + 0.3 || phi < 0.12 ? 1 : 0);
      this.put(this.balls, 8 + i, p1.set(-6.34 - 1.05 * Math.sin(w), 1.47 - 1.05 * Math.cos(w), Z), q1.identity(), 2 * r, 2 * r, 2 * r);
    }
    // первый шар на рельсе
    const x1 = at(sim.B1);
    this.put(this.balls, 5, p1.set(x1, low(x1), Z), q1.setFromAxisAngle(AZ, -(x1 + 4.64) / R + 0.5), 2 * R, 2 * R, 2 * R);
    // картон
    CARDS.forEach((c, i) => {
      const w = t - this.when[i]!,
        th = w <= 0 ? 0 : (Math.PI / 2) * (1 - Math.exp(-6 * w) * (Math.cos(14 * w) + 0.43 * Math.sin(14 * w)));
      q1.setFromAxisAngle(AY, c[4] * DEG).multiply(q2.setFromAxisAngle(AX, th - Math.PI / 2 + 0.012));
      p1.set(0, c[3] / 2, 0)
        .applyQuaternion(q1)
        .add(p2.set(c[0], 0.012 + i * 0.002, Z + c[1]));
      this.put(this.blocks, this.mb + i, p1, q1, c[2], c[3], 0.008);
    });
    // домино вокруг нижнего правого ребра
    for (let i = 0; i < N; i++) {
      const a = mix(sim.A[j * N + i]!, sim.A[(j + 1) * N + i]!, u),
        c = Math.cos(a),
        s = Math.sin(a),
        w = TH[i]! / 2,
        hh = H[i]! / 2;
      this.put(this.blocks, this.mb + 5 + i, p1.set(X[i]! + TH[i]! - c * w + s * hh, s * w + c * hh + 0.002, Z), q1.setFromAxisAngle(AZ, -a), TH[i]!, H[i]!, 0.55 * H[i]!);
    }
    // второй шар по рельсам, у рубильника чуть откатывается
    const back = t > HIT ? 0.32 * (1 - Math.exp(-2.2 * (t - HIT))) : 0,
      s = clamp(at(sim.S2) - back, 0, LEN - 1e-4);
    let lo = 0,
      hi = P.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (D[m]! <= s) lo = m;
      else hi = m;
    }
    const a = P[lo]!,
      b = P[hi]!,
      v = (s - D[lo]!) / (D[hi]! - D[lo]!);
    p1.set(mix(a[0], b[0], v), mix(a[1], b[1], v), Z + mix(a[2], b[2], v));
    this.put(this.balls, 6, p1, q1.setFromAxisAngle(AZ, -s / R + 0.9), 2 * R, 2 * R, 2 * R);
    const second = t > ev.push! - 0.1;
    // рычаг: шар толкает нижний конец, верхний падает в медные губки
    const g = t - HIT,
      lean = g <= 0 ? -35 : -35 + 70 * (1 - Math.exp(-20 * g) * Math.cos(16 * g));
    q1.setFromAxisAngle(AZ, lean * DEG);
    p2.set(6.45, 0.62, Z);
    this.put(this.blocks, this.mb + 5 + N, s1.set(0, 0.18, 0).applyQuaternion(q1).add(p2), q1, 0.05, 1.12, 0.034);
    this.put(this.blocks, this.mb + 6 + N, s1.set(0, -0.36, 0).applyQuaternion(q1).add(p2), q1, 0.07, 0.13, 0.17);
    this.put(this.balls, 7, s1.set(0, 0.78, 0).applyQuaternion(q1).add(p2), q1, 0.17, 0.17, 0.17);
    this.blocks.instanceMatrix.needsUpdate = this.discs.instanceMatrix.needsUpdate = this.balls.instanceMatrix.needsUpdate = true;
    // за чем следим
    const old = this.ball.x;
    if (q < 0) this.ball.set(this.red.x, this.red.y, Z);
    else if (t < ev.d0!) this.ball.set(x1, low(x1), Z);
    else if (!second) {
      const k = clamp((t - ev.d0!) / (ev.push! - ev.d0!)) ** 0.7;
      this.ball.set(mix(-1.95, 1.05, k), 0.2 + 1.1 * k, Z);
    } else if (t < HIT + 0.05) this.ball.copy(p1);
    else {
      const k = ramp(t, HIT + 0.1, LAMP);
      this.ball.set(mix(6.45, this.plan.cells.empty.x, k), mix(1, this.plan.cells.empty.y + 1.2, k), mix(Z, FRONT, k));
    }
    this.speed = Math.abs(this.ball.x - old) * 60;
    const w = this.mat.wire.uniforms;
    w.head!.value = t < HIT + 0.1 ? 0 : ramp(t, HIT + 0.1, LAMP) * 1.02 + (t > LAMP ? 1 : 0);
    w.trail!.value = 1;
    (this.mat.chip.uniforms.lamp!.value as T.Vector4).set(t > HIT ? 3 : 0.02, t > HIT ? 0.02 : 2.2, 0, 0);
    if (this.nameMat) this.nameMat.uniforms.show!.value = ramp(t, LAMP + 0.2, FIN - 0.05);
  }

  private put(m: T.InstancedMesh, i: number, p: T.Vector3, q: T.Quaternion, x: number, y: number, z: number) {
    m.setMatrixAt(i, m1.compose(p, q, s1b.set(x, y, z)));
  }

  private waved = false;
  /** Двое по очереди встречают шар на метках: пока один работает, второй переходит на следующую. */
  people(host: Actor, mate: Actor) {
    const t = this.tau;
    for (const [w, a] of ([host, mate] as const).entries()) {
      const p = POSTS.find((q) => q[0] === w && t < q[4]) ?? POSTS[4]!,
        here = t >= p[3] && t < p[4] - 0.35,
        cell = this.plan.cells.empty,
        home = p[3] === 5,
        x = home ? cell.x + cell.w * 0.5 - 1.1 : p[1];
      // место меняем, только когда его не видно
      if (Math.abs(a.node.position.x - x) > 0.05 && a.on < 0.06) a.at(x, home ? cell.y + 0.1 : 0, home ? FRONT - 1.7 : p[2], home ? -0.25 : w ? 0.35 : -0.15);
      a.want = here && (!home || t > LAMP - 0.3) && Math.abs(a.node.position.x - x) < 0.05 ? 1 : 0;
      if (home && t > LAMP + 0.35 && !this.waved && !this.still) {
        this.waved = true;
        a.greet();
      }
      a.see = home ? null : this.ball;
      a.gaze = 0.95;
      a.hands = damp(a.hands, 0, 4, 0.016);
    }
  }

  /** Следящий прибор идёт за шаром сзади, с холодной подсветкой спереди. Дом тёмный, пока не дошёл ток. */
  rig(s: Spot[], warm: T.Color, lamp: number, dt: number) {
    const [a, b, c, ...rest] = s as [Spot, Spot, Spot, ...Spot[]],
      go = ramp(this.tau, HIT + 0.2, LAMP),
      end = ramp(this.tau, SIGN, FIN);
    this.bx = damp(this.bx, clamp(this.ball.x, -6.6, 6.4), 6, dt);
    if (Math.abs(this.bx - this.ball.x) > 5) this.bx = this.ball.x;
    const x = mix(this.bx, 6.2, go);
    a.pos.set(x - 2.8, 7, -23.5);
    a.to.set(x, 0.3, Z);
    a.angle = 0.24;
    a.soft = 0.4;
    a.color.copy(warm);
    a.power = 13000 * WATT * lamp * (1 - go);
    b.pos.set(x - 3.4, 4.2, -10.5);
    b.to.set(x + 0.1, 0.8, Z);
    b.color.setRGB(1, 0.9, 0.78);
    b.angle = 21 * DEG;
    b.soft = 0.8;
    b.power = 2700 * WATT * lamp * (1 - 0.7 * go);
    c.pos.set(x + 4, 2.2, -13);
    c.to.set(x, 0.7, Z);
    c.color.setRGB(0.25, 0.52, 1);
    c.angle = 30 * DEG;
    c.soft = 0.9;
    c.power = 700 * WATT * lamp * (1 - go);
    for (const r of rest) r.power *= end;
    STUDIO.value = 0.8 * (1 - 0.6 * go);
  }
}
const s1b = new T.Vector3();

/** Рисунки: девять экранов, на которых сайт вырастает из точки, и картонная комната карандашом. */
function atlas() {
  const c = document.createElement('canvas');
  c.width = 1152;
  c.height = 512;
  const x = c.getContext('2d')!,
    W = '#f1ede2',
    K = '#ff4a22',
    A = '#ffb02e',
    B = '#2f6bff';
  x.fillStyle = '#04060c';
  x.fillRect(0, 0, 1152, 256);
  const bar = (n: number, l: number, t: number, w: number, h: number, col: string, r = 5) => {
    x.fillStyle = col;
    x.beginPath();
    x.roundRect(n * 128 + l, t, w, h, r);
    x.fill();
  };
  for (let n = 0; n < 9; n++) {
    if (n === 0) bar(n, 44, 96, 40, 40, K, 20);
    if (n === 1) bar(n, 18, 106, 92, 18, W, 9);
    if (n === 2 || n === 3) {
      x.strokeStyle = W;
      x.lineWidth = 7;
      x.beginPath();
      x.roundRect(n * 128 + 16, 22, 96, 188, 10);
      x.stroke();
    }
    if (n === 3) bar(n, 28, 38, 72, 22, W);
    if (n >= 4) {
      bar(n, 12, 14, 26, 8, K, 4);
      bar(n, 76, 14, 40, 6, '#8b95ad', 3);
      bar(n, 12, 34, 96, 20, W);
      bar(n, 12, 60, 70, 20, W);
      bar(n, 12, 92, 100, 6, '#8b95ad', 3);
      bar(n, 12, 104, 86, 6, '#8b95ad', 3);
    }
    if (n === 4) for (let i = 0; i < 7; i++) bar(n, 12, 124 + i * 13, 100 - ((i * 37) % 40), 6, '#8b95ad', 3);
    if (n >= 5) bar(n, 12, 120, 56, 20, K, 10);
    if (n >= 6) for (let i = 0; i < 3; i++) bar(n, 12 + i * 36, n === 6 ? 156 : 194, 30, n === 6 ? 56 : 28, i === 1 ? B : W);
    if (n >= 7) {
      bar(n, 12, 150, 104, 38, B);
      bar(n, 80, 154, 18, 18, A, 9);
      x.fillStyle = '#0b1f66';
      x.beginPath();
      x.moveTo(n * 128 + 12, 188);
      x.lineTo(n * 128 + 44, 162);
      x.lineTo(n * 128 + 66, 180);
      x.lineTo(n * 128 + 86, 170);
      x.lineTo(n * 128 + 116, 188);
      x.fill();
    }
    if (n === 8) {
      bar(n, 76, 120, 40, 20, A, 10);
      bar(n, 100, 30, 16, 16, K, 8);
    }
  }
  // картон: красный канал это карандаш (1 чистая бумага), зелёный это сам лист (0 вырезано)
  x.fillStyle = '#ff0';
  x.fillRect(0, 256, 1152, 256);
  x.strokeStyle = '#0f0';
  x.fillStyle = '#0f0';
  x.lineCap = 'round';
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5,
    pen = (a: number, b: number, q: number, r: number, w = 2.6) => {
      for (let k = 0; k < 2; k++) {
        x.globalAlpha = k ? 0.4 : 0.85;
        x.lineWidth = w;
        x.beginPath();
        x.moveTo(a + rnd() * 3, b + rnd() * 3);
        x.quadraticCurveTo((a + q) / 2 + rnd() * 5, (b + r) / 2 + rnd() * 5, q + rnd() * 3, r + rnd() * 3);
        x.stroke();
      }
      x.globalAlpha = 1;
    },
    box = (a: number, b: number, w: number, h: number, l = 2.6) => {
      pen(a - 3, b, a + w + 4, b, l);
      pen(a + w, b - 3, a + w, b + h + 4, l);
      pen(a + w + 3, b + h, a - 3, b + h, l);
      pen(a, b + h + 3, a, b - 3, l);
    },
    hole = (f: () => void) => {
      x.save();
      x.fillStyle = '#f00';
      x.beginPath();
      f();
      x.fill();
      x.restore();
    };
  // задняя стена: окно, картины, полка, размер
  hole(() => x.rect(214, 300, 104, 92));
  box(206, 292, 120, 108, 3.4);
  x.fillStyle = '#ff0';
  x.fillRect(262, 300, 7, 92);
  x.fillRect(214, 342, 104, 7);
  box(60, 296, 66, 46);
  pen(66, 336, 90, 312);
  pen(90, 312, 118, 336);
  box(74, 356, 40, 34);
  for (let i = 0; i < 6; i++) box(150 + (i % 2) * 18, 300 + Math.floor(i / 2) * 26, 14, 20, 2);
  pen(20, 478, 360, 478, 3);
  pen(28, 272, 352, 272, 2);
  pen(28, 266, 28, 280);
  pen(352, 266, 352, 280);
  // боковая стена с аркой под рельс
  hole(() => {
    x.moveTo(380 + 98, 520);
    x.lineTo(380 + 98, 396);
    x.arc(380 + 158, 396, 60, Math.PI, 0);
    x.lineTo(380 + 218, 520);
  });
  x.lineWidth = 3;
  x.globalAlpha = 0.8;
  x.beginPath();
  x.moveTo(380 + 88, 508);
  x.lineTo(380 + 88, 396);
  x.arc(380 + 158, 396, 70, Math.PI, 0);
  x.lineTo(380 + 228, 508);
  x.stroke();
  x.globalAlpha = 1;
  box(404, 290, 44, 58);
  box(628, 300, 40, 40);
  // пол: доски и ковёр
  for (let i = 1; i < 7; i++) pen(700, 256 + i * 36, 988, 256 + i * 36, 1.8);
  box(790, 330, 120, 110, 3);
  box(800, 340, 100, 90, 1.8);
  // стол с экраном и цветок вырезаны по контуру
  hole(() => x.rect(992, 256, 160, 128));
  x.fillStyle = '#ff0';
  x.fillRect(998, 318, 148, 12);
  x.fillRect(1004, 330, 12, 54);
  x.fillRect(1128, 330, 12, 54);
  x.fillRect(1040, 262, 74, 46);
  x.fillRect(1072, 306, 10, 14);
  x.fillStyle = '#0f0';
  box(1046, 268, 62, 34, 2);
  pen(1000, 324, 1144, 324, 1.6);
  hole(() => x.rect(992, 384, 160, 128));
  x.fillStyle = '#ff0';
  x.beginPath();
  x.moveTo(1022, 470);
  x.lineTo(1072, 470);
  x.lineTo(1066, 512);
  x.lineTo(1028, 512);
  x.fill();
  for (const [a, b, r] of [
    [1047, 400, 0],
    [1022, 418, -0.7],
    [1072, 418, 0.7],
    [1008, 446, -1.2],
    [1086, 446, 1.2],
  ] as const) {
    x.beginPath();
    x.ellipse(a, b + 14, 10, 30, r, 0, 7);
    x.fill();
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.NoColorSpace;
  t.anisotropy = 4;
  return t;
}
