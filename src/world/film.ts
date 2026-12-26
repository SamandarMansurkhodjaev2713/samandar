import * as T from 'three';
import { between, clamp, frame, mix, pose, smooth, type Area, type Pose } from './camera.ts';
import { chainPose } from './chain.ts';
import { dockPose } from './dock.ts';
import { FLOOR, FRONT, isCover, ROOM_H, type AnyRoom, type CoverId, type Plan, type RoomId } from './plan.ts';

/** Раскадровка: у каждой секции страницы есть кадр. h идёт от 0 до 1, пока секция стоит на экране. */
export interface Ctx {
  plan: Plan;
  aspect: number;
  phone: boolean;
  /** типовая страница: текст всегда слева, комната справа */
  page?: boolean;
  /** комната, которую показывает список работ */
  pick?: AnyRoom;
  /** телефон, первый вход в группу: режиссёр ещё один, и камера смотрит на него. 1..0 */
  solo?: number;
  /** док: насколько открыта дверь, за ней идёт камера. 0..1 */
  door?: number;
  /** ход цепочки, когда её ведёт толчок, а не прокрутка */
  chain?: number | undefined;
}

export type SceneId = 'hero' | 'roof' | 'house' | AnyRoom | 'pick' | 'board' | 'machine' | 'crew' | 'services' | 'steps' | 'about' | 'faq' | 'yours' | 'foot';

/** Как экран закрывается, когда между сценами нужно переставить камеру. */
export type Cut = 'none' | 'brush' | 'flaps' | 'red' | 'flash' | 'iris' | 'label' | 'print' | 'box' | 'shutter';

export interface Shot {
  /** near: крупные планы той же сцены, 0 это общий */
  pose: (c: Ctx, h: number, near?: number) => Pose;
  /** дуга к следующему кадру */
  via?: (c: Ctx) => T.Vector3[];
  cut?: Cut;
  /** какие комнаты горят */
  lit?: AnyRoom[] | 'all' | 'none';
}

export const FAR = { crew: 60, deck: 90, dark: 120 };
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);

/** Комната: на компьютере стоит сбоку, рядом в темноте текст; на телефоне занимает верх, а камера проезжает её вдоль. */
const room =
  (id: AnyRoom, home: 'l' | 'r'): Shot['pose'] =>
  (c, h, near) => {
    const side = c.page ? 'r' : home;
    const r = c.plan.cells[isCover(id) ? 'empty' : id],
      y = r.y + ROOM_H / 2;
    if (near) {
      // подошли вплотную: предмет слева, текст справа, камера чуть обходит его
      const [ox, oy, oz, w] = CLOSE[id] ?? [0, 1.45, -2, 2.4],
        area = c.phone ? { l: 0.04, r: 0.96, t: 0.1, b: 0.5 } : { l: 0.05, r: 0.56, t: 0.14, b: 0.9 };
      return frame({ x: r.x + ox, y: r.y + oy, z: FRONT + oz, w, h: w * 0.72, area, fov: 40, aspect: c.aspect, eye: [mix(-0.32, 0.32, h), mix(0.12, 0.02, h)] });
    }
    if (c.phone) {
      const area = { l: 0, r: 1, t: 0.085, b: 0.56 },
        base = frame({ x: r.x, y, z: FRONT, w: 1, h: ROOM_H + 0.1, area, fov: 40, aspect: c.aspect });
      const seen = ((ROOM_H + 0.1) / (area.b - area.t)) * c.aspect,
        slack = Math.max(0, (r.w - seen) / 2);
      base.pos.x += mix(-slack, slack, smooth(h)) * 0.9;
      base.pos.z -= Math.sin(h * Math.PI) * 0.25;
      return base;
    }
    const w = clamp(r.w / 8.2, 0.56, 0.7),
      area = side === 'r' ? { l: 0.985 - w, r: 0.985, t: 0.1, b: 0.9 } : { l: 0.015, r: 0.015 + w, t: 0.1, b: 0.9 };
    return frame({ x: r.x, y, z: FRONT, w: r.w + 0.1, h: ROOM_H + 0.2, area, fov: 34 - h * 1.2, aspect: c.aspect, eye: [mix(-0.35, 0.35, h) * (side === 'r' ? 1 : -1), 0.12] });
  };

