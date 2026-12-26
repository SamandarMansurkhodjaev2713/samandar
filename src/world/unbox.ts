import * as T from 'three';
import { between, clamp, damp, mix, pose, ramp, smooth, type Pose } from './camera.ts';
import type { House } from './house.ts';
import { INNER } from './inner.ts';
import { FRONT, isCover, WIDTH, type AnyRoom } from './plan.ts';
import { BOX, Coin, isDome, Shine, Sleeve, type Carton, type Dust } from './unboxkit.ts';

/** Чем кончился фильм: вошли в комнату, пропустили, вернули коробку на полку. */
export type End = 'in' | 'skip' | 'back';
export type Phase = 'off' | 'pay' | 'coil' | 'fall' | 'tray' | 'hand' | 'open' | 'show' | 'dive' | 'held';
export type Noise = 'coin' | 'coil' | 'crash' | 'tray' | 'card' | 'pop' | 'tick' | 'lamp';

/** Что фильму нужно от автомата. */
export interface Shop {
  readonly group: T.Group;
  /** коробка на полке: низ по центру ячейки */
  place: (no: number) => { x: number; y: number };
  crate: (no: number) => T.Object3D | null;
  part: (name: string) => { node: T.Object3D; pos: T.Vector3; rot: T.Euler } | null;
  carton: (no: number) => Carton | null;
  /** удар: вздрагивает шкаф, подпрыгивают соседи */
  bang: (x: number, power: number) => void;
  sound: (name: Noise, power?: number) => void;
  opened: (no: number) => void;
  burst: (at: T.Vector3, hex: string) => void;
  dust: Dust;
  still: boolean;
}

const HALF = BOX.h / 2,
  TRAY = 0.15,
  STEP = 0.112,
  /** комната высотой 2,95 м становится ростом с коробку */
  TOY = BOX.h / 2.95,
  EYE = 1.475 * TOY,
  FOV = 30,
  TAN = Math.tan((FOV / 2) * (Math.PI / 180)),
  RAD = Math.PI / 180,
  TAU = Math.PI * 2,
  HAND = new T.Vector3(0, 1.12, 0.68),
  /** щель для монет */
  SLOT = { x: 0.372, y: 1.297, z: 0.016 };
const back3 = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
/** стенка падает с ускорением и один раз отскакивает */
const drop = (q: number) => (q <= 0 ? 0 : q < 1 ? 1 - Math.cos((q * Math.PI) / 2) : q < 1.33 ? 1 - 0.06 * Math.sin(((q - 1) / 0.33) * Math.PI) : 1);

/** Точка на пружине без перелёта. Считается точно, поэтому ход камеры не зависит от частоты кадров. */
const follow = (x: T.Vector3, v: T.Vector3, to: T.Vector3, w: number, dt: number) => {
  const e = Math.exp(-w * dt);
  for (const k of ['x', 'y', 'z'] as const) {
    const d = x[k] - to[k],
      q = v[k] + w * d;
    x[k] = to[k] + (d + q * dt) * e;
    v[k] = (v[k] - w * q * dt) * e;
  }
};

