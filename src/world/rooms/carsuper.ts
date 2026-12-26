import { damp } from '../camera.ts';
import type { Life } from './life.ts';

/** CarSuperApp: машина ездит на подъёмнике. */
export default (): Life => ({
  act: (r, b) => {
    const c = r.parts.get('car'),
      k = 0.5 + 0.5 * Math.sin(b.t * 0.32);
    if (c) c.node.position.y = damp(c.node.position.y, c.pos.y + (r.held ? 0.55 : -0.35 + 0.5 * k), 1.6, b.dt);
  },
});
