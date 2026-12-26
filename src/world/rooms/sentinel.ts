import type * as T from 'three';
import type { Life } from './life.ts';

/** Sentinel Edge: от датчика расходятся волны. */
export default (): Life => ({
  act: (r, b) => {
    const w = r.parts.get('waves');
    w?.node.children.forEach((c, i) => {
      const k = (b.t * 0.28 + i / 5) % 1;
      c.scale.setScalar(0.35 + k * 1.05);
      ((c as T.Mesh).material as T.MeshBasicMaterial).opacity = Math.sin(k * Math.PI) ** 1.4 * (0.75 + 0.25 * r.push);
    });
  },
});
