import * as T from 'three';
import { clamp, damp, mix, type Area } from './camera.ts';
import type { SceneId } from './film.ts';

/** Свет, который сцена бросает в кабину лифта. Снят на глаз с её кадра. */
const TINT: Partial<Record<SceneId, readonly [number, number, number]>> = {
  hero: [0.95, 0.52, 0.4],
  machine: [0.42, 0.5, 0.42],
  crew: [0.78, 0.2, 0.16],
  about: [0.62, 0.42, 0.34],
  faq: [0.85, 0.13, 0.08],
  yours: [0.8, 0.34, 0.26],
  smile: [0.55, 0.78, 0.7],
  button: [0.86, 0.8, 0.7],
  meeting: [0.95, 0.62, 0.18],
  vr: [0.36, 0.6, 0.9],
  softly: [0.86, 0.22, 0.17],
  klawis: [0.56, 0.45, 0.26],
  photo: [0.95, 0.14, 0.08],
  wash: [0.6, 0.68, 0.82],
  vamos: [0.92, 0.6, 0.2],
  chat: [0.3, 0.72, 0.38],
  baburism: [0.78, 0.72, 0.62],
  sentinel: [0.36, 0.36, 0.86],
  wedding: [0.86, 0.52, 0.56],
  carsuper: [0.9, 0.46, 0.14],
  ttyl: [0.3, 0.66, 0.72],
};
const PLAIN = [0.55, 0.5, 0.45] as const;

/** Сколько проёмов занимает перекрытие между этажами. Больше одного, поэтому подмена сцены не видна. */
const THICK = 1.18;
const inout = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Общий свет кабины: лампа над головой и проём, который закрывает едущее перекрытие. */
const LIGHT = /* glsl */ `
uniform vec2 size; uniform vec4 port; uniform vec2 slab; uniform vec3 tint; uniform float lum, cab, run, tall;
const vec3 WARM = vec3(1., .72, .45);
float free(float y, float s) { return 1. - smoothstep(slab.x - s, slab.x + s, y) * (1. - smoothstep(slab.y - s, slab.y + s, y)); }
float bulb(float y) { float q = mod(y - slab.x + run + 260., 520.) - 260.; return exp(-abs(q) / 80.); }
vec3 door(float y, float s) { float a = free(y, s); return mix(tint, vec3(dot(tint, vec3(.3, .5, .2))), .3) * lum * a + WARM * .34 * bulb(y) * (1. - a); }
vec3 lit(vec3 N, vec2 p, vec3 base, float gloss) {
  vec2 q = clamp(p, port.xy, port.zw), lp = vec2(mix(port.x * .42, size.x * .5, tall), mix(-70., port.w * .9, tall)); float d = distance(p, q), c = distance(lp, p);
  vec3 D = normalize(vec3(q - p, 30. + d * .22)), C = normalize(vec3(lp - p, 260.)), a = door(q.y, 8. + d) * (.7 * exp(-d / 70.) + .5 * exp(-d / 420.)), b = WARM * cab / (1. + c * c / 210000.);
  vec3 r = base * (a * 2.4 * max(dot(N, D), 0.) + b * 1.7 * max(dot(N, C), 0.) + .10);
  r += a * gloss * .55 * pow(max(dot(N, normalize(D + vec3(0., 0., 1.))), 0.), 20.) + b * gloss * .30 * pow(max(dot(N, normalize(C + vec3(0., 0., 1.))), 0.), 36.);
  return r;
}`;

