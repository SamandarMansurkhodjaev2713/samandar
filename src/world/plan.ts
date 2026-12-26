/** План дома: где стоит каждая комната. Комнаты одни и те же, у телефона дом выше и уже. */
export type RoomId = 'smile' | 'button' | 'meeting' | 'vr' | 'softly' | 'klawis' | 'photo' | 'wash' | 'empty' | 'server';

/** Работы из автомата въезжают в пустую комнату дома: у каждой своя обстановка того же размера. */
export type CoverId = 'vamos' | 'chat' | 'baburism' | 'sentinel' | 'wedding' | 'carsuper' | 'ttyl';
export const COVERS: readonly CoverId[] = ['vamos', 'chat', 'baburism', 'sentinel', 'wedding', 'carsuper', 'ttyl'];
export type AnyRoom = RoomId | CoverId;
export const isCover = (id: string): id is CoverId => (COVERS as readonly string[]).includes(id);

export interface Cell {
  id: RoomId;
  /** центр по ширине, низ, ширина */
  x: number;
  y: number;
  w: number;
}

export interface Plan {
  tall: boolean;
  w: number;
  top: number;
  cells: Record<RoomId, Cell>;
  shaft: { x: number; w: number; y: number; h: number };
  machine: { x: number; y: number; z: number };
  /** высота букв на крыше и их низ */
  sign: { h: number; y: number };
}

export const FRONT = -26;
export const BASE = 0.34;
export const FLOOR = 3.31;
export const ROOM_H = 2.95;
const WALL = 0.2;

export const WIDTH: Record<RoomId, number> = { smile: 5, button: 4.6, meeting: 3.8, vr: 2.9, softly: 3.9, klawis: 4, photo: 4.2, wash: 6.9, empty: 5.2, server: 3.7 };

const row = (x0: number, k: number, list: (RoomId | number)[]) => {
  let x = x0;
  const out: Cell[] = [];
  for (const id of list) {
    const w = typeof id === 'number' ? id : WIDTH[id];
    if (typeof id !== 'number') out.push({ id, x: x + w / 2, y: BASE + k * FLOOR, w });
    x += w + WALL;
  }
  return out;
};

const cells = (list: Cell[]) => Object.fromEntries(list.map((c) => [c.id, c])) as Record<RoomId, Cell>;

export const wide: Plan = {
  tall: false,
  w: 17.7,
  top: BASE + 3 * FLOOR,
  cells: cells([...row(-6.65, 2, ['klawis', 'softly', 'vr', 'meeting']), ...row(-6.65, 1, ['smile', 'empty', 'button']), ...row(-6.65, 0, ['server', 'photo', 'wash'])]),
  shaft: { x: -7.7, w: 1.7, y: BASE, h: 3 * FLOOR },
  machine: { x: 10.8, y: 0, z: -25.45 },
  sign: { h: 3.2, y: BASE + 3 * FLOOR + 0.36 },
};

export const tall: Plan = {
  tall: true,
  w: 10.4,
  top: BASE + 5 * FLOOR,
  cells: cells([...row(-4.9, 4, ['smile', 'button']), ...row(-4.9, 3, ['empty', 'meeting']), ...row(-4.9, 2, ['softly', 2.5, 'vr']), ...row(-4.9, 1, ['klawis', 'photo']), ...row(-4.9, 0, ['wash']), { id: 'server', x: 0, y: -40, w: 3.7 }]),
  shaft: { x: 0.45, w: 2.5, y: BASE + 2 * FLOOR, h: FLOOR },
  machine: { x: 3.55, y: BASE, z: -26.62 },
  sign: { h: 1.87, y: BASE + 5 * FLOOR + 0.36 },
};
