import * as T from 'three';

/** Размеры коробки, метры. Ноль на дне, по центру. */
export const BOX = { w: 0.17, h: 0.215 };
/** у этих коробок спереди прозрачный купол, у остальных окно */
const DOME = new Set([11, 21, 23, 24, 33, 34, 41]);
export const isDome = (no: number) => DOME.has(no);

const rgb = (hex: string, k = 1) => {
  const n = parseInt(hex.slice(1), 16);
  return new T.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255).multiplyScalar(k);
};

/** Свет на картоне в руках: спереди как запечено, а когда коробку крутят, грани темнеют и по лаку едет блик. */
const paper = /* glsl */ `
const vec3 KEY = vec3(.36, .46, .812);
vec3 paper(vec3 c, vec3 N, vec3 V, float on, float lift) {
  float l = mix(.52, 1.02, smoothstep(-.45, .95, dot(N, KEY))), s = pow(max(dot(N, normalize(KEY + V)), 0.), 46.) * .2 + pow(1. - clamp(dot(N, V), 0., 1.), 4.) * .09;
  return c * (on * l + lift) + vec3(1., .95, .86) * s * on * (.3 + .7 * dot(c, vec3(.33)));
}`;
const vert = /* glsl */ `out vec2 vUv; out vec3 vN, vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

export type Board = T.ShaderMaterial & { uniforms: { map: T.IUniform<T.Texture | null>; on: T.IUniform<number>; lift: T.IUniform<number> } };

const board = () =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: vert,
    fragmentShader: `in vec2 vUv; in vec3 vN, vV; out vec4 o; uniform sampler2D map; uniform float on, lift; ${paper} void main() { o = vec4(paper(texture(map, vUv).rgb, normalize(vN), normalize(vV), on, lift), 1.); }`,
    uniforms: { map: { value: null }, on: { value: 1 }, lift: { value: 0 } },
  }) as Board;

/** Коробка, которую можно держать, крутить и разложить на стенки. */
export interface Carton {
  readonly root: T.Group;
  readonly on: T.IUniform<number>;
  readonly lift: T.IUniform<number>;
  /** углы раскрытия в радианах: крышка, перед, бока, зад */
  open: (lid: number, front: number, left: number, right: number, back: number) => void;
  /** товар внутри: 1 на месте, 0 спрятан */
  goods: (k: number) => void;
}

const HINGE = ['front', 'back', 'left', 'right', 'floor'] as const;
type Hinge = (typeof HINGE)[number];

/** Коробка с полки: одна модель, разрезанная по стенкам. Вершины общие, у каждой стенки свой список треугольников. */
export class Printed implements Carton {
  readonly root = new T.Group();
  readonly mat = board();
  readonly on = this.mat.uniforms.on;
  readonly lift = this.mat.uniforms.lift;
  private readonly hinge = {} as Record<Hinge, T.Group>;
  private readonly inner = new T.Group();
  private readonly lid: T.Object3D | null = null;
  private readonly parts: T.Mesh[] = [];
  private whole: T.Object3D | null = null;

  constructor(no: number, scene: T.Object3D, glass: T.Material, back: T.Mesh) {
    const dome = isDome(no),
      zb = dome ? -0.0466 : -0.038,
      zf = dome ? 0 : 0.038,
      pivot: Record<Hinge, [number, number, number]> = { front: [0, 0.001, zf], back: [0, 0.001, zb], left: [-0.0846, 0.001, 0], right: [0.0846, 0.001, 0], floor: [0, 0, 0] };
    for (const h of HINGE) {
      const g = (this.hinge[h] = new T.Group());
      g.position.set(...pivot[h]);
      this.root.add(g);
    }
    this.inner.position.set(0, 0.02, 0);
    this.root.add(this.inner);
    this.back = back;
    this.backAt = [0, dome ? 0.1 : 0.108, zb - 0.0008];
    for (const n of [...scene.children]) {
      const film = n.name.startsWith('film'),
        lid = n.name === 'lid';
      n.traverse((o) => {
        if (o instanceof T.Mesh) o.material = film ? glass : this.mat;
      });
      if (film) this.pin('front', n);
      else if (lid) this.pin('back', (this.lid = n));
      else {
        this.root.add((this.whole = n));
        n.updateMatrixWorld(true);
        n.traverse((o) => {
          if (o instanceof T.Mesh) this.cut(o, dome, zb);
        });
      }
    }
    this.split(false);
  }
  private readonly back: T.Mesh;
  private readonly backAt: [number, number, number];

  /** Деталь, которая ездит вместе со стенкой. */
  private pin(h: Hinge, o: T.Object3D) {
    const g = this.hinge[h];
    o.position.sub(g.position);
    g.add(o);
  }

  private cut(src: T.Mesh, dome: boolean, zb: number) {
    const g = src.geometry as T.BufferGeometry,
      p = g.getAttribute('position'),
      idx = g.index!,
      bit = new Uint8Array(p.count),
      v = new T.Vector3(),
      m = new T.Matrix4().compose(src.position, src.quaternion, src.scale),
      out = m.clone().invert();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      if (v.z < zb - 0.0004) {
        // товар глубже коробки: то, что торчит сквозь зад, прячем в толщину картона
        v.z = zb + 0.0002;
        const q = v.clone().applyMatrix4(out);
        p.setXYZ(i, q.x, q.y, q.z);
        p.needsUpdate = true;
        continue;
      }
      bit[i] = (v.x < -0.0836 ? 1 : 0) | (v.x > 0.0836 ? 2 : 0) | (v.z > zb - 0.0004 && v.z < zb + 0.0014 ? 4 : 0) | ((dome ? v.z > -0.0014 : v.z > 0.0366 && v.z < 0.0386) ? 8 : 0) | (v.y < 0.0022 ? 16 : 0);
    }
    const lists: number[][] = [[], [], [], [], [], []],
      order = [1, 2, 4, 8, 16];
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t),
        b = idx.getX(t + 1),
        c = idx.getX(t + 2),
        all = bit[a]! & bit[b]! & bit[c]!,
        k = order.findIndex((q) => all & q);
      lists[k < 0 ? 5 : k]!.push(a, b, c);
    }
    const to: (Hinge | null)[] = ['left', 'right', 'back', 'front', 'floor', null];
    lists.forEach((list, k) => {
      if (!list.length) return;
      const q = new T.BufferGeometry();
      for (const n of Object.keys(g.attributes)) q.setAttribute(n, g.attributes[n]!);
      q.setIndex(p.count > 65535 ? new T.Uint32BufferAttribute(list, 1) : new T.Uint16BufferAttribute(list, 1));
      const x = new T.Mesh(q, this.mat);
      x.position.copy(src.position);
      x.quaternion.copy(src.quaternion);
      x.scale.copy(src.scale);
      // части двигаются далеко от своих мест, а рамка геометрии считана по целой коробке
      x.frustumCulled = false;
      const h = to[k];
      if (h) this.pin(h, x);
      else {
        x.position.sub(this.inner.position);
        this.inner.add(x);
      }
      this.parts.push(x);
    });
  }

  private split(on: boolean) {
    if (this.whole) this.whole.visible = !on;
    for (const p of this.parts) p.visible = on;
  }

  /** Оборот с составом один на все коробки: приклеиваем к той, что в руках. */
  dress() {
    const b = this.back,
      g = this.hinge.back;
    b.position.set(this.backAt[0], this.backAt[1], this.backAt[2]).sub(g.position);
    b.rotation.set(0, Math.PI, 0);
    b.visible = true;
    g.add(b);
  }

  open(lid: number, front: number, left: number, right: number, back: number) {
    this.split(front !== 0 || left !== 0 || right !== 0 || back !== 0 || this.shrunk);
    if (this.lid) this.lid.rotation.x = lid;
    this.hinge.front.rotation.x = front;
    this.hinge.left.rotation.z = left;
    this.hinge.right.rotation.z = -right;
    this.hinge.back.rotation.x = -back;
  }
  private shrunk = false;

  goods(k: number) {
    this.shrunk = k < 1;
    this.inner.visible = k > 0.01;
    this.inner.scale.setScalar(Math.max(0.01, k));
  }
}

/** Белая коробка гостя: шесть листов картона на сгибах, всё считает вершинный шейдер. На лице то, что гость печатает. */
export class Blank implements Carton {
  readonly root = new T.Group();
  readonly on: T.IUniform<number> = { value: 1 };
  readonly lift: T.IUniform<number> = { value: 0 };
  private readonly wall = new T.Vector4();
  private readonly lidA: T.IUniform<number> = { value: 0 };
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tex: T.CanvasTexture;
  private seen = '';

  constructor() {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 488;
    this.ctx = c.getContext('2d')!;
    this.tex = new T.CanvasTexture(c);
    this.tex.colorSpace = T.NoColorSpace;
    this.tex.anisotropy = 4;
    const w = BOX.w / 2,
      h = BOX.h,
      d = 0.038;
    // лист: углы по порядку, нормаль и номер. 0 перед, 1 зад, 2 лево, 3 право, 4 крышка, 5 дно
    const faces: [number[][], number[]][] = [
      [
        [
          [-w, 0, d],
          [w, 0, d],
          [w, h, d],
          [-w, h, d],
        ],
        [0, 0, 1],
      ],
      [
        [
          [w, 0, -d],
          [-w, 0, -d],
          [-w, h, -d],
          [w, h, -d],
        ],
        [0, 0, -1],
      ],
      [
        [
          [-w, 0, -d],
          [-w, 0, d],
          [-w, h, d],
          [-w, h, -d],
        ],
        [-1, 0, 0],
      ],
      [
        [
          [w, 0, d],
          [w, 0, -d],
          [w, h, -d],
          [w, h, d],
        ],
        [1, 0, 0],
      ],
      [
        [
          [-w, h, d],
          [w, h, d],
          [w, h, -d],
          [-w, h, -d],
        ],
        [0, 1, 0],
      ],
      [
        [
          [-w, 0, -d],
          [w, 0, -d],
          [w, 0, d],
          [-w, 0, d],
        ],
        [0, -1, 0],
      ],
    ];
    const pos: number[] = [],
      nor: number[] = [],
      uv: number[] = [],
      id: number[] = [],
      ix: number[] = [];
    faces.forEach(([q, n], i) => {
      q.forEach((v, k) => {
        pos.push(...v);
        nor.push(...n);
        uv.push(k === 1 || k === 2 ? 1 : 0, k > 1 ? 1 : 0);
        id.push(i);
      });
      const b = i * 4;
      ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('face', new T.Float32BufferAttribute(id, 1));
    g.setIndex(ix);
    const m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        side: T.DoubleSide,
        vertexShader: /* glsl */ `in float face; out vec2 vUv; out vec3 vN, vV; flat out float vF; uniform vec4 wall; uniform float lid;