const WALL = /* glsl */ `
in vec2 vUv; out vec4 o;
${LIGHT}
vec3 shaft(vec2 p) {
  float a = p.y - slab.x, b = slab.y - p.y, e = min(a, b), w = port.z - port.x, u = (p.x - port.x) / w, y = a + run;
  if (e < 78.) {
    // торец перекрытия: двутавр, кромку освещает комната
    float web = smoothstep(9., 11., e) * (1. - smoothstep(66., 68., e)), bolt = length(vec2(mod(p.x - port.x, 74.) - 37., e - 39.));
    vec3 c = mix(vec3(.20, .19, .19), vec3(.075, .073, .075), web); c *= 1. - .5 * web * smoothstep(22., 11., e); c += vec3(.10) * smoothstep(5., 3.5, bolt) * smoothstep(-5., 5., 39. - e + 2.);
    return c * (.55 + .45 * tint) + (tint * .8 + .25) * exp(-e / 2.4);
  }
  // шахта: бетон, направляющие, тросы и лампы, мимо которых едем
  float q = mod(y + 260., 520.) - 260., seam = 1. - .45 * smoothstep(2.2, .6, abs(mod(y, 104.) - 52.)); vec2 l = vec2((u - .24) * w, q); float r = length(l);
  vec3 c = vec3(.052, .05, .05) * seam + WARM * (.17 * exp(-r / 150.) * seam + 1.3 * exp(-pow(r / 13., 2.)));
  float rail = abs(abs(u - .5) * w - w * .41); c = mix(c, vec3(.05) + WARM * .30 * exp(-pow((rail - 2.) / 1.6, 2.)) * (.35 + bulb(p.y)), smoothstep(8., 7., rail));
  float rope = abs(mod((u - .5) * w + 9., 18.) - 9.); c = mix(c, vec3(.02) + vec3(.16) * smoothstep(1.6, .2, abs(rope - .5)), smoothstep(2.6, 1.8, rope) * step(abs(u - .5) * w, 24.));
  return c;
}
void main() {
  vec2 p = vec2(vUv.x, 1. - vUv.y) * size, a = port.xy - p, b = p - port.zw, e = max(a, b); float d = max(e.x, e.y);
  if (d < 0.) { if (p.y < slab.x || p.y > slab.y) discard; o = vec4(shaft(p), 1.); return; }
  bool side = e.x > e.y, left = side && a.x > b.x, low = !side && b.y > a.y; vec2 g = side ? vec2(left ? -1. : 1., 0.) : vec2(0., low ? 1. : -1.);
  vec3 N = vec3(0., 0., 1.), base = vec3(.105, .10, .097); float gloss = .35, k = 1.;
  if (d < 15.) {
    // уголок вокруг проёма
    float lip = smoothstep(5., 3.5, d); N = normalize(vec3(g * (1.3 * smoothstep(11., 13.5, d) - 1.5 * lip), 1.)); base = vec3(.24, .235, .23); gloss = .5 + .5 * lip; k = mix(.42, 1., lip);
  } else if (low && d < 62.) {
    // порог: рифлёный лист
    vec2 c = p / 27., f = (fract(c) - .5) * 27.; float s = mod(floor(c.x) + floor(c.y), 2.) < .5 ? .7071 : -.7071; vec2 r = vec2(.7071 * f.x + s * f.y, -s * f.x + .7071 * f.y), m = r / vec2(11., 3.4); float v = dot(m, m);
    base = vec3(.15, .145, .14); gloss = .7; if (v < 1.) { vec2 n = r / vec2(121., 11.56) * 3.4; N = normalize(vec3(.7071 * n.x - s * n.y, s * n.x + .7071 * n.y, 1.)); }
    k = mix(.55, 1., smoothstep(1., 1.7, v)) + step(v, 1.) * .45;
  } else if (side && d < 58.) {
    // накладка на болтах
    vec2 r = vec2(p.x - (left ? port.x - 36. : port.z + 36.), mod(p.y - port.y - 20., 118.) - 59.); float v = length(r); base = vec3(.115, .112, .11); gloss = .4;
    if (v < 5.5) N = normalize(vec3(r, sqrt(max(30.25 - v * v, 1.)))); k = 1. - .6 * smoothstep(9., 5.5, v) * step(5.5, v);
  } else if (left || low) {
    // стенка кабины: гнутый лист, рёбра ловят свет из проёма
    float x = left ? d - 58. : p.x + 12., f = fract(x / 44.), w = 1.2 / 44.;
    float up = smoothstep(.06 - w, .10, f) * (1. - smoothstep(.13, .17 + w, f)), dn = smoothstep(.56 - w, .60, f) * (1. - smoothstep(.63, .67 + w, f)); N = normalize(vec3((up - dn) * .9, 0., 1.)); base = vec3(.112, .105, .10); gloss = .45;
    if (left) k = smoothstep(0., 5., x) * .6 + .4;
  }
  k *= 1. - .7 * smoothstep(2.4, .4, abs(d - 15.5));
  o = vec4(lit(N, p, base, gloss) * k, 1.);
}`;

