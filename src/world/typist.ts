import * as T from 'three';
import { clamp, damp, frame, mix, ramp } from './camera.ts';
import type { Letter } from './letters.ts';
import { spots } from './light.ts';
import { FRONT } from './plan.ts';

import type { World } from './world.ts';

const G = 9.81,
  OWN = 'SAMANDAR';

/** Буква, которую стёрли: кувыркается с крыши на пол павильона. */
interface Gone {
  node: T.Object3D;
  mat: T.ShaderMaterial;
  v: T.Vector3;
  spin: number;
  t: number;
  down: boolean;
}

/** Набор на крыше: каждая буква из поля сразу прилетает на вывеску, стёртая падает с крыши, кнопка зажигает лампы. */
export class Typist {
  /** слово, которое сейчас стоит или летит */
  word = OWN;
  sound: (n: 'thud' | 'motor' | 'lamp' | 'fuse' | 'tick', power?: number) => void = () => {};
  /** комнаты гаснут, пока загорается вывеска: 0 горят, 1 темно */
  dark = 0;
  private readonly w: World;
  private readonly drops: Gone[] = [];
  /** сдвиги букв: скорость пружины, задержка старта, фаза спуска */
  private readonly fly = new Map<Letter, { gv: number; wait: number; t: number; from: number; hit: boolean }>();
  /** масштаб слова едет плавно: насколько прежний больше нового */
  private scale = 1;
  private sv = 0;
  /** старое слово уходит вверх на тросах */
  private away: { next: string; t: number } | null = null;
  private lit = -1;
  private hold = 0;
  private done: (() => void) | null = null;
  private back = 0;
  private zoomTo = 0;
  private zoomK = 0;
  private typed = false;
  /** слово, которое гость оставил кнопкой: без неё на крышу возвращается оно */
  private kept = OWN;
  /** буква в воздухе: за ней следят глаза, и Самандар ведёт её рукой */
  eye: T.Vector3 | null = null;
  go = -1;
  /** вывеску зажгли: он машет */
  cheer = false;
  /** клавиатура телефона сдвинула страницу: доля экрана */
  lift = 0;

  constructor(w: World, word: string) {
    this.w = w;
    this.keep(word);
  }

  /** На крыше стоит это слово, и оно останется. */
  keep(word: string) {
    this.unlit();
    this.word = this.kept = word;
    this.typed = word !== OWN;
  }

  /** 0..1: камера у вывески */
  get near() {
    return this.zoomK;
  }
  /** Камера у вывески: одна буква видна крупно, слово растёт, и кадр отходит вместе с ним. */
  view(h: number) {
    const c = this.w.ctx,
      s = c.plan.sign,
      p = frame({
        x: 0,
        y: s.y + s.h * 0.52,
        z: FRONT - 0.4,
        w: this.wide,
        h: s.h * (c.phone ? 1.5 : 1.35),
        area: c.phone ? { l: 0.02, r: 0.98, t: 0.1, b: 0.4 } : { l: 0.45, r: 0.985, t: 0.2, b: 0.64 },
        fov: 32,
        aspect: c.aspect,
        eye: [mix(-3, 1.6, h), mix(-2.6, -1.4, h)],
      });
    p.sy -= this.lift * 2;
    return p;
  }
  private wide = 18;
  /** На телефоне приборы висят прямо перед вывеской: ферма уезжает вверх, пока камера рядом. */
  hoist() {
    const g = this.zoomK > 0 && this.w.ctx.plan.tall ? this.w.pavilion.node('grid') : null;
    if (g) g.position.y += 4 * this.zoomK;
  }
  /** Вывеска горит: приборы над крышей гаснут, чтобы было видно сами лампы. */
  night = 0;
  rig() {
    if (this.night < 0.002) return;
    for (let i = 2; i < 6; i++) spots[i]!.power *= 1 - 0.86 * this.night;
  }
  get mark() {
    return this.dark > 0.5 ? 'd' : this.dark > 0 ? 'h' : '';
  }
  room(id: string, want: number) {
    return this.dark <= 0 ? want : id === 'empty' ? want : want * (1 - this.dark);
  }

