import * as T from 'three';
import { POOL, type Basin } from './basin.ts';
import { smooth } from './camera.ts';
import { PAPER, paperMaterial } from './lab.ts';

const U = 24,
  V = 32,
  N = (U + 1) * (V + 1);

/** Какой кусок кадра печатать: комнаты стоят справа, поэтому режем по предмету. x, y и ширина в долях кадра. */
const CROP: Record<string, readonly [number, number, number]> = {
  meeting: [0.44, 0.13, 0.52],
  steps: [0.1, 0.1, 0.52],
  crew: [0.28, 0.28, 0.42],
  softly: [0.44, 0.13, 0.52],
  house: [0.32, 0.08, 0.58],
  button: [0.44, 0.17, 0.52],
  server: [0.62, 0.12, 0.38],
  yours: [0.32, 0.08, 0.58],
};

export interface Ask {
  /** короткий ответ крупно */
  text: string;
  /** вопрос мелкой строкой */
  q?: string;
  /** имя кадра из public/still */
  pic?: string;
}

export type Pose = Float32Array;
export const pose = (): Pose => new Float32Array(N * 3);

/** Один лист бумаги: рисунок, карта проявления и форма. Всё заводится один раз и потом переиспользуется. */
export class Print {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  ask: Ask = { text: '' };
  /** насколько проявился в среднем, 0..1 */
  done = 0;
  /** засветили: лист чернеет */
  fog = 0;
  /** сам дальше этого не проявляется, только от волн: на первом листе вопрос проступает наполовину */
  cap = 1;
  /** качание на верёвке */
  a = 0;
  v = 0;
  /** место на верёвке: 0 ближнее */
  slot = -1;
  busy = false;
  readonly pose = pose();
  private readonly d = new Float32Array(N);
  private readonly bytes = new Uint8Array(N);
  private readonly dev: T.DataTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tex: T.CanvasTexture;
  private readonly normal: T.BufferAttribute;
  private readonly at: T.BufferAttribute;
  private job = 0;

