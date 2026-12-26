import * as T from 'three';
import type { Life } from './life.ts';

const AXIS = new T.Vector3(0.7915, -0.2621, -0.5522);

/** ¡Vamos!: кастаньета щёлкает, пока держите, и сама раз в четыре секунды. */
export default (): Life => ({
  act: (r, b) => {
    const c = r.parts.get('clack'),
      own = Math.max(0, Math.sin((b.t % 4.2) * 7.5)) * (b.t % 4.2 < 0.42 ? 1 : 0),
      k = Math.max(r.push, own);
    if (c) c.node.setRotationFromAxisAngle(AXIS, (1 - k) * -0.49 + 0.49);
  },
});
