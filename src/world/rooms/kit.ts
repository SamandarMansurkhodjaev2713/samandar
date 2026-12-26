import * as T from 'three';
import { clamp } from '../camera.ts';
import type { Room } from '../house.ts';
import type { Beat } from './life.ts';

/*
 * Общие детали живых комнат: экран, частицы, пятно света.
 * Цвета в мире сайта уже проявлены (как на экране), поэтому текстуры без пересчёта и суммы без тонмаппинга.
 */

const plane = new T.PlaneGeometry(1, 1);

const screenVert = /* glsl */ `
out vec2 vUv; out vec3 vN, vW;
void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`;
const screenFrag = /* glsl */ `
in vec2 vUv; in vec3 vN, vW; out vec4 o; uniform sampler2D map; uniform float on, gain, sheen; uniform vec2 px;
void main() {
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); vec3 c = texture(map, vUv).rgb;
  // сетка точек видна только вблизи
  vec2 g = abs(fract(vUv * px) - .5) * 2., w = fwidth(vUv * px); float grid = 1. - .22 * smoothstep(.55, .95, max(g.x, g.y)) * (1. - smoothstep(.2, .45, max(w.x, w.y)));
  float f = pow(1. - clamp(dot(N, V), 0., 1.), 4.), s = smoothstep(.0, 1., vUv.y * .7 + vUv.x * .3) * .035;
  o = vec4(c * grid * gain * on + (s + f * .25) * sheen * vec3(.55, .65, .8) * (.25 + .75 * on), 1.);
}`;

/** Живой экран: рисуется на холсте не чаще fps раз в секунду и не больше одного холста за кадр на весь дом. */
export class Screen {
  private static busy = 0;
  readonly mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  readonly pen: CanvasRenderingContext2D;
  private readonly tex: T.CanvasTexture;
  private readonly draw: (c: CanvasRenderingContext2D, t: number, b: Beat) => void;
  private readonly every: number;
  private next = 0;

  /** w, h в метрах, px ширина холста в точках (не больше 512) */
  constructor(r: Room, w: number, h: number, px: number, draw: Screen['draw'], o: { fps?: number; gain?: number; sheen?: number } = {}) {
    const el = document.createElement('canvas');
    el.width = Math.min(512, px);
    el.height = Math.round((el.width * h) / w);
    this.pen = el.getContext('2d', { alpha: false })!;
    this.tex = new T.CanvasTexture(el);
    this.tex.colorSpace = T.NoColorSpace;
    this.tex.anisotropy = 8;
    this.draw = draw;
    this.every = 1 / (o.fps ?? 10);
    this.mesh = new T.Mesh(
      plane,
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        vertexShader: screenVert,
        fragmentShader: screenFrag,
        uniforms: { map: { value: this.tex }, on: r.mat.uniforms.on, gain: { value: o.gain ?? 1 }, sheen: { value: o.sheen ?? 1 }, px: { value: new T.Vector2(el.width, el.height) } },
      }),
    );
    this.mesh.scale.set(w, h, 1);
    r.group.add(this.mesh);
  }

  /** место в комнате: центр экрана, поворот вокруг вертикали и наклон */
  at(x: number, y: number, z: number, ry = 0, rx = 0) {
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.set(rx, ry, 0, 'YXZ');
    return this;
  }

  tick(b: Beat) {
    // издали экран обновляется раз в секунду, вблизи с полной частотой
    if (b.t < this.next && b.t > this.next - 2) return;
    const now = performance.now();
    if (now - Screen.busy < 6) return;
    Screen.busy = now;
    this.next = b.t + (b.near > 0.3 ? this.every : 1);
    this.draw(this.pen, b.t, b);
    this.tex.needsUpdate = true;
  }
}