  constructor(side: number) {
    const c = document.createElement('canvas');
    c.width = side;
    c.height = side * 1.25;
    this.ctx = c.getContext('2d')!;
    this.tex = new T.CanvasTexture(c);
    this.tex.colorSpace = T.NoColorSpace;
    this.tex.minFilter = T.LinearMipmapLinearFilter;
    this.tex.anisotropy = 8;
    // строки карты идут по ширине листа, поэтому её u и v совпадают с листом
    this.dev = new T.DataTexture(this.bytes, U + 1, V + 1, T.RedFormat, T.UnsignedByteType);
    this.dev.minFilter = this.dev.magFilter = T.LinearFilter;
    this.dev.unpackAlignment = 1;
    this.dev.needsUpdate = true;
    const g = new T.BufferGeometry(),
      uv = new Float32Array(N * 2),
      ix: number[] = [];
    for (let v = 0, i = 0; v <= V; v++)
      for (let u = 0; u <= U; u++, i++) {
        uv[i * 2] = u / U;
        uv[i * 2 + 1] = v / V;
        if (u < U && v < V) ix.push(i, i + 1, i + U + 1, i + 1, i + U + 2, i + U + 1);
      }
    g.setAttribute('position', (this.at = new T.BufferAttribute(this.pose, 3).setUsage(T.DynamicDrawUsage)));
    g.setAttribute('normal', (this.normal = new T.BufferAttribute(new Float32Array(N * 3), 3).setUsage(T.DynamicDrawUsage)));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(ix);
    this.mesh = new T.Mesh(g, paperMaterial(this.tex, this.dev));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Чистый лист с новым рисунком внутри. */
  load(ask: Ask, base: string) {
    this.ask = ask;
    this.done = this.fog = this.a = this.v = 0;
    this.slot = -1;
    this.busy = true;
    this.cap = ask.pic || ask.q ? 1 : 0.5;
    this.d.fill(0);
    this.bytes.fill(0);
    this.dev.needsUpdate = true;
    this.paint(null);
    const job = ++this.job;
    if (!ask.pic) return;
    const i = new Image();
    i.src = `${base}still/${ask.pic}.webp`;
    void i
      .decode()
      .then(() => job === this.job && this.paint(i))
      .catch(() => {});
  }

  free() {
    this.busy = this.mesh.visible = false;
    this.slot = -1;
    this.job++;
  }

  private paint(img: HTMLImageElement | null) {
    const x = this.ctx,
      w = x.canvas.width,
      h = x.canvas.height,
      k = w / 512,
      { text, q, pic } = this.ask,
      m = 28 * k,
      font = (s: number, weight = 800) => `${weight} ${s}px Sofia, 'Arial Narrow', sans-serif`;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, w, h);
    x.textBaseline = 'alphabetic';
    if (text.length < 3) {
      // первый лист: один знак во всю бумагу
      const g = x.createRadialGradient(w * 0.5, h * 0.42, w * 0.1, w * 0.5, h * 0.5, w * 0.85);
      g.addColorStop(0, '#2c2c2c');
      g.addColorStop(1, '#050505');
      x.fillStyle = g;
      x.fillRect(m, m, w - m * 2, h - m * 2);
      x.fillStyle = '#fff';
      x.textAlign = 'center';
      x.font = font(560 * k);
      x.fillText(text, w / 2, h * 0.5 + 200 * k);
      this.tex.needsUpdate = true;
      return;
    }
    const pw = w - m * 2,
      ph = pic ? pw * 0.8 : 0;
    if (pic) {
      x.fillStyle = '#4a4a4a';
      x.fillRect(m, m, pw, ph);
      if (img) {
        const [cx, cy, cw] = CROP[pic] ?? [0.3, 0.15, 0.5],
          iw = img.naturalWidth,
          sw = cw * iw,
          sh = Math.min(sw * 0.8, img.naturalHeight * (1 - cy));
        x.drawImage(img, cx * iw, cy * img.naturalHeight, sw, sh, m, m, pw, ph);
        // бумага темнее экрана, поэтому печатаем кадр светлее
        x.globalCompositeOperation = 'lighter';
        x.globalAlpha = 0.6;
        x.drawImage(img, cx * iw, cy * img.naturalHeight, sw, sh, m, m, pw, ph);
        x.globalAlpha = 1;
        x.globalCompositeOperation = 'source-over';
      }
    }
    x.textAlign = 'left';
    x.fillStyle = '#3a3a3a';
    const qs = 31 * k,
      y0 = m + ph + (pic ? 40 * k : 34 * k);
    if (q) {
      x.font = `600 ${qs}px Golos, sans-serif`;
      let line = q;
      while (x.measureText(line).width > pw && line.length > 4) line = `${line.slice(0, -2).trimEnd()}…`;
      x.fillText(line, m, y0);
    }
    // ответ занимает всё, что осталось, не больше трёх строк
    const top = q ? y0 + 16 * k : m + ph + 14 * k,
      room = h - top - m * 0.7,
      words = text.split(/\s+/);
    let size = 210 * k,
      lines: string[] = [];
    for (; size > 30 * k; size -= 3 * k) {
      x.font = font(size);
      lines = [''];
      for (const s of words) {
        const last = lines[lines.length - 1]!,
          add = last ? `${last} ${s}` : s;
        if (last && x.measureText(add).width > pw) lines.push(s);
        else lines[lines.length - 1] = add;
      }
      if (lines.every((l) => x.measureText(l).width <= pw) && lines.length * size * 0.86 <= room) break;
    }
    x.fillStyle = '#000';
    lines.forEach((l, i) => x.fillText(l, m, top + size * 0.76 + i * size * 0.86));
    this.tex.needsUpdate = true;
  }

  get blank() {
    return !this.ask.q && !this.ask.pic;
  }
  /** проявлен, и его можно вешать */
  get ready() {
    return this.done > 0.955 && this.fog === 0 && !this.blank;
  }

  /** Проявление: сам по себе лист готов за пять с половиной секунд, а где вода движется, там быстрее. */
  soak(dt: number, w: Basin, still: boolean) {
    const { d, bytes, pose: p, cap } = this;
    if (this.done > 0.999) return;
    let sum = 0;
    for (let i = 0; i < N; i++) {
      const slow = d[i]! < cap ? 1 / 5.5 : 0,
        k = still ? 4 : Math.min(0.95, slow + 26 * w.flow(p[i * 3]!, p[i * 3 + 2]!));
      d[i] = Math.min(1, d[i]! + dt * k);
      sum += d[i]!;
      bytes[i] = d[i]! * 255;
    }
    this.done = sum / N;
    this.dev.needsUpdate = true;
  }

