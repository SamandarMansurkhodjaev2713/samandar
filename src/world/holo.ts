import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Assets } from './assets.ts';
import { clamp, damp, smooth } from './camera.ts';
import { body, carve, dust, ears, holo, own, pool, type Own } from './look.ts';
import { Twist } from './twist.ts';

export type Clip = 'idle' | 'walk' | 'type' | 'camera' | 'boom' | 'guide' | 'wave';

const pa = new T.Vector3(),
  pb = new T.Vector3(),
  pc = new T.Vector3(),
  qa = new T.Quaternion(),
  qb = new T.Quaternion(),
  qc = new T.Quaternion(),
  qd = new T.Quaternion(),
  qe = new T.Quaternion(),
  qf = new T.Quaternion(),
  q1 = new T.Quaternion(),
  q2 = new T.Quaternion(),
  pd = new T.Vector3(),
  pe = new T.Vector3();
/** Повернуть кость на поворот, заданный в мире. */
const turn = (o: T.Object3D, by: T.Quaternion) => {
  o.parent!.getWorldQuaternion(qb);
  o.quaternion.premultiply(qc.copy(qb).invert().multiply(by).multiply(qb));
};

const m4 = new T.Matrix4(),
  ball = new T.Sphere();
const UP = new T.Vector3(0, 1, 0),
  /** капсулы тела для руки гостя: две кости и толщина */
  BODY: [string, string, number][] = [
    ['pelvis', 'neck', 0.2],
    ['neck', 'head', 0.13],
    ['upperarm_L', 'forearm_L', 0.085],
    ['forearm_L', 'hand_L', 0.08],
    ['upperarm_R', 'forearm_R', 0.085],
    ['forearm_R', 'hand_R', 0.08],
    ['thigh_L', 'shin_L', 0.11],
    ['shin_L', 'foot_L', 0.09],
    ['thigh_R', 'shin_R', 0.11],
    ['shin_R', 'foot_R', 0.09],
  ];

interface Goal {
  bones: [T.Object3D, T.Object3D, T.Object3D];
  to: T.Vector3;
  k: number;
}

const rnd = (n: number) => {
  const s = Math.sin(n * 91.3458) * 47453.5453;
  return s - Math.floor(s);
};
/** Моргание и вдох считаются из времени, без памяти: поэтому у всех пятерых они одни и те же. */
const blink = (t: number) => {
  const n = Math.floor(t / 3.7),
    at = n * 3.7 + 0.6 + rnd(n) * 2.2,
    one = (a: number) => {
      const x = t - a;
      return x < 0 || x > 0.26 ? 0 : x < 0.07 ? x / 0.07 : x < 0.11 ? 1 : 1 - (x - 0.11) / 0.15;
    };
  return Math.max(one(at), rnd(n + 7) > 0.78 ? one(at + 0.3) : 0);
};
const breath = (t: number) => {
  const x = (t / 4.2) % 1;
  return (x < 0.4 ? smooth(x / 0.4) : 1 - smooth((x - 0.4) / 0.6)) * 2 - 1;
};

export class Actor {
  readonly node = new T.Group();
  readonly u: Own;
  readonly rig: T.Object3D;
  readonly floor: T.Mesh;
  private readonly mixer: T.AnimationMixer;
  private readonly clips: Map<string, T.AnimationClip>;
  private now: T.AnimationAction | null = null;
  private clip: Clip = 'idle';
  private readonly head: T.Object3D;
  private readonly neck: T.Object3D;
  private readonly chest: T.Object3D | undefined;
  private readonly bones = new Map<string, T.Object3D>();
  /** на что смотреть: точка в мире. null: как велит движение */
  see: T.Vector3 | null = null;
  readonly guest = new T.Vector3();
  /** насколько голова следит, 0..1 */
  gaze = 0.5;
  on = 1;
  want = 1;
  speed = 1;
  /** внимание 0..1: светится сильнее */
  warm = 0;
  /** можно ли до него дотронуться */
  shy = false;
  /** чистая поза от движения: микшер не пишет в кость то, что не изменилось, поэтому добавки снимаем сами */
  private readonly pure = new Map<T.Object3D, T.Quaternion>();
  private readonly quick = new T.Vector2();
  private readonly slow = new T.Vector2();
  private held = 0;
  private scrubbed: Clip | null = null;
  private burstT = 9;
  private after: (() => void) | null = null;
  private waved = 0;
  /** что делает фигура, когда её коснулись */
  onTap: (() => void) | null = null;
  /** руки свободны: можно протянуть гостю */
  free = false;
  /** следы и скрутка от руки гостя */
  readonly twist = new Twist(this);
  /** кость под рукой */
  felt: T.Object3D | null = null;
  /** гость держит за руку: ладонь к ладони */
  led = false;
  /** глаза гостя, раз в кадр ставит мир */
  static readonly eyes = new T.Vector3();
  /** меньше движения */
  static still = false;
  private readonly palms = new Map<string, T.Matrix4>();
  private taps = 0;

