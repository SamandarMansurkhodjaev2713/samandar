import type { Life } from './life.ts';

/** Softly: два круга на картине сходятся, пока гость держит палец. */
export default (): Life => ({
  act: (r, b) => {
    const p = r.parts.get('c1'),
      q = r.parts.get('c2'),
      k = 1 - r.push + Math.sin(b.t * 0.9) * 0.05;
    if (p) p.node.position.x = p.pos.x + 0.13 * (1 - k);
    if (q) q.node.position.x = q.pos.x - 0.13 * (1 - k);
  },
});