  /** Лежит под самой водой и колышется вместе с ней: два угла чуть подняты. */
  float(out: Pose, w: Basin, y = 0, turn = -0.045) {
    const c = Math.cos(turn),
      s = Math.sin(turn);
    for (let v = 0, i = 0; v <= V; v++)
      for (let u = 0; u <= U; u++, i += 3) {
        const a = (u / U) * 2 - 1,
          b = (v / V) * 2 - 1,
          px = (a * PAPER.w) / 2,
          pz = (-b * PAPER.h) / 2,
          x = px * c + pz * s + 0.004,
          z = -px * s + pz * c + 0.004,
          r = Math.max(0, (a * 0.75 + b * 0.75 - 0.72) / 0.78),
          l = Math.max(0, (-a * 0.8 - b * 0.7 - 0.8) / 0.7);
        out[i] = x;
        out[i + 1] = POOL.level + y + Math.min(-0.0012, -0.0078 + 0.0016 * Math.sin(a * 1.7 + 1) * Math.cos(b * 1.3) + 0.0058 * r * Math.sqrt(r) + 0.0025 * l * Math.sqrt(l)) + w.at(x, z) * 0.8;
        out[i + 2] = z;
      }
  }

  /** Висит на двух прищепках: верх между ними чуть провис, низ завёрнут, всё качается вокруг верёвки. */
  hang(out: Pose, x0: number, y0: number, z0: number, sway: number) {
    const k = PAPER.hung,
      c = Math.cos(sway),
      s = Math.sin(sway);
    for (let v = 0, i = 0; v <= V; v++)
      for (let u = 0; u <= U; u++, i += 3) {
        const a = (u / U) * 2 - 1,
          t = 1 - v / V,
          drop = t * PAPER.h * k + 0.0035 * (1 - a * a) * (1 - t) - 0.012,
          curl = 0.012 * t * t + 0.006 * (1 - a * a) * t - 0.004 * a * t;
        out[i] = x0 + (a * PAPER.w * k) / 2 + 0.003 * t * a;
        out[i + 1] = y0 - drop * c - curl * s;
        out[i + 2] = z0 + curl * c - drop * s;
      }
  }

  /** Смешать две позы: верх листа уходит первым, низ ещё тянется за водой. */
  blend(a: Pose, b: Pose, t: number, lag: number, dx = 0, dy = 0, dz = 0) {
    const p = this.pose;
    for (let v = 0, i = 0; v <= V; v++) {
      const from = (1 - v / V) * lag,
        k = smooth((t - from) / (1 - lag));
      for (let u = 0; u <= U; u++, i += 3) {
        p[i] = a[i]! + (b[i]! - a[i]!) * k + dx;
        p[i + 1] = a[i + 1]! + (b[i + 1]! - a[i + 1]!) * k + dy;
        p[i + 2] = a[i + 2]! + (b[i + 2]! - a[i + 2]!) * k + dz;
      }
    }
  }

  /** Форма поменялась: нормали по соседям на сетке. */
  settle() {
    const p = this.pose,
      n = this.normal.array as Float32Array,
      R = (U + 1) * 3;
    for (let v = 0, i = 0; v <= V; v++)
      for (let u = 0; u <= U; u++, i += 3) {
        const l = u ? i - 3 : i,
          r = u < U ? i + 3 : i,
          b = v ? i - R : i,
          t = v < V ? i + R : i,
          ax = p[r]! - p[l]!,
          ay = p[r + 1]! - p[l + 1]!,
          az = p[r + 2]! - p[l + 2]!,
          bx = p[t]! - p[b]!,
          by = p[t + 1]! - p[b + 1]!,
          bz = p[t + 2]! - p[b + 2]!,
          x = ay * bz - az * by,
          y = az * bx - ax * bz,
          z = ax * by - ay * bx,
          q = 1 / Math.max(1e-9, Math.sqrt(x * x + y * y + z * z));
        n[i] = x * q;
        n[i + 1] = y * q;
        n[i + 2] = z * q;
      }
    this.normal.needsUpdate = this.at.needsUpdate = true;
  }

  /** Точка листа по его долям: за неё берут щипцы, с неё капает. */
  point(u: number, v: number, out: T.Vector3) {
    const i = (Math.round(v * V) * (U + 1) + Math.round(u * U)) * 3;
    return out.set(this.pose[i]!, this.pose[i + 1]!, this.pose[i + 2]!);
  }
}

/** Поза в руке щипцов: снята с модели, у неё порядок точек свой, u*33+v, и сантиметры лежат по-блендеровски. */
export const held = (up: readonly (readonly number[])[]): Pose => {
  const out = pose();
  for (let v = 0, i = 0; v <= V; v++)
    for (let u = 0; u <= U; u++, i += 3) {
      const q = up[u * (V + 1) + v]!;
      out[i] = q[0]!;
      out[i + 1] = q[2]!;
      out[i + 2] = -q[1]!;
    }
  return out;
};