  /** Гость коснулся: волна по телу, потом ответ. Второй раз подряд он рассыпается и собирается. */
  tap(at: T.Vector3) {
    this.touch(at);
    if (this.onTap) return this.onTap();
    this.taps++;
    if (Actor.still) return;
    if (this.taps % 2 === 0 || !this.free) this.shatter();
    else this.greet();
  }

  constructor(src: T.Object3D, clips: T.AnimationClip[], o: { near: boolean; lines?: number }) {
    this.rig = clone(src);
    this.clips = new Map(clips.map((c) => [c.name, c]));
    this.mixer = new T.AnimationMixer(this.rig);
    this.u = own(o.lines ?? (o.near ? 244 : 122));
    const keep = o.near ? 'near' : 'far',
      drop: T.Object3D[] = [],
      wall: T.SkinnedMesh[] = [],
      skins: T.SkinnedMesh[] = [],
      caps: T.Mesh[] = [];
    this.rig.traverse((n) => {
      if (n instanceof T.Bone || !(n instanceof T.Mesh)) this.bones.set(n.name, n);
      const kind = /^(hero|phones)_(near|far)$/.exec(n.name) ?? /^(hero|phones)_(near|far)$/.exec(n.parent?.name ?? '');
      if (!(n instanceof T.Mesh) || !kind) return;
      if (kind[2] !== keep) {
        // дальняя стенка тела рисуется из лёгкой сетки: сквозь линии её всё равно видно мягко
        if (o.near && kind[1] === 'hero' && n instanceof T.SkinnedMesh) wall.push(n);
        else drop.push(n);
      } else if (n instanceof T.SkinnedMesh) skins.push(n);
      else caps.push(n);
    });
    drop.forEach((n) => n.removeFromParent());
    for (const m of caps) {
      m.material = ears(this.u);
      m.renderOrder = 3;
      m.frustumCulled = false;
    }
    for (const m of skins) this.dress(m, wall.length === 0);
    for (const m of wall) {
      m.material = body(this.u, 'back');
      m.renderOrder = 1;
      m.frustumCulled = false;
      m.layers.set(1);
    }
    this.head = this.bones.get('head')!;
    this.neck = this.bones.get('neck')!;
    this.chest = this.bones.get('spine3');
    for (const n of ['spine3', 'neck', 'head', ...['upperarm', 'forearm', 'hand', 'index1', 'index2', 'ring1', 'ring2', 'thumb'].flatMap((b) => [`${b}_L`, `${b}_R`])]) {
      const b = this.bones.get(n);
      if (b) this.pure.set(b, b.quaternion.clone());
    }
    this.floor = new T.Mesh(DISC, pool(this.u));
    this.floor.renderOrder = 1;
    this.node.add(this.rig, this.floor);
  }

  private dress(m: T.SkinnedMesh, wall: boolean) {
    const k = m.scale.x,
      ball = new T.Sphere(new T.Vector3(-m.position.x / k, 0.95 / k, -m.position.z / k), 1.3 / k);
    this.u.rest.value.set(m.position.x, m.position.y, m.position.z, k);
    const layer = (mat: T.Material, order: number, extra: boolean) => {
      const c = new T.SkinnedMesh(m.geometry, mat);
      c.bind(m.skeleton, m.bindMatrix);
      c.position.copy(m.position);
      c.quaternion.copy(m.quaternion);
      c.scale.copy(m.scale);
      c.boundingSphere = ball;
      c.frustumCulled = false;
      c.renderOrder = order;
      // в отражении на полу хватает передних линий
      if (extra) c.layers.set(1);
      m.parent!.add(c);
      return c;
    };
    if (wall) layer(body(this.u, 'back'), 1, true);
    layer(body(this.u, 'depth'), 2, true);
    const p = layer(dust(this.u), 4, true) as unknown as { isMesh: boolean; isPoints: boolean; geometry: T.BufferGeometry };
    // точки на тех же костях: three рисует их как Points, а кожу считает как у SkinnedMesh
    p.isMesh = false;
    p.isPoints = true;
    const g = new T.BufferGeometry();
    for (const n of Object.keys(m.geometry.attributes)) g.setAttribute(n, m.geometry.attributes[n]!);
    g.boundingSphere = ball;
    p.geometry = g;
    m.material = body(this.u, 'front');
    m.boundingSphere = ball;
    m.renderOrder = 3;
    m.frustumCulled = false;
  }

