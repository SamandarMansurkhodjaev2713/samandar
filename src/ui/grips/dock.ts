import * as T from 'three';
import type { World } from '../../world/world.ts';
import type { Grip } from '../hands.ts';

/** Предмет в доке: повели вбок, и он крутится; нажали, и он разлетелся; подержали, и лента пошла быстрее. */
export const dockGrip = (w: World): Grip => {
  const at = new T.Vector3(),
    k = w.dock.kit;
  let turned = false;
  return {
    on: (s) => s === 'services',
    over: (t) => (k.held || w.dock.hit(t.ray.ray, at) ? (k.broken ? true : document.documentElement.lang === 'en' ? 'Break it' : 'Сломать') : false),
    down: (t) => {
      if (!w.dock.hit(t.ray.ray, at)) return false;
      k.held = true;
      k.spin = 0;
      turned = false;
      return true;
    },
    move: (t) => {
      if (Math.abs(t.ox) > 10) turned = true;
      if (turned) k.spin = Math.max(-14, Math.min(14, k.spin * 0.4 + (((t.dx / t.dt) * 1000 * 7) / innerWidth) * 0.6));
    },
    frame: (dt, t) => {
      k.hand.press = t && !turned && t.held > 240 ? 1 : 0;
      // палец стоит: предмет стоит под ним
      if (t && turned) k.spin *= Math.exp(-9 * dt);
    },
    up: (t, tap) => {
      k.held = false;
      k.hand.press = 0;
      if (tap && !turned && w.dock.hit(t.ray.ray, at)) w.dock.smash(at, t.ray.ray.direction);
    },
    leave: () => {
      k.held = false;
      k.hand.press = 0;
    },
  };
};
