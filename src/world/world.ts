import * as T from 'three';
import { Air } from './air.ts';
import { Assets } from './assets.ts';
import { shared } from './baked.ts';
import { apply, between, clamp, damp, mix, pose, ramp, smooth, type Pose } from './camera.ts';
import { FAR, film, peek, type Ctx, type Cut, type SceneId } from './film.ts';
import { Flaps } from './flaps.ts';
import { Floor } from './floor.ts';
import { Gate } from './gate.ts';
import { Gl, type Quality } from './gl.ts';
import { Crew } from './crew.ts';
import { holo } from './look.ts';
import { Dark } from './dark.ts';
import { Deck } from './deck.ts';
import { Marquee } from './bulbs.ts';
import { Dust } from './dust.ts';
import { Finale } from './finale.ts';
import { Typist } from './typist.ts';
import { Chain } from './chain.ts';
import { Dock } from './dock.ts';
import { Actor, Holos } from './holo.ts';
import { House } from './house.ts';
import { Sign, type Glyphs } from './letters.ts';
import { lights, loadTone, Shadow, spots, syncLights } from './light.ts';
import { Pavilion } from './pavilion.ts';
import { BASE, FLOOR, FRONT, tall, wide, isCover, type AnyRoom, type RoomId } from './plan.ts';
import { Track, type Now } from './track.ts';
import { Veil } from './veil.ts';
import { Vendor } from './vendor.ts';

const DEG = Math.PI / 180,
  WATT = 1 / (4 * Math.PI);
/** Цвет лампы относительно 4300 К: на них настроен баланс белого. */
const K = (kelvin: number) => {
  const body = (k: number) => {
    const t = k / 100,
      r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332,
      g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755,
      b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
    return [r, g, b].map((v) => clamp(v, 1, 255) / 255);
  };
  const a = body(kelvin),
    b = body(4300),
    c = a.map((v, i) => v ** 2.2 / b[i]! ** 2.2),
    m = Math.max(...c);
  return new T.Color(c[0]! / m, c[1]! / m, c[2]! / m);
};

export interface Frame {
  now: Now;
  dt: number;
  time: number;
  pose: Pose;
}

type Key = readonly [number, number];
/** Ход события в секунду клипа guide: 0,85 руки вверх, 2,25 ещё вверху, 3,05 и 4,35 внизу, 5,05 стоп. */
const RISE: readonly Key[] = [
    [0.2, 0],
    [0.3, 0.85],
    [0.72, 2.25],
    [0.8, 3.05],
    [0.97, 4.35],
    [1, 5.05],
  ],
  SWAP: readonly Key[] = [
    [0, 0],
    [0.06, 0.85],
    [0.45, 2.25],
    [0.55, 3.05],
    [0.95, 4.35],
    [1, 5.05],
  ];
const path = (x: number, k: readonly Key[]) => {
  let i = 0;
  while (i < k.length - 2 && x > k[i + 1]![0]) i++;
  return mix(k[i]![1], k[i + 1]![1], ramp(x, k[i]![0], k[i + 1]![0]));
};

/** Весь фильм: одна камера, один свет, сцены по местам. */
export class World {
  readonly gl: Gl;
  readonly assets: Assets;
  readonly ctx: Ctx;
  readonly track = new Track();
  readonly scene = new T.Scene();
  /** всё, что отражается в полу */
  readonly root = new T.Group();
  readonly camera = new T.PerspectiveCamera(40, 1, 0.05, 120);
  readonly house: House;
  readonly holos: Holos;
  readonly pavilion: Pavilion;
  /** группа на площадке, на крыше и у автомата */
  readonly cast: Record<'operator' | 'laptop' | 'boom' | 'roof' | 'lift' | 'walker' | 'host', Actor | null> = { operator: null, laptop: null, boom: null, roof: null, lift: null, walker: null, host: null };
  readonly floor: Floor;
  readonly veil = new Veil();
  readonly flaps = new Flaps();
  readonly air: Air;
  readonly shadow: Shadow;
  readonly pointer = { x: 0, y: 0, sx: 0, sy: 0, inside: false, touch: false };
  readonly vendor: Vendor;
  readonly crew: Crew;
  readonly deck: Deck;
  readonly dark: Dark;
  /** погрузочный док: шесть услуг из одного набора деталей */
  readonly dock: Dock;
  readonly chain: Chain;
  /** свет павильона, его зажигает интро */
  readonly power = { lamp: 0, wash: 0, sky: 1, letters: 1 };
  sign!: Sign;
  /** буквы титров и гирлянда на полу */
  finale: Finale | null = null;
  /** набор названия на крыше: слово едет к новой длине через swell */
  typist: Typist | null = null;
  swell = 1;
  /** лампы на вывеске */
  private readonly marquee = new Marquee();
  /** пыль от ударов букв */
  readonly dust: Dust;
  /** тряска камеры от удара, метры; гаснет сама */
  shake = 0;
  /** начало фильма: камера стоит здесь, не качается за курсором, а луч и группа следят за буквой */
  stand: Pose | null = null;
  hush = false;
  watch: T.Vector3 | null = null;
  private calmK = 1;
  y = 0;
  time = 0;
  /** имя ещё на полу 0, на крыше 1 */
  lift = 0;
  focus: RoomId | null = null;
  /** перелёт не по прокрутке: меню, вход в комнату, смена страницы */
  /** что сейчас в кадре, с учётом доведённой склейки */
  now: Now = { i: 0, id: 'hero', next: 'hero', h: 0, t: 0, near: 0, then: 0 };
  private readonly settle = { i: -1, inner: false, k: 0, to: 0, wait: 0, y: 0 };
  private trip: { from: Pose; t: number; len: number; cut: Cut; hold: boolean } | null = null;
  readonly onFrame: ((f: Frame) => void)[] = [];
  private target = 0;
  private readonly look = new T.Vector2();
  readonly p: Pose = pose(0, 2, 0, 40);
  private readonly ray = new T.Raycaster();
  private readonly aim = new T.Vector3(1, 0, -13);
  private readonly aimTo = new T.Vector3(1, 0, -13);
  private readonly ropes: T.InstancedMesh;
  private lit = '';
  private readonly warm = K(3900);
  /** камера висит над площадкой и смотрит вниз */
  private top = false;

