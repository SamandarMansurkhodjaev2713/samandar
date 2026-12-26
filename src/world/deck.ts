import * as T from 'three';
import type { Assets } from './assets.ts';
import { baked, type Baked } from './baked.ts';
import { clamp, damp, mix, ramp, smooth } from './camera.ts';
import { BAND, beats, loud, radius, TURNS } from './groove.ts';
import { Beads } from './beads.ts';
import type { Holos } from './holo.ts';
import { labelB } from './label.ts';
import { melt, pourable, reflectBust } from './pour.ts';
import { strobe, vinyl } from './vinyl.ts';
import { Waves } from './waves.ts';
import { Zoe } from './zoe.ts';

/** Верх пластинки, метры над столом. */
export const TOP = 0.09066;
/** 33⅓ оборота в минуту, радианы в секунду. */
export const TURN = (100 / 3 / 60) * Math.PI * 2;
const TAU = Math.PI * 2,
  LIFT = (2.6 * Math.PI) / 180,
  REST = (25.684 * Math.PI) / 180,
  /** ось тонарма и игла на канавке 101 мм, где он запечён */
  PIVOT = new T.Vector2(0.165, -0.14),
  TIP = new T.Vector2(0.0708, 0.072),
  /** где стоит бюст, метры от шпинделя, и его рост */
  MAN = new T.Vector2(0, -0.078),
  TALL = 0.1303,
  SIZE = 0.235,
  /** середина толщины диска: вокруг неё он переворачивается */
  MID = 0.00086;
/** Игла: радиус канавки в миллиметрах и угол тонарма. */
const ARM: [number, number][] = [
  [61.5, -10.476],
  [70.5, -8.083],
  [92, -2.387],
  [109.5, 2.26],
  [134, 8.821],
  [145.8, 12.015],
];
const angle = (r: number) => {
  let i = 0;
  while (i < ARM.length - 2 && r > ARM[i + 1]![0]) i++;
  const [a, b] = [ARM[i]!, ARM[i + 1]!];
  return (mix(a[1], b[1], (r - a[0]) / (b[0] - a[0])) * Math.PI) / 180;
};
/** Тонарм запечён над канавкой 101 мм. */
const BAKED = angle(101);
const fract = (x: number) => x - Math.floor(x);

export type Noise = 'needle' | 'scratch' | 'thud' | 'skip' | 'shutter' | 'bead';

/** Пластинка «обо мне»: на ней записан человек. Одно число pos двигает иглу, музыку, строки и бюст, а рука гостя двигает pos. */
export class Deck {
  readonly group = new T.Group();
  /** меньше движения: всё стоит готовым */
  still = false;
  /** сколько оборотов сыграно, 0..24: по восемь на дорожку */
  pos = 0;
  /** угол диска и его скорость: вперёд плюс */
  spin = 0;
  v = TURN;
  /** рука держит диск */
  held = false;
  /** удар музыки под иглой прямо сейчас, 0..1 */
  beat = 0;
  /** игла поднялась или коснулась: звук и подписи узнают отсюда */
  sound: (name: Noise, power?: number, row?: number) => void = () => {};
  private readonly body: Baked = baked();
  private readonly soft: Baked = baked();
  private readonly disc: T.ShaderMaterial;
  private readonly center = { value: new T.Vector3() };
  private readonly parts = new Map<string, T.Object3D>();
  private readonly assets: Assets;
  private readonly holos: Holos;
  private readonly melt = melt(90, TOP, TALL);
  readonly zoe: Zoe;
  private readonly waves: Waves;
  readonly beads: Beads;
  /** какой стороной пластинка должна лежать и какой лежит: 0 это А, 1 это Б */
  side = 0;
  up = 0;
  /** игла заедает: один и тот же виток по кругу, пока не толкнут */
  stuck = false;
  /** игла села после толчка: сцена узнаёт, куда попала */
  onLand: (track: number) => void = () => {};
  private leaping = false;
  private over180 = -1;
  private readonly flip = new T.Group();
  private readonly under = new T.Group();
  private readonly hub = { value: new T.Vector3() };
  private faces: [Baked, Baked] | null = null;
  /** секунды с последнего касания рукой: фигурки ещё не ушли */
  private after = 99;

  // тонарм: угол от запечённого места, высота 0..1 и что он сейчас делает
  private aim = REST - BAKED;
  private high = 0;
  private arm: 'play' | 'trip' | 'rest' | 'hand' = 'rest';
  private readonly trip = { t: 0, from: 0, to: 0, high: 0, up: 0.35, go: 0.5, down: 0.45, pos: 0, rest: false };
  private idle = 0;

