import { flick, turned, type Life } from './life.ts';

/** ITPU VR: шлем висит в воздухе и смотрит за гостем. */
export default (): Life => ({
  act: (r, b) => {
    const h = r.parts.get('helm');
    if (!h) return;
    h.node.position.y = h.pos.y + 0.04 + Math.sin(b.t * 1.3) * 0.03;
    h.node.rotation.set(-b.look.y * 0.22, b.look.x * 0.55 + r.spin, 0);
  },
  move: (r, _, turn, ms) => turned(r, turn, ms),
  up: (r, _, tap) => void (tap && flick(r)),
});
