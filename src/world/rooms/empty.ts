import { flick, turned, type Life } from './life.ts';

/** Пустая комната: лампочка качается, комната ждёт жильца. */
export default (): Life => ({
  act: (r, b) => {
    const l = r.parts.get('bulb');
    if (l) l.node.rotation.z = Math.sin(b.t * 1.4) * (0.05 + 0.2 * r.push) + r.vel * 0.05;
  },
  move: (r, _, turn, ms) => turned(r, turn, ms, false),
  up: (r, _, tap) => void (tap && flick(r)),
});