/** Тень кабины внутри проёма: у краёв всегда, а весь проём темнее, пока этаж не выбран. */
const SHADE = /* glsl */ `
in vec2 vUv; out vec4 o; uniform vec2 size; uniform vec4 port; uniform float dim;
void main() {
  vec2 p = vec2(vUv.x, 1. - vUv.y) * size, e = max(port.xy - p, p - port.zw); float ao = smoothstep(54., 0., -max(e.x, e.y));
  o = vec4(0., 0., 0., 1. - (1. - dim) * (1. - .6 * ao * ao));
}`;

const BARS_V = /* glsl */ `
in vec4 part; out vec2 vP, vD; out float vU; flat out float vK; uniform float shut, wave, n, fold, full, thick; uniform vec3 belt; uniform vec4 port; uniform vec2 size;
float at(float i) { return port.z - 10. - i * mix(fold, full, shut) + wave * sin(3.1416 * clamp(i / (n - 1.), 0., 1.)); }
void main() {
  vec2 c = position.xy, P; float k = part.x, i = part.y; vK = k; vU = c.x * 2.; vD = vec2(1., 0.);
  float cy = mix(port.y, port.w, belt[int(part.z)]), s = mix(fold, full, shut), h = .5 * full * sqrt(max(5.9 - 4. * s * s / (full * full), 0.));
  if (k < .5) P = vec2(at(i) + c.x * 8. * thick, mix(port.y - 3., port.w + 3., c.y + .5));
  else if (k < 2.5) {
    float g = k < 1.5 ? 1. : -1.; vec2 A = vec2(at(i), cy + g * h), B = vec2(at(i + 2.), cy - g * h), M = (A + B) * .5; if (part.w > 1.5) B = M; else if (part.w > .5) A = M;
    vec2 t = normalize(B - A); vD = vec2(-t.y, t.x); P = mix(A, B, c.y + .5) + vD * c.x * mix(3.2, 6., smoothstep(0., .3, shut)) * thick + t * c.y * 5.;
  } else if (k < 3.5) { P = vec2(at(i), cy) + c * 11. * thick; vD = c * 2.; }
  else { P = vec2(at(i) - 13., mix(port.y, port.w, .5)) + c * vec2(9., 120.) * thick; }
  vP = P; gl_Position = vec4(P / size * vec2(2., -2.) + vec2(-1., 1.), -1., 1.);
}`;