/** Фильм одной покупки, снятый одним куском: монета, пружина, падение, коробка в руках, комната расправляется, камера входит. */
export class Unboxing {
  on = false;
  phase: Phase = 'off';
  no = 0;
  /** быстрая версия: вторая покупка и дальше, слабый компьютер */
  quick = false;
  /** 1 обычный ход, 3 гость торопит */
  rate = 1;
  /** насколько погашено качание камеры за курсором */
  hush = 0;
  /** свет автомата, пока главное коробка */
  dim = 1;
  /** угол заслонки лотка, наружу */
  flap = 0;
  /** гость уже крутил коробку */
  touched = false;
  /** запасной путь: 0..1 экран закрывается цветом картона */
  skip = 0;
  skipped = false;
  phone = false;
  house: House | null = null;
  /** какая комната лежит в коробке */
  room: (no: number) => AnyRoom = () => 'empty';
  /** камере пора вернуться к странице */
  leave: () => void = () => {};
  onPhase: (p: Phase) => void = () => {};
  readonly rig = new T.Group();
  readonly shine = new Shine();
  readonly coin = new Coin();
  private readonly stand = new T.Group();
  private readonly sleeve = new Sleeve();
  private readonly shop: Shop;
  private t = 0;
  private wall = 0;
  private idle = 0;
  private wait = 0;
  private first = true;
  private hits = 0;
  private lent: AnyRoom | null = null;
  private carton: Carton | null = null;
  private done: ((e: End) => void) | null = null;
  private slow = 0;
  /** поворот коробки гостем */
  private readonly spin = { yaw: 0, vel: 0, pitch: 0, from: 0, tilt: 0, tick: 0 };
  private readonly c = { pos: new T.Vector3(), v: new T.Vector3(), aim: new T.Vector3(), w: new T.Vector3(), fov: FOV, sx: 0, sy: 0 };
  private readonly to = new T.Vector3();
  private readonly at = new T.Vector3();
  private readonly v = new T.Vector3();
  private readonly start = pose(0, 0, 0, FOV);
  private readonly end = pose(0, 0, 0, FOV);
  /** коробка летит обратно на полку */
  private home: { t: number; pos: T.Vector3; rot: T.Quaternion } | null = null;
  private readonly q0 = new T.Quaternion();
  private y0 = 0;
  private power = 1;

  constructor(shop: Shop) {
    this.shop = shop;
    this.rig.visible = false;
    this.stand.add(this.sleeve.mesh);
    this.stand.visible = false;
    this.rig.add(this.stand, this.shine.mesh);
    this.shine.mesh.position.y = -HALF;
    this.rig.rotation.order = 'YXZ';
  }

  /** Эту коробку сейчас ведёт фильм, полка её не трогает. */
  holds(no: number) {
    return this.no === no && (this.on || this.home !== null);
  }

  play(no: number, quick: boolean) {
    return new Promise<End>((done) => {
      this.stop('back');
      this.settle();
      this.done = done;
      this.no = no;
      this.quick = quick;
      this.on = true;
      this.rate = 1;
      this.wall = this.wait = this.hits = this.skip = 0;
      this.skipped = false;
      this.touched = false;
      this.carton = null;
      this.spin.yaw = this.spin.vel = this.spin.pitch = 0;
      this.slow = 0;
      this.first = true;
      this.go(quick ? 'coil' : 'pay');
    });
  }

  private go(p: Phase, t = 0) {
    this.phase = p;
    this.t = t;
    this.hits = 0;
    this.idle = 0;
    if (p === 'coil') this.shop.sound('coil', this.quick ? 0.4 : 0.66);
    this.onPhase(p);
  }

  /** Нажали: торопим, а коробку в руках открываем. */
  tap() {
    if (!this.on || this.phase === 'dive' || this.phase === 'held') return;
    if (this.phase === 'hand') return this.unfold();
    if (this.phase === 'open' || this.phase === 'show') this.rate = 3;
    else if (this.rate > 1) this.skipNow();
    else this.rate = 3;
  }

  /** Сразу на страницу: экран закрывается цветом картона. */
  skipNow() {
    if (this.on && this.phase !== 'held' && !this.skip) this.skip = 0.001;
  }

  /** Крутят пальцем или мышью: точки экрана и миллисекунды. */
  drag(dx: number, dy: number, ms: number, width: number) {
    const s = this.spin;
    if (this.phase === 'hand') {
      const a = (dx / width) * TAU * 0.9;
      s.yaw += a;
      s.vel = clamp(0.6 * s.vel + (0.4 * a * 1000) / ms, -9, 9);
      s.pitch = clamp(s.pitch + dy * 0.0045, -35 * RAD, 35 * RAD);
      this.touched = true;
      this.idle = 0;
    } else if (this.phase === 'show' || this.phase === 'open') s.tilt = clamp(s.tilt + (dx / width) * 1.4, -12 * RAD, 12 * RAD);
  }

