import { ramp } from './camera.ts';
import type { SceneId } from './film.ts';

/** Связь прокрутки с фильмом. Секция стоит на экране от a до b, между секциями один экран пути. */
export interface Stop {
  id: SceneId;
  a: number;
  b: number;
  near?: number;
}

export interface Now {
  i: number;
  id: SceneId;
  next: SceneId;
  /** ход внутри секции и путь к следующей */
  h: number;
  t: number;
  /** крупный план: у этой секции и у следующей */
  near: number;
  then: number;
}

export class Track {
  stops: Stop[] = [];
  vh = 1;

  measure(list: { id: SceneId; el: HTMLElement; near?: number }[], vh: number) {
    const y = window.scrollY;
    this.vh = vh;
    this.stops = list.map(({ id, el, near }) => {
      const r = el.getBoundingClientRect(),
        a = r.top + y;
      return { id, a, b: Math.max(a, a + r.height - vh), near: near ?? 0 };
    });
  }

  has(id: SceneId) {
    return this.stops.some((s) => s.id === id);
  }

  at(y: number): Now {
    const s = this.stops;
    let i = 0;
    while (i < s.length - 1 && y >= s[i + 1]!.a) i++;
    const c = s[i]!,
      n = s[i + 1] ?? c;
    return { i, id: c.id, next: n.id, h: c.b > c.a ? ramp(y, c.a, c.b) : 0.5, t: n === c ? 0 : ramp(y, c.b, n.a), near: c.near ?? 0, then: n.near ?? 0 };
  }

  /** Ход одной сцены: -1..0 подъезд, 0..1 стоит, 1..2 уходит. */
  phase(id: SceneId, y: number): number {
    const i = this.stops.findIndex((s) => s.id === id);
    if (i < 0) return -1;
    const c = this.stops[i]!,
      p = this.stops[i - 1],
      n = this.stops[i + 1];
    if (y < c.a) return p ? ramp(y, p.b, c.a) - 1 : -1;
    if (y <= c.b) return ramp(y, c.a, c.b);
    return n ? 1 + ramp(y, c.b, n.a) : 1;
  }
}