  // рука: угол пальца, угол диска в начале и цель
  private grip = { a: 0, turn: 0, from: 0, spin: 0, to: 0, still: 0 };
  /** гость сам крутил или трогал: подсказка больше не нужна */
  touched = false;
  /** гость крутил диск рукой хотя бы раз: строка-подсказка уходит */
  spun = false;
  private readonly hand = new T.Vector4(0.1, 0, 0, 1);
  private hover = 0;

  private calm = 0;
  private last = -99;
  private nudge = -1;
  private readonly belt = new Float32Array(12);
  private lean = 0;
  private leanV = 0;

  constructor(assets: Assets, holos: Holos) {
    this.assets = assets;
    this.holos = holos;
    this.soft.defines = { FADE: 1 };
    this.soft.transparent = true;
    this.disc = vinyl(this.hub);
    this.disc.uniforms.hand!.value = this.hand;
    this.zoe = new Zoe(this.center, assets.phone);
    this.waves = new Waves(this.center, assets.phone);
    this.beads = new Beads();
    this.beads.ring = (row, power) => this.sound('bead', power, row);
  }

  /** Какая дорожка играет: 0, 1, 2. */
  get track() {
    return Math.min(2, Math.floor(this.pos / TURNS));
  }
  /** Игла в канавке, и запись звучит. */
  get playing() {
    return this.arm === 'play';
  }
  /** Скорость записи под иглой: 1 обычная, минус это назад, 0 тишина. */
  get rate() {
    return this.playing ? this.v / TURN : 0;
  }

  async load() {
    const a = this.assets,
      small = a.phone,
      [m, t, paper, bust] = await Promise.all([a.model('obj_deck'), a.texture('obj_deck', { small }), a.texture('obj_label', { small }), this.holos.face()]);
    const label = baked(paper);
    // этикетка лежит на пластинке в доле миллиметра: сдвигаем её по глубине, чтобы не дрались
    label.polygonOffset = true;
    label.polygonOffsetFactor = -3;
    label.polygonOffsetUnits = -40;
    const rim = strobe(baked(t), this.center);
    this.body.uniforms.map.value = this.soft.uniforms.map.value = t;
    for (const node of [...m.scene.children]) {
      node.traverse((o) => {
        if (o instanceof T.Mesh) o.material = node.name === 'disc' ? this.disc : node.name === 'label' ? label : node.name === 'platter' ? rim : o.geometry.hasAttribute('color') ? this.soft : this.body;
      });
      this.group.add(node);
      this.parts.set(node.name, node);
    }
    this.build(paper);
    const start = this.parts.get('start');
    if (start) start.position.y -= 0.0014;
    const u = bust.u;
    bust.node.scale.setScalar(SIZE);
    bust.node.rotation.y = -0.7;
    // середина бюста в файле стоит на 0,654 м позади нуля
    bust.node.position.set(MAN.x + 0.6538 * SIZE * Math.sin(-0.7), TOP, MAN.y + 0.6538 * SIZE * Math.cos(-0.7));
    u.size.value = TALL / 1.9;
    u.foot.value.set(TOP, TALL * 0.4, TALL * 0.8);
    const x = this.group.position.x;
    u.axis.value.set(x + MAN.x, MAN.y, x + MAN.x, MAN.y);
    this.melt.pan.value.x = x;
    const seen = new Set<T.Material>();
    bust.node.traverse((o) => {
      if (o instanceof T.Mesh && !seen.has(o.material as T.Material)) seen.add(o.material as T.Material);
    });
    for (const s of seen) pourable(s as T.ShaderMaterial, this.melt);
    reflectBust(bust.node);
    this.group.add(bust.node, this.waves.skirt, this.waves.mesh, this.zoe.group, this.beads.mesh);
    void this.zoe.load(a);
  }

