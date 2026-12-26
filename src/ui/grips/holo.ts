import type { Actor } from '../../world/holo.ts';
import type { World } from '../../world/world.ts';
import type { Grip, Touch } from '../hands.ts';
import type { Sound } from '../sound.ts';

/** Герой: провели рукой, и остаётся тёплый след; потянули вбок, и он скрутился; подержали, и он приложил ладонь. */
export const holoGrip = (w: World, sound: Sound): Grip => {
  let who: Actor | null = null,
    far = 1,
    mode: 'press' | 'twist' | 'palm' = 'press',
    string = -1;
  /** рука идёт по телу: след и нота, когда перешла на другую высоту */
  const stroke = (t: Touch, heat: number) => {
    const f = w.holos.pick(t.ray.ray);
    if (!f || (who && f.who !== who)) {
      if (!f) string = -1;
      return f;
    }
    if (f.who.felt) f.who.twist.mark(f.who.felt, f.at, heat);
    const s = Math.round(f.who.twist.high(f.at) * 7);
    if (s !== string) sound.note(f.at.y - f.who.node.position.y, t.touch || heat > 0.7 ? 1 : 0.45);
    string = s;
    return f;
  };
  const drop = () => {
    if (!who) return;
    who.twist.belt = -1;
    who.meet(null);
    who = null;
  };
  return {
    on: (s) => s !== 'about',
    over: (t) => {
      if (who) return true;
      return stroke(t, 0.55) !== null;
    },
    down: (t) => {
      const f = w.holos.pick(t.ray.ray);
      if (!f) return false;
      who = f.who;
      far = f.at.distanceTo(w.camera.position);
      mode = 'press';
      string = -1;
      who.twist.grab(f.at);
      stroke(t, 1);
      return true;
    },
    move: (t) => {
      if (!who || w.still) return;
      if (mode === 'press' && Math.abs(t.ox) > 10) mode = 'twist';
      const metre = innerHeight / (2 * Math.tan((w.camera.fov * Math.PI) / 360) * far);
      if (mode === 'twist') who.twist.pull = t.ox / (metre * 0.2);
    },
    frame: (dt, t) => {
      if (!who || !t) return;
      if (mode === 'press' && t.held > 240 && !w.still) {
        mode = 'palm';
        who.twist.belt = -1;
      }
      if (mode === 'palm') who.meet(t.ray.ray, dt);
      stroke(t, 0.8);
    },
    up: (t, tap) => {
      const a = who,
        m = mode;
      drop();
      const f = tap && m === 'press' ? w.holos.pick(t.ray.ray) : null;
      if (a && f?.who === a) a.tap(f.at);
    },
    leave: drop,
  };
};
