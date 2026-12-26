import type { AnyRoom } from '../../world/plan.ts';
import type { World } from '../../world/world.ts';
import type { Grip } from '../hands.ts';
import type { Sound } from '../sound.ts';

/** Комната перед камерой: что делать с рукой, знает сама комната (src/world/rooms/). */
export const roomsGrip = (w: World, sound: Sound): Grip => {
  const house = w.house,
    look = w.gl.look;
  let film = -1,
    held: AnyRoom | null = null,
    was: AnyRoom | null = null;
  house.fx = {
    sound: (n, k) => sound.play(n, k),
    flash: (k) => (look.flash = Math.max(look.flash, k)),
    film: (i) => {
      film = i;
      if (i >= 0) look.film = i;
    },
  };
  const room = () => (house.close ? house.rooms.get(house.close)! : null);
  const gone = (id: AnyRoom) => {
    const r = house.rooms.get(id)!;
    r.held = false;
    r.life?.leave?.(r, house.now(r));
  };
  return {
    // на страницах работ комната стоит в сцене pick, на главной сцена называется так же, как комната
    on: (s) => s === 'pick' || house.rooms.has(s as AnyRoom),
    over: () => {
      const r = room();
      return r ? (r.life?.over?.(r, house.now(r)) ?? true) : false;
    },
    down: () => {
      const r = room();
      if (!r?.live) return false;
      held = r.id;
      r.held = true;
      r.life?.down?.(r, house.now(r));
      return true;
    },
    move: (t) => {
      const r = held && house.rooms.get(held);
      if (r) r.life?.move?.(r, house.now(r), (t.dx / innerWidth) * 7, t.dt);
    },
    up: (_, tap) => {
      const r = held && house.rooms.get(held);
      if (!r) return;
      r.held = false;
      r.life?.up?.(r, house.now(r), tap);
      held = null;
    },
    frame: (dt) => {
      if (was && was !== house.close) gone(was);
      was = house.close;
      look.filmMix += ((film >= 0 ? 1 : 0) - look.filmMix) * (1 - Math.exp(-dt * 9));
      if (look.filmMix < 0.003) look.filmMix = 0;
    },
    leave: () => {
      look.filmMix = 0;
      if (was) gone(was);
      was = held = null;
    },
  };
};
