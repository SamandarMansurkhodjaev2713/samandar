import * as T from 'three';
import type { Assets } from './assets.ts';
import { Basin, POOL } from './basin.ts';
import { clamp, damp, mix, ramp, smooth } from './camera.ts';
import { Cord, Drops, lab, labBaked, mend, PAPER, ropeGeometry, split, waterMaterial } from './lab.ts';
import { held, pose, Print, type Ask, type Pose } from './print.ts';

/** Что сейчас под рукой. */
export type Spot = 'cord' | 'line' | 'sheet' | 'water';
export type News = 'fresh' | 'ready' | 'lift' | 'hung' | 'fog' | 'light';
type Noise = 'drop' | 'splash' | 'peg' | 'cord';

/** Половина ванночки снаружи: на эти края она опирается, когда её качают. */
const RIM = { x: 0.241, z: 0.191 },
  MAX = 0.055;
/** Ход подъёма, секунды: щипцы пришли, лист вышел из воды, показали, повесили, щипцы ушли. */
const TAKE = 0.36,
  OUT = 1.15,
  SHOW = 1.75,
  HANG = 2.5,
  END = 2.95;

interface Lift {
  s: Print;
  t: number;
  rate: number;
  drip: number;
  hung: boolean;
  from: Pose;
}

/** Тёмная комната. Гость качает ванночку, ответ проступает там, где прошла вода, готовый снимок щипцы вешают на верёвку. */
export class Dark {
  readonly group = new T.Group();
  readonly basin = new Basin();
  /** сообщить странице: лист готов, повешен, засвечен, свет сменился */
  on: (n: News) => void = () => {};
  sound: (n: Noise, power?: number) => void = () => {};
  still = false;
  /** взгляд поднимается к верёвке, радианы */
  peek = 0;
  /** лист, который сейчас в ванночке */
  sheet: Print | null = null;
  /** курсор над шнурком */
  hot = false;
  private readonly assets: Assets;
  private readonly tall: boolean;
  private readonly tray = new T.Group();
  private readonly rope = new T.Group();
  private readonly map: T.IUniform<T.Texture | null> = { value: null };
  private readonly cord: Cord;
  private readonly drops = new Drops();
  private readonly prints: Print[];
  private readonly parts = new Map<string, T.Object3D>();
  private readonly line: { x: number; y: number; z: number; step: number; max: number };
  private up: Pose | null = null;
  private readonly lie = pose();
  private readonly hold = pose();
  private readonly end = pose();
  private lift: Lift | null = null;
  private old: Print | null = null;
  private next: { ask: Ask; hang: boolean; wait: number } | null = null;
  /** падение нового листа 0..1 */
  private fall = 1;
  private light = 0;
  private lit = 0;
  private last = -9;
  /** сколько ещё смотреть на верёвку, секунды */
  private gaze = 0;
  private bob = 0;
  private bobV = 0;
  private roll = 0;
  /** наклон ванночки вокруг x и z, скорость и цель */
  private readonly tilt = { x: 0, z: 0, vx: 0, vz: 0, tx: 0, tz: 0 };
  private rocking = -1;
  private nudge = -1;
  private quiet = 0;
  private touched = false;
  private drip = 4;
  private told = false;
  private readonly p0 = new T.Vector3();
  private readonly p1 = new T.Vector3();
  private readonly flat = new T.Quaternion();
  private readonly o = new T.Vector3();