/** Крупный план: центр предмета в комнате и ширина, которую надо уместить. */
const CLOSE: Partial<Record<AnyRoom, [number, number, number, number]>> = {
  smile: [0, 1.5, -1.9, 3],
  button: [0, 0.95, -1.9, 2.5],
  meeting: [0, 1.4, -1.9, 2.2],
  vr: [0, 1.45, -1.9, 1.7],
  softly: [0, 1.3, -2, 2.6],
  klawis: [-0.75, 1.15, -1.5, 1.9],
  photo: [0, 1.35, -1.8, 2.1],
  wash: [0.4, 0.95, -1.9, 3.6],
  vamos: [0, 1.6, -1.7, 2.6],
  chat: [0, 1.5, -2, 2.6],
  baburism: [0.2, 1.6, -2.6, 2.6],
  sentinel: [-0.4, 1.6, -1.5, 2.4],
  wedding: [0, 1.3, -1.6, 2.4],
  carsuper: [0, 1.2, -2.1, 3.2],
  ttyl: [-0.3, 1.4, -1.8, 2.6],
};

const whole = (c: Ctx, area: { l: number; r: number; t: number; b: number }, fov: number, eye: [number, number] = [0, 0]) => {
  const top = c.plan.sign.y + c.plan.sign.h + 0.5;
  return frame({ x: 0, y: top / 2, z: FRONT, w: c.plan.w + 0.4, h: top, area, fov, aspect: c.aspect, eye });
};

/** Какая комната показана рядом с каждой услугой. */
export const SERVE = (c: Ctx): RoomId[] => ['smile', 'button', 'photo', 'meeting', 'klawis', c.plan.tall ? 'vr' : 'server'];

const tenant = (id: CoverId): Shot => ({ lit: [id], pose: room(id, 'r') });

