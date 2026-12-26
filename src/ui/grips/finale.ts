import type { World } from '../../world/world.ts';
import { $ } from '../dom.ts';
import type { Grip } from '../hands.ts';

/** Титры на полу: букву можно толкнуть касанием или смахнуть рукой вбок. Прокрутке вверх и вниз это не мешает. */
export const finaleGrip = (w: World, did: () => void): Grip => {
  let i = -1,
    fast = 0,
    seen = false;
  const go = (power: number) => {
    if (w.finale?.push(i, power)) did();
    i = -1;
  };
  return {
    on: (s) => s === 'foot' && w.finale !== null,
    over: (t) => {
      const f = w.finale!;
      if (f.state !== 'stand') return false;
      f.over = f.hit(t.ray.ray);
      seen = true;
      return f.over >= 0 && ($('.foot')?.dataset.over ?? true);
    },
    down: (t) => {
      const f = w.finale!;
      i = f.state === 'stand' ? f.hit(t.ray.ray) : -1;
      fast = 0;
      return i >= 0;
    },
    move: (t) => {
      if (i < 0 || Math.abs(t.ox) < 14) return;
      fast = Math.max(fast * 0.8, (Math.abs(t.dx) / t.dt) * 1000);
      if (fast > 300) go(Math.min(1.7, Math.max(0.8, fast / 900)));
    },
    up: (_, tap) => {
      if (tap && i >= 0) go(1);
      i = -1;
    },
    frame: () => {
      if (!seen && w.finale) w.finale.over = -1;
      seen = false;
    },
    leave: () => {
      if (w.finale) w.finale.over = -1;
    },
  };
};
