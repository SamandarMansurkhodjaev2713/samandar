import * as T from 'three';
import type { Assets } from './assets.ts';
import { baked, type Baked } from './baked.ts';
import { painted } from './letters.ts';
import { clamp, damp, smooth } from './camera.ts';
import { FLOOR, type Plan } from './plan.ts';

/** Рельсы: шаг между метками и направление. */
export const RAIL = { step: 2.5, dir: [0.8966, -0.4428], first: [-4.8331, -5.786] } as const;

/** Каркас дома с лифтом и съёмочная площадка вокруг. */
export class Pavilion {
  readonly group = new T.Group();
  /** площадка: рельсы, тележка, фермы */
  readonly stage = new T.Group();
  readonly cab = { y: 0, want: 0, base: 0, node: null as T.Object3D | null, moving: 0 };
  readonly frameM: Baked = baked();
  readonly stageM: Baked = baked();
  private readonly parts = new Map<string, { node: T.Object3D; pos: T.Vector3; rot: T.Euler }>();
  private readonly assets: Assets;
  private readonly plan: Plan;
  private len = 1;

  constructor(assets: Assets, plan: Plan) {
    this.assets = assets;
    this.plan = plan;
    this.group.add(this.stage, this.rails, this.marks);
    this.marks.visible = false;
    this.rails.visible = false;
  }

  private take(scene: T.Object3D, m: T.Material, to: T.Object3D) {
    scene.traverse((o) => {
      if (o instanceof T.Mesh) o.material = m;
    });
    for (const n of [...scene.children]) {
      to.add(n);
      this.parts.set(n.name, { node: n, pos: n.position.clone(), rot: n.rotation.clone() });
    }
  }

  async house() {
    const name = this.plan.tall ? 'pav_frame_t' : 'pav_frame_w',
      [m, t] = await Promise.all([this.assets.model(name), this.assets.texture(name)]);
    this.frameM.uniforms.map.value = t;
    this.take(m.scene, this.frameM, this.group);
    const cab = this.parts.get('cab'),
      top = this.parts.get('cables');
    if (!cab || !top) return;
    this.cab.node = cab.node;
    this.cab.base = this.cab.y = this.cab.want = cab.pos.y;
    this.len = Math.max(0.1, this.plan.tall ? 0.41 : 3.2);
  }

  async set() {
    const [m, t] = await Promise.all([this.assets.model('pav_stage'), this.assets.texture('pav_stage')]);
    this.stageM.uniforms.map.value = t;
    this.take(m.scene, this.stageM, this.stage);
    if (this.plan.tall) this.seat();
  }

  /** Телефон: инженер сидит ближе и повёрнут иначе, кофр и ноутбук переезжают вместе с ним. */
  private seat() {
    const turn = -0.15,
      up = new T.Vector3(0, 1, 0);
    for (const n of ['case', 'laptop']) {
      const p = this.parts.get(n);
      if (!p) continue;
      p.pos.set(p.pos.x - 3.1, p.pos.y, p.pos.z + 9.6).applyAxisAngle(up, turn);
      p.pos.x += 1.75;
      p.pos.z -= 6.6;
      p.rot.y += turn;
      p.node.position.copy(p.pos);
      p.node.rotation.y += turn;
    }
  }

  /** Скотч на полу: метки первого кадра и пять меток, по которым едет тележка. Свет на них живой. */
  async tape() {
    const [m, map, orm] = await Promise.all([this.assets.model('pav_marks'), this.assets.texture('pav_marks'), this.assets.texture('pav_marks_orm')]);
    for (const n of [...m.scene.children]) {
      const mat = painted(),
        u = mat.uniforms;
      u.map!.value = map;
      u.orm!.value = orm;
      u.has!.value = 1;
      n.traverse((o) => {
        if (o instanceof T.Mesh) o.material = mat;
      });
      if (n.name === 'set1') this.stage.add(n);
      else {
        const at = this.mid.setFromObject(n).getCenter(new T.Vector3()),
          k = Number(n.name.slice(1)) - 1;
        n.position.x += ([-5.66, -3.35, -0.6, 3.6, 6.3][k] ?? 0) - at.x;
        n.position.z += -17.5 - at.z;
        this.marks.add(n);
        this.tapes[k] = mat;
      }
    }
  }
  private readonly tapes: T.ShaderMaterial[] = [];
  private readonly mid = new T.Box3();
  /** пять меток вдоль цепочки */
  readonly marks = new T.Group();