  /** Вторая сторона: те же диск и этикетка снизу. Видно её только в перевороте. */
  private build(paper: T.Texture) {
    const top = ['disc', 'label'].map((n) => this.parts.get(n)!),
      mark = (n: T.Object3D) => {
        let m: Baked | null = null;
        n.traverse((o) => {
          if (o instanceof T.Mesh) m = o.material as Baked;
        });
        return m as Baked | null;
      },
      a = mark(top[1]!)!;
    this.flip.position.y = TOP - MID;
    this.group.add(this.flip);
    this.under.rotation.x = Math.PI;
    for (const n of top) {
      this.flip.attach(n);
      const c = n.clone();
      this.parts.set(`${n.name}2`, c);
      this.under.add(c);
    }
    const mine = labelB(paper),
      b = baked(mine.t);
    this.words = mine.draw;
    b.polygonOffset = true;
    b.polygonOffsetFactor = -3;
    b.polygonOffsetUnits = -40;
    this.parts.get('label2')!.traverse((o) => {
      if (o instanceof T.Mesh) o.material = b;
    });
    this.faces = [a, b];
    this.under.visible = false;
    this.flip.add(this.under);
  }

  /** Пластинку снимают, переворачивают и кладут: 2,4 секунды. Бюст на это время уходит в канавки. */
  private turnOver(dt: number) {
    if (this.still) {
      if (this.up !== this.side) this.swap();
      return;
    }
    if (this.over180 < 0) {
      if (this.side === this.up || this.arm === 'hand' || this.held) return;
      this.over180 = 0;
      this.touched = true;
      this.carry(0, 0.35, true);
      return;
    }
    const was = this.over180;
    this.over180 += dt;
    const k = ramp(this.over180, 0.75, 1.75);
    if (k > 0 && k < 1) {
      this.under.visible = true;
      this.flip.rotation.x = -Math.PI * smooth(k);
      this.flip.position.y = TOP - MID + 0.17 * Math.sin(Math.PI * smooth(k));
    }
    if (was < 1.75 && this.over180 >= 1.75) {
      this.swap();
      this.sound('thud', 0.4);
      this.carry(this.after180 * TURNS, 0.3);
    }
    if (this.over180 > 2.2) this.over180 = -1;
  }
  /** подписи на стороне Б: сменился язык */
  words: () => void = () => {};
  /** на какую дорожку опустить иглу после переворота */
  after180 = 0;

  private swap() {
    this.up = 1 - this.up;
    this.flip.rotation.x = 0;
    this.flip.position.y = TOP - MID;
    this.under.visible = false;
    if (!this.faces) return;
    for (const [n, i] of [
      ['label', this.up],
      ['label2', 1 - this.up],
    ] as const)
      this.parts.get(n)?.traverse((o) => {
        if (o instanceof T.Mesh) o.material = this.faces![i]!;
      });
  }

  /** Пластинка в воздухе: рука и дорожки подождут. */
  get busy() {
    return this.over180 >= 0;
  }

  /** Касание диска на стороне Б: у каждой дорожки своё дело. */
  act(q: T.Vector2) {
    if (this.up !== 1 || this.busy) return false;
    if (this.track === 0) {
      this.zoe.freeze = 1.2;
      this.sound('shutter');
    } else if (this.track === 1) this.beads.put(q, this.spin);
    else return false;
    return true;
  }

  /** Коснулись бюста: по нему идёт волна, и он оборачивается на руку. */
  near(ray: T.Ray) {
    if (this.melt.pour.value > 0.2) return null;
    const x = this.group.position.x + MAN.x;
    a3.set(x, TOP + 0.03, MAN.y);
    b3.set(x, TOP + TALL, MAN.y);
    return ray.distanceSqToSegment(a3, b3, undefined, v3) < 0.026 ** 2 ? v3 : null;
  }
  private palm = 0;
  poke(at: T.Vector3, heat = 1) {
    const u = this.holos.bust?.u;
    // след ладони: линии под рукой теплеют и остывают
    u?.mark.value[(this.palm = (this.palm + 1) % 6)]?.set(at.x, at.y, at.z, heat);
    this.leanV += (at.x - this.group.position.x < 0 ? -1 : 1) * (heat > 0.9 ? 5 : 0.8);
  }

  // ---------------------------------------------------------------- рука

  /** Точка на пластинке под лучом: x и z от шпинделя. */
  spot(ray: T.Ray, out: T.Vector2) {
    const o = ray.origin,
      d = ray.direction,
      k = (TOP - o.y) / d.y;
    if (!(k > 0)) return null;
    return out.set(o.x + d.x * k - this.group.position.x, o.z + d.z * k);
  }

  /** Где сейчас головка тонарма, в мире. */
  tip(out: T.Vector3) {
    const c = Math.cos(this.aim),
      s = Math.sin(this.aim),
      x = TIP.x - PIVOT.x,
      z = TIP.y - PIVOT.y;
    return out.set(this.group.position.x + PIVOT.x + x * c + z * s, TOP + 0.004 + this.high * 0.0105, PIVOT.y - x * s + z * c);
  }

