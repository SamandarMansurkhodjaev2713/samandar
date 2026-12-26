import * as T from 'three';
import { between, clamp, damp, frame, mix, ramp, smooth, type Pose } from './camera.ts';
import type { Assets } from './assets.ts';
import { baked } from './baked.ts';
import type { Ctx } from './film.ts';
import type { Actor } from './holo.ts';
import { chamfer, glslChip, glslStudio, Kit, STUDIO } from './kit.ts';
import { glslLight, glslShow, lights, type Spot } from './light.ts';

/** Погрузочный док в левом углу павильона: стена z = -13.5, середина проёма x = -15. */
export const DOCK = { x: -15, z: -13.5, w: 3.6, h: 3.4 };
const WATT = 1 / (4 * Math.PI),
  DEG = Math.PI / 180,
  ROWS = 36,
  PITCH = 0.1,
  /** закрытая дверь не достаёт до пола: под ней видна полоска света */
  GAP = 0.05;

/** Кадр услуг: сначала вся дверь, потом камера подходит к предмету. */
export function dockPose(c: Ctx, h: number): Pose {
  const X = DOCK.x,
    // невысокий телефон: списку нужно больше места, предмет поднимается выше
    up = 0.06 * clamp((c.aspect - 0.48) / 0.08),
    a = c.phone
      ? frame({ x: X, y: 1.8, z: DOCK.z, w: 4, h: 3.9, area: { l: 0, r: 1, t: 0.075, b: 0.52 - up }, fov: 40, aspect: c.aspect, eye: [0, 0.3] })
      : frame({ x: X - 0.1, y: 1.75, z: DOCK.z, w: 4.9, h: 4.4, area: { l: 0.4, r: 1, t: 0.08, b: 0.8 }, fov: 32, aspect: c.aspect, eye: [0, 0.35] }),
    b = c.phone
      ? frame({ x: X + 0.02, y: 1.32, z: DOCK.z - 1.1, w: 2.9, h: 2.4, area: { l: 0.02, r: 0.98, t: 0.1, b: 0.47 - up }, fov: 40, aspect: c.aspect, eye: [mix(-0.12, 0.12, h), 0.12] })
      : frame({ x: X + 0.12, y: 1.24, z: DOCK.z - 1.1, w: 4.3, h: 3.5, area: { l: 0.43, r: 0.985, t: 0.1, b: 0.98 }, fov: 32, aspect: c.aspect, eye: [mix(-0.25, 0.25, h), 0.12] });
  return between(a, b, smooth(c.door ?? 1), a);
}