const bitVert = /* glsl */ `
in vec3 at, vel; in vec4 tint; in vec2 form;
out vec2 vP; out vec4 vC; uniform float stretch;
void main() {
  vec4 c = modelViewMatrix * vec4(at, 1.); vec2 v = (modelViewMatrix * vec4(vel, 0.)).xy; float s = length(v);
  vec2 d = s > 1e-4 ? v / s : vec2(0., 1.), q = position.xy; float a = form.y; vec2 r = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
  float k = stretch > 0. ? 1. + s * stretch / max(form.x, 1e-4) : 1.; vec2 p = stretch > 0. ? vec2(-d.y, d.x) * q.x + d * q.y * k : r;
  c.xy += p * form.x; vP = position.xy * 2.; vC = tint; gl_Position = projectionMatrix * c;
}`;
const bitFrag = /* glsl */ `
in vec2 vP; in vec4 vC; out vec4 o; uniform float on, hard; uniform sampler2D map;
void main() {
  float r = dot(vP, vP); if (r > 1.) discard;
  float a = hard > .5 ? smoothstep(1., .55, r) : (1. - r) * (1. - r);
#ifdef SOFT
  a *= .35 + .9 * texture(map, vP * .28 + .5 + vC.a * .13).r;
#endif
  o = vec4(vC.rgb * on, a * vC.a);
}`;

let cloud: T.DataTexture | null = null;
/** облачный шум 64×64 для пара и дыма, один на весь дом */
const clouds = () => {
  if (cloud) return cloud;
  const n = 64,
    d = new Uint8Array(n * n);
  const h = (x: number, y: number, s: number) => {
    const q = Math.sin(((x % s) + s) * 127.1 + ((y % s) + s) * 311.7) * 43758.5453;
    return q - Math.floor(q);
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let v = 0,
        a = 0.55;
      for (let s = 4; s <= 32; s *= 2, a *= 0.55) {
        const fx = (x / n) * s,
          fy = (y / n) * s,
          ix = Math.floor(fx),
          iy = Math.floor(fy),
          u = (fx - ix) ** 2 * (3 - 2 * (fx - ix)),
          w = (fy - iy) ** 2 * (3 - 2 * (fy - iy));
        v += a * ((h(ix % s, iy % s, s) * (1 - u) + h((ix + 1) % s, iy % s, s) * u) * (1 - w) + (h(ix % s, (iy + 1) % s, s) * (1 - u) + h((ix + 1) % s, (iy + 1) % s, s) * u) * w);
      }
      d[y * n + x] = Math.min(255, v * 230);
    }
  cloud = new T.DataTexture(d, n, n, T.RedFormat);
  cloud.wrapS = cloud.wrapT = T.RepeatWrapping;
  cloud.magFilter = cloud.minFilter = T.LinearFilter;
  cloud.needsUpdate = true;
  return cloud;
};

export interface BitsLook {
  /** сколько частиц одновременно */
  max: number;
  /** soft: пар, дым; hard: капли, искры, конфетти */
  soft?: boolean;
  additive?: boolean;
  /** м/с², вниз минус */
  gravity?: number;
  /** торможение о воздух, 1/с */
  drag?: number;
  /** вытягивание по скорости, с */
  stretch?: number;
  /** пол: ниже частица гаснет */
  floor?: number;
  /** рост размера за жизнь, раз */
  grow?: number;
}

/** Частицы комнаты: пар, брызги, пыль, искры. Один вызов отрисовки, память выделена заранее. */
export class Bits {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  private readonly look: Required<BitsLook>;
  private readonly at: Float32Array;
  private readonly vel: Float32Array;
  private readonly tint: Float32Array;
  private readonly form: Float32Array;
  private readonly life: Float32Array;
  private readonly full: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly attrs: T.InstancedBufferAttribute[];
  private head = 0;
  private alive = 0;

