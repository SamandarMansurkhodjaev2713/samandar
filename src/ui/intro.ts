import type { Take } from '../world/take.ts';
import type { World } from '../world/world.ts';
import { CONTOUR, GAP, TAKE, wide } from './contour.ts';
import { calm, make, tween, wait } from './dom.ts';

const DONE = 'samandar:intro',
  WORD = 'SAMANDAR',
  RED = '#ff5a3f',
  TAU = Math.PI * 2;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const out = (t: number) => 1 - (1 - t) ** 3;

/** Один контур на экране: точки по две, длина пути. bend: насколько точку отвела рука. */
interface Loop {
  p: Float32Array;
  bend: Float32Array;
  to: Float32Array;
  len: number;
}
interface Mark {
  loops: Loop[];
  /** нарисовано 0..1, вспышка от удара, буква уже упала */
  draw: number;
  flash: number;
  hit: boolean;
}

/** Вступление: лазер чертит в темноте имя ровно там, где встанут буквы, потом чертёж становится вещью. Контур замыкается, только когда его часть сайта загружена. */
export class Intro {
  readonly short = sessionStorage.getItem(DONE) !== null;
  private readonly hero: boolean;
  private readonly el = make('div');
  private readonly cv = document.createElement('canvas');
  private readonly c = this.cv.getContext('2d')!;
  private readonly text: { of: string };
  private readonly num: HTMLElement;
  private marks: Mark[] = [];
  private readonly born = performance.now();
  private share = 0;
  private last = this.born;
  private fast = false;
  private over = false;
  private skip: (() => void) | null = null;
  private readonly hand = { x: -999, y: -999, at: -9 };
  private base: [number, number, number, number] = [0, 0, 0, 0];
  private high: [number, number, number, string] = [0, 0, 0, ''];

  constructor(text: { load: string; of: string; skip: string; flat: string }, hero: boolean) {
    this.hero = hero;
    this.text = text;
    this.el.id = 'intro';
    this.cv.setAttribute('aria-hidden', 'true');
    if (!hero) this.el.append(make('i', 'h a'), make('i', 'h b'), make('i', 'ln'));
    else this.el.append(this.cv);
    const say = make('p', 'cap', `<span>${text.load}</span> <b></b>`),
      act = make('p', 'exit'),
      stop = make('button', 'ghost');
    this.num = say.querySelector('b')!;
    stop.textContent = text.skip;
    act.append(stop);
    this.el.append(say, act);
    document.body.append(this.el);
    setTimeout(() => this.el.classList.add('late'), 1000);
    setTimeout(() => {
      const a = document.createElement('a'),
        to = new URL(location.href);
      to.searchParams.set('flat', '');
      a.href = to.href;
      // настоящая загрузка страницы: роутер ссылки с target не перехватывает
      a.target = '_self';
      a.textContent = text.flat;
      act.prepend(a);
    }, 8000);
    addEventListener('resize', this.lay);
    for (const n of ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const) addEventListener(n, this.hurry, { passive: true });
    addEventListener('pointermove', this.feel, { passive: true });
    this.lay();
    this.progress(0);
    requestAnimationFrame(this.frame);
  }

  /** Гость не хочет ждать: касание, клавиша или колесо. */
  private readonly hurry = (e: Event) => {
    if (e.target instanceof Element && e.target.closest('#intro a')) return;
    if (e instanceof KeyboardEvent && (e.key === 'Tab' || e.metaKey || e.ctrlKey || e.altKey || e.key === 'Shift')) return;
    this.fast = true;
    this.skip?.();
  };

  private readonly feel = (e: PointerEvent) => {
    this.hand.x = e.clientX;
    this.hand.y = e.clientY;
    this.hand.at = performance.now();
  };

  /** Доля настоящих загрузок, которые уже закончились. */
  progress(v: number) {
    this.share = Math.max(this.share, v);
    const n = Math.floor(this.share * WORD.length + 0.001);
    this.num.textContent = this.text.of.replace('{n}', String(n)).replace('{all}', String(WORD.length));
    this.el.style.setProperty('--k', String(this.share));
  }