  /** Слово гостя остаётся и без ламп: он вписал его в письмо. */
  stay() {
    this.kept = this.word;
  }

  /** Гость поставил курсор в поле: камера поднимается к вывеске. */
  look(on: boolean) {
    this.zoomTo = on ? 1 : 0;
    this.hold = 0;
  }

  /** Поле изменилось. Пустое слово: через секунду возвращается имя Самандара. */
  type(word: string) {
    const next = word;
    if (next === this.word || (!next && !this.typed)) return;
    this.unlit();
    if (!next) {
      // стёр всё, пока имя хозяина ещё уезжает: оно просто вернётся
      if (this.away) {
        this.away.next = this.word = OWN;
        this.typed = false;
        return;
      }
      this.back = 0.8;
      this.swap('');
      return;
    }
    this.back = 0;
    const own = this.word === OWN && !this.typed;
    this.typed = true;
    if (own && !this.w.still) {
      // имя хозяина уезжает вверх, слово гостя садится на пустую крышу
      if (this.away) this.away.next = next;
      else {
        this.away = { next, t: 0 };
        this.sound('motor', 0.8);
        for (const l of this.w.sign.letters) l.rope = true;
      }
      this.word = next;
      return;
    }
    if (this.away) {
      this.away.next = next;
      this.word = next;
      return;
    }
    this.swap(next);
  }

  /** Ушли, не нажав кнопку: на крыше снова то, что было. */
  private restore() {
    const word = this.kept;
    this.typed = word !== OWN;
    this.back = 0;
    if (this.away) this.away.next = word;
    else this.swap(word);
    this.word = word;
  }

  /** Меняем слово: общие буквы едут на новые места, новые падают сверху, лишние летят вниз. */
  private swap(next: string) {
    const s = this.w.sign,
      old = [...s.letters],
      was = new Map(old.map((l) => [l, l.node.position.x] as const)),
      size = old[0]?.node.scale.x ?? 0,
      still = this.w.still;
    if (!still) this.throw(old, next);
    s.set(next);
    this.word = next;
    const fresh = s.letters.filter((l) => !was.has(l)),
      { k: high, x: shift } = s.roof(this.w.ctx.plan);
    // масштаб слова меняется вместе с длиной: ведём его пружиной от прежнего
    if (size && s.letters.length && !still) this.scale = clamp(size / high, 0.4, 2.5);
    else this.scale = 1;
    this.sv = 0;
    let k = 0;
    for (const l of s.letters) {
      const before = was.get(l);
      if (still) {
        l.gx = l.drop = 0;
        continue;
      }
      if (before === undefined) {
        l.drop = 9;
        l.rope = true;
        this.fly.set(l, { gv: 0, wait: k++ * (fresh.length > 2 ? 0.07 : 0), t: 0, from: 9, hit: false });
      } else {
        l.gx = before - shift - l.x * high * this.scale;
        const f = this.fly.get(l);
        if (!f) this.fly.set(l, { gv: 0, wait: 0, t: 1, from: 0, hit: true });
      }
    }
    for (const l of [...this.fly.keys()]) if (!s.letters.includes(l)) this.fly.delete(l);
  }

  /** Лишние буквы: снимаем копию и отпускаем её с крыши. */
  private throw(old: Letter[], next: string) {
    const left = [...next];
    const extra = old.filter((l) => {
      const i = left.indexOf(l.ch);
      if (i < 0) return true;
      left.splice(i, 1);
      return false;
    });
    const room = (this.w.ctx.phone ? 3 : 6) - this.drops.length;
    for (const l of extra.slice(0, Math.max(0, room))) {
      if (l.drop > 1) continue;
      const mat = l.mat.clone(),
        node = l.node.clone(true);
      // общий свет и карты у копии те же: клон шейдера скопировал бы их по значению
      mat.uniforms = { ...l.mat.uniforms, lamp: { value: 0 }, tone: { value: 1 } };
      node.traverse((o) => {
        if (o instanceof T.Mesh) o.material = mat;
      });
      this.w.root.add(node);
      this.drops.push({ node, mat, v: new T.Vector3((Math.random() - 0.5) * 1.2, 1.6, 2.6), spin: 2.6 + Math.random(), t: 0, down: false });
      this.sound('tick');
    }
  }