  constructor(assets: Assets, tall: boolean) {
    this.assets = assets;
    this.tall = tall;
    this.line = tall ? { x: -0.105, y: 0.4, z: -0.5, step: 0.21, max: 2 } : { x: -0.3, y: 0.345, z: -0.45, step: 0.2, max: 4 };
    this.cord = tall ? new Cord(0.135, 0.2, -0.16) : new Cord(0.17, 0.215, -0.06);
    this.prints = Array.from({ length: this.line.max + 3 }, () => new Print(assets.phone ? 288 : 512));
    if (tall) {
      lab.edge.value.set(-0.25, 0.15, 1);
      lab.slit.value = 0.21;
    }
    lab.water.value = this.basin.map;
    for (const p of this.prints) this.group.add(p.mesh);
    this.group.add(this.tray, this.rope, this.cord.group, this.drops.points);
    this.drops.land = (x, z) => {
      if (Math.abs(x) > POOL.w / 2 || Math.abs(z) > POOL.d / 2) return;
      this.basin.poke(x, z, 0.0085, 0.5);
      this.sound('drop', 0.12 + Math.random() * 0.1);
    };
  }

  async load() {
    const a = this.assets,
      [m, t, s] = await Promise.all([a.model('obj_dark'), a.texture('obj_dark', { small: a.phone }), fetch(`${a.base}world/print.json`).then((r) => r.json()) as Promise<{ up: number[][] }>]);
    this.map.value = t;
    this.up = held(s.up);
    m.scene.updateMatrixWorld(true);
    const plain = labBaked(this.map, '#f2ead9', { dusk: '#a8562a' }),
      paint: Record<string, T.Material> = {
        table: labBaked(this.map, '#c9a27e', { fade: true }),
        wall: labBaked(this.map, '#aeb9bd', { fade: true }),
        tongs: labBaked(this.map, '#ffd9a0'),
        hang: labBaked(this.map, '#fffaf0'),
      };
    for (const node of [...m.scene.children]) {
      if (node.name === 'print') continue;
      let mesh: T.Mesh | null = null;
      node.traverse((o) => {
        if (o instanceof T.Mesh) mesh = o;
      });
      const own = mesh as T.Mesh | null;
      if (!own) continue;
      if (node.name === 'water') {
        // сетка воды в метрах: её вершины поднимает волна
        const g = own.geometry.clone() as T.BufferGeometry,
          p = g.getAttribute('position'),
          f = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++)
          this.p0
            .fromBufferAttribute(p, i)
            .applyMatrix4(own.matrixWorld)
            .toArray(f, i * 3);
        g.setAttribute('position', new T.BufferAttribute(f, 3));
        g.deleteAttribute('normal');
        g.deleteAttribute('uv');
        const w = new T.Mesh(g, waterMaterial());
        w.renderOrder = 6;
        w.frustumCulled = false;
        this.tray.add(w);
        continue;
      }
      own.material = paint[node.name.replace(/\d+$/, '')] ?? plain;
      if (node.name === 'dark') {
        // ванночка запечена вместе с бутылками: отрезаем её, чтобы можно было качать
        const { yes, no } = split(own, (x, y, z) => Math.abs(x) < 0.25 && z > -0.2 && z < 0.2 && y < 0.068),
          cut = new T.Mesh(mend(own, yes), labBaked(this.map, '#f4efe2', { wet: true, dusk: '#8f8b84' }));
        cut.applyMatrix4(own.matrixWorld);
        this.tray.add(cut);
        const l = this.line;
        this.rope.add(new T.Mesh(ropeGeometry(own, { y: l.y, z: l.z, step: l.step, from: l.x - l.step, pairs: this.tall ? 5 : 7 }), labBaked(this.map, '#f3cf9c', { gain: 2.1, edge: !this.tall })));
        own.geometry = mend(own, no);
      }
      this.group.add(node);
      this.parts.set(node.name, node);
    }
    const tongs = this.parts.get('tongs');
    if (tongs) tongs.visible = false;
  }

  /** Гость спросил: прежний снимок уходит на верёвку, а если не успел проявиться, тонет. */
  ask(text: string, pic = '', q = '', hang = true) {
    const same = this.next?.ask ?? this.sheet?.ask;
    if (same?.text === text && same.q === q && !(this.sheet && this.sheet.fog > 0 && !this.next)) return;
    if (this.light) this.flip();
    this.next = { ask: { text, pic, q }, hang, wait: 0 };
  }

  /** Повесить готовый снимок. На его место ляжет чистый лист. */
  hang() {
    if (!this.can) return false;
    this.next = { ask: { text: '?' }, hang: true, wait: 0.5 };
    return true;
  }
  get can() {
    return !this.lift && !this.next && this.fall >= 1 && this.sheet?.ready === true;
  }
  /** щипцы несут снимок */
  get busy() {
    return this.lift !== null;
  }
  get fogged() {
    return (this.sheet?.fog ?? 0) > 0;
  }
  get white() {
    return this.light > 0;
  }

  /** Вместо засвеченного: такой же чистый лист под красным светом. */
  renew() {
    const s = this.sheet;
    if (!s) return;
    if (this.light) this.flip();
    this.next = { ask: { ...s.ask }, hang: false, wait: 0.35 };
  }

  /** Шнурок: красный свет или белый. Чаще двух раз в секунду не мигаем. */
  flip() {
    if (this.last - this.lit < 0.42) return false;
    this.lit = this.last;
    this.light = 1 - this.light;
    this.sound('cord');
    this.on('light');
    return true;
  }

  /** Покачать ванночку в такт воде: волна растёт сама. */
  rock() {
    this.touched = true;
    this.rocking = 0;
  }

  /** Рука держит борт: -1..1 вправо и к себе. */
  lean(x: number, z: number) {
    this.touched = true;
    this.rocking = this.nudge = -1;
    this.tilt.tz = -clamp(x, -1, 1) * MAX;
    this.tilt.tx = clamp(z, -1, 1) * MAX;
  }

  /** Рука в воде. speed в метрах в секунду. */
  wake(x: number, z: number, speed: number, press = false) {
    if (this.still || Math.abs(x) > POOL.w / 2 || Math.abs(z) > POOL.d / 2) return;
    this.basin.poke(x, z, press ? 0.015 : 0.011, Math.min(press ? 0.34 : 0.2, (press ? 0.05 : 0) + speed * 0.32));
  }

  /** Во что попал луч. Точка попадания остаётся в at, счёт от середины ванночки. */
  readonly at = new T.Vector3();
  hit(ray: T.Ray): { spot: Spot; print?: Print } | null {
    const o = this.o.copy(ray.origin).sub(this.group.position),
      d = ray.direction,
      k = this.p1.copy(this.cord.knob).sub(o).dot(d);
    if (
      this.p1
        .copy(d)
        .multiplyScalar(k)
        .add(o)
        .sub(this.cord.knob)
        .setY(this.p1.y * 0.6)
        .length() < (this.tall ? 0.034 : 0.026)
    )
      return { spot: 'cord' };
    const l = this.line,
      t = (l.z - o.z) / d.z;
    if (t > 0)
      for (const p of this.prints) {
        if (p.slot < 0 || this.lift?.s === p) continue;
        const x = o.x + d.x * t - this.slotX(p.slot),
          y = l.y - (o.y + d.y * t);
        if (Math.abs(x) < PAPER.w * 0.44 && y > -0.02 && y < PAPER.h * PAPER.hung) return { spot: 'line', print: p };
      }
    const w = (POOL.level - o.y) / d.y;
    this.at.set(o.x + d.x * w, POOL.level, o.z + d.z * w);
    if (w < 0 || Math.abs(this.at.x) > RIM.x + 0.01 || Math.abs(this.at.z) > RIM.z + 0.01) return null;
    return { spot: this.sheet && this.fall >= 1 && Math.abs(this.at.x) < PAPER.w / 2 && Math.abs(this.at.z) < PAPER.h / 2 ? 'sheet' : 'water' };
  }

  private slotX(slot: number) {
    return this.line.x + (slot + this.roll) * this.line.step;
  }

  private take() {
    const p = this.prints.find((x) => !x.busy);
    if (p) return p;
    // все листы заняты: освобождается самый старый на верёвке
    const far = this.prints.reduce((a, b) => (b.slot > a.slot ? b : a));
    far.free();
    return far;
  }

  private start(s: Print, rate: number) {
    // верёвка на блоках: повешенные раньше отъезжают вправо
    for (const p of this.prints) {
      if (p.slot < 0) continue;
      if (p.ask.text === s.ask.text && p.ask.q === s.ask.q) p.free();
      else p.slot++;
    }
    this.roll = -1;
    s.slot = 0;
    this.lift = { s, t: 0, rate, drip: 0, hung: false, from: this.lie };
    this.on('lift');
  }

  private change(dt: number) {
    const n = this.next,
      s = this.sheet;
    if (!n || this.fall < 1) return;
    if (s && n.hang && s.ready) {
      if (this.lift) return;
      this.start(s, n.wait > 0 ? 1 : 1.35);
      this.sheet = null;
      return;
    }
    // ванночка ещё занята: лист над ней не вышел из воды
    if ((this.lift && this.lift.t < SHOW + 0.15 && !this.still) || (n.wait -= dt) > 0) return;
    this.old?.free();
    this.old = s;
    const p = this.take();
    p.load(n.ask, this.assets.base);
    p.mesh.visible = true;
    this.sheet = p;
    this.next = null;
    this.told = false;
    this.fall = this.still ? 1 : 0;
    this.on('fresh');
  }

  /** Качка: рука тянет борт, пружина возвращает. Опущенный край стоит на столе, поэтому ванночка приподнимается. */
  private swing(dt: number) {
    const t = this.tilt;
    if (this.rocking >= 0) {
      this.rocking += dt;
      const k = 0.055 * Math.exp(-this.rocking / 2.6);
      t.tz = k * Math.sin((this.rocking * Math.PI * 2) / 1.89);
      if (this.rocking > 5.7) this.rocking = -1;
    } else if (this.nudge >= 0) {
      this.nudge += dt;
      t.tz = -0.034 * Math.sin(Math.PI * Math.min(1, this.nudge / 1.1));
      if (this.nudge > 1.1) this.nudge = -1;
    }
    const n = 2,
      h = dt / n;
    for (let i = 0; i < n; i++) {
      t.vx += (-120 * (t.x - t.tx) - 15 * t.vx) * h;
      t.vz += (-120 * (t.z - t.tz) - 15 * t.vz) * h;
      t.x += t.vx * h;
      t.z += t.vz * h;
    }
    this.tray.rotation.set(t.x, 0, t.z);
    this.tray.position.y = RIM.x * Math.abs(Math.sin(t.z)) + RIM.z * Math.abs(Math.sin(t.x));
    this.basin.lean.x = -Math.tan(t.z);
    this.basin.lean.z = Math.tan(t.x);
  }
  /** Отпустили борт. */
  free() {
    if (this.rocking < 0) this.tilt.tx = this.tilt.tz = 0;
  }

  private carry(dt: number) {
    const l = this.lift,
      up = this.up,
      tongs = this.parts.get('tongs');
    if (!l || !up) return;
    l.t = this.still ? END : l.t + dt * l.rate;
    const { s, t } = l,
      rise = smooth(ramp(t, 0.75, 1.5)),
      dx = mix(0, this.tall ? -0.02 : -0.015, rise),
      dy = (this.tall ? 0.05 : 0.085) * rise,
      dz = (this.tall ? 0.05 : 0.075) * rise;
    this.lay(s, 1 - smooth(ramp(t, TAKE, OUT)));
    if (t < SHOW) s.blend(this.lie, up, ramp(t, TAKE, OUT + 0.2), 0.42, dx, dy, dz);
    else {
      const k = ramp(t, SHOW, HANG),
        h = this.hold;
      for (let i = 0; i < h.length; i += 3) {
        h[i] = up[i]! + dx;
        h[i + 1] = up[i + 1]! + dy;
        h[i + 2] = up[i + 2]! + dz;
      }
      s.hang(this.end, this.slotX(0), this.line.y + this.bob, this.line.z, s.a);
      s.blend(h, this.end, k, 0.12, 0, 0.05 * Math.sin(Math.PI * k), 0);
    }
    s.settle();
    s.mesh.material.uniforms.wet!.value = smooth(ramp(t, TAKE, OUT));
    // под поднятым листом по столу и ванночке едет мягкая тень
    s.point(0.5, 0.5, this.p0);
    const high = this.p0.y - POOL.level;
    lab.shade.value.set(this.p0.x, this.p0.z, 0.1 + high * 0.4, 0.6 * smooth(ramp(high, 0.005, 0.05)) * (1 - smooth(ramp(high, 0.12, 0.34))));
    // щипцы держат за угол, приходят сверху справа и туда же уходят
    if (tongs) {
      const away = this.still ? 1 : 1 - smooth(ramp(t, 0, TAKE)) + smooth(ramp(t, HANG, END));
      s.point(0.875, 0.95, tongs.position);
      tongs.position.x += away * 0.26;
      tongs.position.y += away * 0.3;
      tongs.position.z += away * 0.06;
      tongs.visible = away < 0.99;
    }
    if (!this.still && t > 0.8 && t < 2.1) {
      l.drip -= dt;
      if (l.drip < 0) {
        l.drip = 0.06 + 0.1 * Math.random();
        s.point(Math.random(), 0, this.p0);
        this.drops.shed(this.p0.x, this.p0.y - 0.004, this.p0.z, 0, Math.abs(this.p0.z) < POOL.d / 2 ? POOL.level : 0);
      }
    }
    if (t >= HANG && !l.hung) {
      l.hung = true;
      s.a = this.still ? 0 : -0.16;
      s.v = this.still ? 0 : 1.1;
      this.bobV -= 0.16;
      this.gaze = 1.5;
      this.sound('peg');
      this.on('hung');
    }
    if (t >= END) {
      this.lift = null;
      lab.shade.value.w = 0;
    }
  }

  /** Лист в ванночке качается вместе с ней; k: насколько он ещё её. */
  private lay(s: Print, k: number) {
    s.mesh.position.copy(this.tray.position).multiplyScalar(k);
    s.mesh.quaternion.copy(this.flat).slerp(this.tray.quaternion, k);
  }

  update(dt: number, time: number) {
    // вошли в комнату: свет снова красный, ванночка сама зовёт её качнуть
    if (time - this.last > 0.5) {
      this.light = lab.white.value = 0;
      this.quiet = 0;
      this.touched = false;
      this.on('light');
      if (!this.sheet && !this.next) this.next = { ask: { text: '?' }, hang: false, wait: 0 };
    }
    this.last = time;
    this.group.updateWorldMatrix(true, false);
    lab.home.value.setFromMatrixPosition(this.group.matrixWorld);
    lab.time.value = time;
    lab.white.value = clamp(lab.white.value + Math.sign(this.light - lab.white.value) * Math.min(dt / 0.18, Math.abs(this.light - lab.white.value)));
    const b = this.basin;
    if (this.still) this.tilt.tx = this.tilt.tz = 0;
    else {
      this.quiet += dt;
      if (!this.touched && this.nudge < 0 && this.quiet > 1.1) {
        this.nudge = 0;
        this.quiet = -7;
      }
      this.drip -= dt;
      if (this.drip < 0) {
        this.drip = 5 + Math.random() * 4;
        this.drops.shed((Math.random() - 0.5) * 0.36, 0.5, -0.1 + (Math.random() - 0.5) * 0.08);
      }
      this.swing(dt);
      b.update(dt);
    }
    this.tray.updateMatrixWorld();
    lab.seat.value.copy(this.tray.matrixWorld).invert();

    this.change(dt);
    const s = this.sheet;
    if (this.roll < 0) this.roll = this.still ? 0 : Math.min(0, this.roll + dt / 0.75);
    if (s && this.up) {
      if (this.fall < 1) {
        // новый лист опускают в воду дальним краем вперёд, и от него идёт волна
        this.fall = Math.min(1, this.fall + dt / 0.4);
        const k = 1 - this.fall * this.fall;
        s.float(s.pose, b);
        s.mesh.position.set(0.01 * k, 0.13 * k, 0.14 * k);
        s.mesh.rotation.set(-0.42 * k, 0, 0.1 * k);
        s.settle();
        if (this.fall >= 1) {
          b.poke(0.02, -0.06, 0.055, 0.12);
          b.poke(-0.01, 0.06, 0.06, 0.16);
          this.sound('splash', 0.7);
        }
      } else {
        this.old?.free();
        this.old = null;
        s.soak(dt, b, this.still);
        s.float(s.pose, b);
        s.settle();
        this.lay(s, 1);
        if (lab.white.value > 0.5 && s.done < 0.955) {
          const was = s.fog;
          s.fog = Math.min(1, s.fog + dt / 1.4);
          if (was === 0) this.on('fog');
        } else if (s.fog > 0) s.fog = Math.min(1, s.fog + dt / 1.4);
        if (!this.told && s.ready) {
          this.told = true;
          this.on('ready');
        }
      }
      s.mesh.material.uniforms.fog!.value = smooth(s.fog);
      s.mesh.material.uniforms.wet!.value = 1;
    }
    if (this.old) {
      this.old.float(this.old.pose, b, -0.004);
      this.old.settle();
      this.lay(this.old, 1);
    }
    lab.laid.value = Math.max(s ? this.fall ** 4 : 0, this.old ? 1 : 0, this.lift ? 1 - smooth(ramp(this.lift.t, TAKE, 0.8)) : 0);
    if (this.lift) {
      if (this.lift.t < OUT) this.lift.s.float(this.lie, b);
      this.carry(dt);
    }
    // верёвка пружинит, снимки на ней качаются, понемногу сохнут и уезжают за кадр
    this.bobV += (-90 * this.bob - 5 * this.bobV) * dt;
    this.bob += this.bobV * dt;
    this.rope.position.set(this.roll * this.line.step, this.bob, 0);
    for (const p of this.prints) {
      if (p.slot < 0 || this.lift?.s === p) {
        if (this.lift?.s === p && this.lift.hung) this.sway(p, dt, time);
        continue;
      }
      this.sway(p, dt, time);
      p.hang(p.pose, this.slotX(p.slot), this.line.y + this.bob, this.line.z, p.a);
      p.settle();
      p.mesh.position.set(0, 0, 0);
      p.mesh.quaternion.copy(this.flat);
      p.mesh.material.uniforms.wet!.value = damp(p.mesh.material.uniforms.wet!.value as number, 0.25, 0.08, dt);
      if (p.slot >= this.line.max && this.roll === 0) p.free();
    }
    this.gaze -= dt;
    const look = this.tall && !this.still && (this.gaze > 0 || (this.lift?.t ?? 0) > 1.45);
    this.peek = damp(this.peek, look ? 0.35 : 0, 6, dt);
    this.drops.update(dt);
    this.cord.update(dt, time, this.hot, this.still);
    for (const [i, n] of ['hang1', 'hang2', 'hang3', 'hang4'].entries()) {
      const o = this.parts.get(n);
      if (o && !this.still) o.rotation.x = Math.sin(time * 0.8 + i * 1.7) * 0.03;
    }
  }

  private sway(p: Print, dt: number, time: number) {
    if (this.still) return;
    p.v += (-38 * p.a - 1.6 * p.v + Math.sin(time * 0.9 + p.slot * 2.3) * 0.12 + this.roll * (1 + this.roll) * 3) * dt;
    p.a = clamp(p.a + p.v * dt, -0.6, 0.6);
  }

  /** Тянут шнурок вниз. */
  tug(k: number) {
    this.cord.pull = clamp(k) * 0.03;
  }
  push(v: number) {
    this.cord.push(v);
  }

  set size(px: number) {
    this.drops.size = px;
  }
}