  constructor(r: Room, look: BitsLook) {
    const l = (this.look = { soft: false, additive: false, gravity: 0, drag: 0, stretch: 0, floor: -99, grow: 1, ...look }),
      n = l.max,
      g = new T.InstancedBufferGeometry();
    g.index = plane.index;
    g.setAttribute('position', plane.getAttribute('position'));
    const make = (name: string, size: number) => {
      const a = new Float32Array(n * size),
        q = new T.InstancedBufferAttribute(a, size);
      q.setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, q);
      return [a, q] as const;
    };
    const [at, a0] = make('at', 3),
      [vel, a1] = make('vel', 3),
      [tint, a2] = make('tint', 4),
      [form, a3] = make('form', 2);
    this.at = at;
    this.vel = vel;
    this.tint = tint;
    this.form = form;
    this.attrs = [a0, a1, a2, a3];
    this.life = new Float32Array(n);
    this.full = new Float32Array(n);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    g.instanceCount = n;
    const m = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      defines: l.soft ? { SOFT: '' } : {},
      vertexShader: bitVert,
      fragmentShader: bitFrag,
      transparent: true,
      depthWrite: false,
      blending: l.additive ? T.AdditiveBlending : T.NormalBlending,
      uniforms: { on: r.mat.uniforms.on, hard: { value: l.soft ? 0 : 1 }, stretch: { value: l.stretch }, map: { value: l.soft ? clouds() : null } },
    });
    this.mesh = new T.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    // в отражении пола и в тенях частиц нет
    this.mesh.layers.set(1);
    r.group.add(this.mesh);
  }

  /** Новая частица. Место и скорость в координатах комнаты, цвет 0..1, непрозрачность, размер в метрах, жизнь в секундах. */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, cr: number, cg: number, cb: number, alpha: number) {
    const i = this.head;
    this.head = (i + 1) % this.look.max;
    if (this.life[i]! <= 0) this.alive++;
    this.at[i * 3] = x;
    this.at[i * 3 + 1] = y;
    this.at[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.tint[i * 4] = cr;
    this.tint[i * 4 + 1] = cg;
    this.tint[i * 4 + 2] = cb;
    this.form[i * 2 + 1] = Math.random() * 6.28;
    this.life[i] = this.full[i] = life;
    this.size[i] = size;
    this.alpha[i] = alpha;
  }

  tick(dt: number) {
    this.mesh.visible = this.alive > 0;
    if (!this.alive) return;
    const { max, gravity, drag, floor, grow } = this.look,
      stop = Math.exp(-drag * dt);
    for (let i = 0; i < max; i++) {
      const l = this.life[i]!;
      if (l <= 0) continue;
      const j = i * 3,
        left = l - dt;
      this.vel[j + 1] = (this.vel[j + 1]! + gravity * dt) * stop;
      this.vel[j]! *= stop;
      this.vel[j + 2]! *= stop;
      this.at[j]! += this.vel[j]! * dt;
      this.at[j + 1]! += this.vel[j + 1]! * dt;
      this.at[j + 2]! += this.vel[j + 2]! * dt;
      const dead = left <= 0 || this.at[j + 1]! < floor,
        k = 1 - Math.max(0, left) / this.full[i]!;
      this.life[i] = dead ? 0 : left;
      if (dead) this.alive--;
      this.form[i * 2] = dead ? 0 : this.size[i]! * (1 + (grow - 1) * k);
      this.tint[i * 4 + 3] = dead ? 0 : this.alpha[i]! * clamp(k * 8) * clamp((1 - k) * 2.5);
    }
    for (const a of this.attrs) a.needsUpdate = true;
  }
}

/** Пятно света на стене, полу или потолке: мягкий эллипс, который складывается с запечённым светом. */
export class Glow {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  readonly power = { value: 0 };
  constructor(r: Room, w: number, h: number, color: [number, number, number]) {
    this.mesh = new T.Mesh(
      plane,
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader: 'out vec2 vP; void main() { vP = position.xy * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'in vec2 vP; out vec4 o; uniform vec3 color; uniform float power, on; void main() { float k = max(1. - dot(vP, vP), 0.); o = vec4(color * k * k * power * on, 1.); }',
        uniforms: { color: { value: new T.Vector3(...color) }, power: this.power, on: r.mat.uniforms.on },
      }),
    );
    this.mesh.scale.set(w, h, 1);
    this.mesh.renderOrder = 4;
    this.mesh.layers.set(1);
    r.group.add(this.mesh);
  }
  at(x: number, y: number, z: number, rx = 0, ry = 0) {
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.set(rx, ry, 0, 'YXZ');
    return this;
  }
}

/** Случайное число в пределах: для брызг, пара и пауз. */
export const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Доля круга: где сейчас история комнаты, 0..1, и сколько длится. */
export const cycle = (t: number, len: number, shift = 0) => ((((t + shift) % len) + len) % len) / len;
