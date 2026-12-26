import * as T from 'three';
import { TAKE } from '../ui/contour.ts';
import { clamp, frame, pose, smooth, type Pose } from './camera.ts';
import type { World } from './world.ts';

/** Начало фильма: в павильоне темно, вспыхивает луч, и буквы имени одна за другой падают с колосников на свои места. */
export class Take {
  on = false;
  sound: (n: 'thud' | 'lamp', power?: number) => void = () => {};
  /** буква i ударилась о пол */
  onHit: (i: number) => void = () => {};
  private readonly w: World;
  private readonly from: Pose;
  private readonly eye = new T.Vector3();
  private t = -1;
  private hits = 0;
  private done: (() => void) | null = null;

  constructor(w: World) {
    this.w = w;
    const a = TAKE.wide,
      b = TAKE.tall;
    this.from = w.ctx.plan.tall ? pose(b.x, b.y, b.z, b.fov, 0, 0, b.sx, b.sy) : frame({ ...a, aspect: w.ctx.aspect });
    w.onFrame.push(({ dt }) => this.update(dt));
  }

  /** Погасить павильон и поднять буквы под потолок. */
  arm() {
    const w = this.w,
      tall = w.ctx.plan.tall;
    if (!tall) Object.assign(this.from, frame({ ...TAKE.wide, aspect: w.ctx.aspect }));
    this.on = true;
    this.t = -1;
    this.hits = 0;
    w.hush = true;
    w.stand = this.from;
    w.power.lamp = w.power.wash = 0;
    w.power.sky = 0.25;
    for (const l of w.sign.letters) {
      l.drop = tall ? 11 : 8;
      l.dv = tall ? -9.5 : -7;
      l.a = l.v = 0;
    }
    this.props(0);
  }

  /** Второй заход: буквы уже стоят, камера ждёт там, где их чертят. */
  stay() {
    const w = this.w;
    if (!w.ctx.plan.tall) Object.assign(this.from, frame({ ...TAKE.wide, aspect: w.ctx.aspect }));
    this.on = true;
    this.t = -1;
    w.hush = true;
    w.stand = this.from;
  }

  /** Мотор. Обещание выполняется, когда упала последняя буква. */
  run() {
    this.t = 0;
    this.w.fade = 0;
    return new Promise<void>((r) => (this.done = r));
  }

  /** Гость не ждёт: всё сразу на местах. */
  finish(len = 0.5) {
    if (!this.on) return;
    const w = this.w;
    for (const l of w.sign.letters) l.drop = l.dv = 0;
    w.power.lamp = w.power.wash = w.power.sky = 1;
    w.fade = 0;
    this.end();
    w.travel(len);
  }

  private end() {
    const w = this.w;
    this.on = false;
    w.hush = false;
    w.stand = w.watch = null;
    this.props(1);
    this.done?.();
    this.done = null;
  }

  /** Подкосы за буквами появляются вместе с буквами. */
  private props(k: number) {
    const j = this.w.pavilion.node('jacks');
    if (!j) return;
    j.visible = k > 0.02;
    j.scale.y = Math.max(0.01, k);
  }

  private update(dt: number) {
    if (!this.on) return;
    const w = this.w,
      all = w.sign.letters,
      n = all.length;
    if (this.t < 0) return this.props(this.w.sign.letters[0]?.drop ? 0 : 1);
    // гость уже листает или ушёл на другую страницу: камеру не держим
    if (w.now.id !== 'hero' || w.y > w.track.vh * 0.15) return this.finish();
    this.t += dt;
    const t = this.t,
      p = w.power,
      b = clamp(t / 0.28);
    // луч вспыхивает раньше букв: видно, как они в него влетают
    p.lamp = b < 0.2 ? 0.8 * (b / 0.2) : b < 0.38 ? 0.15 : b < 0.6 ? 0.9 : b < 0.76 ? 0.3 : 1;
    // на телефоне пол у самой камеры: пока буквы не закрыли прибор, светим вполсилы
    if (w.ctx.plan.tall) p.lamp *= 0.4 + 0.6 * clamp(this.hits / 5);
    if (t - dt < 0.02) this.sound('lamp');
    let last = 0;
    all.forEach((l, i) => {
      if (l.drop <= 0 && l.dv === 0) return;
      if (t < 0.12 + i * 0.075) return;
      l.dv -= 9.81 * dt;
      l.drop += l.dv * dt;
      if (l.drop > 0) return;
      const hard = -l.dv;
      l.drop = 0;
      l.dv = hard * 0.14 < 0.6 ? 0 : hard * 0.14;
      if (hard < 4) return;
      this.hits++;
      l.v += i % 2 ? 0.9 : -0.9;
      const at = l.node.position,
        k = l.node.scale.x;
      w.shake = Math.max(w.shake, 0.035);
      w.dust.puff(at.x, 0, at.z + 0.25, l.w * k, 1.15, 14);
      this.sound('thud', 0.9);
      this.onHit(i);
    });
    const next = Math.min(n - 1, Math.max(0, this.hits - 1)),
      l = all[next];
    if (l) w.watch = this.eye.copy(l.node.position);
    p.wash += (0.08 + 0.92 * (this.hits / Math.max(1, n)) - p.wash) * Math.min(1, dt * 9);
    p.sky = 0.25 + 0.75 * smooth(clamp((t - 0.9) / 0.9));
    this.props(clamp(this.hits / Math.max(1, n)));
    for (const x of all) last = Math.max(last, x.drop, Math.abs(x.dv));
    if (this.hits < n || last > 1.6) return;
    for (const x of all) x.drop = x.dv = 0;
    p.lamp = p.wash = p.sky = 1;
    this.end();
    w.travel(1.7);
  }
}
