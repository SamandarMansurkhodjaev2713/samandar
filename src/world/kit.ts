import * as T from 'three';
import { clamp, damp, mix, smooth } from './camera.ts';
import { belt, BOXES, DISCS, FACE, forms, lid, slide, SLICES, TURN } from './forms.ts';
import { holo } from './look.ts';
import { glslLight, glslShow, lights } from './light.ts';

/** Коробка с фаской: 24 вершины, 44 треугольника. Размер задаёт экземпляр, фаску режет шейдер, поэтому она одна и та же у большой плиты и у мелкой клавиши. */
export function chamfer() {
  const pos: number[] = [],
    axis: number[] = [],
    ix: number[] = [],
    at = (c: number, k: number) => [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1][k]!;
  for (let c = 0; c < 8; c++)
    for (let a = 0; a < 3; a++) {
      pos.push(at(c, 0) / 2, at(c, 1) / 2, at(c, 2) / 2);
      axis.push(+(a === 0), +(a === 1), +(a === 2));
    }
  const v = (i: number) => {
      const c = (i / 3) | 0,
        a = i % 3;
      return new T.Vector3(...([0, 1, 2].map((k) => at(c, k) * (a === k ? 0.5 : 0.4)) as [number, number, number]));
    },
    tri = (a: number, b: number, c: number) => {
      const A = v(a),
        B = v(b),
        C = v(c),
        n = B.clone().sub(A).cross(C.clone().sub(A));
      if (n.dot(A.add(B).add(C)) > 0) ix.push(a, b, c);
      else ix.push(a, c, b);
    };
  for (let a = 0; a < 3; a++)
    for (const s of [0, 1]) {
      const [q0, q1, q2, q3] = [0, 1, 2, 3, 4, 5, 6, 7].filter((c) => ((c >> a) & 1) === s).map((c) => c * 3 + a) as [number, number, number, number];
      tri(q0, q1, q2);
      tri(q1, q3, q2);
    }
  for (let k = 0; k < 3; k++) {
    const a = (k + 1) % 3,
      b = (k + 2) % 3;
    for (let c = 0; c < 8; c++) {
      if ((c >> k) & 1) continue;
      const d = c | (1 << k);
      tri(c * 3 + a, c * 3 + b, d * 3 + a);
      tri(d * 3 + a, c * 3 + b, d * 3 + b);
    }
  }
  for (let c = 0; c < 8; c++) tri(c * 3, c * 3 + 1, c * 3 + 2);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('axis', new T.Float32BufferAttribute(axis, 3));
  g.setIndex(ix);
  return g;
}

/** Диск с фаской: ось y, поперечник и длина единица. axis.y = 1 у крышки, 0 у бока. */
export function disc(n: number) {
  const pos: number[] = [],
    axis: number[] = [],
    ix: number[] = [];
  for (const s of [1, -1])
    for (const k of [1, 0])
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        pos.push(Math.cos(a) / 2, s / 2, Math.sin(a) / 2);
        axis.push(0, k, 0);
      }
  const top = pos.length / 3;
  pos.push(0, 0.5, 0, 0, -0.5, 0);
  axis.push(0, 1, 0, 0, 1, 0);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      q = (a: number, b: number) => ix.push(a + i, a + j, b + i, a + j, b + j, b + i);
    ix.push(top, j, i, top + 1, n * 2 + i, n * 2 + j);
    q(0, n);
    q(n, n * 3);
    q(n * 3, n * 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('axis', new T.Float32BufferAttribute(axis, 3));
  g.setIndex(ix);
  return g;
}

/** Место точки экземпляра с фаской. После вставки: N, P в координатах сетки, S размер. */
export const glslChip = /* glsl */ `
in vec3 axis;
void chip(out vec3 P, out vec3 N, out vec3 S, out vec3 l) {
  mat3 M = mat3(instanceMatrix); S = max(vec3(length(M[0]), length(M[1]), length(M[2])), 1e-5); mat3 R = mat3(M[0] / S.x, M[1] / S.y, M[2] / S.z); float r = min(.012, .28 * min(S.x, min(S.y, S.z))); vec3 g = sign(position), n;
#ifdef DISC
  vec2 d = position.xz * 2.; l = vec3(d.x * (S.x * .5 - axis.y * r), g.y * (S.y * .5 - (1. - axis.y) * r), d.y * (S.z * .5 - axis.y * r)); n = axis.y > .5 ? vec3(0., g.y, 0.) : normalize(vec3(d.x / S.x, 0., d.y / S.z) + vec3(1e-6, 0., 0.));
#else
  l = g * (S * .5 - (1. - axis) * r); n = axis * g;
#endif
  N = R * n; P = R * l + instanceMatrix[3].xyz;
}`;

