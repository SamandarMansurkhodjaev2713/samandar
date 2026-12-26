import { clamp, smooth } from '../camera.ts';
import type { Life } from './life.ts';

/** Wedding Invitations: открытка выезжает из конверта, когда в комнате загорается свет. */
export default (): Life => ({
  act: (r, b) => {
    const c = r.parts.get('card'),
      k = smooth(clamp(r.on * 1.05 - 0.05)) * (1 - 0.35 * r.push);
    if (c) c.node.position.y = c.pos.y - 1.45 * (1 - k) + Math.sin(b.t * 0.9) * 0.02;
  },
});
