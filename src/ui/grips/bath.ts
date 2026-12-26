import type { Spot } from '../../world/dark.ts';
import type { World } from '../../world/world.ts';
import type { Grip } from '../hands.ts';
import type { Sound } from '../sound.ts';

export type BathWord = 'rock' | 'hang' | 'ask' | 'light' | 'red';

/** Тёмная комната: качать ванночку, вести рукой по воде, вешать снимок, дёргать шнурок. */
export const bathGrip = (w: World, sound: Sound, word: (k: BathWord) => string, pick: () => void): Grip => {
  const d = w.dark,
    was = { x: 9, z: 9, t: 0 };
  let held: Spot | null = null,
    flipped = false,
    mouse = false,
    turns = 0;
  /** рука в воде гонит волну: чем быстрее ведут, тем выше */
  const wade = (press: boolean) => {
    const now = performance.now(),
      dt = (now - was.t) / 1000,
      dx = d.at.x - was.x,
      dz = d.at.z - was.z;
    if (dt > 0.004 && dt < 0.12) d.wake(d.at.x, d.at.z, Math.hypot(dx, dz) / dt, press);
    [was.x, was.z, was.t] = [d.at.x, d.at.z, now];
  };
  const drop = () => {
    held = null;
    d.free();
    d.tug(0);
  };
  return {
    on: (s) => s === 'faq',
    over: (t) => {
      const h = d.hit(t.ray.ray);
      d.hot = h?.spot === 'cord';
      if (!h) return held !== null;
      if (h.spot === 'cord') return word(d.white ? 'red' : 'light');
      if (h.spot === 'line') return true;
      if (!held) wade(false);
      if (d.busy) return true;
      if (h.spot === 'sheet' && d.can) return word('hang');
      if (h.spot === 'sheet' && d.sheet?.blank && !d.fogged) return word('ask');
      return turns < 3 ? word('rock') : true;
    },
    down: (t) => {
      const h = d.hit(t.ray.ray);
      if (!h) return false;
      held = h.spot;
      flipped = false;
      mouse = !t.touch;
      if (h.spot === 'line') h.print!.v += t.x > innerWidth * 0.75 ? 2.2 : -2.2;
      if (h.spot === 'water' || h.spot === 'sheet') {
        d.wake(d.at.x, d.at.z, 0.5, true);
        was.t = 0;
      }
      return true;
    },
    move: (t) => {
      if (held === 'cord') {
        d.tug(t.oy / 70);
        if (t.oy > 60 && !flipped) flipped = d.flip();
        return;
      }
      if (held !== 'water' && held !== 'sheet') return;
      if (mouse && held === 'sheet' && d.can && t.oy < -44 && Math.abs(t.ox) < 60) {
        d.hang();
        drop();
        return;
      }
      d.lean(t.ox / (mouse ? 230 : 130), mouse ? t.oy / 190 : 0);
    },
    up: (t, tap) => {
      const h = held;
      drop();
      if (Math.abs(t.ox) > 40) turns++;
      if (h === 'cord') {
        d.push(t.touch ? 1.1 : 0.7);
        if (tap) d.flip();
      }
      if (tap && h === 'sheet') {
        if (d.can) d.hang();
        else if (d.sheet?.blank) pick();
      }
    },
    frame: (_, t) => {
      sound.pool(d.basin.energy, d.white);
      // ведут прижатой рукой: волна идёт следом и на компьютере, и под пальцем
      if (t && (held === 'water' || held === 'sheet') && d.hit(t.ray.ray)) wade(true);
    },
    leave: () => {
      drop();
      sound.pool(0, false);
    },
  };
};
