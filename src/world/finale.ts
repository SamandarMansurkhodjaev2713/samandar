import * as T from 'three';
import { Bulbs } from './bulbs.ts';
import { clamp, damp, mix, ramp, smooth } from './camera.ts';
import { Sign, type Glyphs, type Letter } from './letters.ts';
import { lights, spots } from './light.ts';
import { FRONT, isCover, type AnyRoom, type RoomId } from './plan.ts';
import type { Now } from './track.ts';
import type { World } from './world.ts';

const DEG = Math.PI / 180,
  WATT = 1 / (4 * Math.PI),
  G = 9.81,
  /** половина толщины буквы и вся толщина, в долях высоты */
  BACK = 0.092,
  THICK = 0.184,
  /** провод натягивается, когда сосед отстал на столько радиан */
  LINK = 0.27,
  LYING = Math.PI / 2,
  WIRES = 6,
  LAMPS = 3,
  /** цвет букв: старая белая краска по фанере */
  PAINT = new T.Vector3(0.8, 0.76, 0.66),
  /** что остаётся от площадки, когда сцена занята титрами */
  KEEP = new Set(['grid', 'beam', 'bridge']);

/** Буква на полу: стоит на задней кромке и умеет падать назад. */
interface Block {
  l: Letter;
  size: number;
  x: number;
  z: number;
  turn: number;
  /** наклон назад и его скорость */
  th: number;
  om: number;
  /** подаётся под рукой: пружина */
  lean: number;
  lv: number;
  want: number;
  hit: boolean;
  /** подъём: когда начать, сколько уже идёт */
  wait: number;
  from: number;
  /** лампы над буквой: горят, и вспышка от удара */
  lit: number;
  pop: number;
}

type State = 'stand' | 'fall' | 'lie' | 'rise';

/** Финал: буквы титров связаны одной гирляндой. Толкнули одну, посыпались все, и каждый удар гасит в доме окно. */
export class Finale {
  readonly group = new T.Group();
  readonly nodes: T.Object3D[] = [];
  private readonly blocks: Block[] = [];
  /** сцена на экране: 0..1 */
  k = 0;
  state: State = 'stand';
  /** погашено комнат, общий свет погашен 0..1, в пустой комнате загорелся свет */
  dark = 0;
  off = 0;
  night = false;
  /** вывеска на крыше горит сама */
  glow = 0;
  /** буква под рукой */
  over = -1;
  sound: (n: 'thud' | 'fuse' | 'creak' | 'motor' | 'lamp', power?: number) => void = () => {};
  onState: (s: State) => void = () => {};
  onHit: (n: number) => void = () => {};
  /** человек с крыши спустился в пустую комнату */
  host = false;
  private moved = false;
  private wave = 0;
  private readonly w: World;
  private readonly glyphs: Glyphs;
  private readonly rows: Sign[] = [];
  private readonly order: RoomId[];
  private readonly wire: T.InstancedMesh;
  private readonly bulbs: Bulbs;
  private text = '';
  private hits = 0;
  private rest = 0;
  private black = 0;
  private self = false;
  private hidden: T.Object3D[] = [];
  private lift1 = 1;
  /** пол ближе к камере: дальний план в других сценах сюда не доходит */
  private readonly apron: T.Mesh;
  private readonly aim = new T.Vector3(0, 0.9, -4.4);
  private readonly to = new T.Vector3();

