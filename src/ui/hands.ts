import * as T from 'three';
import type { SceneId } from '../world/film.ts';
import type { World } from '../world/world.ts';
import type { Cursor } from './cursor.ts';

/** Одно касание: где палец сейчас, сколько прошёл и сколько держит. */
export interface Touch {
  /** луч из камеры через палец или курсор */
  ray: T.Raycaster;
  /** точки экрана */
  x: number;
  y: number;
  /** сдвиг с прошлого события и от начала, точки экрана */
  dx: number;
  dy: number;
  ox: number;
  oy: number;
  /** миллисекунды с прошлого события и с начала */
  dt: number;
  held: number;
  /** палец, а не мышь */
  touch: boolean;
}

/** То, что в сцене можно взять рукой. Каждая сцена приносит своё, порядок в списке это порядок важности. */
export interface Grip {
  on: (scene: SceneId) => boolean;
  /** курсор над предметом: true или подпись для курсора */
  over?: (t: Touch) => string | boolean;
  /** нажали: вернуть true, если касание забрали себе */
  down?: (t: Touch) => boolean;
  move?: (t: Touch) => void;
  /** tap: короткое касание на месте; cut: палец ушёл в прокрутку, это не нажатие */
  up?: (t: Touch, tap: boolean, cut: boolean) => void;
  /** каждый кадр, пока сцена на экране; t есть, пока палец держат */
  frame?: (dt: number, t: Touch | null) => void;
  /** сцена ушла с экрана */
  leave?: () => void;
}

const UI = 'a, button, input, textarea, select, summary, label, form, .solid, .sheet, .nav';

/** Руки гостя в мире: навести, нажать, держать, крутить. Работает поверх обычной прокрутки и ей не мешает. */
export class Hands {
  readonly grips: Grip[] = [];
  private readonly world: World;
  private readonly cursor: Cursor;
  private readonly v = new T.Vector2();
  private readonly t: Touch = { ray: new T.Raycaster(), x: 0, y: 0, dx: 0, dy: 0, ox: 0, oy: 0, dt: 16, held: 0, touch: false };
  private from = { x: 0, y: 0, t: 0 };
  private last = 0;
  private held: Grip | null = null;
  private pressed = false;
  /** под курсором мир, а не кнопка страницы */
  private free = true;
  private now: SceneId = 'hero';
  private readonly live = new Set<Grip>();

  constructor(world: World, cursor: Cursor) {
    this.world = world;
    this.cursor = cursor;
    const p = world.pointer;
    const at = (e: PointerEvent) => {
      p.x = (e.clientX / innerWidth) * 2 - 1;
      p.y = 1 - (e.clientY / innerHeight) * 2;
      p.touch = e.pointerType !== 'mouse';
      p.inside = true;
      const t = this.t;
      t.dx = e.clientX - t.x;
      t.dy = e.clientY - t.y;
      t.x = e.clientX;
      t.y = e.clientY;
      t.touch = p.touch;
      t.dt = Math.max(4, performance.now() - this.last);
      this.last = performance.now();
      this.free = !(e.target instanceof Element && e.target.closest(UI));
    };
    addEventListener(
      'pointermove',
      (e) => {
        at(e);
        if (!this.pressed) return;
        this.aim();
        this.held?.move?.(this.t);
      },
      { passive: true },
    );
    document.documentElement.addEventListener('pointerleave', () => (p.inside = false));
    addEventListener(
      'pointerdown',
      (e) => {
        at(e);
        if (e.button || !this.free || world.menu || world.busy) return;
        this.from = { x: e.clientX, y: e.clientY, t: performance.now() };
        this.t.dx = this.t.dy = 0;
        this.pressed = true;
        this.aim();
        this.held = this.grips.find((g) => g.on(this.now) && g.down?.(this.t)) ?? null;
      },
      { passive: true },
    );
    const up = (e: PointerEvent, cut: boolean) => {
      if (this.pressed) {
        if (!cut) at(e);
        this.aim();
        const t = this.t,
          tap = !cut && t.held < 500 && Math.hypot(t.ox, t.oy) < 10;
        this.held?.up?.(t, tap, cut);
      }
      this.pressed = false;
      this.held = null;
      if (e.pointerType !== 'mouse') p.inside = false;
    };
    addEventListener('pointerup', (e) => up(e, false));
    // палец пошёл листать: это не нажатие
    addEventListener('pointercancel', (e) => up(e, true));
  }

  get scene() {
    return this.now;
  }
  set scene(id: SceneId) {
    if (id === this.now) return;
    this.now = id;
    for (const g of this.live)
      if (!g.on(id)) {
        g.leave?.();
        this.live.delete(g);
        if (this.held === g) this.held = null;
      }
  }

  private aim() {
    const t = this.t,
      p = this.world.pointer;
    t.ox = t.x - this.from.x;
    t.oy = t.y - this.from.y;
    t.held = performance.now() - this.from.t;
    t.ray.setFromCamera(this.v.set(p.x, p.y), this.world.camera);
  }

  frame(dt: number) {
    const w = this.world,
      l = w.gl.look;
    l.flash = Math.max(0, l.flash - dt * 3.4);
    let say = '',
      hot = false;
    this.aim();
    for (const g of this.grips) {
      if (!g.on(this.now)) continue;
      this.live.add(g);
      if (g.over && w.pointer.inside && !w.pointer.touch && this.free && !w.menu && !hot && (!this.held || this.held === g)) {
        const o = g.over(this.t);
        if (o !== false) {
          hot = true;
          if (typeof o === 'string') say = o;
        }
      }
      g.frame?.(dt, this.held === g ? this.t : null);
    }
    this.cursor.hot = hot || this.held !== null;
    this.cursor.say(w.menu ? '' : say);
  }
}