  /** Стрелки: по сорок пять градусов. */
  turn(side: number) {
    if (this.phase !== 'hand') return;
    this.spin.vel += side * 1.26;
    this.touched = true;
    this.idle = 0;
  }

  private unfold() {
    const s = this.spin,
      h = this.house,
      id = this.room(this.no);
    if (!h?.rooms.get(id)?.live) return;
    s.vel = 0;
    s.from = s.yaw;
    s.tilt = 0;
    this.lent = id;
    const g = h.lend(id);
    this.stand.add(g);
    // стекло лупы считает лучи в мире, поэтому ему говорим, где комната и какого она роста
    g.traverse((o) => {
      const u = o instanceof T.Mesh ? ((o.material as T.ShaderMaterial).uniforms as Record<string, T.IUniform> | undefined) : undefined;
      if (!u?.home || !u.size) return;
      this.pane = { home: u.home.value as T.Vector3, size: u.size.value as T.Vector3, was: (u.home.value as T.Vector3).clone() };
    });
    const hex = INNER[this.no] ?? '#f3e8d0';
    this.sleeve.set(hex, this.wide);
    this.shine.paint(hex);
    this.go('open', -0.2);
  }

  private get wide() {
    const id = this.lent ?? this.room(this.no);
    return isCover(id) ? WIDTH.empty : WIDTH[id];
  }

  /** Передумали: комната домой, коробка на полку. */
  cancel() {
    if (!this.on || this.phase === 'held') return;
    this.home = { t: 0, pos: this.rig.position.clone(), rot: this.rig.quaternion.clone() };
    this.release(false);
    this.stop('back');
    this.leave();
  }

  /** Новая страница готова. Комната встаёт в дом, а камера в ту же точку перед ней: на экране ничего не меняется. */
  land(): Pose | null {
    if (!this.on && !this.skipped) return null;
    const ok = this.phase === 'held' && this.lent !== null && this.house !== null;
    let p: Pose | null = null;
    if (ok) {
      const cell = this.house!.rooms.get(this.lent!)!.cell;
      p = pose(cell.x, cell.y + 1.475, FRONT + this.gap(this.aspect), FOV);
    }
    this.release(ok);
    this.stop(ok ? 'in' : 'back');
    this.settle();
    return p;
  }

  private stop(e: End) {
    const d = this.done;
    this.done = null;
    this.on = false;
    this.skip = 0;
    this.skipped = false;
    if (this.phase !== 'off') {
      this.phase = 'off';
      this.onPhase('off');
    }
    d?.(e);
  }

  /** лупа внутри комнаты едет и растёт вместе с ней */
  private pane: { home: T.Vector3; size: T.Vector3; was: T.Vector3 } | null = null;
  private look() {
    if (!this.pane) return;
    this.stand.updateWorldMatrix(true, false);
    this.pane.home.setFromMatrixPosition(this.stand.matrixWorld);
    this.pane.size.copy(this.stand.scale);
  }

  private release(stay: boolean) {
    this.pane?.home.copy(this.pane.was);
    this.pane?.size.setScalar(1);
    this.pane = null;
    if (this.lent) this.house?.back(this.lent, stay);
    this.lent = null;
    this.stand.visible = false;
    this.shine.set(0);
  }

  /** Коробка снова на полке, как новая. */
  private settle() {
    this.home = null;
    this.rig.visible = false;
    const c = this.carton;
    if (c) {
      c.open(0, 0, 0, 0, 0);
      c.goods(1);
      c.lift.value = 0;
      if (c.root.parent === this.rig) this.rig.remove(c.root);
    }
    this.carton = null;
    const p = this.shop.crate(this.no);
    if (p) p.visible = true;
  }

  private aspect = 1;
  /** метров до комнаты в конце входа: она закрывает кадр целиком */
  private gap(aspect: number) {
    return (Math.min(2.95, this.wide / aspect) * 0.92) / (2 * TAN);
  }

