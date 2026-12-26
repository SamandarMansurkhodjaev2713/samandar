import { sway, type Life } from './life.ts';

/** Super LoFi Cam: нажали на камеру, щелчок, вспышка и другая плёнка. */
export default (): Life => {
  let film = 0;
  return {
    act: (r, b) => {
      const c = r.parts.get('cam');
      if (c) c.node.rotation.set(-b.look.y * 0.1, b.look.x * 0.28, 0);
      sway(r, 'l1', 0);
      sway(r, 'l2', 2);
    },
    down: (_, b) => {
      b.fx.sound('shutter');
      b.fx.flash(0.85);
      film = (film + 1) % 6;
      b.fx.film(film - 1);
    },
    leave: (_, b) => b.fx.film(-1),
  };
};