void rx(inout vec3 p, inout vec3 n, vec3 o, float a) { float c = cos(a), s = sin(a); p -= o; p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z) + o; n = vec3(n.x, c * n.y - s * n.z, s * n.y + c * n.z); }
void rz(inout vec3 p, inout vec3 n, vec3 o, float a) { float c = cos(a), s = sin(a); p -= o; p = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z) + o; n = vec3(c * n.x - s * n.y, s * n.x + c * n.y, n.z); }
void main() {
  vec3 p = position, n = normal; vUv = uv; vF = face;
  if (face < .5) rx(p, n, vec3(0., 0., ${d}), wall.x);
  else if (face < 1.5) rx(p, n, vec3(0., 0., -${d}), -wall.w);
  else if (face < 2.5) rz(p, n, vec3(-${w}, 0., 0.), wall.y);
  else if (face < 3.5) rz(p, n, vec3(${w}, 0., 0.), -wall.z);
  else if (face < 4.5) { rx(p, n, vec3(0., ${h}, -${d}), lid); rx(p, n, vec3(0., 0., -${d}), -wall.w); }
  vec4 w = modelMatrix * vec4(p, 1.); vN = mat3(modelMatrix) * n; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`,
        fragmentShader: /* glsl */ `in vec2 vUv; in vec3 vN, vV; flat in float vF; out vec4 o; uniform sampler2D map; uniform float on, lift; ${paper}
void main() {
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec2 e = min(vUv, 1. - vUv); float seam = 1. - .22 * smoothstep(.014, .0, min(e.x, e.y));
  vec3 c = vF < .5 && gl_FrontFacing ? texture(map, vUv).rgb : gl_FrontFacing ? vec3(.93, .915, .875) : vec3(.80, .73, .62);
  // клеевой язычок сбоку и вырез под палец на крышке
  if (vF > 3.5 && vF < 4.5 && gl_FrontFacing) c *= 1. - .5 * smoothstep(.10, .085, length((vUv - vec2(.5, .02)) * vec2(1., .45)));
  o = vec4(paper(c * seam, N, normalize(vV), on, lift), 1.);
}`,
        uniforms: { map: { value: this.tex }, on: this.on, lift: this.lift, wall: { value: this.wall }, lid: this.lidA },
      }),
    );
    m.frustumCulled = false;
    this.root.add(m);
  }

  /** Лицо: белый картон, название гостя, коралловый круг с номером. */
  write(text: string, foot: string) {
    const key = `${text}|${foot}`;
    if (key === this.seen) return;
    this.seen = key;
    const x = this.ctx,
      W = 384,
      H = 488;
    x.fillStyle = '#f4f0e6';
    x.fillRect(0, 0, W, H);
    x.fillStyle = '#e8432b';
    x.fillRect(0, 0, W, 12);
    x.beginPath();
    x.arc(W / 2, 318, 116, 0, 7);
    x.fill();
    x.fillStyle = '#f4f0e6';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = "800 190px Sofia, 'Arial Narrow', sans-serif";
    x.fillText('32', W / 2, 330);
    x.fillStyle = '#17150f';
    // название в одну или две строки, как можно крупнее
    const words = text.split(' ').filter(Boolean),
      room = W - 44;
    let best = { size: 0, lines: [text] };
    for (let k = 1; k <= words.length; k++) {
      const lines = k === words.length ? [words.join(' ')] : [words.slice(0, k).join(' '), words.slice(k).join(' ')];
      x.font = "800 100px Sofia, 'Arial Narrow', sans-serif";
      const wide = Math.max(...lines.map((l) => x.measureText(l).width)),
        size = Math.min((100 * room) / wide, lines.length > 1 ? 88 : 128);
      if (size * (lines.length > 1 ? 1.25 : 1) > best.size * (best.lines.length > 1 ? 1.25 : 1)) best = { size, lines };
    }
    x.font = `800 ${best.size}px Sofia, 'Arial Narrow', sans-serif`;
    x.textAlign = 'left';
    x.textBaseline = 'alphabetic';
    const step = best.size * 0.84,
      top = 112 + (best.lines.length === 1 ? best.size * 0.36 : -step * 0.5 + best.size * 0.36);
    best.lines.forEach((l, i) => x.fillText(l, 22, top + i * step));
    x.font = '600 17px Golos, sans-serif';
    x.fillText(foot, 22, H - 18);
    this.tex.needsUpdate = true;
  }

  open(lid: number, front: number, left: number, right: number, back: number) {
    this.wall.set(front, left, right, back);
    this.lidA.value = lid;
  }

  goods() {
    // внутри белой коробки пока ничего нет
  }
}

export interface Facts {
  no: number;
  stack: readonly string[];
  state: string;
  /** подписи: состав, состояние, строка внизу */
  words: readonly [string, string, string];
}

/** Оборот коробки. Один холст на всех: в руках всегда одна коробка. */
export class Back {
  readonly mesh: T.Mesh<T.PlaneGeometry, Board>;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tex: T.CanvasTexture;

  constructor() {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 608;
    this.ctx = c.getContext('2d')!;
    this.tex = new T.CanvasTexture(c);
    this.tex.colorSpace = T.NoColorSpace;
    this.tex.anisotropy = 4;
    const m = board();
    m.uniforms.map.value = this.tex;
    this.mesh = new T.Mesh(new T.PlaneGeometry(0.15, 0.19), m);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  write(f: Facts) {
    const x = this.ctx,
      W = 480,
      H = 608,
      ink = '#17150f';
    x.fillStyle = '#f4efe3';
    x.fillRect(0, 0, W, H);
    x.strokeStyle = ink;
    x.lineWidth = 3;
    x.strokeRect(10, 10, W - 20, H - 20);
    x.fillStyle = ink;
    x.textAlign = 'left';
    x.textBaseline = 'alphabetic';
    x.font = "800 72px Sofia, 'Arial Narrow', sans-serif";
    x.fillText(f.words[0], 30, 82);
    x.fillRect(30, 98, W - 60, 9);
    let y = 142;
    const gap = Math.min(40, 236 / f.stack.length);
    x.font = `600 ${Math.min(29, gap * 0.76)}px Golos, sans-serif`;
    for (const s of f.stack.slice(0, 8)) {
      let t = s;
      while (x.measureText(t).width > W - 60) t = `${t.slice(0, -2)}…`;
      x.fillText(t, 30, y);
      x.fillRect(30, y + 10, W - 60, 1);
      y += gap;
    }
    x.fillRect(30, 398, W - 60, 5);
    x.font = '500 19px Golos, sans-serif';
    x.fillText(f.words[1], 30, 428);
    x.font = '700 27px Golos, sans-serif';
    // состояние переносим по словам
    let line = '',
      at = 462;
    for (const w of f.state.split(' ')) {
      const next = line ? `${line} ${w}` : w;
      if (x.measureText(next).width > W - 60 && line) {
        x.fillText(line, 30, at);
        at += 31;
        line = w;
      } else line = next;
    }
    x.fillText(line, 30, at);
    // полосы из номера: просто рисунок, как на любой коробке
    let bx = 30,
      seed = f.no * 7919;
    while (bx < 270) {
      seed = (seed * 48271) % 2147483647;
      const w = 2 + (seed % 5);
      x.fillRect(bx, 512, w, 52);
      bx += w + 2 + (seed % 7) * 0.6;
    }
    x.font = "800 92px Sofia, 'Arial Narrow', sans-serif";
    x.textAlign = 'right';
    x.fillText(String(f.no), W - 30, 566);
    x.textAlign = 'left';
    x.font = '500 16px Golos, sans-serif';
    x.fillText(f.words[2], 30, 588);
    this.tex.needsUpdate = true;
  }
}

/** Обложка комнаты: у настоящей комнаты нет наружных стен, поэтому снаружи её держит картонный короб с кантом. */
export class Sleeve {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;

  constructor() {
    const pos: number[] = [],
      nor: number[] = [],
      rim: number[] = [],
      ix: number[] = [],
      // метры комнаты: ширина 1, растягивается по месту; t толщина картона
      H = 2.95,
      D = 4.04,
      quad = (a: number[], b: number[], c: number[], d: number[], n: number[], r: number) => {
        const k = pos.length / 3;
        for (const v of [a, b, c, d]) {
          pos.push(...v);
          nor.push(...n);
          rim.push(r);
        }
        ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
      };
    const L = -0.5,
      R = 0.5,
      T0 = H + 0.05,
      B = -0.05;
    // бока и верх вынесены на толщину картона, x растягивает масштаб, поэтому запас считаем в шейдере
    quad([L, B, -D], [L, B, 0.02], [L, T0, 0.02], [L, T0, -D], [-1, 0, 0], 0);
    quad([R, B, 0.02], [R, B, -D], [R, T0, -D], [R, T0, 0.02], [1, 0, 0], 0);
    quad([L, T0, 0.02], [R, T0, 0.02], [R, T0, -D], [L, T0, -D], [0, 1, 0], 0);
    quad([L, B, -D], [R, B, -D], [R, B, 0.02], [L, B, 0.02], [0, -1, 0], 0);
    quad([R, B, -D], [L, B, -D], [L, T0, -D], [R, T0, -D], [0, 0, -1], 0);
    // кант по фасаду: rim несёт сдвиг внутрь
    quad([L, B, 0.02], [R, B, 0.02], [R, 0, 0.02], [L, 0, 0.02], [0, 0, 1], 1);
    quad([L, H, 0.02], [R, H, 0.02], [R, T0, 0.02], [L, T0, 0.02], [0, 0, 1], 1);
    quad([L, B, 0.02], [L, B, 0.02], [L, T0, 0.02], [L, T0, 0.02], [0, 0, 1], 2);
    quad([R, B, 0.02], [R, B, 0.02], [R, T0, 0.02], [R, T0, 0.02], [0, 0, 1], 3);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('rim', new T.Float32BufferAttribute(rim, 1));
    const side = new Float32Array(pos.length / 3);
    for (let i = 0; i < side.length; i++) side[i] = i % 4 === 1 || i % 4 === 2 ? 1 : 0;
    g.setAttribute('edge', new T.BufferAttribute(side, 1));
    g.setIndex(ix);
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        vertexShader: /* glsl */ `in float rim, edge; out vec3 vN, vV; flat out float vR; uniform float wide;
void main() { vec3 p = position; float t = .05; p.x = p.x * wide + sign(p.x) * t; if (rim > 2.5) p.x -= edge < .5 ? t : 0.; else if (rim > 1.5) p.x += edge > .5 ? t : 0.; vR = rim; vec4 w = modelMatrix * vec4(p, 1.); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `in vec3 vN, vV; flat in float vR; out vec4 o; uniform vec3 paint; uniform float on; ${paper} void main() { vec3 c = vR > .5 ? vec3(.88, .80, .68) : paint; o = vec4(paper(c, normalize(vN), normalize(vV), on, 0.), 1.); }`,
        uniforms: { paint: { value: new T.Vector3(1, 1, 1) }, wide: { value: 4 }, on: { value: 1 } },
      }),
    );
    this.mesh.frustumCulled = false;
  }

  set(hex: string, wide: number) {
    (this.mesh.material.uniforms.paint!.value as T.Vector3).copy(rgb(hex, 0.86));
    this.mesh.material.uniforms.wide!.value = wide;
  }
}