  /** Курсор над пластинкой: канавки под ним теплеют. */
  over(q: T.Vector2 | null) {
    this.hover = q && q.length() < 0.149 ? 1 : 0;
    if (q && this.hover) {
      this.hand.x = clamp(q.length(), 0.054, 0.1455);
      this.hand.y = Math.atan2(q.y, q.x);
    }
  }

  grab(q: T.Vector2) {
    if (this.busy) return;
    const g = this.grip;
    this.held = this.touched = this.spun = true;
    this.nudge = -1;
    g.a = Math.atan2(q.y, q.x);
    g.turn = g.still = 0;
    g.spin = g.to = this.spin;
    this.sound('scratch', 0.25);
  }

  drag(q: T.Vector2) {
    if (!this.held) return;
    const g = this.grip,
      a = Math.atan2(q.y, q.x);
    let d = a - g.a;
    d -= Math.round(d / TAU) * TAU;
    // у самой середины угол скачет: там рука слабее
    g.turn += d * clamp(q.length() / 0.03);
    g.a = a;
    g.to = g.spin - g.turn;
    this.over(q);
  }

  free() {
    this.held = false;
    this.grip.still = 0;
  }

  /** Поставить иглу в начало дорожки. */
  drop(k: number, go = 0.5) {
    if (this.busy) return;
    this.touched = true;
    if (this.still) {
      this.pos = k * TURNS + fract(-this.spin / TAU);
      return;
    }
    this.carry(k * TURNS, go);
  }

  private carry(pos: number, go: number, rest = false) {
    const t = this.trip;
    t.t = 0;
    t.from = this.aim;
    t.high = this.high;
    t.to = rest ? REST - BAKED : angle(radius(pos) * 1000) - BAKED;
    t.up = 0.35 * (1 - this.high);
    t.go = go;
    t.down = 0.45;
    t.pos = pos;
    t.rest = rest;
    this.arm = 'trip';
  }

  /** Гость взял головку тонарма. */
  lift() {
    this.arm = 'hand';
    this.touched = true;
  }

  /** и ведёт её: q место руки на пластинке. */
  lead(q: T.Vector2) {
    this.grip.from = clamp(q.length(), 0.058, 0.172);
  }

  /** Отпустил: игла садится туда, где её оставили. Мимо пластинки, и тонарм ложится на стойку. */
  land() {
    if (this.arm !== 'hand') return;
    const r = this.grip.from;
    if (r > 0.15) return this.carry(0, 0.4, true);
    let k = BAND.findIndex(([, b]) => r > b - 0.0012);
    if (k < 0) k = BAND.length - 1;
    const [a, b] = BAND[k]!,
      j = Math.min(TURNS - 1, Math.floor(ramp(r, a, b) * TURNS));
    this.carry(k * TURNS + j, 0.12);
  }

  /** Толкнули: диск рванул, и заевшая игла перескакивает на другую дорожку. */
  push(v: number) {
    if (this.busy) return;
    this.touched = true;
    if (!this.still) this.v += v;
    if (this.stuck) this.leap();
  }
  private leap() {
    const k = (this.track + 1 + Math.floor(Math.random() * 2)) % 3;
    this.stuck = false;
    this.sound('skip');
    this.drop(k, 0.3);
    if (this.still) this.onLand(k);
    else this.leaping = true;
  }

  // ---------------------------------------------------------------- кадр

  private reach(dt: number) {
    const t = this.trip;
    if (this.arm === 'hand') {
      this.high = damp(this.high, 1, 14, dt);
      this.aim = damp(this.aim, angle(this.grip.from * 1000) - BAKED, 18, dt);
      return;
    }
    if (this.arm === 'trip') {
      t.t += dt;
      const down = t.t - t.up - t.go;
      this.high = down > 0 ? 1 - smooth(down / t.down) : Math.max(t.high, smooth(ramp(t.t, 0, t.up || 0.001)));
      this.aim = mix(t.from, t.to, smooth((t.t - t.up * 0.9) / t.go));
      if (down < t.down) return;
      this.high = 0;
      this.idle = 0;
      this.arm = t.rest ? 'rest' : 'play';
      if (t.rest) return this.sound('thud', 0.12);
      // рисунок канавок и музыка совпадают: доля оборота берётся у самого диска
      this.pos = t.pos + fract(-this.spin / TAU);
      this.sound('needle');
      if (this.leaping) this.onLand(this.track);
      this.leaping = false;
      return;
    }
    if (this.arm === 'rest') {
      this.idle += dt;
      if (this.idle > 6 && !this.busy) this.carry(this.track * TURNS, 0.9);
      return;
    }
    this.aim = damp(this.aim, angle(radius(this.pos) * 1000) - BAKED, 9, dt);
  }