  /** Шаг фильма: сначала вещи, потом камера. Кадр p меняем на месте. */
  step(dt: number, time: number, p: Pose, aspect: number) {
    this.aspect = aspect;
    if (this.first) this.open(p);
    // ноутбук не тянет: дальше играет быстрая версия
    this.slow = this.slow * 0.9 + dt * 0.1;
    this.wall += dt;
    if (this.slow > 0.047 && this.wall > 1.2) this.quick = true;
    const d = dt * (this.phase === 'hand' ? 1 : this.rate);
    this.t += d;
    if (this.skip) {
      this.skip = Math.min(1, this.skip + dt / 0.42);
      if (this.skip >= 1 && !this.skipped) {
        this.skipped = true;
        const f = this.done;
        this.done = null;
        f?.('skip');
      }
    }
    this.hush = damp(this.hush, this.phase === 'dive' || this.phase === 'held' ? 1 : 0.9, 6, dt);
    if (this.phase === 'dive' || this.phase === 'held') this.hush = Math.max(this.hush, this.phase === 'held' ? 1 : smooth(this.t / 0.5));
    this.take();
    const far = this.phone ? 1 : 0;
    let w = 9;
    const to = this.to,
      aim = this.at,
      s = this.shop.place(this.no);
    switch (this.phase) {
      case 'pay': {
        this.pay(this.t);
        this.seat(s.x, s.y + 0.0194 + HALF, this.deep(0), 0, 0);
        to.set(0.3, 1.36, 0.74 + 0.16 * far);
        aim.set(0.35, 1.345, 0);
        w = 10;
        if (this.t >= 0.76) this.go('coil', this.t - 0.76);
        break;
      }
      case 'coil': {
        const len = this.quick ? 0.36 : 0.62;
        this.coil(ramp(this.t, 0, len), s);
        to.set(s.x + 0.2 * (1 - far), s.y + 0.16, 0.72 + 0.23 * far);
        aim.set(s.x, s.y + 0.1, -0.18);
        w = this.quick ? 13 : 9;
        if (this.t >= len) {
          this.y0 = s.y + 0.0194;
          this.go('fall', this.t - len);
        }
        break;
      }
      case 'fall': {
        const high = this.y0 - TRAY,
          T0 = Math.sqrt((2 * high) / 9.81),
          k = Math.min(this.t, T0),
          rub = this.t > 0.12 ? 0.004 * Math.sin(40 * this.t) * Math.exp(-6 * this.t) : 0;
        if (this.t > 0.12 && !this.hits) {
          this.hits = 1;
          this.shop.sound('tick', 0.8);
        }
        this.seat(s.x + rub, this.y0 - 4.905 * k * k + HALF, this.deep(STEP), Math.min(0.27, 0.21 + 1.6 * k), 0);
        // камера падает следом и чуть отстаёт
        to.set(s.x * 0.5, Math.max(0.62, this.rig.position.y + 0.02), 1.12 + 0.35 * far);
        aim.set(s.x * 0.5 - 0.05, Math.max(0.4, this.rig.position.y - 0.02), 0);
        w = 10;
        if (this.t >= T0) {
          this.power = (9.81 * T0) / 5;
          this.go('tray', this.t - T0);
          this.shop.sound('crash', this.power);
          this.shop.bang(s.x, this.power);
          this.shop.dust.fire(0.7 + 0.5 * this.power, this.phone ? 2.4 : 1.7);
          this.c.v.y -= 0.35 * this.power * (this.phone ? 0.5 : 1);
        }
        break;
      }
      case 'tray':
        this.tray(dt, s);
        to.set(0, 0.72, 1.35 + 0.3 * far);
        aim.set(-0.098, 0.4, 0);
        if (this.t * (this.quick ? 1.6 : 1) > 0.5) {
          to.set(HAND.x, HAND.y + 0.1, HAND.z + this.reach(0));
          aim.copy(HAND);
          w = this.quick ? 10 : 7.5;
        }
        break;
      case 'hand':
        this.hold(dt, time);
        to.set(HAND.x, HAND.y + 0.075, HAND.z + this.reach(0));
        aim.copy(HAND);
        w = 6.5;
        break;
      case 'open':
      case 'show': {
        this.unroll(dt, time);
        const r = this.reach(ramp(this.t, 0.1, 0.7) || (this.phase === 'show' ? 1 : 0));
        // чуть сверху: видно, что комната объёмная и стоит на развёрнутом картоне
        to.set(HAND.x + r * 0.1 * (1 - far), HAND.y + r * 0.2, HAND.z + r * 0.97);
        aim.set(HAND.x, HAND.y - 0.008, HAND.z + 0.04);
        w = 6;
        break;
      }
      case 'dive':
      case 'held':
        return this.enter(p, aspect);
    }
    follow(this.c.pos, this.c.v, to, w * Math.sqrt(this.rate), dt);
    follow(this.c.aim, this.c.w, aim, w * Math.sqrt(this.rate), dt);
    this.write(p, dt);
  }

