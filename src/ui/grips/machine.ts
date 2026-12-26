import type { World } from '../../world/world.ts';
import type { Grip } from '../hands.ts';

/** Автомат: клавиши нажимаются сразу, коробка и корпус отвечают, когда палец отпустили, поэтому прокрутка ничего не роняет. */
export const machineGrip = (w: World): Grip => ({
  on: (s) => s === 'machine',
  over: (t) => w.vendor.over(t.ray),
  down: (t) => w.vendor.touch(t.ray),
  up: (t, tap) => {
    if (tap) w.vendor.hit(t.ray);
  },
  leave: () => w.vendor.point(null),
});
