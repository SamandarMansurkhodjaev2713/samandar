import type { World } from '../../world/world.ts';
import type { Grip } from '../hands.ts';

/** Пока идёт фильм, вся сцена это коробка в руках: тянут вбок, она крутится; нажали, она открывается. */
export const unboxGrip = (w: World, open: () => string): Grip => {
  const f = w.vendor.film;
  return {
    on: () => f.on,
    over: () => (f.phase === 'hand' ? open() : false),
    down: () => true,
    move: (t) => f.drag(t.dx, t.touch ? 0 : t.dy, t.dt, innerWidth),
    up: (_, tap) => {
      if (tap) f.tap();
    },
  };
};