export const film: Record<SceneId, Shot> = {
  vamos: tenant('vamos'),
  chat: tenant('chat'),
  baburism: tenant('baburism'),
  sentinel: tenant('sentinel'),
  wedding: tenant('wedding'),
  carsuper: tenant('carsuper'),
  ttyl: tenant('ttyl'),
  hero: {
    lit: 'none',
    pose: (c, h) => {
      if (c.phone) return pose(mix(-0.1, 0.25, h), mix(1.95, 2.15, h), mix(0.1, -0.5, h), 80, 0, 0, 0, -0.2);
      return frame({ x: 0, y: 1.6, z: -16.5, w: 17.2, h: 3.2, area: { l: 0.045, r: 0.955, t: 0.45, b: 0.79 }, fov: 37, aspect: c.aspect, eye: [mix(-0.6, 0.6, h), mix(0.5, 0.9, h)] });
    },
    via: (c) => (c.phone ? [v(0, 6, 2)] : [v(0, 4.6, 4)]),
  },
  roof: {
    lit: 'none',
    pose: (c, h) => {
      const p = c.phone ? whole(c, { l: 0.05, r: 0.95, t: 0.1, b: 0.68 }, 38, [0, -4]) : whole(c, { l: 0.34, r: 0.88, t: 0.09, b: 0.9 }, 34, [-1.5, -3.6]);
      p.pos.z -= h * 1.4;
      return p;
    },
  },
  house: {
    lit: 'all',
    pose: (c, h) => {
      const p = c.phone ? whole(c, { l: 0.035, r: 0.965, t: 0.09, b: 0.76 }, 34, [0, -2]) : whole(c, { l: 0.31, r: 0.93, t: 0.08, b: 0.955 }, 30, [mix(-1.2, -0.4, h), -2.6]);
      p.pos.z -= h * 0.8;
      return p;
    },
  },
  smile: { lit: ['smile'], pose: room('smile', 'r') },
  button: { lit: ['button'], pose: room('button', 'r') },
  meeting: { lit: ['meeting'], pose: room('meeting', 'r') },
  vr: { lit: ['vr'], pose: room('vr', 'l') },
  softly: { lit: ['softly'], pose: room('softly', 'r') },
  klawis: {
    lit: ['klawis'],
    pose: room('klawis', 'l'),
    via: (c) => {
      const a = c.plan.cells.klawis,
        b = c.plan.cells.photo,
        s = c.plan.shaft;
      return c.phone ? [] : [v(s.x + 1, a.y + 1.2, FRONT + 6.2), v(s.x + 1, b.y + FLOOR * 0.9, FRONT + 5.6), v(s.x + 2.4, b.y + 1.4, FRONT + 6)];
    },
  },
  photo: { lit: ['photo', 'server'], pose: room('photo', 'r') },
  wash: { lit: ['wash'], pose: room('wash', 'r'), cut: 'brush' },
  pick: { lit: 'none', pose: (c) => room(c.pick ?? 'klawis', 'r')(c, 0.5) },
  empty: { lit: ['empty'], pose: room('empty', 'r') },
  server: { lit: ['server'], pose: room('server', 'r') },
  board: {
    lit: 'none',
    cut: 'flaps',
    pose: (c, h) => {
      const m = c.plan.machine,
        p = film.machine.pose(c, 0);
      p.pos.z = m.z + (c.phone ? 11 : 9.5) - h * 0.6;
      return p;
    },
  },
  machine: {
    lit: ['wash'],
    cut: 'red',
    pose: (c, h, near) => {
      const m = c.plan.machine,
        area = c.phone ? { l: 0.14, r: 0.86, t: 0.085, b: 0.5 } : { l: 0.5, r: 0.86, t: 0.075, b: 0.955 };
      // пустая ячейка 32 крупно: в ней складывается коробка гостя
      if (near) return frame({ x: m.x - 0.19182, y: m.y + 0.985, z: m.z - 0.15, w: 0.44, h: 0.4, area: c.phone ? area : { ...area, l: 0.55, r: 0.91 }, fov: 30, aspect: c.aspect, eye: [mix(-0.09, 0.07, h), 0.035] });
      return frame({ x: m.x, y: m.y + 1.04, z: m.z + 0.45, w: 1.1, h: 2.1, area, fov: 30, aspect: c.aspect, eye: [mix(-0.16, 0.1, h), 0.05] });
    },
  },
  crew: {
    lit: 'none',
    cut: 'flash',
    pose: (c, h) =>
      c.phone
        ? frame({ x: FAR.crew, y: 1.05, z: -7, w: 4, h: 3, area: c.page ? { l: 0, r: 1, t: 0.08, b: 0.58 } : { l: 0, r: 1, t: 0.3, b: 0.86 }, fov: 40, aspect: c.aspect, cover: true, eye: [mix(-2.4, 2.4, h) * (1 - (c.solo ?? 0)), 0.2] })
        : pose(FAR.crew + mix(-0.35, 0.35, h), 1.15, mix(0.5, 0, h), 30, 0, 0, mix(0.07, 0.02, h), -0.09 * c.aspect),
  },
  services: {
    lit: 'none',
    cut: 'shutter',
    pose: dockPose,
  },
  steps: {
    lit: 'none',
    cut: 'iris',
    pose: chainPose,
  },
  about: {
    lit: 'none',
    cut: 'label',
    pose: (c, h, near) => {
      // сторона А: игла на канавке; сторона Б: низко, рядом с бюстом
      if (near === 1) return pose(FAR.deck + mix(0, -0.03, h), 0.3, mix(0.44, 0.4, h), c.phone ? 54 : 38, -4, -24, c.phone ? 0 : 0.4, c.phone ? 0.3 : 0);
      if (near) return pose(FAR.deck + mix(-0.02, 0.03, h), 0.15, mix(0.46, 0.42, h), c.phone ? 44 : 27, 0, -3, c.phone ? 0 : 0.46, c.phone ? 0.3 : -0.1);
      return pose(FAR.deck + mix(-0.03, 0.03, h), 0.205, c.phone ? 0.5 : 0.47, c.phone ? (c.page ? 56 : 58) : 32, 0, -8, c.phone ? 0 : 0.37, c.phone ? (c.page ? 0.36 : 0.47) : -0.12);
    },
  },
  faq: {
    lit: 'none',
    cut: 'print',
    pose: (c, h, near) => {
      // ванночка внизу, над ней верёвка со снимками гостя: видно и руку, и то, что она сделала
      if (c.phone) return pose(FAR.dark + mix(-0.008, 0.008, h), 0.68, 0.8, 36, 0, -36, 0, near ? 0.66 : 0.62);
      if (near) return pose(FAR.dark + mix(0.03, -0.03, h), 0.6, 0.72, 36, 0, -28.8, 0.46, 0);
      return pose(FAR.dark + mix(-0.012, 0.012, h), 0.5, 0.8, 36, 0, -21, 0.47, -0.06);
    },
  },
  yours: {
    lit: 'all',
    pose: (c, h, near) => {
      // крыша крупно: видно, как кран меняет буквы
      if (near) {
        const s = c.plan.sign,
          w = c.plan.w * (c.phone ? 0.96 : 0.92);
        return frame({ x: 0, y: s.y + s.h * 0.5, z: FRONT - 0.4, w, h: s.h * 1.5, area: c.phone ? { l: 0.02, r: 0.98, t: 0.1, b: 0.4 } : { l: 0.47, r: 0.985, t: 0.24, b: 0.62 }, fov: 32, aspect: c.aspect, eye: [mix(-3, 1.6, h), mix(-2.6, -1.4, h)] });
      }
      const p = c.phone ? whole(c, { l: 0.04, r: 0.96, t: 0.1, b: 0.62 }, 34, [0, -2]) : whole(c, { l: 0.36, r: 0.95, t: 0.09, b: 0.95 }, 30, [0, -2.6]);
      p.pos.z -= h * 0.6;
      return p;
    },
  },
  foot: {
    lit: 'all',
    pose: (c, h) => {
      // сначала буквы титров на полу и дом за ними, в конце крыша и одно окно
      const s = c.plan.sign,
        e = c.plan.cells.empty,
        a = c.phone ? whole(c, { l: 0.1, r: 0.9, t: 0.08, b: 0.5 }, 60) : whole(c, { l: 0.3, r: 0.7, t: 0.09, b: 0.6 }, 28),
        low = e.y - 0.25,
        high = s.y + s.h + 0.4,
        b = frame({ x: 0, y: (low + high) / 2, z: FRONT, w: c.plan.w + 0.3, h: high - low, area: c.phone ? { l: 0.04, r: 0.96, t: 0.1, b: 0.47 } : { l: 0.43, r: 0.985, t: 0.13, b: 0.88 }, fov: 30, aspect: c.aspect });
      return between(a, b, smooth(clamp((h - 0.24) / 0.28)), a);
    },
  },
};

