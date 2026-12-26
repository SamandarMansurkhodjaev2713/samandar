import * as T from 'three';
import { clamp, damp } from '../camera.ts';
import type { Life } from './life.ts';

/** Baburism: лупа едет вдоль картины за взглядом гостя. */
export default (): Life => ({
  act: (r, b) => {
    const x = clamp(b.look.x * 1.15 - 0.55, -1.7, 0.6);
    for (const n of ['loupe', 'film_loupe', 'view']) {
      const l = r.parts.get(n);
      if (!l) continue;
      l.node.position.x = damp(l.node.position.x, l.pos.x + x, 3.2, b.dt);
      if (n !== 'view') continue;
      l.node.traverse((o) => {
        if (o instanceof T.Mesh) ((o.material as T.ShaderMaterial).uniforms.mid!.value as T.Vector3).x = l.node.position.x;
      });
    }
  },
});