  /** Та же камера, что у сцены: контур ложится точно на будущую букву. */
  private readonly lay = () => {
    if (!this.hero) return;
    const W = innerWidth,
      H = innerHeight,
      dpr = Math.min(devicePixelRatio, 2),
      tall = W < H,
      asp = W / H;
    this.cv.width = Math.round(W * dpr);
    this.cv.height = Math.round(H * dpr);
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    let cx: number, cy: number, cz: number, fov: number, sx: number, sy: number;
    if (tall) ({ x: cx, y: cy, z: cz, fov, sx, sy } = TAKE.tall);
    else {
      const o = TAKE.wide,
        a = o.area,
        t = Math.tan((o.fov * Math.PI) / 360),
        d = Math.max(o.w / ((a.r - a.l) * asp) / (2 * t), o.h / (a.b - a.t) / (2 * t)),
        vh = 2 * t * d;
      cx = o.x + o.eye[0];
      cy = o.y + o.eye[1];
      cz = o.z + d;
      fov = o.fov;
      sx = a.l + a.r - 1 + (o.eye[0] / (vh * asp)) * 2;
      sy = 1 - (a.t + a.b) + (o.eye[1] / vh) * 2;
    }
    const f = 1 / Math.tan((fov * Math.PI) / 360),
      at = (x: number, y: number, z: number): [number, number] => [((((f / asp) * (x - cx)) / (cz - z) + sx) * 0.5 + 0.5) * W, (0.5 - ((f * (y - cy)) / (cz - z) + sy) * 0.5) * H];
    const full = [...WORD].reduce((s, ch) => s + wide(ch) + GAP, -GAP),
      big = Math.min(3.2, 17.2 / full);
    let x = 0;
    const was = this.marks;
    this.marks = [...WORD].map((ch, i) => {
      const w = wide(ch),
        mid = x + w / 2 - full / 2;
      x += w + GAP;
      const u = (mid + full / 2) / full,
        gx = tall ? -3 + 10.7 * u : mid * big,
        gz = tall ? -8.4 - 11.2 * u : -16.5 + 0.9 * ((mid * big) / 10) ** 2 + ((i * 37) % 7) * 0.014,
        r = tall ? Math.atan2(11.2, 10.7) : mid * big * 0.012;
      const put = (px: number, py: number) => at(gx + px * big * Math.cos(r), py * big, gz - px * big * Math.sin(r));
      if (i === 0) {
        const [a, b] = [put(-w / 2 - 0.09, 0), put(-w / 2 - 0.09, 1)];
        this.high = [a[0], a[1], b[1], `${big.toFixed(1).replace('.', document.documentElement.lang === 'en' ? '.' : ',')} ${document.documentElement.lang === 'en' ? 'm' : 'м'}`];
        const p = put(-w / 2 - 0.25, 0);
        this.base[0] = p[0];
        this.base[1] = p[1];
      }
      if (i === WORD.length - 1) {
        const p = put(w / 2 + 0.25, 0);
        this.base[2] = p[0];
        this.base[3] = p[1];
      }
      const loops = CONTOUR[ch]!.map((c): Loop => {
        // длинные отрезки режем: по ним побежит волна от руки
        const pts: number[] = [];
        let len = 0;
        for (let k = 0; k < c.length; k += 2) {
          const a = put(c[k]! / 1000, c[k + 1]! / 1000),
            m = (k + 2) % c.length,
            b = put(c[m]! / 1000, c[m + 1]! / 1000),
            d = Math.hypot(b[0] - a[0], b[1] - a[1]),
            n = Math.max(1, Math.round(d / 26));
          len += d;
          for (let q = 0; q < n; q++) pts.push(a[0] + ((b[0] - a[0]) * q) / n, a[1] + ((b[1] - a[1]) * q) / n);
        }
        return { p: new Float32Array(pts), bend: new Float32Array(pts.length), to: new Float32Array(pts.length), len };
      });
      const o = was[i];
      return { loops, draw: o?.draw ?? 0, flash: o?.flash ?? 0, hit: o?.hit ?? false };
    });
  };