  /** метров от камеры до коробки: 0 в руках, 1 комната расправилась и должна поместиться */
  private reach(k: number) {
    const box = this.phone ? 1.11 : 0.88;
    if (!k) return box;
    const wide = (this.wide * TOY) / (0.72 * this.aspect),
      need = 0.146 + Math.max(BOX.h / 0.5, wide) / (2 * TAN);
    return mix(box, clamp(need, box, 1.95), smooth(k));
  }

  private open(p: Pose) {
    this.first = false;
    const c = this.c,
      o = this.shop.group.position,
      cp = Math.cos(p.pitch);
    c.pos.copy(p.pos).sub(o);
    c.aim.set(c.pos.x - Math.sin(p.yaw) * cp * 3, c.pos.y + Math.sin(p.pitch) * 3, c.pos.z - Math.cos(p.yaw) * cp * 3);
    c.v.set(0, 0, 0);
    c.w.set(0, 0, 0);
    [c.fov, c.sx, c.sy] = [p.fov, p.sx, p.sy];
  }

  private write(p: Pose, dt: number) {
    const c = this.c;
    c.fov = damp(c.fov, FOV, 6, dt);
    c.sx = damp(c.sx, 0, 6, dt);
    c.sy = damp(c.sy, 0, 6, dt);
    p.pos.copy(c.pos).add(this.shop.group.position);
    const dx = c.pos.x - c.aim.x,
      dz = c.pos.z - c.aim.z;
    p.yaw = Math.atan2(dx, dz);
    p.pitch = Math.atan2(c.aim.y - c.pos.y, Math.hypot(dx, dz));
    p.fov = c.fov;
    p.sx = c.sx;
    p.sy = c.sy;
  }

  /** Большая коробка со своей картой приехала: подменяем полочную, где бы она ни была. */
  private take() {
    if (this.carton) return;
    const c = this.shop.carton(this.no);
    if (!c) return;
    this.carton = c;
    c.open(0, 0, 0, 0, 0);
    c.goods(1);
    c.root.position.set(0, -HALF, 0);
    c.root.rotation.set(0, 0, 0);
    c.root.scale.setScalar(1);
    c.root.visible = true;
    this.rig.add(c.root);
    this.rig.visible = true;
    const p = this.shop.crate(this.no);
    if (p) p.visible = false;
  }

  /** z середины коробки в ячейке, когда пружина вытолкнула её на s */
  private deep(s: number) {
    const p = this.shop.part(`p${this.no}`);
    return (p?.pos.z ?? -0.155) - (isDome(this.no) ? 0.051 : 0.0385) + s;
  }