/** Что отражает лак: тёплый проём, белая полоса софита, холодный край. Настоящей карты окружения в павильоне нет. */
export const glslStudio = /* glsl */ `
uniform float studio;
vec3 room(vec3 R, float b) {
  float az = atan(R.x, R.z), el = R.y; vec2 q = vec2(az + .75, (el - .42) * 1.25);
  float box = smoothstep(.36 + b, .30 - b, abs(q.x)) * smoothstep(.34 + b, .28 - b, abs(q.y)), rod = smoothstep(.07 + b * .5, .04 - b * .3, abs(az - 1.05)) * smoothstep(-.5, .1, el) * smoothstep(.98, .8, el), top = smoothstep(.55, 1., el);
  return (vec3(1., .93, .82) * box * 1.5 + vec3(.45, .68, 1.) * rod * 1.3 + vec3(1., .90, .76) * top * .55 + vec3(.10, .15, .26) * (.35 + .4 * el)) * studio;
}`;

const vert = /* glsl */ `
in float tone, lit; out vec3 vN, vW, vL; out float vT, vG;
${glslChip}
void main() {
  vec3 P, N, S, l; chip(P, N, S, l); vL = P; vT = tone; vG = lit; vN = mat3(modelMatrix) * N; vec4 w = modelMatrix * vec4(P, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`;

const frag = /* glsl */ `
in vec3 vN, vW, vL; in float vT, vG; out vec4 o; uniform float pitch;
${glslLight}
${glslShow}
${glslStudio}
float cov(float d, float e, float w) { return clamp((min(d + .5 * w, e) - max(d - .5 * w, -e)) / w, 0., 1.); }
void main() {
  // отражение в полу рисуется перевёрнутым миром: свет считаем в настоящем
  float fl = vW.y < 0. ? -1. : 1.; vec3 F = vec3(1., fl, 1.), W = vW * F, N = normalize(vN) * F, V = normalize(cameraPosition * F - W);
  float a = clamp(vT, 0., 1.), b = clamp(vT - 1., 0., 1.), nv = clamp(dot(N, V), 0., 1.), rim = pow(1. - nv, 5.);
  // твёрдая деталь: кобальт, белая эмаль, коралл под лаком
  vec3 col = mix(mix(vec3(.006, .040, .20), vec3(.66, .64, .58), a), vec3(.72, .055, .026), b); float rough = mix(.30, .38, a), ao = .55 + .45 * smoothstep(-.35, .30, vL.z);
  vec3 body = shade(W, N, V, col, rough, 0., ao) + room(reflect(-V, N), .10) * (.045 + .95 * rim) * ao;
  // деталь в полёте: ещё свет, те же строки, что у героя
  float c = vL.y * 61., w = max(fwidth(c), 1e-5), lod = log2(max(w * max(2.8, pitch), 1.)), st = exp2(floor(lod)), odd = 1. - smoothstep(.08, .92, fract(lod)), pr = 2. * st, T = clamp(.28 + .5 * max(dot(N, normalize(vec3(-.8, .5, .34))), 0.) + rim, 0., 1.);
  float hf = 2. * mix(.10, .36, T) * st / (1. + odd), ln = min(1., cov(abs(c - floor(c / pr + .5) * pr), hf, w) + cov(abs(c - (floor(c / pr) + .5) * pr), hf * odd, w));
  vec3 ink = mix(mix(vec3(.05, .42, 1.), vec3(.80, .92, 1.), a), vec3(1., .16, .05), b), ghost = ink * (ln * (.35 + .9 * T) + .05 + .30 * rim);
  float g = clamp(vG, 0., 1.); o = vec4(mix(show(body), pow(clamp(ghost, 0., 1.), vec3(.4545)), smoothstep(0., .55, g)) + ink * .35 * g * (1. - g), 1.);
}`;

/** Лакированная деталь набора. disc: сетка из дисков. */
export const kitMat = (round = false) =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    defines: round ? { DISC: 1 } : {},
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: { ...lights, pitch: holo.pitch, studio: STUDIO },
  });
/** насколько ярок съёмочный свет в отражениях */
export const STUDIO = { value: 1 };

const N = BOXES + DISCS,
  /** коралловая деталь, самая важная в предмете: садится последней */
  LAST = [11, 12, 28, 32, 16, 25] as const,
  FLY = 0.62,
  GAP = 0.0095;
const e3 = new T.Euler(),
  qa = new T.Quaternion(),
  qb = new T.Quaternion(),
  qs = new T.Quaternion(),
  va = new T.Vector3(),
  vb = new T.Vector3(),
  vc = new T.Vector3(),
  m4 = new T.Matrix4();
const HALF = Math.PI / 2,
  link: [number, number, number] = [0, 0, 0];
const rnd = () => Math.random() * 2 - 1;

/** Предмет, разложенный по деталям набора: номер детали в предмете и номер в наборе. */
interface Laid {
  p: Float32Array;
  q: Float32Array;
  s: Float32Array;
  tone: Float32Array;
  /** деталь предмета -> деталь набора */
  slot: Uint8Array;
  used: Uint8Array;
  /** очередь посадки снизу вверх */
  wait: Float32Array;
}