/** Сцена в проёме лифта: тот же предмет, но вписан в проём, а не в место рядом с текстом. */
export const peek = (c: Ctx, id: SceneId, a: Area, h = 0.5, near = 0): Pose => {
  const mid = ((a.l + a.r) / 2 - 0.5) * 2,
    high = (0.5 - (a.t + a.b) / 2) * 2,
    turn = (p: Pose, up = 0) => Object.assign(p, { sx: mid, sy: high + up }),
    key = id === 'pick' ? (c.pick ?? 'klawis') : id;
  if (key in c.plan.cells || isCover(key)) {
    const r = c.plan.cells[isCover(key) ? 'empty' : (key as RoomId)];
    return frame({ x: r.x, y: r.y + ROOM_H / 2, z: FRONT, w: Math.min(r.w, c.phone ? 4.4 : 5.2), h: ROOM_H + 0.1, area: a, fov: 36, aspect: c.aspect, eye: [0, 0.08] });
  }
  const m = c.plan.machine,
    s = c.plan.sign;
  switch (key) {
    case 'hero':
      return c.phone ? turn(pose(0.1, 2, -0.2, 90, 0, 0)) : frame({ x: 0.3, y: 2.1, z: -16.5, w: 17.6, h: 3.2, area: a, fov: 44, aspect: c.aspect, eye: [-1.4, 0.5] });
    case 'machine':
      return frame({ x: m.x, y: m.y + 1.05, z: m.z + 0.45, w: 1.7, h: 2.2, area: a, fov: 32, aspect: c.aspect, eye: [-0.12, 0.05] });
    case 'crew':
      return c.phone ? frame({ x: FAR.crew - 0.1, y: 1.9, z: -7, w: 4.3, h: 2.5, area: a, fov: 36, aspect: c.aspect, eye: [0, 0.1] }) : frame({ x: FAR.crew, y: 1.6, z: -7, w: 5.8, h: 2.5, area: a, fov: 34, aspect: c.aspect, eye: [0, 0.1] });
    case 'about':
      return turn(pose(FAR.deck, 0.2, 0.5, c.phone ? 70 : 32, 0, -8));
    case 'faq':
      return turn(pose(FAR.dark - 0.02, 0.5, 0.86, c.phone ? 74 : 36, 0, -21));
    case 'yours':
      return frame({ x: 0, y: s.y - s.h * 0.12, z: FRONT - 0.4, w: c.plan.w * 0.98, h: s.h * 2, area: a, fov: 34, aspect: c.aspect, eye: [-1.6, -1.4] });
    default: {
      // сцена без своего кадра в проёме просто сдвигается к его середине
      const p = film[key].pose(c, h, near);
      return Object.assign(p, { sx: p.sx + (c.phone ? 0 : mid * 0.6), sy: p.sy + (c.phone ? high * 0.6 : 0) });
    }
  }
};