  /** Кнопка: дом гаснет, лампы загораются слева направо. Обещание: горит вся вывеска. */
  light() {
    this.back = 0;
    this.zoomTo = 1;
    this.hold = 6;
    this.kept = this.word;
    this.lit = this.w.still ? 99 : 0;
    if (this.w.still) return Promise.resolve();
    this.sound('fuse', 0.6);
    return new Promise<void>((r) => {
      this.done?.();
      this.done = r;
    });
  }

  private unlit() {
    if (this.lit < 0) return;
    this.lit = -1;
    this.dark = 0;
    for (const l of this.w.sign.letters) l.glow = 0;
    this.done?.();
    this.done = null;
  }

  /** Буквы ещё в пути: лампы ждут, пока все сядут. */
  private get moving() {
    if (this.away || this.back > 0) return true;
    for (const f of this.fly.values()) if (!f.hit) return true;
    return false;
  }

  update(dt: number, here: boolean) {
    const w = this.w,
      all = w.sign.letters;
    this.zoomK = w.still ? this.zoomTo : damp(this.zoomK, here ? this.zoomTo : 0, 3.2, dt);
    if (this.zoomK < 0.001) this.zoomK = 0;
    if (this.hold > 0 && (this.hold -= dt) <= 0) this.zoomTo = 0;
    if (!here && this.word !== this.kept) this.restore();
    const full = w.ctx.plan.w * (w.ctx.phone ? 0.96 : 0.92),
      word = w.sign.roof(w.ctx.plan).k * w.sign.width;
    this.wide = damp(this.wide, clamp(word * 1.12 + 2.4, full * 0.62, full), 2.6, dt);
    this.night = damp(this.night, this.lit < 0 || !here ? 0 : this.dark > 0.5 ? 1 : 0.55, 5, dt);
    this.guide(dt);
    if (this.back > 0 && (this.back -= dt) <= 0) {
      this.typed = false;
      this.swap(OWN);
    }
    // прежнее имя уезжает на тросах
    const a = this.away;
    if (a) {
      a.t += dt;
      const n = all.length;
      all.forEach((l, i) => (l.drop = 11 * clamp((a.t - i * 0.03) / 0.45) ** 2));
      if (w.still || a.t > 0.48 + n * 0.03) {
        this.away = null;
        for (const l of all) l.rope = false;
        // буквы ушли за кадр: новые прилетают по одной, старые здесь уже не нужны
        w.sign.set('');
        this.swap(a.next);
      }
      return;
    }
    // длина слова изменилась: все буквы вместе подтягиваются до нового размера
    if (this.scale !== 1 || this.sv !== 0) {
      this.sv += ((1 - this.scale) * 120 - this.sv * 20) * dt;
      this.scale += this.sv * dt;
      if (Math.abs(this.scale - 1) < 0.002 && Math.abs(this.sv) < 0.02) this.scale = 1 + (this.sv = 0);
    }
    w.swell = this.scale;
    for (const [l, f] of this.fly) {
      f.gv += (-l.gx * 160 - f.gv * 18) * dt;
      l.gx += f.gv * dt;
      if (f.wait > 0) {
        f.wait -= dt;
        continue;
      }
      if (!f.hit) {
        // кран быстро опускает её на тросах, последние сантиметры она падает сама
        f.t += dt;
        const u = clamp(f.t / 0.46);
        if (l.rope) {
          l.drop = 0.35 + (f.from - 0.35) * (1 - u) ** 3;
          if (u >= 1) {
            l.rope = false;
            l.dv = -1.6;
          }
        } else {
          l.dv -= G * dt;
          l.drop += l.dv * dt;
          if (l.drop <= 0) this.land(l, f);
        }
      } else if (l.dv !== 0 || l.drop > 0) {
        l.dv -= G * dt;
        l.drop = Math.max(0, l.drop + l.dv * dt);
        if (l.drop === 0) l.dv = 0;
      } else if (Math.abs(l.gx) < 0.003 && Math.abs(f.gv) < 0.02) {
        l.gx = 0;
        this.fly.delete(l);
      }
    }
    this.fall(dt);
    this.burn(dt, here);
  }

