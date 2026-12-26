import * as T from 'three';
import type { Assets } from './assets.ts';
import { baked, glass, type Baked } from './baked.ts';
import { damp } from './camera.ts';
import { lens, rings } from './props.ts';
import { COVERS, FRONT, isCover, ROOM_H, type AnyRoom, type Cell, type CoverId, type Plan, type RoomId } from './plan.ts';
import { lives, Palm, type Beat, type Fx, type Life } from './rooms/life.ts';

export interface Room {
  id: AnyRoom;
  cell: Cell;
  group: T.Group;
  mat: Baked;
  parts: Map<string, { node: T.Object3D; pos: T.Vector3; rot: T.Euler }>;
  /** чего хотим, что есть, и сколько ещё мигать лампе */
  want: number;
  on: number;
  flick: number;
  /** действие гостя: 0..1 нажатие, накопленный поворот, скорость */
  push: number;
  held: boolean;
  spin: number;
  vel: number;
  time: number;
  /** 1 камера у этой комнаты, 0 комната видна издали */
  near: number;
  sharp: 'none' | 'load' | 'yes';
  live: boolean;
  /** своя жизнь комнаты: src/world/rooms/<имя>.ts */
  life: Life | null;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Дом: комнаты, их свет и то, что в них шевелится. */
export class House {
  readonly group = new T.Group();
  readonly rooms = new Map<AnyRoom, Room>();
  readonly plan: Plan;
  private readonly assets: Assets;
  private readonly glassM = glass();

  constructor(assets: Assets, plan: Plan) {
    this.assets = assets;
    this.plan = plan;
    this.group.position.z = FRONT;
    for (const id of [...(Object.keys(plan.cells) as RoomId[]), ...COVERS]) {
      const cell = plan.cells[isCover(id) ? 'empty' : id],
        group = new T.Group();
      group.position.set(cell.x, cell.y, 0);
      group.visible = !isCover(id);
      this.group.add(group);
      this.rooms.set(id, { id, cell, group, mat: baked(), parts: new Map(), want: 0, on: 0, flick: 0, push: 0, held: false, spin: 0, vel: 0, time: Math.random() * 20, near: 0, sharp: 'none', live: false, life: null });
    }
  }

  private readonly file = (id: AnyRoom) => (isCover(id) ? `obj_room_${id}` : id);
  private guest: CoverId | null = null;

  /** В пустую комнату въезжает работа из автомата. null: комната снова сдаётся. */
  tenant(id: CoverId | null) {
    if (id === this.guest) return;
    this.guest = id;
    if (id)
      void this.load(id)
        .then(() => this.move())
        .catch(() => {});
    else this.move();
  }

  private move() {
    const g = this.guest,
      ready = g !== null && this.rooms.get(g)!.live;
    for (const c of COVERS) this.rooms.get(c)!.group.visible = ready && c === g;
    this.rooms.get('empty')!.group.visible = !ready;
  }