  bone(name: string) {
    return this.bones.get(name);
  }

  play(name: Clip, fade = 0.5, offset = Math.random()) {
    const c = this.clips.get(name);
    if (!c) return this;
    const a = this.mixer.clipAction(c);
    a.reset();
    if (name === 'wave') {
      a.setLoop(T.LoopOnce, 1);
      a.clampWhenFinished = true;
    } else {
      a.time = offset * c.duration;
      this.clip = name;
    }
    a.play();
    if (this.now && this.now !== a) a.crossFadeFrom(this.now, fade, false);
    this.now = a;
    return this;
  }

  /** Помахать и вернуться к своему делу. */
  greet() {
    if (this.waved > 0) return this;
    this.waved = 2.5;
    return this.play('wave', 0.28);
  }

  /** Рассыпаться на частицы и собраться снова. Посередине, пока его не видно, можно что-то поменять. */
  shatter(mid?: () => void) {
    if (this.burstT < 1.7) return this;
    this.burstT = 0;
    this.after = mid ?? null;
    return this;
  }

  touch(at: T.Vector3) {
    this.u.wave.value.set(at.x, at.y, at.z, 0);
  }

  at(x: number, y: number, z: number, turn = 0, k = 1) {
    this.node.position.set(x, y, z);
    this.node.rotation.y = turn;
    this.node.scale.setScalar(k);
    return this;
  }

  hold(prop: T.Object3D, socket: string) {
    this.rig.getObjectByName(socket)?.add(prop);
    return this;
  }

  /** Кисть тянется в точку мира: локоть сгибается, плечо доводит. k: насколько слушается. */
  private readonly goals: Goal[] = [];
  grab(side: 'L' | 'R', to: T.Vector3, k = 1) {
    const b = ['upperarm', 'forearm', 'hand'].map((n) => this.rig.getObjectByName(`${n}_${side}`));
    if (b.every((x) => x)) this.goals.push({ bones: b as Goal['bones'], to, k });
    return this;
  }

  /** Рука, которой он тянется к гостю. */
  private offer: { L: Goal; R: Goal } | null = null;
  readonly lend = { to: new T.Vector3(), want: 0, k: 0, side: 'R' as 'L' | 'R' };

  private open = 0;

  /** Ладонь раскрывается к гостю, пальцы вверх. */
  private palm(side: 'L' | 'R', k: number) {
    const b = (n: string) => this.bones.get(`${n}_${side}`)!,
      hand = b('hand'),
      sign = side === 'R' ? 1 : -1;
    let r = this.palms.get(side);
    if (!r) {
      const f = b('index1').position.clone().add(b('ring1').position).normalize(),
        t = b('index1').position.clone().sub(b('ring1').position).projectOnPlane(f).normalize();
      this.palms.set(side, (r = new T.Matrix4().makeBasis(t, f, t.clone().cross(f).multiplyScalar(sign)).transpose()));
    }
    hand.updateWorldMatrix(true, false);
    const n = pa.copy(Actor.eyes).sub(pb.setFromMatrixPosition(hand.matrixWorld)).normalize(),
      f = pc.copy(UP).projectOnPlane(n).normalize(),
      m = m4.makeBasis(pd.copy(f).cross(n).multiplyScalar(sign), f, n).multiply(r);
    hand.quaternion.slerp(hand.parent!.getWorldQuaternion(qb).invert().multiply(qa.setFromRotationMatrix(m)), k);
    for (const x of ['index1', 'index2', 'ring1', 'ring2', 'thumb']) this.bones.get(`${x}_${side}`)?.quaternion.slerp(qd.identity(), k);
  }

