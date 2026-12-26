import { clamp } from '../camera.ts';
import { flick, sway, turned, type Life } from './life.ts';

/** MeetingFlow: микрофон слушает встречу. */
export default (): Life => ({
  act: (r, b) => {
    const m = r.parts.get('mic');
    if (m) m.node.rotation.set(-b.look.y * 0.12, b.look.x * 0.22, Math.sin(b.t * 7) * 0.05 * clamp(Math.abs(r.vel)));
    sway(r, 'l1', 0.4);
    sway(r, 'l2', 2.1);
  },
  move: (r, _, turn, ms) => turned(r, turn, ms, false),
  up: (r, _, tap) => void (tap && flick(r)),
});