const BARS_F = /* glsl */ `
in vec2 vP, vD; in float vU; flat in float vK; out vec4 o; uniform float shut;
${LIGHT}
void main() {
  vec3 N; vec3 base = vec3(.23, .222, .215); float k = 1.;
  if (vK > 2.5 && vK < 3.5) { float r = length(vD); if (r > 1.) discard; N = normalize(vec3(vD, sqrt(1.02 - r * r))); base = vec3(.36, .27, .15); }
  else {
    float u = clamp(vU, -1., 1.), t = vK > .5 && vK < 2.5 ? sign(u) * smoothstep(.45, 1., abs(u)) * .85 : u * .97; N = vec3(vD * t, sqrt(1. - t * t));
    if (vK > 1.5 && vK < 2.5) k = .62; if (vK > .5 && vK < 2.5) k *= mix(.5, 1., smoothstep(0., .3, shut)); if (vK > 3.5) base = vec3(.32, .23, .12);
  }
  // сложенная решётка сама себя затеняет
  k *= mix(.40, 1., smoothstep(0., .45, shut));
  vec3 c = lit(N, vP, base, 1.) * k + base * door(vP.y, 6.) * (.12 + 2.6 * pow(1. - N.z, 1.5)) * k;
  // лампа кабины даёт на круглом пруте одну тонкую полоску
  c += WARM * cab * .20 * pow(max(dot(N, normalize(vec3(-.55, -.35, .8))), 0.), 26.) * k;
  o = vec4(c, 1.);
}`;

/** Кабина грузового лифта поверх мира: стенка, раздвижная решётка и перекрытия, которые проезжают мимо проёма. */
export class Gate {
  readonly group = new T.Group();
  /** проём на экране, точки */
  readonly port = { l: 0, t: 0, r: 1, b: 1 };
  /** место в проёме для предмета, доли экрана: без сложенной решётки */
  readonly area: Area = { l: 0.4, r: 1, t: 0.1, b: 0.9 };
  open = false;
  /** кабина на экране 0..1 */
  k = 0;
  /** страница открылась прямо из проёма: кабина уходит, а сцена остаётся */
  hold = false;
  /** сцена в проёме; null: та, у которой стоит страница */
  shown: SceneId | null = null;
  /** сдвиг картинки мира, доли высоты экрана */
  shift = 0;
  /** толчок кабины, точки */
  jolt = 0;
  still = false;
  ready: (id: SceneId) => boolean = () => true;
  sound: (n: 'gate' | 'ride' | 'ding') => void = () => {};
  onSwap: (id: SceneId | null) => void = () => {};
  private want: SceneId | null = null;
  private down = true;
  private dir = 1;
  /** ход поездки 0..1, вне поездки -1 */
  private t = -1;
  private wait = 0;
  private run = 0;
  private shut = 0;
  private v = 0;
  private kick = 0;
  private swing = 0;
  private w = 1;
  private h = 1;
  private readonly phone: boolean;
  private readonly tint = new T.Vector3(...PLAIN);
  private readonly to = new T.Vector3(...PLAIN);
  private readonly shade: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  private readonly wall: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  private readonly bars: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  private readonly heard: (() => void)[] = [];