  constructor(w: World, glyphs: Glyphs) {
    this.w = w;
    this.glyphs = glyphs;
    const p = w.ctx.plan;
    // гаснут сверху вниз и слева направо, пустая комната последней
    this.order = Object.values(p.cells)
      .filter((c) => c.y > 0 && c.id !== 'empty')
      .sort((a, b) => b.y - a.y || a.x - b.x)
      .map((c) => c.id);
    this.wire = new T.InstancedMesh(new T.CylinderGeometry(0.014, 0.014, 1, 5), new T.MeshBasicMaterial({ color: 0x16130f }), 40 * WIRES);
    this.wire.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.wire.frustumCulled = false;
    this.bulbs = new Bulbs(40 * LAMPS);
    const g = new T.PlaneGeometry(44, 20),
      uv = g.attributes.uv!;
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 14);
    // рисунок бетона отражаем от края большой плоскости: шва не видно
    for (let i = 0; i < uv.count; i++) uv.setY(i, ((1 - uv.getY(i)) * 20) / 36);
    this.apron = new T.Mesh(g, w.floor.mesh.material);
    this.apron.visible = false;
    w.floor.mesh.add(this.apron);
    this.group.add(this.wire, this.bulbs.mesh);
    this.group.visible = false;
  }

  get down() {
    return this.state === 'lie';
  }
  get count() {
    return this.order.length + 1;
  }

  /** Заголовок титров. На компьютере одна строка, на телефоне три ряда в глубину. */
  set(text: string) {
    if (!text || text === this.text) return;
    this.text = text;
    const t = text.toUpperCase().trim().split(/\s+/),
      tall = this.w.ctx.plan.tall,
      lines = !tall ? [t.join(' ')] : t.length > 3 ? [t[0]!, t.slice(1, -1).join(' '), t.at(-1)!] : t,
      put = tall
        ? [
            [-12, 3.2, 8.45],
            [-6.5, 2.5, 7.44],
            [-2, 2.3, 6.58],
          ]
        : [[-4.4, 2.6, 23.5]];
    this.blocks.length = this.nodes.length = 0;
    for (const s of this.rows) s.set('');
    lines.forEach((line, r) => {
      const sign = (this.rows[r] ??= new Sign(this.glyphs)),
        [z, high, wide] = put[Math.min(r, put.length - 1)]! as [number, number, number];
      this.group.add(sign.group);
      sign.set(line, 0.012);
      const size = Math.min(high, wide / sign.width);
      // провод идёт змейкой: второй ряд справа налево, иначе он режет буквы наискось
      for (const l of r % 2 ? [...sign.letters].reverse() : sign.letters) {
        const i = this.blocks.length;
        (l.mat.uniforms.paint!.value as T.Vector3).copy(PAINT);
        l.mat.uniforms.seed!.value = i * 7.3 + 3;
        l.mesh.position.set(0, 0, BACK);
        l.node.scale.setScalar(size);
        this.blocks.push({ l, size, x: l.x * size, z: z - BACK * size + Math.sin(i * 9.1) * 0.05, turn: Math.sin(i * 5.3) * 0.02, th: 0, om: 0, lean: 0, lv: 0, want: 0, hit: false, wait: 0, from: 0, lit: 1, pop: 0 });
        this.nodes.push(l.node);
      }
    });
    this.stand();
    this.place();
  }

  /** сколько секунд ещё ждать отложенного толчка */
  private due = 0;

  /** Всё сразу на места, без движения. */
  private stand() {
    for (const b of this.blocks) {
      b.th = b.om = b.lean = b.lv = b.pop = 0;
      b.hit = false;
      b.lit = 1;
    }
    this.hits = 0;
    this.self = false;
    this.go('stand');
  }

  private go(s: State) {
    if (s === this.state) return;
    this.state = s;
    this.onState(s);
  }

  /** Толкнули букву: слабее 1 пальцем, сильнее взмахом. self: это сделала прокрутка, а не гость. */
  push(i: number, power = 1, self = false) {
    if (this.state !== 'stand' || !this.blocks.length) return false;
    // нажали, пока камера ещё едет к титрам: толкнём, когда буквы будут видны
    if (this.k < 0.5 && !this.w.still) {
      this.due = 2.5;
      return true;
    }
    const b = this.blocks[clamp(i, 0, this.blocks.length - 1)]!;
    this.self = self;
    this.hits = 0;
    this.go('fall');
    if (this.w.still) {
      for (const x of this.blocks) {
        x.th = LYING;
        x.hit = true;
        x.lit = 0;
      }
      this.hits = this.blocks.length;
      this.go('lie');
      return true;
    }
    b.om = 2.5 * Math.sqrt(2.6 / b.size) * power;
    this.sound('creak');
    return true;
  }

  /** Подъём: провод тянет буквы обратно, справа налево. */
  raise() {
    if (this.state !== 'lie' && this.state !== 'fall') return;
    if (this.w.still) return this.stand();
    const n = this.blocks.length;
    this.blocks.forEach((b, i) => {
      b.from = b.th;
      b.wait = (n - 1 - i) * 0.05;
      b.om = 0;
    });
    this.sound('motor');
    this.go('rise');
  }

  /** Какая буква под лучом. -1: никакая. */
  hit(ray: T.Ray) {
    let best = -1,
      far = Infinity;
    this.blocks.forEach((b, i) => {
      const w = b.l.w / 2 + 0.01;
      box.min.set(-w, 0, 0);
      box.max.set(w, 1, THICK);
      local.copy(ray).applyMatrix4(inv.copy(b.l.node.matrixWorld).invert());
      const at = local.intersectBox(box, v);
      if (!at) return;
      const d = at.applyMatrix4(b.l.node.matrixWorld).distanceToSquared(ray.origin);
      if (d < far) [far, best] = [d, i];
    });
    return best;
  }

  /** Сколько света у комнаты. */
  room(id: AnyRoom, want: number, focus: AnyRoom | null) {
    if (this.k <= 0 || (this.dark === 0 && !this.off)) return want;
    const c = isCover(id) ? 'empty' : id;
    if (c === 'empty') return this.dark < this.count || this.night ? 1 : 0;
    return focus === id ? 1 : this.order.indexOf(c) < this.dark ? 0 : focus ? 0.5 : 1;
  }

  get mark() {
    return this.k > 0 ? `${this.dark}${this.night ? 'n' : ''}` : '';
  }

  update(dt: number, now: Now, home: boolean) {
    const w = this.w,
      here = now.id === 'foot',
      h = here ? now.h : 0,
      still = this.w.still;
    this.k = here ? 1 : now.next === 'foot' ? smooth(now.t) : 0;
    this.due = Math.max(0, this.due - dt);
    this.group.visible = this.apron.visible = home && this.k > 0.02;
    w.air.state.haze *= mix(1, 0.42, this.k);
    w.pavilion.frameM.uniforms.on.value = 1 - 0.86 * this.off;
    this.clear(this.k > 0.5);
    if (this.k === 0) {
      if (this.state !== 'stand') this.stand();
      this.leave();
      if (this.black && w.cast.lift) w.cast.lift.want = this.lift1;
      this.dark = this.off = this.black = this.glow = 0;
      w.pavilion.frameM.uniforms.on.value = 1;
      this.night = false;
      return;
    }
    if (this.due > 0 && this.k >= 0.5) {
      this.due = 0;
      this.push(0);
    }
    // кто просто листает, видит то же самое: буквы падают от прокрутки и встают, когда вернулись
    if (this.state === 'stand' && h > 0.1) this.push(0, 0.9, true);
    if (this.state === 'lie' && ((this.self && h < 0.04) || this.k < 0.4)) this.raise();
    if (this.state === 'fall') this.fall(dt);
    if (this.state === 'rise') this.lift(dt);
    const n = this.blocks.length || 1,
      byFall = this.state === 'stand' ? 0 : Math.floor((this.hits / n) * this.count + 0.001),
      byScroll = here ? Math.round(this.count * ramp(h, 0.28, 0.44)) : 0;
    const want = Math.max(byFall, byScroll);
    this.dark = still || want < this.dark ? want : Math.min(want, this.dark + 1);
    this.dusk(dt);
    if (!this.group.visible) return;
    for (const [i, b] of this.blocks.entries()) {
      // буква подаётся под рукой, пока стоит
      const to = i === this.over && b.th === 0 ? 0.05 : 0;
      b.lv += ((to - b.lean) * 120 - b.lv * 14) * Math.min(dt, 0.03);
      b.lean += b.lv * Math.min(dt, 0.03);
      b.pop = Math.max(0, b.pop - dt * 4.5);
    }
    this.place();
    this.string();
  }

  /** Полсекунды полной темноты, потом одно окно, вывеска и он. */
  private dusk(dt: number) {
    const full = this.dark >= this.count,
      still = this.w.still;
    if (full && !this.black) this.sound('fuse');
    // лифт тоже встаёт: в темноте живёт одно окно
    const l = this.w.cast.lift;
    if (l && full && !this.black) this.lift1 = l.want;
    if (l && (full || this.black > 0)) l.want = full ? 0 : this.lift1;
    this.black = full ? this.black + dt : 0;
    this.off = damp(this.off, full ? 1 : 0, full ? 14 : 5, dt);
    if (this.off < 0.002) this.off = 0;
    const was = this.night,
      t = this.black - 0.75;
    this.night = full && (still || t > 0);
    if (this.night && !was) this.sound('lamp');
    const b = ramp(t, 0.1, 0.55),
      flick = still || b >= 1 ? 1 : b < 0.12 ? 0.8 * (b / 0.12) : b < 0.22 ? 0.12 : b < 0.34 ? 0.9 : b < 0.46 ? 0.25 : 1;
    this.glow = this.night ? flick : damp(this.glow, 0, 8, dt);
    // догорела: приборы над крышей снова светят на вывеску
    if (!this.night && this.glow < 0.01) this.glow = 0;
    if (this.night) this.come(dt);
    else this.leave();
  }

  /** Самандар спускается с крыши в пустую комнату и машет. */
  private come(dt: number) {
    const a = this.w.cast.roof,
      c = this.w.ctx.plan.cells.empty;
    if (!a) return;
    this.host = true;
    const go = () => {
      a.scrub(null).play('idle', 0.01, 0);
      a.at(c.x + 0.62, c.y + 0.02, FRONT - 0.75, -0.1);
      this.moved = true;
      this.wave = 1;
    };
    a.want = 1;
    if (!this.moved) {
      if (this.w.still) go();
      else a.shatter(go);
      return;
    }
    this.wave -= dt;
    if (this.wave < 0 && !this.w.still) {
      a.greet();
      this.wave = 6.5;
    }
  }

  private leave() {
    const a = this.w.cast.roof,
      p = this.w.ctx.plan;
    if (!a || !this.host) return;
    const back = () => {
      a.at(p.w / 2 - 0.75, p.top + 0.03, FRONT + 0.15, 0.25);
      this.moved = this.host = false;
    };
    if (!this.moved) this.host = false;
    else if (this.k === 0 || this.w.still) back();
    else a.shatter(back);
  }

  /** Площадка уходит в тень: рельсы, кофры и группа не должны стоять среди титров. */
  private clear(on: boolean) {
    const c = this.w.cast;
    if (on) for (const a of [c.operator, c.laptop, c.boom]) if (a) a.want = 0;
    if (on === this.hidden.length > 0) return;
    for (const o of this.hidden) o.visible = true;
    this.hidden = on ? this.w.pavilion.stage.children.filter((o) => o.visible && (this.w.ctx.plan.tall || !KEEP.has(o.name))) : [];
    for (const o of this.hidden) o.visible = false;
  }

  private fall(dt: number) {
    const b = this.blocks,
      n = Math.min(6, Math.max(1, Math.round(dt * 120))),
      s = Math.min(dt, 0.05) / n;
    for (let q = 0; q < n; q++) {
      b.forEach((x, i) => {
        if (x.th <= 0 && x.om <= 0) return;
        const H = x.size,
          D = THICK * H;
        x.om += ((G * ((H / 2) * Math.sin(x.th) - (D / 2) * Math.cos(x.th)) * 3) / (H * H + D * D)) * s;
        x.th += x.om * s;
        if (x.th < 0) x.th = x.om = 0;
        if (x.th < LYING) return;
        x.th = LYING;
        if (!x.hit) this.land(i, x.om);
        x.om = x.om > 0.7 ? -0.16 * x.om : 0;
      });
      // провод держит соседей: дальше LINK они друг от друга не отходят
      for (let r = 0; r < 4; r++)
        for (let i = 0; i < b.length - 1; i++) {
          const d = b[i]!.th - b[i + 1]!.th,
            more = Math.abs(d) - LINK;
          if (more <= 0) continue;
          const lead = b[d > 0 ? i : i + 1]!,
            tail = b[d > 0 ? i + 1 : i]!;
          if (lead.hit) tail.th = Math.min(LYING, tail.th + more);
          else {
            lead.th -= more / 2;
            tail.th += more / 2;
          }
          if (lead.om > tail.om) {
            const m = (lead.om + tail.om) / 2;
            if (!lead.hit) lead.om = m;
            tail.om = Math.max(tail.om, m);
          }
        }
    }
    this.rest = b.every((x) => x.hit && Math.abs(x.om) < 0.05) ? this.rest + dt : 0;
    // толчок был слишком слабым, и буква качнулась обратно
    if (b.every((x) => x.th === 0 && x.om === 0)) this.stand();
    else if (this.rest > 0.1) {
      for (const x of b) x.om = 0;
      this.go('lie');
    }
  }

  private land(i: number, speed: number) {
    const x = this.blocks[i]!,
      force = clamp(speed / 4) * (0.55 + (0.45 * x.size) / 2.6);
    x.hit = true;
    x.lit = 0;
    x.pop = 1;
    this.hits++;
    this.w.shake = Math.max(this.w.shake, 0.017 * x.size * force);
    // воздух из-под плиты выталкивает пыль вверх и к зрителю
    this.w.dust.puff(x.x, 0, x.z - x.size * 0.95, x.l.w * x.size * 1.1, 1.5 * force, 14);
    this.w.dust.puff(x.x, 0, x.z + 0.1, x.l.w * x.size, 1.1 * force, 8);
    this.sound('thud', 0.45 + 0.55 * force);
    this.onHit(this.hits);
  }

  private lift(dt: number) {
    let busy = false;
    for (const b of this.blocks) {
      b.wait -= dt;
      const t = clamp(-b.wait / 0.62);
      if (t < 1) busy = true;
      b.th = b.from * (1 - smooth(t));
      if (t > 0.35 && b.hit) {
        b.hit = false;
        b.lit = 1;
        this.hits = Math.max(0, this.hits - 1);
      }
    }
    if (busy) return;
    this.stand();
  }

  private place() {
    for (const b of this.blocks) {
      b.l.node.position.set(b.x, 0, b.z);
      b.l.node.rotation.set(-b.th - b.lean, b.turn, 0, 'YXZ');
      b.l.node.updateMatrixWorld();
    }
  }

  /** Гирлянда: провод провисает по расстоянию между верхушками, лампы висят на нём. */
  private string() {
    const b = this.blocks,
      t = this.w.time,
      sway = this.w.still ? 0 : 1;
    let n = 0;
    this.bulbs.begin();
    for (let i = 0; i < b.length - 1; i++) {
      const p = b[i]!,
        q = b[i + 1]!;
      top.set(0, 0.985, 0.03).applyMatrix4(p.l.node.matrixWorld);
      end.set(0, 0.985, 0.03).applyMatrix4(q.l.node.matrixWorld);
      const own = Math.abs(p.z - q.z) < 1,
        S = Math.min(p.size, q.size),
        flat = Math.hypot(q.x - p.x, q.size - p.size),
        len = Math.hypot(flat, 0.27 * S) + 0.02,
        d = Math.min(len, top.distanceTo(end)),
        sag = own ? Math.sqrt((3 * d * (len - d)) / 8) : 0,
        // лампа горит, пока стоят обе буквы; провод порвался, и она вспыхнула
        lit = Math.min(p.lit, q.lit) * (1 - this.off),
        pop = Math.max(p.pop, q.pop);
      const at = (u: number, out: T.Vector3) => {
        out.lerpVectors(top, end, u);
        const dip = 4 * u * (1 - u);
        out.y -= sag * dip;
        out.z += Math.sin(t * 1.3 + i * 1.7) * 0.09 * sag * dip * sway;
        // между рядами провод спускается на пол
        if (!own) out.y = Math.max(0.03, out.y * Math.abs(u * 2 - 1) ** 3);
        out.y = Math.max(0.03, out.y);
        return out;
      };
      at(0, a);
      for (let s = 1; s <= WIRES; s++) {
        at(s / WIRES, c);
        dir.copy(c).sub(a);
        const long = dir.length();
        if (long < 1e-4) continue;
        mid.copy(a).add(c).multiplyScalar(0.5);
        m.compose(mid, rot.setFromUnitVectors(UP, dir.divideScalar(long)), size.set(1, long * 1.04, 1));
        this.wire.setMatrixAt(n++, m);
        a.copy(c);
      }
      for (let s = 0; s < LAMPS; s++) {
        const u = (s + 0.5) / LAMPS,
          lie = smooth(ramp(Math.max(p.th, q.th), 1.2, 1.5));
        at(u, c);
        c.y += lie * 0.06;
        // лежащая лампа откатывается набок
        euler.set(lie * 1.35, 0, (Math.sin(t * 1.6 + i * 2.3 + s) * 0.09 * sway + 0.1) * (1 - lie) + lie * (s - 1) * 0.5);
        m.compose(c, rot.setFromEuler(euler), size.setScalar(0.2 * mix(0.75, 1, ramp(S, 1.4, 2.4))));
        this.bulbs.add(m, lit * (0.94 + 0.06 * Math.sin(t * 9 + i * 5 + s * 3)) + pop * 1.6);
      }
    }
    this.wire.count = n;
    this.wire.instanceMatrix.needsUpdate = true;
    this.bulbs.end();
  }

  /** Свет финала: луч гостя ходит по буквам, спереди мягкая заливка. Погас последний удар, погасли и приборы. */
  light() {
    if (this.k <= 0) return;
    const e = smooth(this.k),
      live = 1 - this.off,
      [a, b, ...four] = spots as [(typeof spots)[0], (typeof spots)[0], ...typeof spots],
      w = this.w,
      tall = w.ctx.plan.tall,
      z = tall ? -5 : -4.4,
      ray = w.holos.view,
      far = (z - ray.origin.z) / Math.min(-0.05, ray.direction.z),
      guest = w.pointer.inside && !w.pointer.touch;
    const x = guest ? clamp(ray.origin.x + ray.direction.x * far, -9, 9) : Math.sin(w.time * 0.4) * (tall ? 2 : 6);
    this.aim.set(damp(this.aim.x, x, 4, 0.016), 0.9, z);
    a.pos.lerp(tall ? this.to.set(-6, 9, 7) : this.to.set(-11, 9, 6), e);
    a.to.lerp(this.aim, e);
    a.angle = mix(a.angle, (tall ? 26 : 21) * DEG, e);
    a.power = mix(a.power, (tall ? 11000 : 30000) * WATT * w.power.lamp, e) * live;
    b.pos.lerp(this.to.set(tall ? 3 : 5, 8, 9), e);
    b.to.lerp(this.to.set(0, 1, z), e);
    b.angle = mix(b.angle, 52 * DEG, e);
    b.power = mix(b.power, (tall ? 1500 : 5200) * WATT * w.power.wash, e) * live;
    b.color.lerp(warm, e);
    for (const s of four) s.power *= live;
    lights.sky.value.multiplyScalar(mix(1, 0.4, this.off));
    if (!this.glow) return;
    // в темноте на пол ложится свет вывески и одного окна
    const c = w.ctx.plan.cells.empty,
      s = four[0]!,
      q = four[1]!;
    s.pos.set(c.x, c.y + 2, FRONT + 0.6);
    s.to.set(c.x, 0, FRONT + 7.5);
    s.angle = 50 * DEG;
    s.color.copy(warm);
    s.power = 900 * WATT * this.glow;
    q.pos.set(0, w.ctx.plan.top + 3, FRONT + 1.5);
    q.to.set(0, 0, FRONT + 9);
    q.angle = 55 * DEG;
    q.color.set(1, 0.42, 0.2);
    q.power = 2600 * WATT * this.glow;
  }
}

const UP = new T.Vector3(0, 1, 0),
  warm = new T.Color(1, 0.82, 0.62),
  box = new T.Box3(),
  local = new T.Ray(),
  inv = new T.Matrix4(),
  v = new T.Vector3(),
  top = new T.Vector3(),
  end = new T.Vector3(),
  a = new T.Vector3(),
  c = new T.Vector3(),
  mid = new T.Vector3(),
  dir = new T.Vector3(),
  size = new T.Vector3(),
  rot = new T.Quaternion(),
  euler = new T.Euler(),
  m = new T.Matrix4();