/** Свет из раскрытой коробки: мягкий столб цвета картона. */
export class Shine {
  readonly mesh: T.Mesh<T.CylinderGeometry, T.ShaderMaterial>;

  constructor() {
    this.mesh = new T.Mesh(
      new T.CylinderGeometry(0.23, 0.07, 0.42, 28, 1, true).translate(0, 0.21, 0),
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        vertexShader: vert,
        fragmentShader: `in vec2 vUv; in vec3 vN, vV; out vec4 o; uniform vec3 paint; uniform float k; void main() { float e = abs(dot(normalize(vN), normalize(vV))), h = 1. - vUv.y; o = vec4(paint * e * sqrt(e) * h * h * k, 1.); }`,
        uniforms: { paint: { value: new T.Vector3(1, 1, 1) }, k: { value: 0 } },
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  paint(hex: string) {
    (this.mesh.material.uniforms.paint!.value as T.Vector3).copy(rgb(hex, 0.8)).addScalar(0.2);
  }

  set(k: number) {
    this.mesh.visible = k > 0.004;
    this.mesh.material.uniforms.k!.value = k;
  }
}

/** Пыль из щели лотка и лампа внутри него: удар видно, даже когда сама коробка за дверцей. */
export class Dust {
  readonly points: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  readonly lamp: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  private t = 9;
  private lit = 0;

  constructor(count: number) {
    const g = new T.BufferGeometry(),
      s = new Float32Array(count * 4),
      p = new Float32Array(count * 3);
    for (let i = 0; i < s.length; i++) s[i] = Math.random();
    g.setAttribute('position', new T.BufferAttribute(p, 3));
    g.setAttribute('seed', new T.BufferAttribute(s, 4));
    this.points = new T.Points(
      g,
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { t: { value: 0 }, power: { value: 1 }, px: { value: 1 } },
        vertexShader: /* glsl */ `in vec4 seed; out float vA; uniform float t, power, px;
void main() { float k = (1. - exp(-3. * t)) / 3., life = .7 + .7 * seed.w; vec3 v = vec3((seed.x - .5) * .34, -.05 + .2 * seed.y, .16 + .4 * seed.z) * power, p = vec3(mix(-.36, .16, fract(seed.x * 7.3)), .302, .012) + v * k - vec3(0., .05 * t * t, 0.);
  vA = smoothstep(0., .05, t) * smoothstep(life, life * .35, t); vec4 q = viewMatrix * modelMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = px * (2.4 + 3.2 * seed.y) * (1. + 1.4 * t); }`,
        fragmentShader: `in float vA; out vec4 o; void main() { float r = length(gl_PointCoord - .5); o = vec4(vec3(1., .86, .66) * .34 * vA * smoothstep(.5, .1, r), 1.); }`,
      }),
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.lamp = new T.Mesh(
      new T.PlaneGeometry(0.7, 0.3),
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        uniforms: { k: { value: 0 } },
        vertexShader: `out vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `in vec2 vUv; out vec4 o; uniform float k; void main() { vec2 q = (vUv - .5) * 2.; float a = smoothstep(1., .1, abs(q.x)) * smoothstep(1., .0, abs(q.y)); o = vec4(vec3(1., .72, .42) * a * a * k, 1.); }`,
      }),
    );
    this.lamp.position.set(-0.098, 0.372, -0.09);
    this.lamp.visible = false;
  }

  fire(power: number, px: number) {
    const u = this.points.material.uniforms;
    this.t = 0;
    u.power!.value = power;
    u.px!.value = px;
    this.points.visible = true;
  }

  /** open: лампа лотка горит, пока достают коробку */
  update(dt: number, open: number) {
    this.lit += (open - this.lit) * (1 - Math.exp(-(open > this.lit ? 16 : 5) * dt));
    this.lamp.visible = this.lit > 0.01;
    this.lamp.material.uniforms.k!.value = this.lit;
    if (!this.points.visible) return;
    this.t += dt;
    this.points.material.uniforms.t!.value = this.t;
    if (this.t > 1.5) this.points.visible = false;
  }
}

/** Монета Самандара: чеканная S, гурт с насечкой, золото живёт от поворота. */
export class Coin {
  readonly mesh: T.Mesh;

  constructor() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, 128, 128);
    g.filter = 'blur(1.5px)';
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(64, 64, 57, 0, Math.PI * 2);
    g.stroke();
    g.font = '900 84px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('S', 64, 68);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.NoColorSpace;
    const mat = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      vertexShader: `out vec2 vP; out vec3 vN, vV, vT; out float side;
        void main() { vP = position.xy / .034 + .5; side = 1. - abs(normal.z); vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * normal; vT = mat3(modelMatrix) * vec3(1., 0., 0.); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `in vec2 vP; in vec3 vN, vV, vT; in float side; out vec4 o; uniform sampler2D map;
        void main() {
          vec3 n = normalize(vN), v = normalize(vV), t = normalize(vT), b = cross(n, t);
          float h = texture(map, vP).r, e = .012;
          vec2 d = vec2(texture(map, vP + vec2(e, 0.)).r - texture(map, vP - vec2(e, 0.)).r, texture(map, vP + vec2(0., e)).r - texture(map, vP - vec2(0., e)).r) * (1. - side);
          n = normalize(n - (t * d.x + b * d.y) * .55);
          float rib = side * (.5 + .5 * sin(atan(vP.y - .5, vP.x - .5) * 70.));
          vec3 l = normalize(vec3(-.35, .8, .7)), r = reflect(-v, n);
          float k = .3 + .7 * max(dot(n, l), 0.), s = pow(max(dot(r, l), 0.), 24.), sky = smoothstep(-.2, .9, r.y);
          vec3 c = mix(vec3(.34, .17, .035), vec3(1., .7, .24), k * .6 + sky * .4) * (.86 + .14 * h) * (1. - .45 * rib) + vec3(1., .88, .6) * s * 1.1;
          o = vec4(c, 1.);
        }`,
      uniforms: { map: { value: tex } },
    });
    this.mesh = new T.Mesh(new T.CylinderGeometry(0.017, 0.017, 0.0026, 48).rotateX(Math.PI / 2), mat);
    this.mesh.visible = false;
  }
}