  private turn(dt: number) {
    const g = this.grip,
      was = this.spin;
    if (this.held) {
      this.spin = damp(this.spin, g.to, 45, dt);
      const v = clamp(-(this.spin - was) / dt, -26, 26);
      this.v = damp(this.v, v, 26, dt);
      if (this.stuck && Math.abs(this.v) > 8) this.leap();
      g.still = Math.abs(this.v) < 1.2 ? g.still + dt : 0;
      return;
    }
    let want = TURN;
    if (this.nudge >= 0) {
      // подсказка делом: пластинку придержали и толкнули, как рукой
      this.nudge += dt;
      const n = this.nudge;
      want = n < 0.5 ? TURN * (1 - 2.9 * Math.sin(ramp(n, 0, 0.5) * Math.PI)) : n < 0.95 ? TURN * (1 + 2.4 * Math.sin(ramp(n, 0.5, 0.95) * Math.PI)) : TURN;
      if (n > 1.5) this.nudge = -1;
    }
    this.v = damp(this.v, want, this.nudge >= 0 ? 20 : 3.4, dt);
    this.spin -= this.v * dt;
  }

  /** Бюст скручивается вслед за диском: пояс за поясом снизу вверх, голова догоняет последней. */
  private twist(dt: number, u: { tw: { value: Float32Array } }) {
    const want = clamp((TURN - this.v) * 0.055, -0.95, 0.95),
      n = Math.max(1, Math.ceil(dt / 0.012)),
      h = dt / n,
      b = this.belt;
    for (let s = 0; s < n; s++) {
      this.leanV += ((want - this.lean) * 90 - this.leanV * 9) * h;
      this.lean += this.leanV * h;
      b[0] = this.lean;
      for (let i = 1; i < 12; i++) b[i]! += (b[i - 1]! - b[i]!) * (1 - Math.exp(-h * 34));
    }
    for (let i = 0; i < 12; i++) u.tw.value[i] = b[i]! * (i > 8 ? 0.8 : 1);
  }