function lay(i: number): Laid {
  const f = forms[i]!(),
    p = new Float32Array(N * 3),
    q = new Float32Array(N * 4),
    s = new Float32Array(N * 3),
    tone = new Float32Array(N),
    slot = new Uint8Array(N),
    used = new Uint8Array(N),
    wait = new Float32Array(N);
  // крупная деталь переходит в крупную: одна и та же плита это сайт, экран пульта и корпус телефона
  const rank = (v: number[]) => v.map((_, k) => k).sort((a, b) => v[b]! - v[a]!);
  rank(f.B.map((b) => b[3] * b[4] * b[5])).forEach((k, r) => (slot[k] = r));
  rank(f.D.map((d) => d[3] * d[4] * d[5])).forEach((k, r) => (slot[BOXES + k] = BOXES + r));
  const put = (k: number, x: number, y: number, z: number, w: number, h: number, d: number, t: number, r: T.Euler) => {
    const j = slot[k]!;
    p.set([x, y, z], j * 3);
    s.set([w, h, d], j * 3);
    qa.setFromEuler(r).toArray(q, j * 4);
    tone[j] = t;
    used[j] = 1;
  };
  f.B.forEach((b, k) => put(k, b[0], b[1], b[2], b[3], b[4], b[5], b[6], e3.set(b[7] ?? 0, b[8] ?? 0, b[9] ?? 0)));
  f.D.forEach((d, k) => put(BOXES + k, d[0], d[1], d[2], d[3] * 2, d[5], d[4] * 2, d[6], e3.set(d[7] === 'z' ? HALF : 0, 0, d[7] === 'x' ? -HALF : 0)));
  const last = slot[LAST[i]!]!;
  Array.from(used, (_, j) => j)
    .filter((j) => used[j] && j !== last)
    .sort((a, b) => p[a * 3 + 1]! - p[b * 3 + 1]!)
    .forEach((j, k) => (wait[j] = k * GAP));
  wait[last] = N * GAP + 0.3;
  return { p, q, s, tone, slot, used, wait };
}

const REST = 0,
  FLIES = 1,
  FALLS = 2;

/** Один набор на шесть предметов: 54 коробки и 30 дисков. Складывается, разлетается от удара и складывается снова. */
export class Kit {
  readonly group = new T.Group();
  readonly boxes: T.InstancedMesh;
  readonly discs: T.InstancedMesh;
  readonly laid = forms.map((_, i) => lay(i));
  item = 0;
  /** 0..1: сколько деталей сейчас летит. Этим светом горит место сборки */
  energy = 0;
  /** предмет стоит целиком */
  done = true;
  broken = false;
  still = false;
  /** ладони героя в координатах набора: через них проходят детали */
  readonly palms = [new T.Vector3(0.9, 1.1, 0), new T.Vector3(0.9, 1.1, 0)] as const;
  /** последняя севшая деталь, туда он и смотрит */
  readonly eye = new T.Vector3(0, 1.1, 0);
  /** курсор гостя в плоскости предмета */
  readonly hand = { x: 0, y: 0, on: false, press: 0 };
  /** рост детали при посадке 0..1 и касание пола с силой удара */
  onSeat: (y: number) => void = () => {};
  onHit: (power: number) => void = () => {};
  onDone: () => void = () => {};
  /** поворот предмета: база плюс рука гостя */
  spin = 0;
  turn = TURN[0] as number;
  private free = 9;
  held = false;
  private readonly p = new Float32Array(N * 3);
  private readonly q = new Float32Array(N * 4);
  private readonly s = new Float32Array(N * 3);
  private readonly v = new Float32Array(N * 3);
  private readonly w = new Float32Array(N * 3);
  private readonly p0 = new Float32Array(N * 3);
  private readonly q0 = new Float32Array(N * 4);
  private readonly s0 = new Float32Array(N * 3);
  private readonly ph = new Float32Array(N * 3);
  private readonly tp = new Float32Array(N * 3);
  private readonly tq = new Float32Array(N * 4);
  private readonly ts = new Float32Array(N * 3);
  private readonly tone = new Float32Array(N);
  private readonly tt = new Float32Array(N);
  private readonly lit = new Float32Array(N);
  private readonly mode = new Uint8Array(N);
  private readonly down = new Uint8Array(N);
  private readonly t = new Float32Array(N);
  /** секунды с начала сборки или с удара */
  private clock = 9;
  private life = 0;
  /** секунды жизни предмета после сборки */
  private age = 0;
  private hits = 0;
  private hitAt = 0;
  private readonly lever = new Float32Array(6).fill(0.5);
  private lane = 0;
  private stamp = 0;
  private last = 0;

