import type { World } from '../../world/world.ts';
import type { Grip } from '../hands.ts';

/** Красный шар на метке: оттянули и отпустили, и цепочка пошла. Просто нажали, и он отводит себя сам. */
export const chainGrip = (w: World): Grip => {
  const c = w.chain;
  let phi = 0;
  const free = () => {
    if (c.pull === null) return;
    // отпустили почти на месте: пусть качнётся сам
    c.push(phi > 0.14 ? phi : undefined);
    c.pull = null;
  };
  return {
    on: (s) => s === 'steps',
    over: (t) => (c.near(t.ray.ray) ? (document.documentElement.lang === 'en' ? 'Pull back' : 'Оттяните') : false),
    down: (t) => {
      if (!c.near(t.ray.ray)) return false;
      phi = 0;
      if (!c.still) c.pull = 0;
      return true;
    },
    move: (t) => {
      if (c.pull !== null) c.pull = phi = c.angle(t.ray.ray);
    },
    up: (_t, tap) => {
      if (tap && c.still) c.push();
      free();
    },
    leave: free,
  };
};