  update(dt: number, time: number, look: T.Vector2) {
    const p = this.parts,
      bust = this.holos.bust;
    if (!bust) return;
    if (time - this.last > 0.3) this.enter(time);
    this.last = time;
    this.calm += dt;
    (this.center.value as T.Vector3).setFromMatrixPosition(this.group.matrixWorld).y += TOP;
    (this.hub.value as T.Vector3).copy(this.center.value).y += this.flip.position.y - TOP + MID;
    const was = this.spin;
    this.turnOver(dt);
    if (this.still) {
      // меньше движения: само ничего не крутится, но рука гостя работает
      if (this.held) {
        this.turn(dt);
        this.play(-(this.spin - was) / TAU);
      } else this.v = 0;
      this.arm = 'play';
      this.aim = angle(radius(this.pos) * 1000) - BAKED;
      this.high = 0;
    } else {
      this.turn(dt);
      this.reach(dt);
      if (this.arm === 'play') this.play(-(this.spin - was) / TAU);
      if (!this.touched && this.calm > 2.1 && this.nudge < 0 && this.arm === 'play') {
        this.touched = true;
        this.nudge = 0;
        this.sound('scratch', 0.35);
      }
    }
    for (const n of SPUN) {
      const q = p.get(n);
      if (q) q.rotation.y = this.spin;
    }
    const arm = p.get('arm');
    if (arm) arm.quaternion.setFromAxisAngle(UP, this.aim).multiply(q1.setFromAxisAngle(SIDE, -LIFT * this.high));

    // запись под иглой: по ней дышит всё остальное, со звуком и без него
    const on = this.arm === 'play',
      amp = on ? loud(this.pos) * clamp(Math.abs(this.v) / 1.4) : 0;
    this.beat = damp(this.beat, amp, 16, dt);
    const stand = on && !(this.held && this.grip.still > 0.55),
      m = this.melt;
    m.pour.value = this.still ? 0 : clamp(m.pour.value + (stand ? -dt / 1.25 : dt / 0.95));
    m.flow.value = stand ? -0.5 : 0.9;
    if (!this.still) this.twist(dt, bust.u);
    for (const k of bust.u.mark.value) k.w *= Math.exp(-dt * 1.1);
    const b = beats(this.pos);
    bust.rate = on ? clamp(this.v / TURN, -1.5, 1.5) : 0.25;
    bust.nod = on && !this.still ? 0.085 * Math.exp(-2.6 * fract(b)) * (0.5 + this.beat) : 0;
    bust.update(this.still ? 0 : dt, look, this.beat);

    this.after = this.held || this.nudge >= 0 ? 0 : this.after + dt;
    this.zoe.want = this.busy ? 0 : this.up ? (on && this.track !== 1 ? 1 : 0) : (on && this.track === 2) || (this.after < 7 && !this.still) ? 1 : 0;
    this.zoe.chase.set(this.hand.y, damp(this.zoe.chase.y, this.up === 1 && this.track === 2 && this.hover ? 1 : 0, 6, dt));
    this.beads.update(dt, this.spin, was, on && this.up === 1, this.up === 1 && !this.busy && this.track === 1);
    this.zoe.update(dt, was - this.spin, this.held, this.still);
    this.zoe.u.man.value = 1 - smooth(m.pour.value);

    const u = this.disc.uniforms,
      tip = this.tip(v3);
    u.beat!.value = this.beat;
    u.needle!.value = Math.hypot(tip.x - this.group.position.x, tip.z);
    u.dir!.value = this.v < 0 ? -1 : 1;
    // за рукой остаётся хвост, а под спокойной рукой тёплые канавки уезжают вперёд
    u.wake!.value = this.held ? -u.dir!.value : u.dir!.value;
    const w = this.waves.u;
    w.spin.value = this.spin;
    w.needle.value = u.needle!.value as number;
    w.dir.value = u.dir!.value as number;
    w.power.value = damp(w.power.value, on && !this.still ? clamp(Math.abs(this.v) / 2) : 0, 8, dt);
    this.waves.mesh.visible = this.waves.skirt.visible = w.power.value > 0.01;
    this.hand.z = damp(this.hand.z, this.held ? 1 : this.nudge >= 0 && this.nudge < 1 ? 0.9 : this.hover * 0.5, this.held ? 16 : 7, dt);
    this.hand.w = damp(this.hand.w, 1 - this.high, 14, dt);
    (u.man!.value as T.Vector4).z = 1 - smooth(m.pour.value);
    (u.arm!.value as T.Vector4).set(tip.x - this.group.position.x - 0.004, tip.z + 0.006, PIVOT.x - 0.014, PIVOT.y + 0.02);
  }

  private play(turned: number) {
    const k = this.track;
    this.pos += turned;
    if (this.stuck && Math.floor(this.pos) !== Math.floor(this.pos - turned)) {
      // заело: игла соскочила на виток назад
      this.pos -= Math.sign(turned || 1);
      this.aim += 0.012;
      this.leanV += 9;
      this.sound('skip', 0.5);
    }
    // раньше начала записи ничего нет: крутится первый оборот
    if (this.pos < 0) this.pos += 1;
    if (this.pos >= BAND.length * TURNS) {
      this.pos = BAND.length * TURNS - 0.001;
      this.carry(0, 0.9);
    } else if (this.track !== k) this.sound('needle', 0.35);
  }

  /** Сцена появилась: игла опускается, и он вырастает из канавок. */
  private enter(time: number) {
    this.held = false;
    if (this.busy) {
      this.over180 = -1;
      this.swap();
    }
    this.nudge = -1;
    this.calm = 0;
    if (this.still || time - this.last < 25) return;
    this.touched = false;
    this.v = TURN;
    this.pos = 0;
    this.high = 0.6;
    this.aim = REST - BAKED - 0.1;
    this.melt.pour.value = 1;
    this.carry(0, 0.6);
    this.trip.up = 0.05;
    this.trip.down = 0.35;
  }
}

const UP = new T.Vector3(0, 1, 0),
  /** вокруг этой оси головка тонарма поднимается */
  SIDE = new T.Vector3(TIP.y - PIVOT.y, 0, PIVOT.x - TIP.x).normalize(),
  SPUN = ['label', 'disc', 'label2', 'disc2'] as const,
  a3 = new T.Vector3(),
  b3 = new T.Vector3(),
  q1 = new T.Quaternion(),
  v3 = new T.Vector3();
