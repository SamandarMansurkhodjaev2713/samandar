import { sway, type Life } from './life.ts';

/** Button ERP: огромная красная кнопка. */
export default (): Life => ({
  act: (r) => {
    const d = r.parts.get('dome');
    if (d) {
      d.node.position.y = d.pos.y - Math.cos(0.82) * 0.17 * r.push;
      d.node.position.z = d.pos.z - Math.sin(0.82) * 0.17 * r.push;
    }
    sway(r, 'l1', 0);
    sway(r, 'l2', 1.7);
  },
  down: (_, b) => b.fx.sound('thud', 0.5),
  up: (_, b, tap) => void (tap && b.fx.sound('lamp')),
});