  /** Ладонь ложится под палец гостя. null: рука опускается. */
  meet(ray: T.Ray | null, dt = 0.016) {
    const l = this.lend,
      s = this.node.scale.x;
    this.led = ray !== null;
    l.want = ray ? 1 : 0;
    if (!ray) return;
    if (l.k < 0.05) l.side = this.node.worldToLocal(ray.closestPointToPoint(this.eye(pa), pb)).x > 0 ? 'L' : 'R';
    const c = pa.setFromMatrixPosition(this.bones.get(`upperarm_${l.side}`)!.matrixWorld);
    ball.set(c, 0.5 * s);
    const p =
      ray.intersectSphere(ball, pb) ??
      ray
        .closestPointToPoint(c, pb)
        .sub(c)
        .setLength(0.5 * s)
        .add(c);
    p.y -= 0.075 * s;
    l.to.lerp(p, l.k < 0.05 ? 1 : 1 - Math.exp(-16 * dt));
  }

  private solve(g: Goal, k: number) {
    const [a, b, c] = g.bones;
    if (k < 0.002) return;
    const q0 = q1.copy(a.quaternion),
      q3 = q2.copy(b.quaternion);
    a.updateWorldMatrix(true, true);
    const A = pa.setFromMatrixPosition(a.matrixWorld),
      B = pb.setFromMatrixPosition(b.matrixWorld),
      C = pc.setFromMatrixPosition(c.matrixWorld);
    const l1 = A.distanceTo(B),
      l2 = B.distanceTo(C),
      d = Math.min(A.distanceTo(g.to), (l1 + l2) * 0.998);
    const u = pd.copy(A).sub(B).normalize(),
      v = pe.copy(C).sub(B).normalize(),
      have = Math.acos(clamp(u.dot(v), -1, 1)),
      need = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
    turn(b, qa.setFromAxisAngle(u.cross(v).normalize(), need - have));
    a.updateWorldMatrix(false, true);
    C.setFromMatrixPosition(c.matrixWorld);
    turn(a, qa.setFromUnitVectors(C.sub(A).normalize(), v.copy(g.to).sub(A).normalize()));
    if (k < 1) {
      a.quaternion.slerpQuaternions(q0, qd.copy(a.quaternion), k);
      b.quaternion.slerpQuaternions(q3, qd.copy(b.quaternion), k);
    }
  }

  /** Рисующий свет идёт за лицом: три четверти, слева сверху. Поэтому глазницы, нос и рот читаются в любой позе. */
  private portrait(dt: number) {
    const q = this.head.getWorldQuaternion(qb),
      f = pa.set(0, 0, 1).applyQuaternion(q),
      eye = pb.setFromMatrixPosition(this.head.matrixWorld).sub(Actor.eyes).negate().normalize(),
      k = smooth(clamp((f.dot(eye) + 0.1) / 0.5)),
      to = pc.set(-1, 0, 0).applyQuaternion(q).multiplyScalar(0.62).addScaledVector(f, 0.62).addScaledVector(UP, 0.52).normalize();
    to.lerp(BASE, 1 - k).normalize();
    this.u.key.value.lerp(to, 1 - Math.exp(-3 * dt)).normalize();
  }

  /** Голова и шея доводят взгляд до точки, глаза успевают раньше. Дальше, чем умеет человек, не крутятся. */
  private turnHead(dt: number) {
    const h = this.head,
      c = this.chest;
    this.held = damp(this.held, this.see ? this.gaze : 0, 5, dt);
    if (!c || !this.see) return;
    this.node.updateWorldMatrix(true, false);
    h.updateWorldMatrix(true, false);
    const to = pa.copy(this.see).sub(pb.setFromMatrixPosition(h.matrixWorld));
    c.getWorldQuaternion(qe);
    qf.copy(qe).invert();
    to.applyQuaternion(qf);
    const yaw = clamp(Math.atan2(to.x, to.z), -1.15, 1.15),
      pitch = clamp(Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.6, 0.5),
      a = this.slow,
      q = this.quick;
    q.set(damp(q.x, yaw, 22, dt), damp(q.y, pitch, 22, dt));
    a.set(damp(a.x, yaw, 5.2, dt), damp(a.y, pitch, 5.2, dt));
    h.getWorldQuaternion(qb);
    const now = pc.set(0, 0, 1).applyQuaternion(qb).applyQuaternion(qf),
      dy = (a.x - Math.atan2(now.x, now.z)) * this.held,
      dp = (a.y - Math.atan2(now.y, Math.hypot(now.x, now.z))) * this.held,
      up = pd.set(0, 1, 0).applyQuaternion(qe),
      side = pe.set(1, 0, 0).applyQuaternion(qe);
    for (const [b, k] of [
      [this.neck, 0.38],
      [h, 0.62],
    ] as const) {
      turn(b, qa.setFromAxisAngle(up, dy * k));
      turn(b, qa.setFromAxisAngle(side, -dp * k));
    }
    this.u.eye.value.set(clamp((q.x - a.x) * 2.2, -1, 1), clamp((q.y - a.y) * 2.2, -1, 1));
  }