  /** Рука на крыше: пока буквы в воздухе, она ведёт последнюю из них. */
  private guide(dt: number) {
    let u = this.away ? clamp(this.away.t / 0.75) * 0.45 : -1;
    this.eye = this.away ? (this.w.sign.letters[0]?.node.position ?? null) : null;
    for (const [l, f] of this.fly) {
      if (f.hit) continue;
      u = 0.45 + 0.55 * clamp(f.t / 0.56);
      this.eye = l.node.position;
    }
    if (u < 0) this.go = -1;
    else this.go = this.go < 0 ? u : damp(this.go, u, 12, dt);
  }

  private land(l: Letter, f: { hit: boolean }) {
    const w = this.w,
      all = w.sign.letters,
      i = all.indexOf(l);
    f.hit = true;
    l.drop = 0;
    l.dv = 0.75;
    l.v += i % 2 ? 0.7 : -0.7;
    // соседи вздрагивают
    for (const j of [i - 1, i + 1]) if (all[j]) all[j].v += (j > i ? -1 : 1) * 0.45;
    const p = w.ctx.plan.sign;
    w.dust.puff(l.node.position.x, p.y, l.node.position.z + 0.3, l.w * l.node.scale.x, 0.7, 8);
    w.shake = Math.max(w.shake, 0.014);
    this.sound('thud', 0.42);
  }

  private fall(dt: number) {
    const w = this.w;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]!;
      d.t += dt;
      if (!d.down) {
        d.v.y -= G * dt;
        d.node.position.addScaledVector(d.v, dt);
        d.node.rotation.x += d.spin * dt;
        const k = d.node.scale.x;
        if (d.node.position.y - k * Math.abs(Math.cos(d.node.rotation.x)) < 0.1 && d.v.y < 0) {
          d.down = true;
          d.t = 0;
          const p = d.node.position;
          w.dust.puff(p.x, 0, p.z, k, 1, 14);
          w.shake = Math.max(w.shake, 0.02);
          this.sound('thud', 0.8);
        }
      } else {
        // упала и ушла в тень
        d.mat.uniforms.tone!.value = Math.max(0, 1 - d.t / 0.7);
        d.node.rotation.x = damp(d.node.rotation.x, Math.round(d.node.rotation.x / Math.PI - 0.5) * Math.PI + Math.PI / 2, 12, dt);
        if (d.t > 0.7) {
          d.node.removeFromParent();
          d.mat.dispose();
          this.drops.splice(i, 1);
        }
      }
    }
  }

  private burn(dt: number, here: boolean) {
    if (this.lit < 0 || this.moving) return;
    const all = this.w.sign.letters,
      was = this.lit,
      f = this.w.finale,
      // в титрах с первым ударом гаснет и вывеска: там её зажигают заново
      on = f && (f.dark > 0 || f.off) ? 0 : 1;
    if (!was) this.cheer = true;
    this.lit += dt;
    const t = this.lit - 0.35,
      n = all.length,
      end = n * 0.07 + 0.3;
    all.forEach((l, i) => {
      const u = ramp(t, i * 0.07, i * 0.07 + 0.3),
        flick = u <= 0 ? 0 : u < 0.25 ? 0.9 : u < 0.45 ? 0.15 : u < 0.65 ? 1 : u < 0.8 ? 0.5 : 1;
      l.glow = on * flick * (1 - 0.45 * ramp(t, end + 2.4, end + 4));
      if (was - 0.35 < i * 0.07 && t >= i * 0.07) this.sound('lamp', 0.5);
    });
    // пока горят лампы, дом в темноте, потом комнаты возвращаются вполсилы
    this.dark = !here ? 0 : t < end + 2.2 ? 0.94 : 0.4;
    if (t > end + 0.2 && this.done) {
      this.done();
      this.done = null;
    }
  }
}