/** Стена дока и дверь: крашеный металл под живым светом. */
const metalVert = /* glsl */ `
in vec3 tint; in float row; out vec3 vN, vW, vL, vC; out float vR; 
#ifdef SLAT
void main() { vec4 q = instanceMatrix * vec4(position, 1.); vL = vec3(position.x, position.y + row, position.z); vR = row; vC = tint; vN = mat3(modelMatrix) * mat3(instanceMatrix) * normal; vec4 w = modelMatrix * q; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
#else
${glslChip}
uniform float bare;
void main() { vec3 P, N, S; chip(P, N, S, vL); vR = row; vC = tint; vN = mat3(modelMatrix) * N; vec4 w = modelMatrix * vec4(P, 1.); vW = w.xyz; gl_Position = bare > .5 && row < 1.5 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * w; }
#endif`;
const metalFrag = /* glsl */ `
in vec3 vN, vW, vL, vC; in float vR; out vec4 o; uniform sampler2D word; uniform float inside;
${glslLight}
${glslShow}
${glslStudio}
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
void main() {
  float fl = vW.y < 0. ? -1. : 1.; vec3 F = vec3(1., fl, 1.), W = vW * F, N = normalize(vN) * F, V = normalize(cameraPosition * F - W), col = vC; float rough = .52, metal = .0, ao = 1.;
#ifdef SLAT
  // царапины вдоль ламели, потёртости у середины и надпись по трафарету
  float g = n(vec2(W.x * 3., vR * 9.)) * .6 + n(vec2(W.x * 60., vL.y * 180.)) * .4; vec2 uv = vec2((W.x + 15.) / 2.9 + .5, (vL.y - 1.28) / .725);
  float ink = uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1. ? texture(word, uv).r : 0.; ink *= smoothstep(.16, .36, n(W.xz * vec2(24., 1.) + vec2(0., vL.y * 34.)));
  col = mix(vC * (.75 + .45 * g), vec3(.62, .60, .55), ink * .85); rough = .30 + .30 * g; metal = .55 * (1. - ink); ao = smoothstep(.0, .22, fract(vL.y * 10.)) * .6 + .4;
#else
  float g = n(W.xy * 2.3 + W.z) * .55 + n(W.xy * 11. + W.z * 5.) * .45; col *= .7 + .55 * g; rough += .2 * (g - .5);
  if (vR > .5 && vR < 1.5) N = normalize(N + vec3(.35 * sin(W.x * 42.), 0., 0.) * abs(N.z));
  if (vR > 1.5) col = mix(vec3(.02), vec3(.80, .34, .03), step(.5, fract((W.x + W.z) * 4.))) * (.7 + .5 * g);
#endif
  vec3 R = reflect(-V, N); float rim = pow(1. - clamp(dot(N, V), 0., 1.), 5.);
  vec3 c = shade(W, N, V, col, rough, metal, ao) + room(R, .3) * mix(vec3(.03), col, metal) * (.30 + rim);
  // внутри дока тепло: свет лампы гуляет по стенам
  float deep = smoothstep(-13.7, -15., W.z); c += col * vec3(1., .74, .46) * deep * inside * (.05 + .5 * exp(-dot(W - vec3(-15.4, 4.6, -19.5), W - vec3(-15.4, 4.6, -19.5)) * .10));
  o = vec4(show(c), 1.);
}`;

/** Док: дверь, свет за ней, набор деталей и человек, который из него всё собирает. */
export class Dock {
  readonly group = new T.Group();
  readonly kit: Kit;
  /** камера стоит у дока */
  on = false;
  still = false;
  host: Actor | null = null;
  sound: (name: 'slat' | 'thud' | 'seat' | 'clink' | 'motor' | 'lamp', power?: number, tone?: number) => void = () => {};
  /** 0 сломано, 1 собрано */
  onState: (whole: boolean) => void = () => {};
  /** высота двери и её скорость */
  y = GAP;
  private vy = 0;
  private notch = 0;
  /** ход камеры за дверью */
  near = 0;
  private vn = 0;
  private gone = 9;
  private since = 0;
  private hot: number | null = null;
  private base = -1;
  private readonly shell: T.InstancedMesh;
  private readonly slats: T.InstancedMesh;
  private readonly mat: T.ShaderMaterial;
  private readonly door: T.ShaderMaterial;
  private readonly phone: boolean;
  private readonly see = new T.Vector3();
  private readonly cast: T.Object3D[];
  private readonly palms = [new T.Vector3(), new T.Vector3()] as const;

  constructor(phone: boolean) {
    this.phone = phone;
    this.kit = new Kit(phone);
    this.kit.group.position.set(DOCK.x - (phone ? 0.2 : 0.35), 0, DOCK.z - 1.1);
    const uniforms = { ...lights, studio: STUDIO, word: { value: null as T.Texture | null }, inside: { value: 1 }, bare: { value: 0 } },
      mat = (slat: boolean) => new T.ShaderMaterial({ glslVersion: T.GLSL3, defines: slat ? { SLAT: 1 } : {}, vertexShader: metalVert, fragmentShader: metalFrag, uniforms });
    this.mat = mat(false);
    this.door = mat(true);
    this.shell = this.build();
    this.slats = this.roll();
    this.group.add(this.shell, this.slats, this.kit.group);
    this.group.visible = false;
    this.cast = [this.slats, this.shell, this.kit.boxes, this.kit.discs];
    this.kit.onSeat = (y) => this.sound('seat', 1, y);
    this.kit.onHit = (p) => this.sound('clink', p);
    this.kit.onDone = () => this.onState(true);
  }

