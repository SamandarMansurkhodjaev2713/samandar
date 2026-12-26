import { damp } from '../camera.ts';
import { flick, turned, type Life } from './life.ts';

/** SmileMax: челюсть на столе медленно вращается, рука её крутит. */
export default (): Life => ({
  act: (r, b) => {
    const j = r.parts.get('jaw');
    if (!r.held) r.vel = damp(r.vel, 0.22, 0.7, b.dt);
    if (!j) return;
    j.node.rotation.y = r.spin;
    j.node.position.y = j.pos.y + Math.sin(b.t * 1.2) * 0.025;
    j.node.rotation.x = -b.look.y * 0.12;
  },
  move: (r, _, turn, ms) => turned(r, turn, ms),
  up: (r, _, tap) => void (tap && flick(r)),
});
