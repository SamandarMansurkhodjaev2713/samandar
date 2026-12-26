import type { SceneId } from '../../world/film.ts';
import { FRONT, type RoomId } from '../../world/plan.ts';
import type { World } from '../../world/world.ts';
import type { Grip, Touch } from '../hands.ts';

const WHOLE: readonly SceneId[] = ['house', 'yours', 'foot'];

/** Дом целиком: навели на комнату, и в ней светлее; нажали, и вошли. */
export const houseGrip = (w: World, names: Map<string, string>, enter: (id: RoomId | 'machine') => void): Grip => {
  const hit = (t: Touch): RoomId | 'machine' | null => {
    const plan = w.ctx.plan,
      o = t.ray.ray.origin,
      d = t.ray.ray.direction,
      k = (FRONT - o.z) / d.z;
    if (k < 0) return null;
    const x = o.x + d.x * k,
      y = o.y + d.y * k;
    if (Math.abs(x - plan.machine.x) < 0.75 && y > 0 && y < 2.4) return 'machine';
    return w.house.at(x, y);
  };
  let seen = false;
  return {
    on: (s) => WHOLE.includes(s),
    over: (t) => {
      const id = hit(t);
      w.focus = id && id !== 'machine' ? id : null;
      seen = true;
      return id ? (names.get(id) ?? true) : false;
    },
    down: (t) => hit(t) !== null,
    up: (t, tap) => {
      const id = tap ? hit(t) : null;
      if (id) enter(id);
    },
    frame: () => {
      // курсор ушёл с дома: все окна снова горят ровно
      if (!seen && !w.menu) w.focus = null;
      seen = false;
    },
    leave: () => {
      if (!w.menu) w.focus = null;
    },
  };
};