  /** Коробка стоит серединой в точке, наклон вперёд rx, поворот yaw. Полочная копия ездит так же. */
  private seat(x: number, y: number, z: number, rx: number, yaw: number, roll = 0) {
    this.rig.position.set(x, y, z);
    this.rig.rotation.set(rx, yaw, roll);
    if (this.carton) return;
    const p = this.shop.crate(this.no);
    if (!p) return;
    this.v.set(0, -HALF, isDome(this.no) ? 0.051 : 0.0385).applyEuler(this.rig.rotation);
    p.position.copy(this.rig.position).add(this.v);
    p.rotation.copy(this.rig.rotation);
  }

  /** Монета Самандара вылетает из-под камеры, блестит и ребром уходит в щель. */
  private pay(t: number) {
    const m = this.coin.mesh,
      k = ramp(t, 0.12, 0.5),
      a = 1 - (1 - k) * (1 - k),
      z = ramp(t, 0.55, 0.66);
    m.visible = k > 0 && z < 1;
    m.position.set(mix(0.3, SLOT.x, a), mix(1.1, SLOT.y, a) + 0.05 * Math.sin(k * Math.PI), mix(0.42, SLOT.z + 0.026, a) - 0.05 * z);
    m.rotation.set(0.5 * (1 - a), Math.PI * (0.5 + 3 * (1 - a)), 0);
    if (z > 0 && !this.hits) {
      this.hits = 1;
      this.shop.sound('coin');
    }
  }

  private coil(a: number, s: { x: number; y: number }) {
    const c = this.shop.part('spiral'),
      jerk = a - 0.06 * Math.sin(TAU * a);
    if (c) {
      c.node.position.x = c.pos.x + s.x + 0.37982;
      c.node.position.y = c.pos.y + s.y - 1.438;
      c.node.rotation.z = c.rot.z - TAU * jerk;
    }
    const lean = 0.21 * ramp(a, 0.82, 1) ** 2;
    this.seat(s.x + 0.0012 * Math.sin(a * 60) * (1 - a), s.y + 0.0194 + HALF, this.deep(STEP * jerk), lean, 0, 0.014 * Math.sin(a * 34) * (1 - a));
  }

  /** Лоток: отскок, потом коробку достают боком и несут к лицу. */
  private tray(dt: number, s: { x: number; y: number }) {
    const v1 = 0.18 * this.power * 5,
      T1 = v1 / 4.905;
    const fast = this.quick ? 1.6 : 1;
    if (!this.carton && this.t * fast > 0.2) {
      // карта ещё едет по сети: коробка лежит за заслонкой
      this.t = 0.2 / fast;
      this.wait += dt;
      if (this.wait > 3) this.skipNow();
    }
    const u = this.t * fast,
      hop = this.t < T1 ? v1 * this.t - 4.905 * this.t * this.t : 0,
      x = mix(clamp(s.x, -0.32, 0.12), -0.098, smooth(ramp(u, 0.05, 0.3))),
      lay = smooth(ramp(u, 0.2, 0.36)),
      out = smooth(ramp(u, 0.3, 0.64)),
      up = smooth(ramp(u, 0.58, 1.06));
    const kick = 0.244 * Math.exp(-9 * u) * Math.abs(Math.cos(16 * u)),
      open = back3(ramp(u, 0.24, 0.46)) * (1 - ramp(u, 0.86, 1.02));
    this.flap = Math.max(kick, 62 * RAD * open);
    this.lamp = u < 0.2 ? 0.5 * Math.exp(-6 * u) : 0.85 * open;
    if (u > 0.24 && !this.hits) {
      this.hits = 1;
      this.shop.sound('tray');
    }
    const rx = mix(mix(0.3, Math.PI / 2, lay), 0.06, up),
      y = mix(mix(TRAY + HALF + hop, 0.372, lay), HAND.y, up) + 0.05 * Math.sin(up * Math.PI),
      z = mix(mix(this.deep(STEP), 0.26, out), HAND.z, up);
    this.seat(mix(x, HAND.x, up), y, z, rx, TAU * up);
    this.glow = up;
    if (u >= 1.06) {
      this.spin.yaw = 0;
      this.go('hand');
    }
  }
  private lamp = 0;
  private glow = 0;
  private calm = 1;