  /** Движение стоит на заданной секунде: жест ведёт событие, а не время. */
  scrub(name: Clip | null, sec = 0) {
    if (this.scrubbed !== name) {
      this.scrubbed = name;
      if (!name) return this;
      this.play(name, 0.35, 0);
      this.now!.paused = true;
    }
    if (name) this.now!.time = sec;
    return this;
  }

  /** руки на предметах: 0 ещё нет, 1 держат */
  hands = 1;

  /** Луч гостя касается тела? Возвращает точку на коже. */
  hit(ray: T.Ray, out: T.Vector3) {
    if (this.shy || this.on < 0.9 || !this.node.visible) return Infinity;
    const k = this.node.scale.x;
    let best = Infinity;
    for (const [a, b, r] of BODY) {
      const A = this.bones.get(a),
        B = this.bones.get(b);
      if (!A || !B) continue;
      pa.setFromMatrixPosition(A.matrixWorld);
      pb.setFromMatrixPosition(B.matrixWorld);
      if (b === 'head') pb.y += 0.13 * k;
      const d = Math.sqrt(ray.distanceSqToSegment(pa, pb, pc, pd));
      if (d > r * k) continue;
      const far = pc.distanceTo(ray.origin) - Math.sqrt(r * r * k * k - d * d);
      if (far < best) {
        best = far;
        this.felt = A;
        out.copy(ray.direction).multiplyScalar(far).add(ray.origin);
      }
    }
    return best;
  }

  /** Где у него глаза: туда смотрят остальные. */
  eye(out: T.Vector3) {
    return out.setFromMatrixPosition(this.head.matrixWorld).addScaledVector(UP, 0.09);
  }

  update(dt: number) {
    const u = this.u,
      step = dt / (this.want > this.on ? 1.15 : 0.55);
    this.on = this.want > this.on ? Math.min(this.want, this.on + step) : Math.max(this.want, this.on - step);
    this.node.visible = this.on > 0.004;
    if (!this.node.visible) return;
    for (const [b, q] of this.pure) b.quaternion.copy(q);
    this.mixer.update(dt * this.speed);
    for (const [b, q] of this.pure) q.copy(b.quaternion);
    if (this.waved > 0 && (this.waved -= dt) <= 0) this.play(this.clip, 0.4);
    const life = holo.life.value;
    if (this.chest) this.chest.rotation.x += life.x * 0.012;
    this.head.rotation.x += life.z * 0.07;
    this.turnHead(dt);
    this.portrait(dt);
    for (const g of this.goals) this.solve(g, g.k * this.hands);
    const l = this.lend;
    l.k = damp(l.k, l.want, l.want > l.k ? 4.5 : 3, dt);
    if (l.k > 0.004) {
      if (!this.offer) {
        const arm = (s: 'L' | 'R'): Goal => ({ bones: ['upperarm', 'forearm', 'hand'].map((n) => this.bones.get(`${n}_${s}`)!) as Goal['bones'], to: l.to, k: 1 });
        this.offer = { L: arm('L'), R: arm('R') };
      }
      this.solve(this.offer[l.side], smooth(l.k));
      if (this.led || this.open > 0.01) this.palm(l.side, smooth(l.k) * this.open);
    }
    this.open = damp(this.open, this.led ? 1 : 0, 7, dt);
    this.twist.update(dt, Actor.still);
    const b = (this.burstT += dt),
      was = u.burst.value;
    u.burst.value = b < 0.34 ? smooth(b / 0.34) : b < 0.72 ? 1 : b < 1.7 ? 1 - smooth((b - 0.72) / 0.98) : 0;
    if (was < 1 && u.burst.value === 1 && this.after) {
      this.after();
      this.after = null;
    }
    u.wave.value.w += dt;
    u.solve.value = this.on;
    u.glitch.value = this.on < 1 ? 0.5 : 0.02;
    u.warm.value = damp(u.warm.value, this.warm, 7, dt);
    u.root.value.setFromMatrixPosition(this.node.matrixWorld);
  }
}