  async load(id: AnyRoom) {
    const room = this.rooms.get(id)!,
      file = this.file(id);
    if (room.live) return;
    const [m, t, art, life] = await Promise.all([this.assets.model(file), this.assets.texture(file, { small: true }), id === 'baburism' ? this.assets.texture('obj_canvas').catch(() => null) : null, lives[id]?.()]);
    if (room.live) return;
    room.mat.uniforms.map.value ??= t;
    if (id === 'server') room.mat.uniforms.blink.value = 1;
    const scene = m.scene;
    // у картины своя карта: в неё смотрят через лупу
    const oil = art ? baked(art) : room.mat;
    oil.uniforms.on = room.mat.uniforms.on;
    scene.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      const name = this.nameOf(o, scene),
        pane = name === 'glass' || name.startsWith('film_');
      o.material = pane ? this.glassM : name === 'view' ? lens(oil, scene) : name === 'canvas' ? oil : room.mat;
      if (pane) o.renderOrder = 5;
    });
    for (const node of [...scene.children]) {
      const name = node.name;
      room.group.add(node);
      if (name !== 'main' && name !== 'room' && name !== 'glass') room.parts.set(name, { node, pos: node.position.clone(), rot: node.rotation.clone() });
    }
    if (id === 'sentinel') {
      const r = rings();
      room.group.add(r);
      room.parts.set('waves', { node: r, pos: r.position.clone(), rot: r.rotation.clone() });
    }
    // лупа считает лучи в координатах комнаты
    const v = room.parts.get('view');
    if (v)
      v.node.traverse((o) => {
        if (o instanceof T.Mesh) ((o.material as T.ShaderMaterial).uniforms.home!.value as T.Vector3).set(room.cell.x, room.cell.y, FRONT);
      });
    room.life = life?.default() ?? null;
    room.life?.init?.(room, this.assets.phone);
    room.live = true;
  }

  /** Имя детали это имя её корня в сцене: у вложенных сеток свои служебные имена. */
  private nameOf(o: T.Object3D, scene: T.Object3D): string {
    let n = o;
    while (n.parent && n.parent !== scene) n = n.parent;
    return n.name;
  }

  /** Чёткая текстура нужна только той комнате, у которой стоит камера, и соседним. */
  async sharpen(id: AnyRoom) {
    const room = this.rooms.get(id)!;
    if (room.sharp !== 'none' || this.assets.phone) return;
    room.sharp = 'load';
    try {
      room.mat.uniforms.map.value = await this.assets.texture(this.file(id));
    } catch {
      return void (room.sharp = 'none');
    }
    room.sharp = 'yes';
  }

  blur(id: AnyRoom) {
    const room = this.rooms.get(id)!;
    if (room.sharp !== 'yes') return;
    room.sharp = 'none';
    void this.assets.texture(this.file(id), { small: true }).then((t) => {
      room.mat.uniforms.map.value = t;
      this.assets.drop(this.file(id));
    });
  }

  light(id: AnyRoom, want: number) {
    const r = this.rooms.get(id)!;
    if (want > 0.5 && r.want <= 0.5) r.flick = 0.55;
    r.want = want;
  }

  async wave(order: RoomId[], gap: number) {
    for (const id of order) {
      this.light(id, 1);
      await wait(gap);
    }
  }

  /** рука гостя в мире: луч ставит мир, комната переводит его к себе */
  readonly palm = new Palm();
  /** у какой комнаты сейчас камера */
  close: AnyRoom | null = null;
  fx: Fx = { sound: () => {}, flash: () => {}, film: () => {} };
  still = false;
  private readonly hand = new T.Ray();
  private readonly beat: Beat = { dt: 0, t: 0, look: new T.Vector2(), near: 0, still: false, phone: false, palm: this.palm, fx: this.fx };

  /** Что комната знает об этом кадре. Рука есть только у той комнаты, перед которой стоит камера. */
  now(r: Room, dt = 0) {
    const b = this.beat,
      p = this.palm;
    b.dt = dt;
    b.t = r.time;
    b.near = r.near;
    b.still = this.still;
    b.phone = this.assets.phone;
    b.fx = this.fx;
    p.on = this.inside && r.id === this.close;
    p.down = r.held;
    p.ray.copy(this.hand);
    p.ray.origin.sub(r.group.position);
    p.ray.origin.z -= FRONT;
    return b;
  }
  private inside = false;

  aim(ray: T.Ray, inside: boolean) {
    this.hand.copy(ray);
    this.inside = inside;
  }

  update(dt: number, look: T.Vector2) {
    this.beat.look.copy(look);
    for (const r of this.rooms.values()) {
      if (!r.live || !r.group.visible) continue;
      r.time += dt;
      r.flick = Math.max(0, r.flick - dt);
      const buzz = r.flick > 0 ? (Math.sin(r.time * 71) * Math.sin(r.time * 37) > 0.1 ? 0.9 : 0.12) : 1;
      r.on = damp(r.on, r.want, r.want > r.on ? 14 : 5, dt);
      r.near = damp(r.near, r.id === this.close ? 1 : 0, 4, dt);
      r.mat.uniforms.on.value = r.on * buzz;
      r.push = damp(r.push, r.held ? 1 : 0, r.held ? 26 : 9, dt);
      r.vel *= Math.exp(-dt * 1.6);
      r.spin += r.vel * dt;
      if (r.on > 0.02) r.life?.act(r, this.now(r, dt));
    }
  }

  /** Отдать комнату автомату: она лежит в коробке и расправляется в руках гостя. */
  lend(id: AnyRoom) {
    const g = this.rooms.get(id)!.group;
    g.visible = true;
    g.position.set(0, 0, 0);
    this.close = id;
    void this.sharpen(id);
    return g;
  }

  /** Вернуть на место. stay: гость вошёл, поэтому обложка остаётся жить в пустой комнате. */
  back(id: AnyRoom, stay: boolean) {
    const r = this.rooms.get(id)!,
      g = r.group;
    this.group.add(g);
    g.position.set(r.cell.x, r.cell.y, 0);
    g.rotation.set(0, 0, 0);
    g.scale.setScalar(1);
    if (stay && isCover(id)) this.guest = id;
    if (!stay) this.light(id, 0);
    this.move();
  }

  /** Комната под точкой среза дома. */
  at(x: number, y: number): RoomId | null {
    for (const c of Object.values(this.plan.cells)) if (Math.abs(x - c.x) < c.w / 2 && y > c.y && y < c.y + ROOM_H) return c.id;
    return null;
  }
}