  constructor(canvas: HTMLCanvasElement, base: string, q: Quality) {
    this.gl = new Gl(canvas, q);
    this.assets = new Assets(this.gl.renderer, base, q.phone);
    this.ctx = { plan: q.tall ? tall : wide, aspect: 1, phone: q.tall };
    this.house = new House(this.assets, this.ctx.plan);
    this.holos = new Holos(this.assets);
    this.camera.layers.enable(1);
    this.pavilion = new Pavilion(this.assets, this.ctx.plan);
    this.floor = new Floor(q.phone, q.mirror);
    this.air = new Air(q.steps);
    this.shadow = new Shadow(q.phone ? 512 : 1024);
    this.ropes = new T.InstancedMesh(new T.CylinderGeometry(0.014, 0.014, 1, 5), new T.MeshBasicMaterial({ color: 0x0c0c0e }), 32);
    this.ropes.frustumCulled = false;
    this.gate = new Gate(this.ctx.phone);
    this.gate.onSwap = () => (this.snap = true);
    this.scene.add(this.gate.group, this.root, this.floor.mesh, this.veil.mesh, this.flaps.mesh);
    this.vendor = new Vendor(this.assets, this.ctx.plan);
    this.vendor.film.house = this.house;
    this.crew = new Crew(this.assets, this.floor.target.texture);
    this.crew.flash = (k) => (this.gl.look.flash = Math.max(this.gl.look.flash, k));
    this.crew.phone = this.ctx.phone;
    this.deck = new Deck(this.assets, this.holos);
    this.dark = new Dark(this.assets, this.ctx.phone);
    this.dock = new Dock(this.ctx.phone);
    this.root.add(this.dock.group);
    this.chain = new Chain(this.ctx.plan, this.ctx.phone);
    this.root.add(this.chain.group);
    this.house.rooms.get('empty')!.group.add(this.chain.name);
    this.chain.name.position.set(-0.85, 1.85, -3.9);
    this.crew.group.position.x = this.crew.floor.position.x = FAR.crew;
    this.deck.group.position.x = FAR.deck;
    this.dark.group.position.x = FAR.dark;
    this.root.add(this.house.group, this.pavilion.group, this.ropes, this.vendor.group, this.crew.group, this.deck.group, this.dark.group);
    this.scene.add(this.crew.floor);
    this.dust = new Dust(q.phone ? 160 : 320);
    this.scene.add(this.dust.points);
    this.lamps();
  }

  /** Приборы по списку художника: луч, контровой и четыре заливных. Углы в градусах, сила в ваттах Blender. */
  private lamps() {
    const [a, b, ...w] = spots as [(typeof spots)[0], (typeof spots)[0], ...typeof spots];
    a.color.copy(this.warm);
    a.angle = 16.5 * DEG;
    a.soft = 0.06;
    b.color.setRGB(0.55, 0.7, 1);
    b.angle = 31 * DEG;
    b.soft = 0.9;
    for (const s of w) {
      s.color.copy(K(3900));
      s.angle = 42 * DEG;
      s.soft = 0.9;
    }
  }

  async start(name: string) {
    const [g, m, map, orm] = await Promise.all([
      fetch(`${this.assets.base}world/glyphs.json`).then((r) => r.json()) as Promise<Glyphs>,
      this.assets.model('pav_letters'),
      this.assets.texture('pav_letters'),
      this.assets.texture('pav_letters_orm'),
      loadTone(this.assets.base),
    ]);
    const parts = new Map<string, T.Mesh>();
    m.scene.traverse((o) => {
      if (o instanceof T.Mesh) parts.set((o.name || o.parent?.name) ?? '', o);
    });
    this.sign = new Sign(g, { parts, map, orm });
    this.sign.set(name);
    this.finale = new Finale(this, g);
    this.typist = new Typist(this, name);
    this.root.add(this.sign.group, this.marquee.bulbs.mesh, this.finale.group);
  }

  /** Чистовой пол: бетон с царапинами и лужами, скотч и тени от предметов. */
  async ground() {
    const a = this.assets,
      [map, detail] = await Promise.all([a.texture('pav_floor'), a.texture('pav_detail', { repeat: true }), this.pavilion.tape()]);
    const ao = await a.texture('pav_ao').catch(() => null);
    this.floor.dress(map, detail, ao);
  }

  /** Голограммы на местах: одни работают на площадке, один встречает на крыше, один едет в лифте. */
  async people() {
    await this.holos.load();
    const h = this.holos,
      c = this.cast,
      p = this.ctx.plan,
      t = p.tall,
      add = (a: Actor) => (this.root.add(a.node), a);
    c.operator = add(h.make('camera', { near: true })).at(t ? -0.95 : -3.0, 0, t ? -3.9 : -7.83, Math.PI + (t ? 0.4 : -0.43));
    c.laptop = add(h.make('type', { near: true })).at(t ? 1.75 : 3.1, 0, t ? -6.6 : -9.6, Math.PI + (t ? 0.9 : 1.05));
    c.boom = add(h.make('boom')).at(t ? 3.6 : 6.84, 0, t ? -9.0 : -12.16, Math.PI + 0.8);
    c.roof = add(h.make('guide')).at(p.w / 2 - 0.75, p.top + 0.03, FRONT + 0.15, 0.25);
    c.lift = add(h.make('idle')).at(p.shaft.x, p.shaft.y + 3.46, FRONT - 1.35, 0.12, 1.08);
    c.walker = add(h.make('walk', { near: true })).at(p.machine.x + 4.2, 0, p.machine.z + 0.9, -Math.PI / 2);
    c.host = add(h.make('idle', { near: true }));
    c.host.on = c.host.want = c.host.hands = 0;
    c.host.gaze = 0.8;
    c.host.grab('L', this.dock.palmL).grab('R', this.dock.palmR);
    this.dock.seat(c.host);
    c.roof.want = c.walker.want = 0;
    c.roof.on = c.walker.on = 0;
    c.laptop.gaze = 0.35;
    c.operator.gaze = 0.3;
    c.operator.u.loose.value = 0.35;
    c.roof.free = c.lift.free = c.walker.free = true;
    c.roof.gaze = c.lift.gaze = c.walker.gaze = 0.9;
  }