  /** В руках: крутится с инерцией, ждёт и открывается сама. */
  private hold(dt: number, time: number) {
    const s = this.spin,
      soft = ramp(this.t, 0, 0.6);
    this.idle += dt;
    s.yaw += s.vel * dt;
    s.vel *= Math.exp(-1.6 * dt);
    if (this.idle > 0.25) s.pitch = damp(s.pitch, 0, 5, dt);
    const n = Math.round(s.yaw / (45 * RAD));
    if (n !== s.tick) {
      s.tick = n;
      if (this.touched) this.shop.sound('tick', 0.7);
    }
    this.seat(HAND.x, HAND.y + 0.006 * Math.sin(1.7 * time) * soft, HAND.z, 0.06 + s.pitch, s.yaw + 0.1 * Math.sin(this.t * 1.3) * soft, 0.015 * Math.sin(1.1 * time) * soft + s.vel * 0.012);
    const wait = this.touched ? 2.6 : this.quick ? 0.3 : 2.1;
    if (this.idle < wait || Math.abs(s.vel) > 0.6) return;
    this.unfold();
    if (this.phase === 'hand' && (this.wait += dt) > 3) this.skipNow();
  }

  /** Стенки падают, комната расправляется во весь рост. */
  private unroll(dt: number, time: number) {
    const s = this.spin,
      c = this.carton,
      show = this.phase === 'show',
      k = show ? 1.4 : this.t / (this.quick ? 0.7 : 1);
    if (this.t < 0 && !show) {
      // доворачиваем лицом к гостю
      const a = smooth(1 + this.t / 0.2),
        full = Math.round(s.from / TAU) * TAU;
      this.seat(HAND.x, HAND.y, HAND.z, mix(0.06 + s.pitch, 0, a), mix(s.from, full, a), 0);
      if (this.t > -dt) s.yaw = s.pitch = 0;
      return;
    }
    if (!this.hits) {
      this.hits = 1;
      this.shop.sound('card', 1);
      this.shop.opened(this.no);
      this.shop.burst(this.v.copy(this.rig.position).setY(this.rig.position.y + HALF * 0.8), INNER[this.no] ?? '#f3e8d0');
    }
    if (k > 0.2 && this.hits < 2) {
      this.hits = 2;
      this.shop.sound('card', 0.7);
      this.shop.sound('pop');
    }
    if (k > (this.quick ? 0.42 : 0.6) && this.hits < 3) {
      this.hits = 3;
      this.house?.light(this.lent!, 1);
      this.shop.sound('lamp');
    }
    const fall = 96 * RAD,
      a = (from: number) => fall * drop((k - from) / 0.36);
    c?.open(-118 * RAD * back3(ramp(k, 0, 0.3)), a(0.16), a(0.2), a(0.22), a(0.26));
    c?.goods(1 - smooth(ramp(k, 0.08, 0.26)));
    this.shine.set(k < 0.05 ? 0 : 0.75 * ramp(k, 0.05, 0.12) * Math.exp(-3.2 * Math.max(0, k - 0.12)));
    const W = this.wide,
      wide = smooth(ramp(k, 0.36, 0.88)),
      sy = TOY * Math.max(0.03, back3(ramp(k, 0.22, 0.78))),
      sx = mix(0.158 / W, TOY, wide),
      // у коробок с куполом карточка стоит посередине, комната сначала тоньше и прячется за ней
      dome = isDome(this.no),
      sz = mix((dome ? 0.036 : 0.066) / 4, TOY, wide);
    this.stand.visible = k > 0.16;
    this.stand.scale.set(sx, sy, sz);
    this.stand.position.set(0, -HALF + 0.002, mix(dome ? -0.008 : 0.033, 2 * TOY, wide));
    if (Math.abs(s.tilt) > 0.0005) s.tilt = damp(s.tilt, 0, 4, dt);
    this.seat(HAND.x, HAND.y + 0.004 * Math.sin(1.7 * time) * (show ? 1 - ramp(this.t, 0, this.quick ? 0.1 : 0.45) : ramp(k, 0.5, 1)), HAND.z, 0, s.tilt * (show ? 1 - ramp(this.t, 0.1, 0.4) : 1), 0);
    if (!show && k >= 1) {
      this.go('show');
      // хлопок, буквы и лампа уже были
      this.hits = 3;
    } else if (show && this.t > (this.quick ? 0.1 : 0.5)) {
      this.seat(HAND.x, HAND.y, HAND.z, 0, 0);
      s.tilt = 0;
      this.stand.scale.setScalar(TOY);
      this.stand.position.set(0, -HALF + 0.002, 2 * TOY);
      this.shine.set(0);
      this.go('dive');
    }
    this.look();
  }