  constructor(phone: boolean) {
    this.phone = phone;
    const n = phone ? 9 : 13,
      belts = phone ? 2 : 3,
      f = (value: number) => ({ value });
    const common = { size: { value: new T.Vector2(1, 1) }, port: { value: new T.Vector4(0, 0, 1, 1) }, slab: { value: new T.Vector2(1e5, 1e5 + 9) }, tint: { value: this.tint }, lum: f(0), cab: f(0), run: f(0), tall: f(phone ? 1 : 0) };
    // кабина пишет самую близкую глубину: луч из павильона на неё не ложится
    const near = { glslVersion: T.GLSL3, transparent: true, depthFunc: T.AlwaysDepth } as const,
      vertexShader = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, -1., 1.); }',
      plane = new T.PlaneGeometry(2, 2);
    this.shade = new T.Mesh(plane, new T.ShaderMaterial({ glslVersion: T.GLSL3, transparent: true, depthTest: false, vertexShader, fragmentShader: SHADE, uniforms: { size: common.size, port: common.port, dim: f(0) } }));
    this.wall = new T.Mesh(plane, new T.ShaderMaterial({ ...near, vertexShader, fragmentShader: WALL, uniforms: common }));
    // порядок деталей и есть порядок рисования: дальние полосы, прутья, ближние полосы, заклёпки, ручка
    const part: number[] = [];
    const cross = (kind: number) => {
      for (let b = 0; b < belts; b++) for (let i = -1; i < n - 1; i++) part.push(kind, i, b, i < 0 ? 1 : i > n - 3 ? 2 : 0);
    };
    cross(2);
    for (let i = 0; i < n; i++) part.push(0, i, 0, 0);
    cross(1);
    for (let b = 0; b < belts; b++) for (let i = 0; i < n; i++) part.push(3, i, b, 0);
    part.push(4, n - 1, 0, 0);
    const geo = new T.InstancedBufferGeometry(),
      quad = new T.PlaneGeometry(1, 1);
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    geo.setAttribute('part', new T.InstancedBufferAttribute(new Float32Array(part), 4));
    geo.instanceCount = part.length / 4;
    this.bars = new T.Mesh(
      geo,
      new T.ShaderMaterial({
        ...near,
        side: T.DoubleSide,
        vertexShader: BARS_V,
        fragmentShader: BARS_F,
        uniforms: { ...common, shut: f(0), wave: f(0), n: f(n), fold: f(phone ? 5 : 7), full: f(60), thick: f(phone ? 0.8 : 1), belt: { value: phone ? new T.Vector3(0.27, 0.73, 0) : new T.Vector3(0.17, 0.5, 0.83) } },
      }),
    );
    for (const [i, m] of [this.shade, this.wall, this.bars].entries()) {
      m.frustumCulled = false;
      m.renderOrder = 950 + i;
      // первый слой в зеркале пола не рисуется
      m.layers.set(1);
      this.group.add(m);
    }
    this.group.visible = false;
  }

  /** Проём стоит там, где его оставила вёрстка меню. */
  fit(r: { left: number; top: number; right: number; bottom: number }, w: number, h: number) {
    Object.assign(this.port, { l: r.left, t: r.top, r: r.right, b: r.bottom });
    this.w = w;
    this.h = h;
    const n = this.bars.material.uniforms.n!.value as number,
      stack = (this.phone ? 5 : 7) * n + 8;
    this.bars.material.uniforms.full!.value = (r.right - r.left - 20) / (n - 1);
    Object.assign(this.area, { l: r.left / w, r: (r.right - stack) / w, t: r.top / h, b: r.bottom / h });
  }

  /** Едем к сцене. down: вниз по списку. */
  go(id: SceneId | null, down = true) {
    this.want = id;
    this.down = down;
  }

  /** В проёме сцена самой страницы, и ехать больше некуда. */
  get home() {
    return this.shown === null && this.want === null;
  }

  /** Нужная сцена стоит в проёме, лифт доехал. */
  private get there() {
    return this.shown === this.want && (this.t < 0 || this.t > 0.88);
  }
  arrived(): Promise<void> {
    return this.there ? Promise.resolve() : new Promise((done) => this.heard.push(done));
  }

  /** Страница встала на место сцены: проём больше ничего не показывает. */
  land() {
    this.shown = this.want = null;
    this.hold = false;
    this.t = -1;
    this.shift = 0;
    this.settle();
  }

  private settle() {
    for (const f of this.heard.splice(0)) f();
  }

  private swap() {
    this.shown = this.want;
    this.to.set(...((this.shown && TINT[this.shown]) ?? PLAIN));
    this.tint.copy(this.to);
    this.onSwap(this.shown);
  }

  update(dt: number) {
    // выбранный этаж держит кабину, пока его страница не встала на место
    const leave = !this.open && this.home;
    this.k = clamp(this.k + (leave ? -dt / (this.still ? 0.12 : 0.36) : this.open ? dt / (this.still ? 0.12 : 0.5) : 0));
    if (this.k <= 0) {
      if (this.group.visible) {
        this.group.visible = false;
        this.shut = this.v = this.shift = this.jolt = 0;
      }
      if (!this.open) return;
    }
    this.group.visible = this.k > 0;
    const H = this.port.b - this.port.t;
    // поездка: старая сцена уходит, мимо едет перекрытие, за ним новая
    if (this.t < 0 && this.want !== this.shown && (this.k > 0.55 || !this.open)) {
      this.t = 0;
      this.wait = 0;
      this.dir = this.down ? 1 : -1;
      this.swing = -this.dir * 34;
      if (!this.still) this.sound('ride');
    }
    let q = 0,
      cover = 0;
    if (this.t >= 0) {
      const was = this.t,
        len = this.still ? 0.24 : this.open || this.hold ? 0.56 : 0.36;
      this.t += dt / len;
      if (was < 0.5 && this.t >= 0.5) {
        // проём закрыт целиком: здесь меняем сцену, а незагруженную ждём, но недолго
        this.t = 0.5;
        this.wait += dt;
        if (this.want === null || this.ready(this.want) || this.wait > 1.5) this.swap();
        else {
          this.run += 1500 * this.dir * dt;
          this.t = 0.4999;
        }
      }
      if (this.there) this.settle();
      if (this.t >= 1) {
        this.t = -1;
        this.swing = this.dir * 46;
        if (!this.still) this.sound('ding');
      } else {
        const e = inout(this.t) * (1 + THICK);
        if (this.still) cover = 1 - Math.abs(this.t * 2 - 1);
        else q = e;
      }
    }
    // кабина на пружине: трогается и встаёт с коротким толчком
    this.swing += (-this.kick * 420 - this.swing * 17) * dt;
    this.kick += this.swing * dt;
    this.jolt = this.still ? 0 : this.kick;
    const half = this.t >= 0.5 && q > 0 ? q - 1 - THICK : q;
    this.shift = (half * H * this.dir + this.jolt * 1.6) / this.h;
    // решётка: закрыта, пока этаж не выбран, и придерживает проём в пути
    const goal = !this.open ? 0 : this.shown === null && this.want === null ? 1 : this.t >= 0 && this.shown !== null ? 0.16 : this.want !== this.shown ? 1 : 0,
      near = this.shut;
    this.v += ((goal - this.shut) * 190 - this.v * 21) * dt;
    this.shut += this.v * dt;
    if (this.shut > 1) {
      this.shut = 1;
      this.v *= -0.35;
    } else if (this.shut < 0) {
      this.shut = 0;
      this.v *= -0.2;
    }
    if (this.still) this.shut = goal;
    else if ((near < 0.5 && goal === 1 && this.shut >= 0.5) || (near > 0.8 && goal < 0.5 && this.shut <= 0.8)) this.sound('gate');
    this.paint(dt, q, cover, H);
  }

  private paint(dt: number, q: number, cover: number, H: number) {
    const u = this.bars.material.uniforms,
      x = this.shade.material.uniforms,
      p = this.port,
      f = this.edge;
    (u.size!.value as T.Vector2).set(this.w, this.h);
    (u.port!.value as T.Vector4).set(mix(-64, p.l, f), mix(-64, p.t, f), mix(this.w + 120, p.r, f), mix(this.h + 64, p.b, f));
    const a = p.t + H * (this.dir > 0 ? 1 - q : q - THICK);
    (u.slab!.value as T.Vector2).set(q > 0 ? a : 1e5, q > 0 ? a + H * THICK : 1e5 + 9);
    const idle = this.shown === null ? 0.6 : 1;
    u.lum!.value = damp(u.lum!.value as number, idle * (1 - cover), 12, dt);
    u.cab!.value = f;
    u.run!.value = this.run;
    u.shut!.value = this.shut;
    u.wave!.value = clamp(this.v * 5, -26, 26) + this.jolt * 0.5;
    x.dim!.value = Math.max(cover, f * (this.shown === null ? 0.42 * this.shut + 0.08 : 0));
  }

  /** Насколько края проёма доехали до места: кабина появляется быстро, а уходит с разгоном. */
  get edge() {
    return 1 - (1 - this.k) ** 4;
  }
}