  /** Вид сверху: оператор едет с тележкой, второй сидит в кресле. На остальных кадрах оба на своих местах. */
  private crane(now: Now) {
    const c = this.cast,
      tl = this.ctx.phone;
    if (!c.operator || !c.laptop) return;
    if (this.top) {
      this.pavilion.glow(now.id === 'steps' ? Math.round(clamp((now.h - 0.06) / 0.88) * 4) : -1, 0.016);
      const d = this.pavilion.ride(now.id === 'steps' ? clamp((now.h - 0.06) / 0.88) : 0);
      c.operator.at(-3.2947 + d.x, 0, -6.6908 + d.z, Math.PI - 1.0721);
      c.laptop.at(5.2285, 0, -10.1414, Math.PI + 1.15);
    } else if (this.moved) {
      c.operator.at(tl ? -0.95 : -3.0, 0, tl ? -3.9 : -7.83, Math.PI + (tl ? 0.4 : -0.43));
      c.laptop.at(tl ? 1.75 : 3.1, 0, tl ? -6.6 : -9.6, Math.PI + (tl ? 0.9 : 1.05));
    }
    this.moved = this.top;
  }
  private moved = false;

  private act(now: Now, dt: number) {
    const c = this.cast;
    if (!c.roof || !c.walker || !c.boom || !c.operator || !c.laptop) return;
    this.dazzle(dt);
    const id = now.t < 0.5 ? now.id : now.next,
      stage = id === 'hero' || id === 'roof' || id === 'house' || id === 'yours' || id === 'foot' || id === 'steps';
    c.boom.want = this.lift < 0.3 ? 1 : 0;
    c.operator.want = c.laptop.want = stage ? 1 : 0;
    const near = (id === 'machine' || id === 'board') && !this.ctx.phone;
    // коробка поехала: камера пройдёт сквозь него, поэтому продавец уступает место
    c.walker.want = near && !this.vendor.film.on ? 1 : 0;
    if (this.vendor.film.on) c.walker.on = Math.max(0, c.walker.on - dt * 3);
    if (near) {
      const x = c.walker.node.position,
        m = this.ctx.plan.machine,
        // встаёт так, чтобы его было видно целиком и в узком окне
        end = m.x + Math.min(1.12, 0.47 * this.ctx.aspect);
      if (x.x > end) x.x -= 1.015 * dt;
      else if (c.walker.speed > 0) {
        c.walker.speed = 1;
        if (!this.stood) c.walker.play('idle', 0.4, 0);
        this.stood = true;
        // работает вместе с гостем: показывает коробку, провожает её вниз и подаёт рукой
        const v = this.vendor.watch,
          w = c.walker,
          busy = v.phase !== 'idle';
        w.node.rotation.y = damp(w.node.rotation.y, busy && v.phase !== 'fly' ? -0.8 : -0.55, 3, dt);
        w.led = busy && v.phase === 'look';
        w.free = !busy;
        // продавец: глянул на товар и вернул взгляд покупателю, а рука осталась у коробки
        if (!busy || this.shown.distanceToSquared(v.at) > 0.004) {
          this.shown.copy(v.at);
          this.glance = 0;
        }
        this.glance += dt;
        const wares = busy && (v.phase === 'fall' || this.glance < 0.7);
        w.see = wares ? v.at : w.guest;
        w.gaze = damp(w.gaze, wares ? 0.6 : 0.95, 6, dt);
        if (busy) {
          const l = w.lend,
            s = w.eye(this.hail).sub(v.at);
          l.want = v.phase === 'fall' ? 0.35 : 0.95;
          l.side = 'R';
          l.to.copy(v.at).addScaledVector(s, 0.42 / Math.max(0.42, s.length()) + 0.25);
        }
      }
    }
  }
  private stood = false;
  private readonly shown = new T.Vector3();
  private glance = 0;
  private readonly arm = new T.Vector3();
  private readonly beamTo = new T.Vector3();
  private readonly glare = { in: 0, hold: 0, rest: 9 };

  /** Гость светит прибором в лицо: люди на площадке щурятся, инженер прикрывает глаза ладонью. */
  private dazzle(dt: number) {
    const s = spots[0]!,
      c = this.cast,
      g = this.glare,
      dir = this.beamTo.copy(s.to).sub(s.pos).normalize();
    for (const a of [c.operator, c.laptop, c.boom]) {
      if (!a?.node.visible) continue;
      const to = a.eye(this.arm).sub(s.pos).normalize(),
        k = smooth(ramp(to.dot(dir), Math.cos(s.angle * 1.05), Math.cos(s.angle * 0.75))) * clamp(this.power.lamp);
      a.u.squint.value = damp(a.u.squint.value, k * 0.55, 9, dt);
      a.u.kick.value
        .copy(to)
        .negate()
        .multiplyScalar(0.35 + 1.05 * k);
      if (a !== c.laptop) continue;
      g.in = k > 0.5 ? g.in + dt : 0;
      g.rest += dt;
      if (g.in > 0.25 && g.rest > 4 && !this.still && !a.led) [g.hold, g.rest] = [1.6, 0];
      g.hold = k < 0.2 ? 0 : Math.max(0, g.hold - dt);
      if (a.led) continue;
      const l = a.lend;
      l.want = g.hold > 0 ? 1 : 0;
      if (g.hold > 0) {
        l.side = 'L';
        a.eye(l.to).addScaledVector(to, -0.14);
        l.to.y += 0.09;
      }
    }
  }
  private readonly hail = new T.Vector3();
  /** меню: кабина грузового лифта, в её проёме стоит сцена выбранной страницы */
  menu = false;
  menuK = 0;
  readonly gate: Gate;
  /** затемнение всего кадра: 1 темно */
  fade = 1;
  snap = true;
  /** смена слова на крыше: 0..1, буквы уходят вверх, и кран приносит новые */
  private swap: { t: number; text: string; done: () => void } | null = null;
  asleep = false;
  /** человек просил меньше движения */
  still = false;
  private readonly was = new T.Vector3();

  private left = -99;
  private bow = 0;
  private readonly dv = new T.Vector3();