  /** Запечённые стена и склад. Простые бруски после этого остаются только для тени. */
  async load(a: Assets) {
    const [m, t] = await Promise.all([a.model('dock'), a.texture('dock')]);
    for (const n of [...m.scene.children]) {
      const mat = n.name === 'in' ? this.room : this.front;
      mat.uniforms.map!.value = t;
      n.traverse((o) => {
        if (o instanceof T.Mesh) o.material = mat;
      });
      this.group.add(n);
    }
    this.mat.uniforms.bare!.value = 1;
  }
  private readonly front = baked();
  /** склад чуть не в фокусе и темнее, когда камера подошла: взгляд остаётся на предмете */
  private readonly room = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: 'out vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'in vec2 vU; out vec4 o; uniform sampler2D map; uniform float dim, blur; void main() { vec3 c = texture(map, vU, blur).rgb; o = vec4(mix(vec3(dot(c, vec3(.3, .6, .1))), c, .55 + .45 * dim) * dim, 1.); }',
    uniforms: { map: { value: null as T.Texture | null }, dim: { value: 1 }, blur: { value: 0 } },
  });

  private build() {
    const X = DOCK.x,
      wall = [0.05, 0.056, 0.068],
      dark = [0.03, 0.033, 0.04],
      list: [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, col: number[], row: number][] = [
        [X - 9, X - 1.8, 0, 6.2, -13.8, -13.5, wall, 1],
        [X + 1.8, X + 6.5, 0, 6.2, -13.8, -13.5, wall, 1],
        [X - 1.8, X + 1.8, 3.4, 6.2, -13.8, -13.5, wall, 1],
        [X - 4.3, X - 4.2, 0, 6.2, -21, -13.8, wall, 0],
        [X + 4.2, X + 4.3, 0, 6.2, -21, -13.8, wall, 0],
        [X - 4.3, X + 4.3, 0, 6.2, -21.1, -21, wall, 1],
        [X - 4.3, X + 4.3, 6.2, 6.3, -21, -13.8, dark, 0],
        [X - 1.95, X - 1.83, 0, 3.6, -13.5, -13.36, dark, 0],
        [X + 1.83, X + 1.95, 0, 3.6, -13.5, -13.36, dark, 0],
        [X - 1.95, X + 1.95, 3.46, 3.98, -14.2, -13.86, dark, 0],
        [X - 1.95, X + 1.95, 3.42, 3.9, -13.5, -13.3, dark, 0],
        [X - 1.8, X + 1.8, 0, 0.012, -13.46, -13.24, wall, 2],
      ];
    for (let i = 0; i < 6; i++) list.push([X - 3 + i * 1.1, X - 2.94 + i * 1.1, 5.7, 5.76, -20.9, -13.9, dark, 0]);
    const g = chamfer(),
      m = new T.InstancedMesh(g, this.mat, list.length),
      tint = new Float32Array(list.length * 3),
      row = new Float32Array(list.length),
      k = new T.Matrix4();
    list.forEach(([x0, x1, y0, y1, z0, z1, col, r], i) => {
      m.setMatrixAt(i, k.makeScale(x1 - x0, y1 - y0, z1 - z0).setPosition((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
      tint.set(col, i * 3);
      row[i] = r;
    });
    g.setAttribute('tint', new T.InstancedBufferAttribute(tint, 3));
    g.setAttribute('row', new T.InstancedBufferAttribute(row, 1));
    m.frustumCulled = false;
    return m;
  }

  /** Ламель: выпуклый профиль с загнутыми кромками. 36 штук плюс нижняя планка из двух. */
  private roll() {
    const prof: [number, number][] = [
        [0.002, -0.008],
        [0.006, 0.006],
        [0.026, 0.016],
        [0.05, 0.02],
        [0.074, 0.016],
        [0.094, 0.006],
        [0.098, -0.008],
      ],
      half = 1.85,
      pos: number[] = [],
      nor: number[] = [],
      ix: number[] = [];
    prof.forEach(([y, z], i) => {
      const a = prof[Math.max(0, i - 1)]!,
        b = prof[Math.min(prof.length - 1, i + 1)]!,
        ny = -(b[1] - a[1]),
        nz = b[0] - a[0],
        l = Math.hypot(ny, nz);
      for (const s of [-1, 1]) {
        pos.push(s * half, y, z);
        nor.push(0, ny / l, nz / l);
      }
      if (i) {
        const q = i * 2;
        ix.push(q - 2, q - 1, q, q - 1, q + 1, q);
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setIndex(ix);
    const n = ROWS + 1,
      m = new T.InstancedMesh(g, this.door, n),
      tint = new Float32Array(n * 3),
      row = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      tint.set(i ? [0.2, 0.215, 0.24] : [0.62, 0.2, 0.03], i * 3);
      row[i] = i * PITCH;
    }
    g.setAttribute('tint', new T.InstancedBufferAttribute(tint, 3));
    g.setAttribute('row', new T.InstancedBufferAttribute(row, 1));
    this.door.side = T.DoubleSide;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.frustumCulled = false;
    return m;
  }

  /** Надпись на двери берёт язык страницы. */
  word() {
    const c = document.createElement('canvas'),
      en = document.documentElement.lang === 'en';
    c.width = 1024;
    c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.font = `800 300px ${getComputedStyle(document.documentElement).getPropertyValue('--head') || 'sans-serif'}`;
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    const t = en ? 'ORDERS' : 'ЗАКАЗЫ',
      w = x.measureText(t).width;
    x.setTransform(Math.min(1.5, 980 / w), 0, 0, 1, 512, 238);
    x.fillText(t, 0, 0);
    // перемычки трафарета
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 13; i++) x.fillRect(40 + i * 79, 0, 9, 256);
    const old = this.mat.uniforms.word!.value as T.Texture | null,
      tex = new T.CanvasTexture(c);
    tex.colorSpace = T.NoColorSpace;
    tex.anisotropy = 4;
    this.mat.uniforms.word!.value = this.door.uniforms.word!.value = tex;
    old?.dispose();
  }

  casters() {
    return this.cast;
  }

  /** Он стоит справа от предмета, вполоборота к нему и к гостю. */
  seat(a: Actor) {
    this.host = a.at(this.phone ? -13.95 : -13.7, 0, -14.9, -0.75);
  }

  /** Навели или дошли клавишей до строки: её предмет держится, пока прокрутка не дошла до другой. */
  choose(i: number | null) {
    this.hot = i;
  }
  get item() {
    return this.kit.item;
  }

  smash(at: T.Vector3 | null, dir: T.Vector3 | null) {
    if (this.kit.broken || this.y < 1.6) return;
    const g = this.kit.group;
    g.updateWorldMatrix(true, false);
    const p = at ? g.worldToLocal(tmpA.copy(at)) : tmpA.set(0, 0.9, 0.25),
      d = dir ? tmpB.copy(dir).applyAxisAngle(UP, -g.rotation.y) : tmpB.set(0.25, 0.1, -1);
    this.kit.smash(p, d);
    this.sound('thud', 0.9);
    this.onState(false);
  }

  /** Луч гостя задевает предмет? Точка в мире. */
  hit(ray: T.Ray, out: T.Vector3) {
    const g = this.kit.group;
    if (!this.on || this.y < 1.6) return false;
    r1.copy(ray).applyMatrix4(m1.copy(g.matrixWorld).invert());
    return r1.intersectBox(BOX, out) !== null && !!out.applyMatrix4(g.matrixWorld);
  }

  /** here: сцена услуг на экране; h ход внутри неё; soon: гость уже подъезжает; pick: номер услуги страницы, 0 на главной. */
  update(dt: number, here: boolean, h: number, pick: number, ray: T.Ray, inside: boolean) {
    const k = this.kit;
    k.still = this.still;
    this.gone = here ? 0 : this.gone + dt;
    if (!here) {
      if (this.gone > 0.3) {
        this.y = GAP;
        this.vy = this.near = this.vn = this.since = 0;
        this.base = -1;
      }
      return;
    }
    // пришли снизу: дверь уже открыта
    if (this.since === 0 && (h > 0.5 || this.still)) {
      this.y = DOCK.h;
      this.near = 1;
    }
    this.since += dt;
    const want = this.since > 0.25 ? DOCK.h + 0.02 : GAP,
      was = this.y;
    this.vy += clamp((want - this.y) * 14 - this.vy * 6, -9.8, 4) * dt;
    this.vy = clamp(this.vy, -3, 2.3);
    this.y += this.vy * dt;
    if (this.y > DOCK.h && this.vy > 0) {
      if (this.vy > 0.25) this.sound('thud', 0.45);
      this.y = DOCK.h;
      this.vy *= -0.3;
    }
    this.y = Math.max(GAP, this.y);
    const n = Math.floor(this.y / PITCH);
    if (n !== this.notch) this.sound('slat', clamp(0.4 + Math.abs(this.vy) * 0.3));
    this.notch = n;
    if (was <= GAP + 0.001 && this.y > GAP + 0.001) this.sound('motor', 0.8);
    // камера подходит следом за дверью
    const to = ramp(this.y, 0.9, 3),
      w = 3.4;
    this.vn += (w * w * (to - this.near) - 2 * w * this.vn) * dt;
    this.near = clamp(this.near + this.vn * dt);
    this.lay();
    // какой предмет собран
    const base = pick ? pick - 1 : Math.round(clamp(h) * 5);
    if (base !== this.base) {
      this.base = base;
      this.hot = null;
    }
    const item = this.hot ?? base;
    if (this.y > 0.6 && item !== k.item) k.choose(item);
    // рука героя: детали проходят через ладони
    const g = k.group,
      a = this.host;
    g.updateWorldMatrix(true, false);
    if (a) {
      for (const [i, s] of (['hand_L', 'hand_R'] as const).entries()) {
        const b = a.bone(s);
        if (b) g.worldToLocal(k.palms[i]!.setFromMatrixPosition(b.matrixWorld));
      }
      const busy = k.energy > 0.03 && !k.broken ? 1 : 0;
      a.hands = damp(a.hands, busy, busy ? 7 : 3, dt);
      g.localToWorld(this.see.copy(k.eye));
      const talk = !busy && (this.since * 0.11) % 1 > 0.55;
      if (k.broken) this.see.set(g.position.x, 0.3, g.position.z + 0.6);
      a.see = talk && !k.broken ? null : this.see;
      // ладони тянутся к последней севшей детали
      a.node.updateWorldMatrix(true, false);
      for (const [i, s] of (['upperarm_L', 'upperarm_R'] as const).entries()) {
        const b = a.bone(s);
        if (!b) continue;
        tmpA.setFromMatrixPosition(b.matrixWorld);
        tmpB.copy(this.see).sub(tmpA);
        const wave = this.since * 5 + i * 2.4;
        tmpB.y += 0.25 + 0.3 * Math.sin(wave);
        tmpB.x += 0.2 * Math.cos(wave);
        tmpB.setLength(0.5).add(tmpA);
        this.palms[i]!.lerp(tmpB, 1 - Math.exp(-9 * dt));
      }
    }
    // курсор в плоскости предмета
    r1.copy(ray).applyMatrix4(m1.copy(g.matrixWorld).invert());
    const d = -r1.origin.z / Math.min(-1e-4, r1.direction.z),
      H = k.hand;
    H.on = inside && !k.held;
    if (H.on) {
      H.x = damp(H.x, clamp(r1.origin.x + r1.direction.x * d, -2, 2), 14, dt);
      H.y = damp(H.y, clamp(r1.origin.y + r1.direction.y * d, -1, 3), 14, dt);
      if (Math.abs(H.x) > 1.5 || H.y > 2.5) H.on = false;
    }
    k.update(dt);
  }

  get palmL() {
    return this.palms[0];
  }
  get palmR() {
    return this.palms[1];
  }

  private lay() {
    const m = this.slats;
    for (let i = 0; i < m.count; i++) {
      const s = i * PITCH + this.y;
      if (s < 3.45) m4.makeTranslation(DOCK.x, s, -13.65);
      else {
        const a = (s - 3.45) / 0.23;
        if (a > 4.6) m4.makeScale(0, 0, 0);
        else m4.makeRotationX(-a).setPosition(DOCK.x, 3.45 + 0.23 * Math.sin(a), -13.65 - 0.23 * (1 - Math.cos(a)));
      }
      m.setMatrixAt(i, m4);
    }
    m.instanceMatrix.needsUpdate = true;
  }

  /** Дымка густая, пока дверь идёт: видно лучи. Потом воздух чистый и предмет читается. */
  get haze() {
    return mix(1.25, 0.32, smooth(this.near));
  }

  /** Свет сцены: лампа за дверью, рисующий спереди и отсвет от сборки. */
  rig(s: Spot[], warm: T.Color, lamp: number) {
    const [a, b, c, d, ...rest] = s as [Spot, Spot, Spot, Spot, ...Spot[]],
      open = ramp(this.y, 0.2, 3);
    a.pos.set(-15.4, 5.4, -20.2);
    a.to.set(-15.1, 0, -10.5);
    a.angle = 0.34;
    a.soft = 0.25;
    a.color.copy(warm);
    a.power = 9500 * WATT * lamp;
    b.pos.set(-18.2, 3.6, -8.6);
    b.to.set(-15.3, 1.1, -14.6);
    b.color.setRGB(1, 0.93, 0.84);
    b.angle = 24 * DEG;
    b.soft = 0.9;
    b.power = 1150 * WATT * (0.3 + 0.7 * open) * lamp;
    c.pos.set(-12.2, 2.6, -11.4);
    c.to.set(-15.2, 1.1, -14.7);
    c.color.setRGB(0.22, 0.5, 1);
    c.angle = 32 * DEG;
    c.soft = 0.9;
    c.power = (620 + 900 * this.kit.energy) * WATT * lamp;
    // трубка над дверью: видно каждую ламель
    d.pos.set(-15, 4.75, -12.5);
    d.to.set(-15, 1.2, -13.7);
    d.color.setRGB(1, 0.8, 0.55);
    d.angle = 48 * DEG;
    d.soft = 0.8;
    d.power = 190 * WATT * lamp;
    for (const r of rest) r.power = 0;
    this.front.uniforms.on.value = lamp * (0.45 + 0.55 * open);
    this.room.uniforms.dim!.value = lamp * mix(1, 0.42, this.near);
    this.room.uniforms.blur!.value = 1.5 * this.near;
    STUDIO.value = 0.25 + 0.75 * open;
    this.mat.uniforms.inside!.value = this.door.uniforms.inside!.value = lamp;
  }
}

const UP = new T.Vector3(0, 1, 0),
  BOX = new T.Box3(new T.Vector3(-1.2, 0, -0.55), new T.Vector3(1.2, 2.2, 0.65)),
  tmpA = new T.Vector3(),
  tmpB = new T.Vector3(),
  m1 = new T.Matrix4(),
  m4 = new T.Matrix4(),
  r1 = new T.Ray();
