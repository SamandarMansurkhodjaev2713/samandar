import * as T from 'three';
import type { Sfx } from '../../ui/sound.ts';
import type { AnyRoom } from '../plan.ts';
import type { Room } from '../house.ts';

/** То, что комната может сделать с экраном и звуком. */
export interface Fx {
  sound: (name: Sfx, loud?: number) => void;
  /** вспышка на весь кадр, 0..1 */
  flash: (k: number) => void;
  /** плёнка на весь кадр: номер 0..5 или -1, когда её нет */
  film: (i: number) => void;
}

const to = new T.Vector3();

/** Рука гостя в координатах комнаты: луч, точка на плоскости, расстояние до предмета. */
export class Palm {
  /** рука в этой комнате: курсор над миром или палец на экране */
  on = false;
  down = false;
  readonly ray = new T.Ray();

  /** где луч проходит плоскость z = const */
  at(z: number, out: T.Vector3) {
    const k = (z - this.ray.origin.z) / this.ray.direction.z;
    return out.copy(this.ray.origin).addScaledVector(this.ray.direction, k);
  }
  /** где луч проходит плоскость y = const: пол, стол */
  floor(y: number, out: T.Vector3) {
    const k = (y - this.ray.origin.y) / this.ray.direction.y;
    return out.copy(this.ray.origin).addScaledVector(this.ray.direction, k);
  }
  /** расстояние от луча до точки, м */
  far(x: number, y: number, z: number) {
    return Math.sqrt(this.ray.distanceSqToPoint(to.set(x, y, z)));
  }
}

/** Один кадр жизни комнаты. */
export interface Beat {
  dt: number;
  /** время комнаты, с: стоит, пока в ней темно */
  t: number;
  /** взгляд гостя, -1..1 */
  look: T.Vector2;
  /** 1 камера у этой комнаты, 0 комната видна издали вместе с домом: мелочи можно не считать */
  near: number;
  /** гость просит меньше движения */
  still: boolean;
  phone: boolean;
  palm: Palm;
  fx: Fx;
}

/** Своя жизнь комнаты. Файл на комнату, грузится вместе с её моделью. */
export interface Life {
  /** один раз, когда модель на месте: добавить свои экраны, воду, пыль */
  init?: (r: Room, phone: boolean) => void;
  /** каждый кадр, пока в комнате есть свет */
  act: (r: Room, b: Beat) => void;
  /** рука над комнатой: подпись для курсора или просто «можно взять» */
  over?: (r: Room, b: Beat) => string | boolean;
  down?: (r: Room, b: Beat) => void;
  /** turn: сдвиг руки по горизонтали в радианах, ms: сколько миллисекунд он занял */
  move?: (r: Room, b: Beat, turn: number, ms: number) => void;
  up?: (r: Room, b: Beat, tap: boolean) => void;
  /** камера ушла из комнаты */
  leave?: (r: Room, b: Beat) => void;
}

export const lives: Partial<Record<AnyRoom, () => Promise<{ default: () => Life }>>> = {
  smile: () => import('./smile.ts'),
  button: () => import('./button.ts'),
  meeting: () => import('./meeting.ts'),
  vr: () => import('./vr.ts'),
  softly: () => import('./softly.ts'),
  klawis: () => import('./klawis.ts'),
  photo: () => import('./photo.ts'),
  wash: () => import('./wash.ts'),
  empty: () => import('./empty.ts'),
  server: () => import('./server.ts'),
  vamos: () => import('./vamos.ts'),
  chat: () => import('./chat.ts'),
  baburism: () => import('./baburism.ts'),
  sentinel: () => import('./sentinel.ts'),
  wedding: () => import('./wedding.ts'),
  carsuper: () => import('./carsuper.ts'),
  ttyl: () => import('./ttyl.ts'),
};

/** Лампа на подвесе: чуть качается сама и от движения в комнате. */
export const sway = (r: Room, name: string, k: number) => {
  const l = r.parts.get(name);
  if (l) l.node.rotation.z = Math.sin(r.time * 1.1 + k) * 0.012 + r.vel * 0.02;
};

/** Предмет крутят рукой: поворот идёт за пальцем, скорость остаётся после. */
export const turned = (r: Room, turn: number, ms: number, follow = true) => {
  if (follow) r.spin += turn;
  r.vel = Math.max(-9, Math.min(9, r.vel * 0.6 + (turn / ms) * 1000 * 0.4));
};

export const flick = (r: Room) => void (r.vel += 3.2);