  /** Крыша: он ставит буквы руками. Ход жеста ведут сами буквы, поэтому назад по прокрутке жест тоже идёт назад. */
  private conduct(dt: number) {
    const a = this.cast.roof,
      sw = this.swap,
      L = this.lift;
    // в финале он ушёл с крыши в пустую комнату
    if (!a || this.finale?.host) return;
    a.want = L > 0.2 ? 1 : 0;
    const ty = this.typist,
      go = sw ? sw.t : L < 0.995 ? L : (ty?.go ?? -1);
    if (ty?.cheer) [ty.cheer, this.bow] = [false, 0.6];
    if (go >= 0) {
      a.scrub('guide', path(go, sw || L >= 0.995 ? SWAP : RISE));
      this.bow = 0;
    } else {
      const was = this.bow;
      this.bow += dt;
      if (was < 1.1 && this.bow >= 1.1) a.scrub(null).play('wave', 0.45);
      if (was < 3.5 && this.bow >= 3.5) a.play('idle', 0.4, 0);
    }
    // вся площадка провожает буквы взглядом
    const n = this.sign.letters.length,
      fly = sw ? (sw.t < 0.45 ? sw.t / 0.45 : (sw.t - 0.45) / 0.55) : L,
      on = (sw || (L > 0.02 && L < 0.98)) && n > 0,
      to = this.watch ?? ty?.eye ?? (on ? this.sign.letters[Math.min(n - 1, Math.floor(fly * n))]!.node.position : null);
    for (const c of [this.cast.operator, this.cast.laptop, this.cast.boom, this.cast.lift, a]) if (c && (to || c.see !== c.guest)) c.see = to;
  }

  /** Кран меняет вывеску. Возвращает обещание: буквы стоят. */
  rename(text: string) {
    return new Promise<void>((done) => {
      this.swap?.done();
      this.swap = { t: 0, text, done };
    });
  }

  resize(w: number, h: number, dpr?: number) {
    this.gl.resize(w, h, dpr);
    holo.pitch.value = 3.7 * (this.gl.main.height / h) ** 0.8;
    holo.tall.value = this.gl.main.height;
    this.air.resize(this.gl.main.width, this.gl.main.height);
    this.ctx.aspect = w / h;
    this.flaps.resize(w, h);
    const m = this.floor.target,
      k = Math.min(1, w / h);
    m.setSize(Math.max(64, Math.round(this.gl.q.mirror * Math.min(1, k * 1.4))), Math.round(this.gl.q.mirror * Math.min(1, h / w)));
  }

  scroll(y: number, jump = false) {
    this.target = y;
    if (jump) this.y = y;
  }

  /** Камера сама летит из нынешней точки туда, где теперь стоит страница. */
  travel(len = 1.5, cut: Cut = 'none', hold = false, from = 0) {
    // из коробки: комната уже встала в дом, камера в ту же точку перед ней, шва не видно
    const at = this.vendor.film.land();
    if (at) {
      this.was.copy(at.pos);
      at.pos.x -= this.pointer.sx * 0.22;
      at.pos.y -= this.pointer.sy * 0.12;
    }
    this.trip = { from: at ?? { ...this.p, pos: this.p.pos.clone() }, t: from, len, cut, hold };
  }

  /** Список работ показал на другую строку: едем к её комнате. Соседи по пустой комнате просто меняются. */
  choose(id: AnyRoom) {
    const was = this.ctx.pick;
    if (id === was) return;
    const now = this.track.at(this.y),
      here = (now.t < 0.5 ? now.id : now.next) === 'pick';
    if (here && !this.asleep && was && !(isCover(id) && isCover(was)) && (!this.trip || this.trip.cut === 'none')) this.travel(this.still ? 0.01 : 0.95);
    this.ctx.pick = id;
  }

  /** Новая страница готова: склейке можно открываться. */
  release() {
    if (this.trip) this.trip.hold = false;
  }

  get busy() {
    return this.trip !== null;
  }

  private seat(i: number, n: number) {
    const s = this.sign,
      l = s.letters[i]!,
      p = this.ctx.plan,
      big = Math.min(3.2, 17.2 / s.width),
      top = s.roof(p);
    const ground = { x: 0, y: 0, z: 0, r: 0, k: big };
    if (p.tall) {
      const u = (l.x + s.width / 2) / s.width,
        x0 = -3.0,
        z0 = -8.4,
        x1 = 7.7,
        z1 = -19.6;
      ground.x = mix(x0, x1, u);
      ground.z = mix(z0, z1, u);
      ground.r = Math.atan2(-(z1 - z0), x1 - x0);
    } else {
      const X = l.x * big;
      ground.x = X;
      ground.z = -16.5 + 0.9 * (X / 10) ** 2 + ((i * 37) % 7) * 0.014;
      ground.r = X * 0.012;
    }
    const roof = { x: top.x + l.x * top.k * this.swell, y: p.sign.y, z: FRONT - 0.45, r: 0, k: top.k * this.swell };
    return { ground, roof, d: i / Math.max(1, n - 1) };
  }

  private readonly m4 = new T.Matrix4();
  private readonly qt = new T.Quaternion();
  private readonly e3 = new T.Euler();
  private readonly s3 = new T.Vector3();
  private readonly v3 = new T.Vector3();

  private letters(dt: number) {
    let ropes = 0;
    const sw = this.swap;
    if (sw) {
      const was = sw.t;
      sw.t += dt / 3.4;
      if (was < 0.45 && sw.t >= 0.45) this.sign.set(sw.text);
      if (sw.t >= 1) {
        this.swap = null;
        sw.done();
      }
    }
    const n = this.sign.letters.length,
      away = (d: number) => {
        if (!sw) return 0;
        if (sw.t < 0.45) return ramp(sw.t, d * 0.12, d * 0.12 + 0.3) ** 2;
        return 1 - smooth(ramp(sw.t, 0.45 + d * 0.2, 0.75 + d * 0.25));
      };
    this.sign.letters.forEach((l, i) => {
      const { ground: a, roof: b, d } = this.seat(i, n),
        t = ramp(this.lift, d * 0.22, d * 0.22 + 0.78),
        up = smooth(ramp(t, 0, 0.8)),
        over = smooth(ramp(t, 0.24, 0.9)),
        down = smooth(ramp(t, 0.82, 1));
      const high = b.y + 1.1 + d * 0.5,
        x = mix(a.x, b.x, over),
        z = mix(a.z, b.z, over),
        y = mix(mix(a.y, high, up), b.y, down);
      const gone = away(d) * 11,
        hang = (t > 0 && t < 1) || gone > 0.01 ? 1 : 0,
        vx = (x - l.node.position.x) / Math.max(dt, 0.004);
      l.v += (-l.a * 9 - l.v * (hang ? 1.1 : 7) - clamp(vx, -6, 6) * 0.1 * hang + Math.sin(this.time * 1.3 + i * 2.1) * 0.12 * hang) * dt;
      l.a = clamp(l.a + l.v * dt, -0.35, 0.35);
      const k = mix(a.k, b.k, over);
      l.node.position.set(x + l.gx, y + k + gone + l.drop, z);
      l.node.rotation.set(0, mix(a.r, b.r, over) + l.a * 0.6, l.a);
      l.node.scale.setScalar(k);
      l.mesh.position.y = -1;
      if ((hang || l.rope) && ropes < 31)
        for (const q of [-0.3, 0.3]) {
          this.v3.set(x + l.gx + q * l.w * k * Math.cos(l.node.rotation.y), y + k + gone + l.drop + 9, z);
          this.m4.compose(this.v3, this.qt.setFromEuler(this.e3.set(0, 0, l.a * 0.2)), this.s3.set(1, 18, 1));
          this.ropes.setMatrixAt(ropes++, this.m4);
        }
      l.mat.uniforms.lamp!.value = Math.max(l.glow, this.finale?.glow ?? 0) * 1.9;
    });
    this.ropes.count = ropes;
    if (ropes) this.ropes.instanceMatrix.needsUpdate = true;
    this.ropes.visible = ropes > 0;
    this.marquee.update(this.sign, this.finale?.glow ?? 0, this.time);
  }