  constructor(phone: boolean) {
    const box = chamfer(),
      ring = disc(phone ? 20 : 32),
      make = (g: T.BufferGeometry, n: number, from: number, round: boolean) => {
        g.setAttribute('tone', new T.InstancedBufferAttribute(this.tone.subarray(from, from + n), 1).setUsage(T.DynamicDrawUsage));
        g.setAttribute('lit', new T.InstancedBufferAttribute(this.lit.subarray(from, from + n), 1).setUsage(T.DynamicDrawUsage));
        const m = new T.InstancedMesh(g, kitMat(round), n);
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);
        m.frustumCulled = false;
        return m;
      };
    this.boxes = make(box, BOXES, 0, false);
    this.discs = make(ring, DISCS, BOXES, true);
    this.group.add(this.boxes, this.discs);
    this.snap();
  }

  /** Сразу стоит, без полёта. */
  snap() {
    const L = this.laid[this.item]!;
    this.p.set(L.p);
    this.q.set(L.q);
    this.s.set(L.s);
    this.tone.set(L.tone);
    this.lit.fill(0);
    this.mode.fill(REST);
    this.clock = 9;
    this.done = true;
    this.broken = false;
    this.energy = 0;
    this.age = 0;
    this.lane = this.stamp = 0;
    this.turn = TURN[this.item]!;
  }

  choose(i: number) {
    if (i === this.item) return;
    this.item = i;
    if (this.still) return this.snap();
    if (!this.broken) this.fly();
  }

  /** Все детали снимаются с мест и летят в новые через ладони. */
  fly() {
    const L = this.laid[this.item]!;
    this.broken = false;
    this.done = false;
    this.clock = 0;
    this.age = 0;
    this.lane = this.stamp = 0;
    this.p0.set(this.p);
    this.q0.set(this.q);
    this.s0.set(this.s);
    for (let i = 0; i < N; i++) {
      const h = this.palms[i % 2]!;
      this.mode[i] = FLIES;
      this.t[i] = -L.wait[i]!;
      this.ph.set([h.x + rnd() * 0.12, h.y + 0.15 + rnd() * 0.1, h.z + rnd() * 0.12], i * 3);
      if (this.s[i * 3]! < 0.002) this.p0.set([h.x, h.y, h.z], i * 3);
      if (!L.used[i]) this.t[i] = -(i % 9) * GAP;
    }
  }

  /** Удар рукой: точка и направление в координатах набора. */
  smash(at: T.Vector3, dir: T.Vector3, force = 1) {
    this.broken = true;
    this.done = false;
    this.clock = 0;
    this.hits = 0;
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      va.fromArray(this.p, k).sub(at);
      const d = va.lengthSq(),
        near = Math.exp(-d * 2);
      vb.copy(dir)
        .multiplyScalar(1.5 * near)
        .addScaledVector(va, (3.2 / Math.sqrt(0.25 + d)) * 0.75);
      this.v.set([(vb.x + rnd() * 0.35) * force, (vb.y * 0.6 + 0.5 + Math.random() * 1.7) * force, (vb.z + rnd() * 0.5 + 0.35) * force], k);
      this.w.set([rnd() * 7, rnd() * 5, rnd() * 7], k);
      this.mode[i] = FALLS;
      this.down[i] = 0;
    }
    if (!this.still) return;
    for (let i = 0; i < 200; i++) this.fall(1 / 90);
    this.lit.fill(0);
    this.write();
  }

  /** Полвысоты детали в её нынешнем повороте. */
  private high(i: number, r: T.Matrix4) {
    const e = r.elements,
      k = i * 3,
      a = this.s[k]! / 2,
      b = this.s[k + 1]! / 2,
      c = this.s[k + 2]! / 2;
    return i < BOXES ? Math.abs(e[1]!) * a + Math.abs(e[5]!) * b + Math.abs(e[9]!) * c : Math.abs(e[5]!) * b + Math.sqrt(Math.max(0, 1 - e[5]! * e[5]!)) * Math.max(a, c);
  }

  private fall(dt: number) {
    const { p, q, v, w, s } = this;
    for (let i = 0; i < N; i++) {
      if (this.mode[i] !== FALLS) continue;
      const k = i * 3;
      this.lit[i] = damp(this.lit[i]!, 0, 5, dt);
      if (this.down[i] === 2 || s[k]! < 0.002) continue;
      v[k + 1]! -= 9.81 * dt;
      p[k]! += v[k]! * dt;
      p[k + 1]! += v[k + 1]! * dt;
      p[k + 2]! += v[k + 2]! * dt;
      // бока дока
      const r = Math.hypot(p[k]!, p[k + 2]!);
      if (r > 2.05) {
        const out = (v[k]! * p[k]! + v[k + 2]! * p[k + 2]!) / r;
        if (out > 0) {
          v[k]! -= (1.3 * out * p[k]!) / r;
          v[k + 2]! -= (1.3 * out * p[k + 2]!) / r;
        }
      }
      qa.fromArray(q, i * 4);
      va.fromArray(w, k);
      const speed = va.length();
      if (speed > 1e-3) qa.premultiply(qb.setFromAxisAngle(va.divideScalar(speed), speed * dt)).normalize();
      m4.makeRotationFromQuaternion(qa);
      const h = this.high(i, m4);
      // пол или уже лежащая деталь под центром: куча растёт, детали не проваливаются друг в друга
      let base = 0;
      for (let j = 0; j < N; j++) {
        if (this.down[j] !== 2 || j === i) continue;
        const u = j * 3,
          top = p[u + 1]! + this.t[j]!;
        if (top > base && top < p[k + 1]! + 0.02 && Math.abs(p[k]! - p[u]!) < s[u]! * 0.55 && Math.abs(p[k + 2]! - p[u + 2]!) < s[u + 2]! * 0.55) base = top;
      }
      if (p[k + 1]! < base + h) {
        const hit = -v[k + 1]!;
        p[k + 1] = base + h;
        if (hit > 0) v[k + 1] = hit > 0.5 ? hit * 0.32 : 0;
        v[k]! *= 0.8;
        v[k + 2]! *= 0.8;
        // грань доворачивается к полу
        const e = m4.elements;
        let a = 0;
        if (i < BOXES) for (let n = 1; n < 3; n++) if (Math.abs(e[n * 4 + 1]!) * (1.4 - s[k + n]!) > Math.abs(e[a * 4 + 1]!) * (1.4 - s[k + a]!)) a = n;
        if (i >= BOXES) a = Math.abs(e[5]!) > 0.35 ? 1 : 0;
        // ось детали × вверх: вокруг неё и доворачиваем. Диск на боку, наоборот, кладёт ось в горизонт
        const lie = i >= BOXES && a === 0,
          n = lie ? 1 : a,
          sg = (Math.sign(e[n * 4 + 1]!) || 1) * (lie ? -1 : 1);
        vb.set(-e[n * 4 + 2]! * sg, 0, e[n * 4]! * sg);
        if (lie) vb.multiplyScalar(Math.abs(e[5]!));
        w[k] = w[k]! * 0.62 + vb.x * 9;
        w[k + 1]! *= 0.8;
        w[k + 2] = w[k + 2]! * 0.62 + vb.z * 9;
        if (hit > 0.7 && this.hits < 14 && this.clock - this.hitAt > 0.045) {
          this.hits++;
          this.hitAt = this.clock;
          this.onHit(clamp(hit / 5, 0.2, 1));
        }
        const flat = Math.abs(vb.x) + Math.abs(vb.z) < 0.05 && Math.hypot(w[k]!, w[k + 1]!, w[k + 2]!) < 0.8;
        if (flat && Math.hypot(v[k]!, v[k + 1]!, v[k + 2]!) < 0.25) {
          this.down[i] = 2;
          this.t[i] = h;
        }
      }
      qa.toArray(q, i * 4);
    }
  }

  // помощники живых предметов: номер детали это её место в описании предмета
  private L = this.laid[0]!;
  private put(e: number, x: number, y: number, z: number) {
    const k = this.L.slot[e]! * 3;
    this.tp[k] = x;
    this.tp[k + 1] = y;
    this.tp[k + 2] = z;
  }
  private add(e: number, x: number, y: number, z: number) {
    const k = this.L.slot[e]! * 3;
    this.tp[k]! += x;
    this.tp[k + 1]! += y;
    this.tp[k + 2]! += z;
  }
  private size(e: number, k: number) {
    const j = this.L.slot[e]! * 3;
    this.ts[j]! *= k;
    this.ts[j + 1]! *= k;
    this.ts[j + 2]! *= k;
  }
  private rot(e: number, x: number, y: number, z: number) {
    qa.setFromEuler(e3.set(x, y, z)).toArray(this.tq, this.L.slot[e]! * 4);
  }
  /** Повернуть деталь вокруг оси z, проходящей через точку. */
  private swing(e: number, x: number, y: number, a: number) {
    const j = this.L.slot[e]!,
      k = j * 3,
      c = Math.cos(a),
      s = Math.sin(a),
      dx = this.L.p[k]! - x,
      dy = this.L.p[k + 1]! - y;
    this.tp[k] = x + dx * c - dy * s;
    this.tp[k + 1] = y + dx * s + dy * c;
    qa.fromArray(this.L.q, j * 4)
      .premultiply(qb.setFromAxisAngle(vc.set(0, 0, 1), a))
      .toArray(this.tq, j * 4);
  }

  /** То, что предмет делает сам и от руки гостя. k: 0 ещё собирается, 1 живёт. */
  private act(dt: number, k: number) {
    const t = this.life,
      h = this.hand,
      a = this.age;
    switch (this.item) {
      case 0: {
        // слои кубиков крутятся один за другим, кнопка утопает под курсором
        for (let i = 0; i < 16; i++) {
          const f = k * (0.35 * Math.sin(0.8 * t - 0.55 * (i >> 2)) + (h.on ? h.x * 0.45 : 0)),
            c = Math.cos(f),
            s = Math.sin(f),
            j = this.L.slot[24 + i]! * 3,
            x = this.L.p[j]! - 0.52,
            z = this.L.p[j + 2]! - 0.38;
          this.put(24 + i, 0.52 + x * c + z * s, this.L.p[j + 1]!, 0.38 - x * s + z * c);
          this.rot(24 + i, 0, f, 0);
        }
        const near = h.on && Math.abs(h.x + 0.77) < 0.24 && Math.abs(h.y - 1.17) < 0.14 ? 1 : 0,
          own = Math.max(0, Math.sin(t * 1.4)) ** 24;
        this.add(11, 0, 0, -0.035 * k * Math.max(near, own));
        for (let i = 0; i < 3; i++) {
          const d = h.on ? Math.exp(-((h.x - (-0.68 + 0.68 * i)) ** 2) * 9 - (h.y - 0.91) ** 2 * 16) : 0;
          for (let n = 0; n < 4; n++) this.add(12 + i * 4 + n, 0, 0.02 * d * k, 0.09 * d * k);
        }
        break;
      }
      case 1: {
        // ползунки ведут столбики
        const over = h.on && h.y < 1.2 ? Math.round((h.x + 0.88) / 0.16) : -1;
        for (let i = 0; i < 6; i++) this.lever[i] = damp(this.lever[i]!, i === over ? clamp((1.15 - h.y) * 2.6) : 0.5 + 0.5 * Math.sin(0.55 * t + i * 1.3), i === over ? 14 : 2.4, dt);
        for (let i = 0; i < 6; i++) {
          const v = mix(slide(i), this.lever[i]!, k),
            [x, y, z] = lid(-0.88 + i * 0.16, 0.16 - 0.32 * v, 0.03);
          this.put(25 + i * 2, x, y, z);
        }
        for (let i = 0; i < 10; i++) {
          const v = (i * 5) / 9,
            n = Math.min(4, Math.floor(v)),
            high = 0.16 + 0.5 * mix(slide(i), mix(this.lever[n]!, this.lever[n + 1]!, v - n) * (0.72 + 0.28 * slide(i)), k),
            j = this.L.slot[5 + i]! * 3;
          this.ts[j + 1] = high;
          this.tp[j + 1] = 1.2 + high / 2;
        }
        const f = (h.on ? 0.5 * clamp(1.2 - h.y, -1, 1) : 0.28 * Math.sin(t * 0.7)) * k;
        this.add(48, 0, 0, f * 0.16);
        this.add(BOXES + 3, 0, -Math.abs(f) * 0.05, f * 0.34);
        this.rot(48, 0.1 + f, 0, 0);
        break;
      }
      case 2: {
        // под пальцем значки идут волной
        const x = h.on ? h.x : -0.285 + 0.57 * (0.5 + 0.5 * Math.sin(t * 0.6)),
          y = h.on ? h.y : 1.2 + 0.24 * Math.cos(t * 0.45);
        for (let i = 0; i < 12; i++) {
          const j = this.L.slot[16 + i * 2]! * 3,
            d = (this.L.p[j]! - x) ** 2 + (this.L.p[j + 1]! - y) ** 2;
          this.add(16 + i * 2, 0, 0, (h.on ? 0.075 : 0.03) * Math.exp(-d * 30) * k);
        }
        for (let i = 0; i < 7; i++) {
          const j = this.L.slot[7 + i]! * 3,
            high = 0.06 + 0.13 * mix(Math.abs(Math.sin(i * 0.9 + 0.4)), 0.5 + 0.5 * Math.sin(t * 1.1 + i * 0.9), k);
          this.ts[j + 1] = high;
          this.tp[j + 1] = 1.59 + high / 2;
        }
        // уведомление: коралловый значок подпрыгивает
        const n = (a % 3.4) - 0.6;
        if (k > 0.9 && n > 0 && n < 0.9) this.size(28, 1 + 0.32 * Math.exp(-n * 5) * Math.sin(n * 22));
        break;
      }
      case 3: {
        // лента: лист приехал кривой, штамп, лист уехал ровный и с отметкой
        this.lane += dt * k * 0.22 * (1 + 3 * h.press);
        const L = this.lane,
          beat = (L / 0.5) % 1;
        for (let i = 0; i < 22; i++) {
          const b = belt(i / 22 + L / 4.997, link);
          this.put(6 + i, b[0], b[1], 0);
          this.rot(6 + i, 0, 0, b[2]);
        }
        for (let i = 0; i < 9; i++) this.rot(BOXES + i, HALF, (L / (i < 7 ? 0.05 : 0.085)) % (Math.PI * 2), 0);
        // штамп бьёт, когда очередной лист стоит под аркой
        this.stamp = beat > 0.94 ? smooth((beat - 0.94) / 0.05) : beat < 0.22 ? 1 - smooth(beat / 0.22) : 0;
        this.add(32, 0, -0.405 * this.stamp, 0);
        this.add(31, 0, -0.4 * this.stamp, 0);
        for (let i = 0; i < 5; i++) {
          const x = ((((-1 + i * 0.5 + L + 1.25) % 2.5) + 2.5) % 2.5) - 1.25,
            fit = smooth((1.25 - Math.abs(x)) / 0.16),
            ok = smooth((x + 0.03) / 0.08),
            yaw = (i % 2 ? 0.24 : -0.27) * (1 - ok) * k,
            c = Math.cos(yaw),
            s = Math.sin(yaw);
          for (let n = 0; n < 4; n++) {
            const e = 33 + i * 4 + n,
              j = this.L.slot[e]! * 3,
              ox = n ? [0, -0.06, -0.02, -0.04][n]! + (1 - ok) * [0, 0.05, -0.05, 0.04][n]! * k : 0,
              oz = n ? (n - 2) * 0.08 : 0;
            this.put(e, x + ox * c + oz * s, this.L.p[j + 1]!, -ox * s + oz * c);
            this.rot(e, 0, yaw, 0);
            this.size(e, Math.max(0.001, fit));
          }
          this.put(BOXES + 9 + i, x + 0.1, 0.945, 0.13);
          this.size(BOXES + 9 + i, Math.max(0.001, fit * mix(1, ok, k)));
        }
        break;
      }
      case 4: {
        // голова поворачивается за гостем, говорит, и видно, откуда взят ответ
        const beat = a % 4.4,
          say = beat > 0.7 && beat < 3 ? k : 0,
          yaw = (h.on ? clamp(h.x * 0.75, -0.6, 0.6) : 0.3 * Math.sin(t * 0.5)) * k,
          ask = Math.exp(-(((beat - 0.2) / 0.16) ** 2)) * k;
        for (let i = 0; i < SLICES; i++) {
          const e = BOXES + i,
            j = this.L.slot[e]!,
            m = j * 3,
            old = this.rings[i]!,
            f = (this.rings[i] = damp(old, yaw, 3 + i * 0.22, dt)),
            y = this.L.p[m + 1]!,
            lip = y > 1.04 && y < 1.2 ? say * 0.02 * Math.sin(t * 19 + i * 1.7) * (0.5 + 0.5 * Math.sin(t * 5.3)) : 0,
            z = this.L.p[m + 2]! + lip;
          this.put(e, z * Math.sin(f), y, z * Math.cos(f));
          this.rot(e, 0, f, 0);
        }
        // наушники и лицо поворачиваются вместе с серединой головы
        const mid = this.rings[15]!,
          c = Math.cos(mid),
          s = Math.sin(mid);
        for (let i = 0; i < 13; i++) {
          const e = i < 11 ? FACE + i : BOXES + SLICES + i - 11,
            m = this.L.slot[e]! * 3,
            x = this.L.p[m]!,
            z = this.L.p[m + 2]!;
          this.put(e, x * c + z * s, this.L.p[m + 1]!, z * c - x * s);
          this.rot(e, 0, mid, i < 9 ? 1.36 - i * 0.34 : i < 11 ? 0 : -HALF);
        }
        for (let i = 0; i < 14; i++) {
          const j = this.L.slot[18 + i]! * 3,
            on = say * smooth((beat - 0.7) * 5 - i * 0.16);
          this.ts[j + 1] = 0.03 + (0.06 + 0.3 * Math.abs(Math.sin(t * 7.3 + i * 0.9) * Math.sin(t * 2.1 + i * 0.37))) * (1 - i / 17) * mix(0.12, 1, on);
        }
        this.lit[this.L.slot[16]!] = Math.max(this.lit[this.L.slot[16]!]!, ask);
        this.add(16, 0, 0.035 * ask, 0);
        break;
      }
      default: {
        // молот: оттянули, отпустили, удар; из стены вылетает слабое место, и оно встаёт обратно исправленным
        const c = a % 4.4,
          hit = 1.84,
          A = c < 1.1 ? -1.08 * smooth(c / 1.1) : c < hit ? -1.08 + 1.474 * ((c - 1.1) / (hit - 1.1)) ** 2 : 0.394 * Math.exp(-(c - hit) * 1.6) * Math.cos((c - hit) * 3.4),
          u = c - hit;
        this.swing(6, -0.3, 2.08, A * k);
        this.swing(BOXES, -0.3, 2.08, A * k);
        if (u > 0 && u < 0.5) for (let i = 0; i < 24; i++) this.add(8 + i, 0.035 * k * Math.exp(-u * 9) * Math.sin(u * 60 + i) * (0.4 + 0.6 * ((i >> 2) / 5)), 0, 0);
        if (u > 0) {
          const f = u < 0.16 ? smooth(u / 0.16) : u < 1.1 ? 1 : 1 - smooth((u - 1.1) / 0.45);
          this.add(25, 0.34 * f * k, u > 0.16 && u < 1.1 ? 0.02 * Math.sin(u * 5) : 0, 0);
          this.tt[this.L.slot[25]!] = u > 0.95 && u < 2.3 ? 1 : 2;
        }
        const n = Math.floor(a / 4.4) % 4;
        for (let i = 0; i < 5; i++) this.tt[this.L.slot[BOXES + 1 + i]!] = i < 3 ? (i < n || (i === n && u > 1.1) ? 1 : 2) : 0;
      }
    }
  }
  private readonly rings = new Float32Array(DISCS);

  update(dt: number) {
    const L = (this.L = this.laid[this.item]!),
      { p, q, s } = this;
    if (!this.still) this.life += dt;
    this.clock += dt;
    this.group.rotation.y = this.turn;
    // рука гостя крутит, отпустил: ещё немного катится и встаёт лицом
    this.free = this.held ? 0 : this.free + dt;
    this.turn += this.spin * dt;
    if (!this.held) {
      this.spin *= Math.exp(-1.4 * dt);
      const base = TURN[this.item]!,
        near = base + Math.round((this.turn - base) / (Math.PI * 2)) * Math.PI * 2;
      if (this.free > 1.6 || !this.done) this.turn = damp(this.turn, near, this.still ? 99 : this.done ? 1.1 : 3, dt);
    }
    if (this.broken) {
      if (this.still) {
        if (this.clock > 1) {
          this.snap();
          this.onDone();
        }
      } else {
        this.fall(Math.min(dt, 1 / 40));
        if (dt > 1 / 40) this.fall(Math.min(dt - 1 / 40, 1 / 40));
        if (this.clock > 1.25) this.fly();
      }
      this.write();
      return;
    }
    this.age += this.done ? dt : 0;
    this.tp.set(L.p);
    this.tq.set(L.q);
    this.ts.set(L.s);
    this.tt.set(L.tone);
    this.act(this.still ? 0 : dt, this.still ? 0 : smooth(this.age / 0.8));
    let flies = 0,
      seated = 0;
    for (let i = 0; i < N; i++) {
      const k = i * 3,
        m = i * 4;
      if (this.mode[i] === FLIES) {
        flies++;
        const t = (this.t[i] = this.t[i]! + dt / FLY),
          palm = this.palms[i % 2]!;
        if (t <= 0) continue;
        const u = Math.min(1, t),
          e = smooth(u),
          f = 1 - e,
          gone = !L.used[i],
          x = gone ? palm.x : this.tp[k]!,
          y = gone ? palm.y : this.tp[k + 1]!,
          z = gone ? palm.z : this.tp[k + 2]!;
        // дуга через ладонь
        p[k] = f * f * this.p0[k]! + 2 * f * e * this.ph[k]! + e * e * x;
        p[k + 1] = f * f * this.p0[k + 1]! + 2 * f * e * this.ph[k + 1]! + e * e * y;
        p[k + 2] = f * f * this.p0[k + 2]! + 2 * f * e * this.ph[k + 2]! + e * e * z;
        const thin = 1 - 0.7 * Math.exp(-(((e - 0.5) * 5) ** 2)),
          late = L.wait[i]! > N * GAP ? 1 + 0.3 * Math.sin(u * Math.PI) * u : 1;
        for (let a = 0; a < 3; a++) s[k + a] = mix(this.s0[k + a]!, gone ? 0 : this.ts[k + a]!, e) * thin * late;
        qs.fromArray(this.q0, m).slerp(qb.fromArray(this.tq, m), e);
        vc.set(this.ph[k]! * 3.1 + 0.2, 1, this.ph[k + 2]! * 5.7).normalize();
        qs.premultiply(qa.setFromAxisAngle(vc, Math.sin(e * Math.PI) * 2.2)).toArray(q, m);
        this.lit[i] = Math.min(1, this.lit[i]! + dt * 9);
        if (u > 0.5) this.tone[i] = this.tt[i]!;
        if (u >= 1) {
          this.mode[i] = REST;
          if (!gone) {
            this.eye.set(p[k]!, p[k + 1]!, p[k + 2]!);
            this.onSeat(p[k + 1]!);
          }
        }
        continue;
      }
      if (!L.used[i]) {
        s[k] = s[k + 1] = s[k + 2] = 0;
        continue;
      }
      seated++;
      for (let a = 0; a < 3; a++) {
        p[k + a] = damp(p[k + a]!, this.tp[k + a]!, 26, dt);
        s[k + a] = damp(s[k + a]!, this.ts[k + a]!, 26, dt);
      }
      qs.fromArray(q, m)
        .slerp(qb.fromArray(this.tq, m), 1 - Math.exp(-26 * dt))
        .toArray(q, m);
      this.tone[i] = damp(this.tone[i]!, this.tt[i]!, 12, dt);
      this.lit[i] = damp(this.lit[i]!, 0, 3.4, dt);
    }
    this.energy = damp(this.energy, flies / N, 8, dt);
    this.last = seated;
    if (!flies && !this.done) {
      this.done = true;
      this.onDone();
    }
    this.write();
  }
  get seated() {
    return this.last;
  }

  private write() {
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      va.fromArray(this.p, k);
      qa.fromArray(this.q, i * 4);
      vb.set(Math.max(1e-5, this.s[k]!), Math.max(1e-5, this.s[k + 1]!), Math.max(1e-5, this.s[k + 2]!));
      m4.compose(va, qa, vb);
      if (i < BOXES) this.boxes.setMatrixAt(i, m4);
      else this.discs.setMatrixAt(i - BOXES, m4);
    }
    for (const m of [this.boxes, this.discs]) {
      m.instanceMatrix.needsUpdate = true;
      m.geometry.attributes.tone!.needsUpdate = true;
      m.geometry.attributes.lit!.needsUpdate = true;
    }
  }
}
