import * as T from 'three';
import { smooth } from '../camera.ts';
import type { Life } from './life.ts';

const AXIS = new T.Vector3(0.5448, 0.481, -0.6869);

/** ChAT: записка едет по верёвке от одного стакана к другому. */
export default (): Life => ({
  act: (r, b) => {
    const m = r.parts.get('msg'),
      k = 0.5 - 0.5 * Math.cos(b.t * 0.75 + r.spin);
    if (!m) return;
    m.node.position.copy(m.pos).addScaledVector(AXIS, -1.278 + 1.917 * smooth(k));
    m.node.position.y += Math.sin(b.t * 5.1) * 0.012 * (1 + 4 * r.push);
  },
});