  /** Метка, у которой стоит тележка, загорается. */
  glow(k: number, dt: number) {
    this.tapes.forEach((m, i) => (m.uniforms.glow!.value = damp(m.uniforms.glow!.value as number, i === k ? 0.55 : 0, 5, dt)));
  }

  /** Лифт приезжает на этаж, где вы сейчас. У телефона он стоит на своём. */
  call(floor: number) {
    if (!this.plan.tall) this.cab.want = this.cab.base + (clamp(floor, 0, 2) - 1) * FLOOR;
  }

  /** Вид сверху: рельсы, тележка с камерой и кресло. Стоит на том же месте, что площадка первого кадра. */
  readonly rails = new T.Group();
  readonly railsM: Baked = baked();
  private readonly dolly: { node: T.Object3D; x: number; z: number }[] = [];

  async top() {
    const [m, t] = await Promise.all([this.assets.model('pav_rails'), this.assets.texture('pav_rails', { small: this.assets.phone })]);
    this.railsM.uniforms.map.value = t;
    m.scene.traverse((o) => {
      if (o instanceof T.Mesh) o.material = this.railsM;
    });
    for (const n of [...m.scene.children]) {
      this.rails.add(n);
      if (n.name === 'dolly' || n.name === 'cord') this.dolly.push({ node: n, x: n.position.x, z: n.position.z });
    }
  }

  /** Тележка едет от первой метки к пятой. k: 0..1. Возвращает, насколько она сдвинута от места, где запечена. */
  ride(k: number) {
    const s = (clamp(k) * 4 - 1) * RAIL.step,
      x = RAIL.dir[0] * s,
      z = RAIL.dir[1] * s;
    for (const d of this.dolly) d.node.position.set(d.x + x, d.node.position.y, d.z + z);
    return { x, z };
  }

  node(name: string) {
    return this.parts.get(name)?.node;
  }

  update(dt: number, lift: number, aim: T.Vector3, pan: number, show: boolean, power: number) {
    const c = this.cab,
      before = c.y;
    c.y += clamp((c.want - c.y) * 2.2, -1.9, 1.9) * dt;
    c.moving = damp(c.moving, Math.abs(c.y - before) > 0.0006 ? 1 : 0, 6, dt);
    const move = c.y - c.base,
      cab = this.parts.get('cab'),
      ropes = this.parts.get('cables'),
      w = this.parts.get('weight'),
      wr = this.parts.get('wcables');
    if (cab) cab.node.position.y = cab.pos.y + move;
    if (ropes) ropes.node.scale.y = (this.len - move) / this.len;
    if (w) w.node.position.y = w.pos.y - move;
    if (wr) wr.node.scale.y = (7.22 + move) / 7.22;
    this.stage.visible = show;
    if (!show) return;
    this.stageM.uniforms.on.value = power;
    // фермы уходят вверх вместе с именем, чтобы не закрывать дом
    const up = smooth(lift) * 13;
    for (const n of ['grid', 'bridge', 'beam']) {
      const p = this.parts.get(n);
      if (p) p.node.position.y = p.pos.y + up;
    }
    const b = this.parts.get('beam');
    if (b) {
      const dx = aim.x - b.pos.x,
        dz = aim.z - b.pos.z;
      b.node.rotation.y = damp(b.node.rotation.y, b.rot.y + Math.atan2(dx, dz) - Math.atan2(9.76, 9.4), 8, dt);
    }
    // подкосы держали буквы: буквы оторвались от пола, и подкосы убирают
    const j = this.parts.get('jacks');
    if (j) {
      const k = 1 - smooth(clamp(lift / 0.12));
      j.node.visible = k > 0.01;
      j.node.scale.y = Math.max(0.01, k);
    }
    const cam = this.parts.get('camrig');
    if (cam) cam.node.rotation.y = damp(cam.node.rotation.y, cam.rot.y + pan, 4, dt);
  }
}