const BASE = new T.Vector3(-0.8, 0.5, 0.34).normalize();
const DISC = new T.PlaneGeometry(2.3, 2.3).rotateX(-Math.PI / 2).translate(0, 0.012, 0);

/** Бюст на пластинке: кивает в такт, круги идут от него по канавкам. */
export class Bust {
  readonly node = new T.Group();
  readonly u = own(213);
  private readonly mixer: T.AnimationMixer;
  private readonly head: T.Object3D | undefined;
  private readonly look = new T.Vector2();
  /** кивок в такт, радианы, и ход записи под иглой: назад тоже */
  nod = 0;
  rate = 1;
  private readonly pure = new T.Quaternion();

  constructor(scene: T.Object3D, clips: T.AnimationClip[]) {
    this.u.loose.value = 0;
    const skin = body(this.u, 'front', { silver: true, rings: true }),
      caps = ears(this.u);
    scene.traverse((n) => {
      if (!(n instanceof T.Mesh)) return;
      const m = n.material as T.Material;
      n.material = m.name.startsWith('phones') ? caps : skin;
      if (n instanceof T.SkinnedMesh) this.u.rest.value.set(n.position.x, n.position.y, n.position.z, n.scale.x);
      n.renderOrder = m.name.startsWith('phones') ? 3 : 2;
      n.frustumCulled = false;
    });
    this.mixer = new T.AnimationMixer(scene);
    const c = clips.find((k) => k.name === 'listen');
    if (c) this.mixer.clipAction(c).play();
    this.head = scene.getObjectByName('bust_head');
    if (this.head) this.pure.copy(this.head.quaternion);
    this.node.add(scene);
  }

  update(dt: number, look: T.Vector2, beat: number) {
    // микшер не пишет в кость то, что не изменилось: добавки снимаем сами, иначе голова уезжает
    this.head?.quaternion.copy(this.pure);
    this.mixer.update(dt * this.rate * (0.55 + beat * 0.8));
    this.look.x = damp(this.look.x, look.x, 3, dt);
    if (this.head) {
      this.pure.copy(this.head.quaternion);
      this.head.rotation.x += this.nod;
      this.head.rotation.y += this.look.x * 0.35;
    }
    this.u.beat.value = damp(this.u.beat.value, beat, 12, dt);
    this.u.wave.value.w += dt;
  }
}

export class Holos {
  readonly actors: Actor[] = [];
  bust: Bust | null = null;
  private src: T.Object3D | null = null;
  private clips: T.AnimationClip[] = [];
  private readonly assets: Assets;
  readonly props = new Map<string, T.Object3D>();

  constructor(assets: Assets) {
    this.assets = assets;
  }

  async load() {
    const [a, b] = await Promise.all([this.assets.model('holo'), this.assets.model('props')]);
    // один раз: грани лица и складки куртки проступают под светом
    a.scene.updateMatrixWorld(true);
    a.scene.traverse((n) => {
      if (n instanceof T.SkinnedMesh && /^hero/.test(n.name + (n.parent?.name ?? ''))) carve(n, 1.52, ...(/far/.test(n.name + (n.parent?.name ?? '')) ? ([6, 2] as const) : ([14, 4] as const)));
    });
    this.src = a.scene;
    this.clips = a.animations;
    const dark = new T.MeshBasicMaterial({ color: 0x15161a }),
      lit = new T.MeshBasicMaterial({ color: 0xdfe9ff });
    for (const n of ['laptop', 'boom']) {
      const p = b.scene.getObjectByName(n);
      if (!p) continue;
      p.traverse((m) => {
        if (m instanceof T.Mesh) m.material = m.name.includes('screen') || m.parent?.name.includes('screen') ? lit : dark;
      });
      this.props.set(n, p);
    }
  }

  async face() {
    const m = await this.assets.model('bust');
    this.bust = new Bust(m.scene, m.animations);
    return this.bust;
  }

  get ready() {
    return this.src !== null;
  }

  make(clip: Clip, o: { near?: boolean; lines?: number; prop?: 'laptop' | 'boom' } = {}) {
    const a = new Actor(this.src!, this.clips, { near: o.near ?? false, ...(o.lines ? { lines: o.lines } : {}) });
    a.play(clip, 0);
    const p = o.prop && this.props.get(o.prop);
    if (p) a.hold(p.clone(), o.prop === 'laptop' ? 'socket_lap' : 'socket_boom');
    this.actors.push(a);
    return a;
  }

