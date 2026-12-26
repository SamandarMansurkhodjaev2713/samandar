import { damp } from '../camera.ts';
import { flick, sway, turned, type Life } from './life.ts';

/** Klawis: знак параграфа посреди библиотеки. */
export default (): Life => ({
  act: (r, b) => {
    const s = r.parts.get('sign');
    if (!r.held) r.vel = damp(r.vel, 0, 1.2, b.dt);
    if (s) s.node.rotation.y = r.spin + Math.sin(b.t * 0.5) * 0.16 + b.look.x * 0.35;
    sway(r, 'l1', 0);
  },
  move: (r, _, turn, ms) => turned(r, turn, ms),
  up: (r, _, tap) => void (tap && flick(r)),
});
