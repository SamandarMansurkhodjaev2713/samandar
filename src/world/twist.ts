import * as T from 'three';
import type { Actor } from './holo.ts';

const MARKS = 6,
  BELTS = 12,
  A = new T.Vector3(),
  B = new T.Vector3(),
  C = new T.Vector3();

/** Что рука гостя оставляет на теле: тёплые следы и скрутку поясами, как стопка пластинок на шпинделе. */
export class Twist {
  /** пояс под пальцем, -1 никто не держит */
  belt = -1;
  /** куда тянут, радианы */
  pull = 0;
  /** дальше не крутится: у кого в руках предмет, тому меньше */
  limit = 1.2;
  private readonly spots = Array.from({ length: MARKS }, () => ({ bone: null as T.Object3D | null, at: new T.Vector3(), heat: 0 }));
  private n = 0;
  private busy = 0;
  private readonly v = new Float32Array(BELTS);
  private readonly who: Actor;
  constructor(who: Actor) {
    this.who = who;
  }

  /** высота точки на теле, 0 подошвы, 1 макушка */
  high(at: T.Vector3) {
    const u = this.who.u;
    return Math.min(1, Math.max(0, (at.y - u.foot.value.x) / (1.9 * u.size.value)));
  }

  /** След живёт на кости: рука ушла печатать, и след ушёл с ней. */
  mark(bone: T.Object3D, at: T.Vector3, heat = 1) {
    const p = bone.worldToLocal(A.copy(at)),
      last = this.spots[this.n]!;
    if (last.bone !== bone || last.at.distanceTo(p) > 0.05) this.n = (this.n + 1) % MARKS;
    const s = this.spots[this.n]!;
    s.heat = s.bone === bone ? Math.max(s.heat, heat) : heat;
    s.bone = bone;
    s.at.copy(p);
  }

  grab(at: T.Vector3) {
    this.belt = Math.max(3, Math.min(BELTS - 2, Math.round(this.high(at) * (BELTS - 1))));
    this.pull = 0;
    this.busy = 4;
  }

  /** Сам скрутился и отпустил: подсказка, что его можно крутить. */
  show(k = 0.8) {
    this.busy = 4;
    for (let i = 4; i < BELTS; i++) this.v[i]! += k * 9 * Math.exp(-((i - 8) ** 2) / 6);
  }

  update(dt: number, still: boolean) {
    const u = this.who.u,
      w = this.who;
    C.setFromMatrixPosition(w.node.matrixWorld);
    A.setFromMatrixPosition(w.bone('pelvis')!.matrixWorld);
    B.setFromMatrixPosition(w.bone('neck')!.matrixWorld);
    u.size.value = w.node.scale.x;
    u.foot.value.set(C.y, A.y - C.y, B.y - C.y);
    u.axis.value.set(A.x, A.z, B.x, B.z);
    for (const [i, s] of this.spots.entries()) {
      s.heat = s.heat < 0.004 ? 0 : s.heat * Math.exp(-dt * 1.9);
      const m = u.mark.value[i]!;
      if (s.bone && s.heat) {
        C.copy(s.at).applyMatrix4(s.bone.matrixWorld);
        m.set(C.x, C.y, C.z, s.heat);
      } else m.w = 0;
    }
    const a = u.tw.value,
      v = this.v;
    this.busy = this.belt < 0 ? this.busy - dt : 4;
    if (still || this.busy <= 0) {
      this.busy = 0;
      v.fill(0);
      return void a.fill(0);
    }
    const n = Math.max(1, Math.ceil(dt / 0.008)),
      h = dt / n,
      want = this.limit * Math.tanh(this.pull / this.limit);
    for (let s = 0; s < n; s++) {
      for (let i = 1; i < BELTS; i++) {
        const near = this.belt < 0 ? 0 : Math.exp(-((i - this.belt) ** 2) / 2);
        v[i]! += h * (700 * (a[i - 1]! - 2 * a[i]! + a[Math.min(BELTS - 1, i + 1)]!) - 38 * a[i]! - 3.2 * v[i]! + near * (2200 * (want - a[i]!) - 60 * v[i]!));
      }
      for (let i = 1; i < BELTS; i++) a[i]! += h * v[i]!;
    }
  }
}
