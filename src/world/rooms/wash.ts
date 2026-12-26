import { turned, type Life } from './life.ts';

/** SmartWash: щётки крутятся, пока гость держит, быстрее. */
export default (): Life => ({
  act: (r, b) => {
    r.spin += (1.1 + r.push * 9 + Math.abs(r.vel)) * b.dt;
    const x = r.parts.get('brushx'),
      z = r.parts.get('brushz');
    if (x) x.node.rotation.z = r.spin;
    if (z) z.node.rotation.y = -r.spin * 1.1;
  },
  down: (_, b) => b.fx.sound('brush', 0.7),
  move: (r, _, turn, ms) => turned(r, turn, ms),
});