  private readonly frame = (now: number) => {
    if (this.over) return;
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000)),
      t = (now - this.born) / 1000,
      n = Math.floor(this.share * WORD.length + 0.001);
    this.last = now;
    if (!this.hero) return;
    this.marks.forEach((m, i) => {
      const first = this.short || calm.matches ? 1 : 0.72 * out(clamp((t - 0.1 - i * 0.06) / 0.55));
      // последняя часть контура ждёт свою загрузку
      if (i < n && (first >= 0.72 || this.fast)) m.draw = Math.min(1, Math.max(m.draw, first) + dt / 0.42);
      else m.draw = Math.max(m.draw, Math.min(first, i < n ? 1 : 0.94));
      m.flash = Math.max(0, m.flash - dt / 0.4);
    });
    this.paint(t);
  };

  private paint(t: number) {
    const c = this.c,
      h = this.hand,
      since = (performance.now() - h.at) / 1000;
    c.clearRect(0, 0, innerWidth, innerHeight);
    c.globalCompositeOperation = 'lighter';
    c.lineJoin = c.lineCap = 'round';
    const k = out(clamp(t / 0.5)),
      left = this.marks.every((m) => m.hit) ? 0 : 1;
    if (left) {
      // пол и высота: обычные линии чертежа
      const [x0, y0, x1, y1] = this.base,
        [hx, h0, h1, label] = this.high;
      c.strokeStyle = 'rgba(244,241,234,.26)';
      c.lineWidth = 1;
      c.setLineDash([]);
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
      if (hx > 40) {
        const y = h0 + (h1 - h0) * k;
        c.moveTo(hx, h0);
        c.lineTo(hx, y);
        for (const e of [h0, y]) {
          c.moveTo(hx - 5, e + 5);
          c.lineTo(hx + 5, e - 5);
        }
      }
      c.stroke();
      if (hx > 40) {
        c.save();
        c.translate(hx - 9, (h0 + h1) / 2);
        c.rotate(-Math.PI / 2);
        c.fillStyle = `rgba(244,241,234,${0.72 * k})`;
        c.font = '500 14px Golos, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(label, 0, 0);
        c.restore();
      }
    }
    for (const m of this.marks) {
      const alpha = m.hit ? m.flash : 1;
      if (alpha <= 0.01 || m.draw <= 0) continue;
      const busy = m.draw < 1;
      for (const l of m.loops) {
        this.ring(l, h.x, h.y, since);
        const path = new Path2D(),
          q = l.to;
        path.moveTo(q[0]!, q[1]!);
        for (let i = 2; i < q.length; i += 2) path.lineTo(q[i]!, q[i + 1]!);
        path.closePath();
        c.setLineDash(busy ? [l.len * m.draw, l.len * 2] : []);
        c.strokeStyle = m.hit ? '#fff0dc' : RED;
        c.globalAlpha = alpha * 0.17;
        c.lineWidth = m.hit ? 13 : 7;
        c.stroke(path);
        c.globalAlpha = alpha;
        c.lineWidth = 1.6;
        c.stroke(path);
      }
      if (!busy) continue;
      // точка лазера и луч к ней от прибора под потолком
      const [x, y] = this.tip(m.loops[0]!, m.draw),
        j = m.draw > 0.7 ? 1.4 : 0;
      const px = x + Math.sin(t * 71 + x) * j,
        py = y + Math.cos(t * 63 + y) * j;
      c.setLineDash([]);
      const g = c.createLinearGradient(-40, -60, px, py);
      g.addColorStop(0, 'rgba(255,90,63,0)');
      g.addColorStop(1, 'rgba(255,90,63,.34)');
      c.globalAlpha = 1;
      c.strokeStyle = g;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-40, -60);
      c.lineTo(px, py);
      c.stroke();
      c.fillStyle = 'rgba(255,120,80,.25)';
      c.beginPath();
      c.arc(px, py, 9, 0, TAU);
      c.fill();
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(px, py, 2.2, 0, TAU);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  /** Линия под рукой отходит и звенит, как струна. */
  private ring(l: Loop, x: number, y: number, since: number) {
    for (let i = 0; i < l.p.length; i += 2) {
      const dx = l.p[i]! - x,
        dy = l.p[i + 1]! - y,
        d = Math.hypot(dx, dy),
        want = d < 60 && since < 0.06 ? (1 - d / 60) * 9 : 0;
      l.bend[i] = Math.max(want, l.bend[i]! * 0.93);
      const a = l.bend[i]! * (since < 0.06 ? 1 : Math.cos(since * 38));
      l.to[i] = l.p[i]! + (dx / (d || 1)) * a;
      l.to[i + 1] = l.p[i + 1]! + (dy / (d || 1)) * a;
    }
  }

  private tip(l: Loop, k: number): [number, number] {
    let rest = l.len * k;
    const p = l.p;
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length,
        d = Math.hypot(p[j]! - p[i]!, p[j + 1]! - p[i + 1]!);
      if (rest <= d) return [p[i]! + ((p[j]! - p[i]!) * rest) / (d || 1), p[i + 1]! + ((p[j + 1]! - p[i + 1]!) * rest) / (d || 1)];
      rest -= d;
    }
    return [p[0]!, p[1]!];
  }

  /** Ждём загрузку и пока замкнётся последний контур. */
  async count(ready: Promise<unknown>) {
    await ready;
    this.progress(1);
    if (this.fast || this.short || calm.matches) return;
    const left = 900 - (performance.now() - this.born);
    if (left > 0) await Promise.race([wait(left), new Promise<void>((r) => (this.skip = r))]);
    while (!this.fast && this.hero && this.marks.some((m) => m.draw < 1)) await wait(16);
    this.skip = null;
  }

  private end() {
    this.over = true;
    removeEventListener('resize', this.lay);
    removeEventListener('pointermove', this.feel);
    for (const n of ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const) removeEventListener(n, this.hurry);
    this.el.remove();
  }

  /** Мир готов. hero: буквы падают; короткое: одна вспышка лампы; на другой странице темнота расходится, как двери. */
  async play(w: World, take: Take, lamp: () => void) {
    sessionStorage.setItem(DONE, '1');
    this.el.classList.add('open');
    const p = w.power;
    if (!this.hero && !calm.matches) {
      p.lamp = p.wash = p.sky = 1;
      w.fade = 0;
      lamp();
      setTimeout(() => this.end(), 620);
      return wait(this.fast ? 0 : 260);
    }
    if (this.short || this.fast || calm.matches || !take.on) {
      const ms = calm.matches ? 300 : this.fast ? 250 : 480;
      if (calm.matches || this.fast) take.finish();
      p.wash = p.sky = 1;
      lamp();
      if (!calm.matches && !this.fast) for (const m of this.marks) [m.hit, m.flash] = [true, 1];
      else this.el.style.transition = `opacity ${ms}ms`;
      if (calm.matches || this.fast) this.el.style.opacity = '0';
      const flick = !calm.matches && !this.fast;
      await tween(ms, (t) => {
        w.fade = 1 - t;
        p.lamp = flick && t < 0.5 ? (t < 0.16 ? 0.8 : t < 0.26 ? 0.2 : t < 0.38 ? 0.9 : 0.4) : 1;
      });
      p.lamp = 1;
      take.finish(1.1);
      return this.end();
    }
    take.onHit = (i) => {
      const m = this.marks[i];
      if (m) [m.hit, m.flash] = [true, 1];
    };
    this.skip = () => take.finish();
    await take.run();
    this.skip = null;
    if (this.fast) return this.end();
    setTimeout(() => this.end(), 420);
    await wait(60);
  }
}