  private rig() {
    const [a, b, ...four] = spots as [(typeof spots)[0], (typeof spots)[0], ...typeof spots];
    const p = this.ctx.plan,
      L = smooth(this.lift),
      y = p.sign.y + p.sign.h / 2,
      w = this.power,
      tl = p.tall,
      n = tl ? 2 : 4;
    a.pos.set(mix(tl ? -4.8 : -8.98, tl ? -8 : -16.45, L), mix(tl ? 11.6 : 7.06, tl ? 19 : 15.53, L), mix(tl ? -19.5 : -22.59, -24, L));
    a.to.copy(this.aim);
    a.angle = mix(16.5, 9.5, L) * DEG;
    a.power = mix(35840, 17000, L) * WATT * w.lamp;
    b.pos.set(mix(tl ? -4 : -6.4, -13, L), mix(5.06, 9, L), mix(tl ? -1 : -5.6, -11, L));
    b.to.set(mix(1.2, 0, L), mix(1.44, 4.5, L), mix(tl ? -13 : -16.5, FRONT, L));
    b.color.setRGB(mix(1, 0.55, L), mix(0.97, 0.7, L), 1);
    b.angle = mix(37, 31, L) * DEG;
    b.power = mix(tl ? 1100 : 2304, 5200, L) * WATT * w.wash;
    four.forEach((s, i) => {
      const k = [0.8, 1, 1.1, 1.15][i]!,
        gx = [-6.5, -2.2, 2.2, 6.5][i]!,
        j = i % n,
        rx = ((j - (n - 1) / 2) * p.w * 1.05) / n,
        u = i / 3;
      if (tl) {
        // диагональный ряд букв: заливной прибор висит перед каждой парой
        s.pos.set(mix(mix(-3.6, 5.6, u), rx, L), mix(4.6, p.top + 4.3, L), mix(mix(-6.0, -17, u), -19, L));
        s.to.set(mix(mix(-2.6, 7, u), rx * 0.97, L), mix(1.36, y, L), mix(mix(-8.8, -19.2, u), FRONT - 0.3, L));
      } else {
        s.pos.set(mix(gx, rx, L), mix(4.74, p.top + 4.3, L), mix(-13.78, -19, L));
        s.to.set(mix(gx * 1.05, rx * 0.97, L), mix(1.36, y, L), mix(-16.3, FRONT - 0.3, L));
      }
      s.color.copy(this.warm);
      s.angle = mix(42, 33, L) * DEG;
      s.power = mix(tl ? 560 : 736, tl && i > 1 ? 0 : 820, L) * k * WATT * w.wash;
    });
    if (this.top) {
      // вид сверху: один тёплый прибор сбоку, тени от рельсов длинные
      a.pos.set(-9, 6, -13.5);
      a.to.set(-0.5, 0, -7.4);
      a.angle = 0.4974;
      a.soft = 0.16;
      a.color.setRGB(1, 0.7745, 0.5373);
      a.power = 2626 * w.lamp;
      b.power = 0;
      for (const s of four) s.power = 0;
    } else {
      a.soft = 0.06;
      a.color.copy(this.warm);
    }
    if (this.dock.on) this.dock.rig(spots, this.warm, w.lamp);
    if (this.chain.on) this.chain.rig(spots, this.warm, w.lamp, 0.016);
    lights.sky.value.set(0.01, 0.015, 0.028).multiplyScalar(w.sky * (this.top ? 2.2 : 1));
    this.finale?.light();
    this.typist?.rig();
    syncLights();
  }

  /** Док стоит в том же павильоне, но кадр у него свой: дом и площадка в нём не видны. */
  private places(now: Now, dt: number) {
    const id = now.t < 0.5 ? now.id : now.next,
      d = this.dock,
      home = this.p.pos.x < 40 && this.fade < 1;
    d.on = id === 'services' && home && this.p.pos.x < -11;
    d.still = this.still;
    this.ray.setFromCamera(this.look.set(this.pointer.x, this.pointer.y), this.camera);
    d.update(dt, d.on, now.id === 'services' ? now.h : 0, now.id === 'services' ? now.near : now.then, this.ray.ray, this.pointer.inside && !this.menu && !this.trip);
    this.ctx.door = d.on ? d.near : 0;
    const a = this.cast.host;
    if (a && d.on !== this.docked) {
      this.docked = d.on;
      a.on = 0;
      if (d.on) d.seat(a);
    }
    if (a) a.want = d.on && d.y > 1 ? 1 : 0;
    const c = this.chain;
    c.on = id === 'steps' && home && c.ready;
    c.still = this.still;
    c.update(dt, c.on, now.id === 'steps' ? now.h : 0);
    this.ctx.chain = c.on ? c.h : undefined;
  }

  private docked = false;

  /** Метки: герой и оператор по очереди встречают шар, остальные на это время уходят с площадки. */
  private marks(dt: number) {
    const { host, operator: mate, laptop, boom } = this.cast,
      c = this.chain;
    if (!host || !mate || !laptop || !boom) return;
    if (c.on !== this.marked) {
      this.marked = c.on;
      const tl = this.ctx.phone;
      mate.play(c.on ? 'idle' : 'camera', 0, 0);
      mate.on = laptop.on = boom.on = 0;
      if (c.on) host.on = 0;
      else mate.at(tl ? -0.95 : -3.0, 0, tl ? -3.9 : -7.83, Math.PI + (tl ? 0.4 : -0.43));
    }
    if (!c.on) return;
    c.people(host, mate);
    laptop.want = boom.want = 0;
    this.pavilion.glow(c.mark, dt);
    const r = this.house.rooms.get('empty')!,
      lit = c.lit ? 1 : 0;
    if (r.want !== lit) {
      this.house.light('empty', lit);
      if (lit && !this.still) r.vel += 1.2;
    }
  }
  private marked = false;

