import { damp } from '../camera.ts';
import type { Life } from './life.ts';

/** TTYL: дверь сейфа приоткрывается за взглядом, а под рукой открывается до конца. */
export default (): Life => ({
  act: (r, b) => {
    const d = r.parts.get('door');
    if (d) d.node.rotation.y = damp(d.node.rotation.y, d.rot.y + ((r.held ? 80 : Math.max(-6, 10 + 6 * Math.sin(b.t * 0.6) + b.look.x * 24)) * Math.PI) / 180, 3, b.dt);
  },
});