  /** Камера входит. В конце кадр ровно тот же, что у настоящей комнаты в доме. */
  private enter(p: Pose, aspect: number) {
    if (this.hits === 0) {
      this.hits = 1;
      this.write(this.start, 0);
    }
    const o = this.shop.group.position,
      e = this.end;
    e.pos.set(o.x + HAND.x, o.y + HAND.y - HALF + 0.002 + EYE, o.z + HAND.z + 2 * TOY + this.gap(aspect) * TOY);
    if (this.phase === 'held') {
      Object.assign(p, { yaw: 0, pitch: 0, fov: FOV, sx: 0, sy: 0 });
      p.pos.copy(e.pos);
      return;
    }
    const k = ramp(this.t, 0, this.quick ? 0.66 : 0.92);
    between(this.start, e, smooth(k), p);
    if (k >= 1) {
      this.go('held');
      const d = this.done;
      this.done = null;
      d?.('in');
    }
  }

  /** Каждый кадр, даже без фильма: свет, пыль, коробка летит домой. */
  update(dt: number, glow: number) {
    const up = this.on && (this.phase === 'hand' || this.phase === 'open' || this.phase === 'show' || this.phase === 'dive' || this.phase === 'held') ? 1 : this.phase === 'tray' ? this.glow : 0,
      hit = this.phase === 'tray' && ((this.t > 0.02 && this.t < 0.08) || (this.t > 0.14 && this.t < 0.2)) ? 0.35 : 1;
    this.calm = damp(this.calm, mix(1, 0.2, up), 7, dt);
    this.dim = this.calm * (this.shop.still ? 1 : hit);
    if (!this.on) {
      this.hush = damp(this.hush, 0, 3, dt);
      this.flap = damp(this.flap, 0, 7, dt);
      this.lamp = this.glow = 0;
    } else if (this.phase !== 'tray') this.lamp = 0;
    if (this.on && this.phase !== 'tray') this.flap = damp(this.flap, 0, 9, dt);
    this.shop.dust.update(dt, this.lamp);
    const c = this.carton,
      coin = this.shop.part('coin');
    if (c) {
      // белый картон рядом с тёмной витриной не должен слепить
      c.on.value = mix(glow, 0.84, up);
      c.lift.value = 0;
    }
    // запечённая монетка у щели больше не нужна: летит настоящая
    if (coin) coin.node.visible = false;
    if (this.phase !== 'pay') this.coin.mesh.visible = false;
    const h = this.home;
    if (!h) return;
    h.t += dt / 0.42;
    const k = smooth(h.t),
      s = this.shop.place(this.no);
    this.rig.position.lerpVectors(h.pos, this.v.set(s.x, s.y + 0.0194 + HALF, this.deep(0)), k);
    this.rig.position.y += 0.12 * Math.sin(k * Math.PI);
    this.rig.quaternion.slerpQuaternions(h.rot, this.q0.identity(), k);
    if (c) {
      c.open(0, 0, 0, 0, 0);
      c.goods(1);
    } else this.seat(this.rig.position.x, this.rig.position.y, this.rig.position.z, 0, 0);
    if (h.t >= 1) this.settle();
  }
}