  /** Рука гостя: луч из камеры. Кого он касается, того и подсвечиваем. */
  readonly ray = new T.Ray();
  /** тот же луч, но плавный: за ним следят глаза */
  readonly view = new T.Ray();
  over: Actor | null = null;
  /** доля музыки 0..1 */
  beat = 0;
  /** сила софита гостя */
  boost = 0.9;
  private reach = 0;
  private glow = 0;
  private readonly spot = new T.Vector3();
  private readonly hand = new T.Vector3(0, -99, 0);
  private power = 0;
  /** сколько секунд курсор стоит */
  private still = 9;
  private readonly last = new T.Vector3();

  private seen(a: Actor) {
    let n: T.Object3D | null = a.node.parent;
    while (n && n.visible) n = n.parent;
    return !n;
  }

  /** Над кем курсор и где именно. */
  pick(ray: T.Ray) {
    let best = Infinity,
      who: Actor | null = null;
    for (const a of this.actors) {
      if (!this.seen(a)) continue;
      const d = a.hit(ray, pf);
      if (d < best) {
        best = d;
        who = a;
        this.spot.copy(pf);
      }
    }
    return who ? { who, at: this.spot } : null;
  }

  update(dt: number, t: number, inside: boolean) {
    holo.time.value = t;
    const l = holo.life.value;
    l.set(breath(t), blink(t), damp(l.z, this.beat, 14, dt), 0);
    const hit = inside ? this.pick(this.ray) : null;
    this.over = hit?.who ?? null;
    this.still += dt;
    if (this.last.distanceToSquared(this.ray.direction) > 1e-7) this.still = 0;
    this.last.copy(this.ray.direction);
    if (hit) this.hand.lerp(hit.at, this.power < 0.05 ? 1 : 1 - Math.exp(-dt * 16));
    this.power = damp(this.power, hit ? 1 : 0, hit ? 10 : 4, dt);
    // курсор это софит: пятно света идёт по телу за рукой, а без неё медленно гуляет само
    let near = Infinity;
    for (const a of this.actors)
      if (this.seen(a) && a.on > 0.5) {
        const d = pg.setFromMatrixPosition(a.node.matrixWorld).sub(this.view.origin).dot(this.view.direction);
        if (d > 0.5) near = Math.min(near, d);
      }
    if (near < 40) this.reach = this.reach ? damp(this.reach, near, 4, dt) : near;
    this.glow = damp(this.glow, near === Infinity ? 0 : inside ? this.boost : this.boost * 0.6, 3, dt);
    pg.copy(this.view.direction)
      .multiplyScalar(Math.max(0.3, this.reach - 1.1))
      .add(this.view.origin);
    holo.lamp.value.set(pg.x, pg.y, pg.z, this.glow);
    for (const a of this.actors) {
      if (!this.seen(a)) continue;
      // смотрит не в экран, а на точку между собой и гостем: тогда взгляд ходит за курсором
      if (!a.see || a.see === a.guest) {
        const d = a.node.getWorldPosition(pf).distanceTo(this.view.origin);
        a.see = a.guest
          .copy(this.view.direction)
          .multiplyScalar(d * 0.42)
          .add(this.view.origin);
      }
      if (a.free && !a.led) {
        // курсор рядом: он протягивает к нему ближнюю руку
        const l = a.lend,
          chest = a.eye(pf),
          k = a.node.scale.x,
          d = this.ray.closestPointToPoint(chest, pg).distanceTo(chest);
        l.want = inside && this.still < 2.6 && d < 1.15 * k && a.on > 0.98 ? 0.9 : 0;
        if (l.want) {
          pg.addScaledVector(this.ray.direction, -0.38 * k);
          if (l.k < 0.02) {
            l.to.copy(pg);
            l.side = a.node.worldToLocal(ph.copy(pg)).x > 0 ? 'L' : 'R';
          } else l.to.lerp(pg, 1 - Math.exp(-dt * 9));
        }
      }
      if (a !== this.over && a.warm === 0.7) a.warm = 0;
      if (a === this.over && a.warm === 0) a.warm = 0.7;
      a.update(dt);
    }
  }
}

const pf = new T.Vector3(),
  pg = new T.Vector3(),
  ph = new T.Vector3();