  /** Точка мира под курсором: на полу или на срезе дома. */
  private point() {
    const c = this.pointer;
    this.ray.setFromCamera(this.look.set(c.sx, c.sy), this.camera);
    const o = this.ray.ray.origin,
      d = this.ray.ray.direction;
    const wall = (FRONT + 0.4 - o.z) / d.z;
    if (d.z < 0) shared.lamp.value.set(o.x + d.x * wall, o.y + d.y * wall, FRONT + 1.6);
    shared.lampI.value = damp(shared.lampI.value, c.inside && !this.vendor.film.on ? 0.62 : 0, 4, 0.016);
    if (this.lift < 0.5) {
      const zz = this.ctx.plan.tall ? -11.5 : -14,
        k = clamp((zz - o.z) / Math.min(-0.05, d.z), 0, 40);
      this.aimTo.set(clamp(o.x + d.x * k, -9, 9), 0, zz + clamp((o.y + d.y * k - 2) * -0.8, -1.5, 3.5));
    } else this.aimTo.set(clamp(o.x * 0.3 + c.sx * 4 - 2.2, -7, 6), 0, -13 + c.sy * -2);
  }

  /** Рука замерла посреди пути: доводим картинку до ближайшего целого кадра, чтобы никто не смотрел на белый экран или в тёмную стену. Страница при этом стоит. */
  private rest(dt: number): Now {
    const raw = this.track.at(this.y),
      r = this.settle,
      gone = Math.abs(this.y - r.y),
      // услуги стоят каждая на своём предмете, остальные секции живут внутри себя непрерывно
      n = raw.id === 'services' && raw.t <= 0 && !raw.near ? 5 : 0,
      at = n ? raw.h * n : raw.t;
    r.y = this.y;
    if (raw.i !== r.i || n > 0 !== r.inner || (!n && raw.t <= 0) || raw.id === raw.next || this.trip) {
      r.i = raw.i;
      r.inner = n > 0;
      r.k = r.wait = 0;
      return raw;
    }
    const to = Math.round(at);
    r.wait = gone < 0.5 ? r.wait + dt : 0;
    if (r.k === 0) r.to = to;
    if (r.wait > 0.32 && to === r.to) r.k = Math.min(1, r.k + dt / 0.8);
    else if (r.wait === 0 || to !== r.to) r.k = Math.max(0, r.k - gone / (this.track.vh * 0.14) - dt * 1.6);
    if (r.k === 0) return raw;
    const v = mix(at, r.to, smooth(r.k));
    return n ? { ...raw, h: v / n } : { ...raw, t: v };
  }

  /** Ход сцены, как у Track.phase, но с учётом доведённой картинки. */
  private phase(id: SceneId) {
    const n = this.now;
    return n.t > 0 && n.id === id ? 1 + n.t : n.t > 0 && n.next === id ? n.t - 1 : this.track.phase(id, this.y);
  }

  frame(dt: number) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    shared.time.value = lights.time.value = this.time;
    this.y = Math.abs(this.target - this.y) < 0.2 ? this.target : damp(this.y, this.target, this.pointer.touch ? 16 : 9, dt);
    const c = this.pointer,
      idle = this.pointer.inside ? 1 : 0,
      sway = this.still ? 0 : 1;
    c.sx = damp(c.sx, idle ? c.x : Math.sin(this.time * 0.31) * 0.45 * sway, 5, dt);
    c.sy = damp(c.sy, idle ? c.y : Math.sin(this.time * 0.23 + 1) * 0.25 * sway, 5, dt);
    this.gate.update(dt);
    const over = this.gate.shown,
      now = (this.now = over ? { i: this.track.at(this.y).i, id: over, next: over, h: 0.5, t: 0, near: 0, then: 0 } : this.rest(dt)),
      a = film[now.id],
      b = film[now.next],
      x = this.ctx,
      cut = now.id === now.next ? 'none' : (a.cut ?? 'none'),
      last = this.track.stops[now.i],
      end = a.pose(x, last && last.b > last.a ? 1 : 0.5, now.near),
      start = b.pose(x, now.then ? 0.5 : 0, now.then);
    if (now.t <= 0) Object.assign(this.p, over ? peek(x, over, this.gate.area) : a.pose(x, now.h, now.near));
    else if (cut === 'flaps') between(end, start, smooth(now.t), this.p);
    else if (cut === 'none') between(end, start, smooth(now.t), this.p, x.page ? undefined : a.via?.(x));
    else {
      const half = now.t < 0.5;
      Object.assign(this.p, half ? end : start);
      this.p.pos.z += half ? -now.t * now.t * 1.2 : (1 - now.t) * (1 - now.t) * 1.2;
    }
    const ty = this.typist;
    // на странице письма сцена «ваше имя» занимает несколько разделов подряд: между ними камера не отходит
    const typing = !over && (now.t < 0.5 ? now.id : now.next) === 'yours',
      same = now.id === now.next || now.t <= 0;
    if (ty && ty.near > 0 && typing) {
      // гость печатает: камера у вывески, а на телефоне ещё и выше клавиатуры
      between(this.p, ty.view(now.h), smooth(ty.near) * (same ? 1 : Math.abs(1 - now.t * 2)), this.p);
    }
    let shut = 0,
      open = 0;
    const board = now.id === 'board' ? 1 : 0;
    if (now.next === 'board' && now.t > 0) shut = ramp(now.t, 0.46, 1.02) * 0.98;
    if (board) {
      shut = 1;
      open = now.t;
    }
    let veil: Cut = cut,
      vt = now.t;
    const trip = this.trip;
    if (trip) {
      trip.t = Math.min(trip.hold ? 0.5 : 1, trip.t + dt / trip.len);
      if (trip.cut === 'none') between(trip.from, this.p, smooth(trip.t), this.p);
      else {
        if (trip.t < 0.5) Object.assign(this.p, trip.from, { pos: trip.from.pos.clone() });
        if (trip.cut === 'flaps') {
          shut = ramp(trip.t, 0, 0.48);
          open = ramp(trip.t, 0.52, 1);
        } else [veil, vt] = [trip.cut, trip.t];
      }
      if (trip.t >= 1) this.trip = null;
    }
    const unbox = this.vendor.film;
    if (unbox.on && !trip) unbox.step(dt, this.time, this.p, x.aspect);
    if (!trip && this.vendor.dive > 0) [veil, vt] = ['box', this.vendor.dive * 0.5];
    this.flaps.set(shut, open, this.time, this.pointer, trip ? 1 : 0);
    // пока этаж не выбран, в проёме сцена, у которой стоит страница
    this.menuK = this.gate.k;
    if (this.menuK > 0 && !over && !trip) {
      const half = now.t < 0.5,
        m = peek(x, half ? now.id : now.next, this.gate.area, half ? now.h : 0, half ? now.near : now.then);
      if (Math.abs(this.p.pos.x - m.pos.x) < 30) between(this.p, m, this.gate.edge, this.p);
    }
    this.p.sy += this.gate.shift * 2;
    this.gl.look.dark = this.fade;
    const want = over ? (over === 'hero' ? 0 : 1) : this.track.has('roof') ? clamp((this.phase('hero') - 1) * 0.55 + clamp(this.phase('roof')) * 0.45) : this.track.has('hero') ? 0 : 1,
      step = (trip ? 1.1 : 2.4) * dt;
    this.lift = this.snap ? want : this.lift + clamp(want - this.lift, -step, step);
    this.snap = false;
    const side = (this.p.pos.x < 30 ? 1 : 0.08) * (trip ? 1 : 1 - unbox.hush);
    if (this.stand) Object.assign(this.p, this.stand, { pos: this.p.pos.copy(this.stand.pos) });
    this.calmK = this.hush ? 0 : damp(this.calmK, 1, 1.6, dt);
    this.p.pos.x += c.sx * 0.22 * side * this.calmK;
    this.p.pos.y += c.sy * 0.12 * side * this.calmK;
    if (this.shake > 0.0005) {
      const s = this.still ? 0 : this.shake;
      this.p.pos.x += Math.sin(this.time * 61) * s;
      this.p.pos.y += Math.sin(this.time * 47 + 1) * s;
      this.shake *= Math.exp(-9 * dt);
    }
    const px = this.p.pos,
      vx = (px.x - this.was.x) / Math.max(dt, 0.004),
      vy = (px.y - this.was.y) / Math.max(dt, 0.004),
      blur = Math.abs(px.x - this.was.x) < 3 && !this.still && this.menuK < 0.01 ? 1 : 0;
    this.was.copy(px);
    const sw = this.gl.look.sweep,
      kx = clamp(vx * 0.0016, -0.022, 0.022) * blur * (this.chain.on ? 0.3 : 1),
      ky = clamp(vy * 0.0022, -0.022, 0.022) * blur;
    const g = holo.drag.value,
      v = this.dv;
    v.x += ((clamp(-vx * 0.014, -0.07, 0.07) * blur - g.x) * 90 - v.x * 9) * dt;
    v.y += ((clamp(-vy * 0.012, -0.05, 0.05) * blur - g.y) * 90 - v.y * 9) * dt;
    g.addScaledVector(v, dt);
    sw.set(damp(sw.x, Math.abs(kx) > 0.004 ? kx : 0, 14, dt), damp(sw.y, Math.abs(ky) > 0.004 ? ky : 0, 14, dt));
    if (now.id === 'machine' && now.t < 0.5 && !trip && !over) {
      if (unbox.on) this.vendor.tremble(this.p);
      else this.vendor.lean(this.p, a.pose(x, now.h, 1));
    }
    if (px.x >= 105) this.p.pitch += this.dark.peek;
    apply(this.camera, this.p, x.aspect);
    this.point();
    if (this.watch) this.aimTo.set(this.watch.x * 0.92, 0, this.watch.z + 1.2);
    this.aim.lerp(this.aimTo, 1 - Math.exp((this.watch ? -9 : -4) * dt));
    this.top = this.p.pitch < -1.2 && this.p.pos.x < 30;
    ty?.update(dt, typing);
    this.letters(dt);
    this.places(now, dt);
    this.rig();
    lights.sat.value = this.top ? 1.15 : mix(1.15, 1, smooth(this.lift));
    const shade = this.floor.mesh.material.uniforms.aoW!.value as T.Vector4,
      up = smooth(this.lift),
      tl = this.ctx.plan.tall;
    if (this.floor.shaded) shade.set(this.top ? 0 : 1 - up, this.top ? 1 : 0, this.top || tl ? 0 : up, this.top || !tl ? 0 : up);
    this.air.state.haze = this.top ? 0 : mix(1, 0.6, smooth(this.lift));
    if (this.dock.on) {
      shade.set(0, 0, 0, 0);
      this.air.state.haze = this.dock.haze;
      lights.sat.value = 1.05;
    }
    if (this.chain.on) this.air.state.haze = 0.8;
    this.rooms(now);
    const cell = this.house.rooms.get((now.t < 0.5 ? now.id : now.next) as AnyRoom)?.cell;
    if (cell) {
      // у шахты стоит текст, поэтому рядом с ней лифт ждёт этажом выше или ниже
      const f = Math.round((cell.y - BASE) / FLOOR);
      this.pavilion.call(cell.x < -3 ? (f === 0 ? 1 : f - 1) : f);
    }
    this.pavilion.update(dt, this.lift, this.aim, c.sx * 0.5, this.p.pos.x < 40 && this.p.pos.z > -19 && !this.top && !this.dock.on && !this.chain.on, clamp(this.power.wash));
    ty?.hoist();
    this.pavilion.rails.visible = this.top;
    this.crane(now);
    if (this.cast.lift) this.cast.lift.node.position.y = this.pavilion.cab.y + 0.13;
    this.ray.setFromCamera(this.look.set(c.x, c.y), this.camera);
    this.house.aim(this.ray.ray, c.inside && !this.menu && !this.trip && !this.vendor.film.on);
    this.house.still = this.still;
    this.house.update(dt, this.look.set(c.sx, c.sy));
    this.act(now, dt);
    this.finale?.update(dt, now, this.p.pos.x < 40);
    this.conduct(dt);
    this.marks(dt);
    this.dust.update(dt, this.gl.main.height);
    this.ray.setFromCamera(this.look.set(c.sx, c.sy), this.camera);
    this.holos.view.copy(this.ray.ray);
    this.ray.setFromCamera(this.look.set(c.x, c.y), this.camera);
    this.holos.ray.copy(this.ray.ray);
    Actor.eyes.copy(this.camera.position);
    Actor.still = this.still;
    this.holos.boost = this.dock.on || this.chain.on ? 1.35 : this.crew.group.visible && this.crew.hall < 0.99 ? 0.9 + (1 - this.crew.hall) * 2.6 : 0.9;
    this.holos.update(dt, this.time, c.inside);
    this.veil.set(veil, vt, this.time, x.aspect);
    const at = this.p.pos.x;
    const home = at < 40,
      group = at >= 40 && at < 75,
      id = now.t < 0.5 ? now.id : now.next;
    if (group && !this.crew.group.visible) this.crew.enter(this.time - this.left > 25);
    if (!group && this.crew.group.visible) this.left = this.time;
    this.crew.group.visible = this.crew.floor.visible = group;
    this.deck.group.visible = at >= 75 && at < 105;
    this.dark.group.visible = at >= 105;
    this.house.group.visible = this.pavilion.group.visible = this.sign.group.visible = home;
    this.vendor.group.visible = home && this.vendor.ready;
    this.dock.group.visible = this.dock.on;
    this.chain.group.visible = this.pavilion.marks.visible = this.chain.on;
    this.chain.name.visible = this.chain.on && this.chain.lit;
    if (this.dock.on) this.house.group.visible = this.pavilion.group.visible = this.sign.group.visible = this.vendor.group.visible = false;
    if (this.dock.on) for (const a of [this.cast.roof, this.cast.lift]) if (a) a.node.visible = false;
    this.vendor.want = id === 'machine' || id === 'board' || id === 'yours' || id === 'house' || id === 'foot' ? 1 : 0.12;
    if (this.finale?.off) this.vendor.want = 0.12;
    if (home) this.vendor.update(dt, this.time, c.sx);
    if (group) {
      this.crew.notice(this.holos.over);
      if (now.id === 'crew' || this.crew.film > 0) {
        this.gl.look.film = 1;
        this.gl.look.filmMix = this.crew.film;
      }
      this.crew.update(dt, this.time, now.id === 'crew' ? now.h : 0, this.camera, (now.id === 'crew' || now.t > 0.88) && !this.trip);
    }
    x.solo = group ? this.crew.centre : 0;
    if (this.deck.group.visible) this.deck.update(dt, this.time, this.look.set(c.sx, c.sy));
    if (this.dark.group.visible) {
      this.dark.still = this.still;
      this.dark.size = this.gl.main.height;
      this.dark.update(dt, this.time);
    }
    for (const f of this.onFrame) f({ now, dt, time: this.time, pose: this.p });
    this.assets.pump();
    if (!this.asleep) this.draw(home, group, shut >= 0.98 && open <= 0);
  }

  private rooms(now: Now) {
    const id: SceneId = now.t < 0.5 ? now.id : now.next,
      lit = id === 'pick' ? [this.ctx.pick ?? 'klawis'] : (film[id].lit ?? 'none'),
      go = now.t > 0.1 && now.t < 0.9 && Array.isArray(film[now.id].lit) && Array.isArray(film[now.next].lit),
      base = go || (this.ctx.phone && this.ctx.page && Array.isArray(lit)) ? 0.32 : 0,
      key = `${id}:${go ? 1 : 0}:${this.ctx.pick ?? ''}:${this.menu ? 1 : 0}:${this.focus ?? ''}:${this.finale?.mark ?? ''}${this.typist?.mark ?? ''}`;
    if (key === this.lit) return;
    this.lit = key;
    const all = this.house.rooms;
    const seen = (id === 'pick' ? (this.ctx.pick ?? null) : id) as AnyRoom | null;
    this.house.close = !this.menu && seen && all.has(seen) ? seen : null;
    // на странице работы из автомата она живёт в пустой комнате; на главной комната снова сдаётся
    const one = id === 'pick' ? this.ctx.pick : id;
    if (one && isCover(one)) this.house.tenant(one);
    else if (!this.ctx.page) this.house.tenant(null);
    for (const r of all.keys()) {
      const k0 = this.focus ? (r === this.focus || (isCover(r) && this.focus === 'empty') ? 1 : 0.22) : lit === 'all' ? 1 : lit !== 'none' && lit.includes(r) ? 1 : base,
        k = this.typist?.room(r, k0) ?? k0;
      this.house.light(r, this.finale?.room(r, k, this.focus) ?? k);
    }
    if (Array.isArray(lit)) {
      const near = new Set<AnyRoom>([...lit, ...((Array.isArray(film[now.next].lit) ? film[now.next].lit : []) as AnyRoom[])]);
      for (const r of all.keys())
        if (near.has(r)) void this.house.sharpen(r);
        else this.house.blur(r);
    }
  }

  /** Шейдеры готовим заранее, пока гость смотрит другую сцену: первый показ не должен дёрнуть. */
  async prepare() {
    const r = this.gl.renderer,
      was = r.getRenderTarget();
    r.setRenderTarget(this.gl.main);
    const done = r.compileAsync(this.scene, this.camera);
    r.setRenderTarget(was);
    await done.catch(() => {});
  }

  private draw(home: boolean, group: boolean, blind: boolean) {
    const r = this.gl.renderer,
      low = home && !blind;
    this.root.visible = !blind;
    r.info.reset();
    const casters = this.dock.on ? this.dock.casters() : this.chain.on ? this.chain.casters() : home && this.lift < 1 ? this.sign.letters.map((l) => l.node) : [];
    if (home && this.finale?.group.visible) casters.push(...this.finale.nodes);
    this.root.updateMatrixWorld();
    if (low) this.shadow.render(r, casters);
    this.floor.mesh.visible = low;
    if (low) this.floor.reflect(r, this.scene, this.root, this.camera);
    if (group && !blind) {
      this.crew.floor.visible = false;
      this.floor.reflect(r, this.scene, this.root, this.camera);
      this.crew.floor.visible = true;
      this.floor.mesh.visible = false;
      this.crew.size(this.gl.main.width, this.gl.main.height);
    }
    const res = this.floor.mesh.material.uniforms.res!.value as T.Vector2;
    res.set(this.gl.main.width, this.gl.main.height);
    const air = low && this.power.lamp > 0 ? { target: this.air.target, draw: () => this.air.render(this.gl, this.camera, this.gl.main.depthTexture) } : null;
    this.gl.render(this.scene, this.camera, this.time, air);
  }
}
