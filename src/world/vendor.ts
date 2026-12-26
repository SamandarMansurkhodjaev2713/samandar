import * as T from 'three';
import type { Assets } from './assets.ts';
import { baked, type Baked } from './baked.ts';
import { between, damp, smooth, type Pose } from './camera.ts';
import type { Plan } from './plan.ts';
import { Unboxing, type Noise, type Shop } from './unbox.ts';
import { Back, Blank, Dust, Printed, type Carton } from './unboxkit.ts';
import { Burst, Ghost } from './vendfx.ts';

/** Размеры настоящего автомата, метры, ноль на полу по центру лица. Их отдаёт сцена art/obj_machine.py. */
const CELL = { x: [-0.37982, -0.19182, -0.00382, 0.18418], y: [1.438, 1.153, 0.868, 0.583] },
  PITCH = { x: 0.188, y: 0.285 };
const KEYS: Record<string, [number, number]> = {
  '1': [0.3768, 1.4716],
  '2': [0.4066, 1.4716],
  '3': [0.4364, 1.4716],
  '4': [0.3768, 1.4418],
  '5': [0.4066, 1.4418],
  '6': [0.4364, 1.4418],
  '7': [0.3768, 1.4119],
  '8': [0.4066, 1.4119],
  '9': [0.4364, 1.4119],
  x: [0.3768, 1.3821],
  '0': [0.4066, 1.3821],
  ok: [0.4364, 1.3821],
};
const TRAVEL = 0.0032,
  TRAY = 0.15,
  SHOW = { x: 0.40663, y: 1.551, w: 0.1224, h: 0.0392 };

interface Part {
  node: T.Object3D;
  pos: T.Vector3;
  rot: T.Euler;
}

interface Box {
  carton: Printed;
  /** карта в видеокарте: держим три последние, сами коробки лёгкие и остаются */
  tex: 'none' | 'load' | 'yes';
}

/** Пружина одной коробки: подпрыгнула, качнулась, встала. */
interface Spring {
  y: number;
  vy: number;
  r: number;
  vr: number;
}
/** пустое место, номер 32 */
const EMPTY = { no: 32, x: -0.19182, y: 0.868, z: -0.17 };

/** Автомат: клавиши нажимаются, коробки ждут на полках, а саму покупку показывает фильм unbox.ts. */
export class Vendor implements Shop {
  readonly group = new T.Group();
  /** шкаф: дрожит от удара, а стена, пол и коробка в руках стоят */
  private readonly cab = new T.Group();
  ready = false;
  /** щёлкнуть клавишей и взять коробку может и рука гостя прямо в сцене */
  key: (k: string) => void = () => {};
  take: (no: number) => void = () => {};
  sound: (name: Noise | 'thud', power?: number) => void = () => {};
  /** коробка раскрылась: страница выпускает из неё буквы названия */
  opened: (no: number) => void = () => {};
  /** меньше движения */
  still = false;
  /** какую коробку сейчас держит глаз гостя и где она: туда смотрит и показывает герой */
  readonly watch = { at: new T.Vector3(), k: 0, phase: 'idle' as 'idle' | 'look' | 'fall' | 'fly' };
  /** свет автомата */
  on = 0;
  want = 0;
  private readonly body: Baked = baked();
  private readonly shelf: Baked = baked();
  private readonly pult: Baked = baked();
  private readonly soft: Baked[] = [];
  private readonly parts = new Map<string, Part>();
  private readonly down = new Map<string, number>();
  private readonly boxes = new Map<number, Box>();
  /** порядок, в котором коробкам грузили карты */
  private readonly recent: number[] = [];
  readonly back = new Back();
  /** белая коробка гостя в пустой ячейке */
  readonly blank = new Blank();
  private readonly own = { want: 0, k: 0, v: 0, near: 0 };
  readonly dust = new Dust(44);
  readonly film: Unboxing;
  /** коробка, на которую смотрят: светлее соседей */
  private readonly hot: Baked = baked();
  private lit: number | null = null;
  private shade = 0;
  private stare = 0;
  private readonly screen: { ctx: CanvasRenderingContext2D; tex: T.CanvasTexture };
  private readonly pane: T.Mesh;
  private readonly assets: Assets;
  private readonly plan: Plan;
  private hover: number | null = null;
  private readonly springs = new Map<number, Spring>();
  private readonly bits = new Burst(110);
  private readonly ghost = new Ghost();
  /** качание всего корпуса, радианы */
  private tilt = 0;
  private tiltV = 0;
  private kicks = 0;
  private lastKick = -9;
  private idle = 0;
  private wave = 9;
  private clock = 0;
  /** камера вздрагивает от удара */
  private shake = 0;
  private readonly p = new T.Vector3();
  private readonly q = new T.Vector3();

  constructor(assets: Assets, plan: Plan) {
    this.assets = assets;
    this.plan = plan;
    this.group.position.set(plan.machine.x, plan.machine.y, plan.machine.z);
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 82;
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.NoColorSpace;
    this.screen = { ctx: c.getContext('2d')!, tex };
    this.pane = new T.Mesh(new T.PlaneGeometry(SHOW.w, SHOW.h), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
    this.pane.position.set(SHOW.x, SHOW.y, -0.007);
    this.cab.add(this.pane);
    this.film = new Unboxing(this);
    this.film.phone = plan.tall;
    this.ghost.mesh.position.set(EMPTY.x, EMPTY.y, EMPTY.z);
    this.ghost.base = EMPTY.y;
    this.ghost.mesh.visible = false;
    this.cab.add(this.ghost.mesh, this.dust.lamp);
    this.group.add(this.cab, this.film.rig, this.film.coin.mesh, this.bits.mesh, this.dust.points);
    this.blank.root.visible = false;
    for (let r = 1; r < 5; r++) for (let c = 1; c < 5; c++) this.springs.set(r * 10 + c, { y: 0, vy: 0, r: 0, vr: 0 });
    (this.glass.uniforms.home!.value as T.Vector3).copy(this.group.position);
    this.show('--');
  }

  private mount(scene: T.Object3D, m: Baked) {
    scene.updateMatrixWorld(true);
    for (const node of [...scene.children]) {
      const name = node.name,
        edge = name === 'floor' || name === 'wall';
      // в нише у телефона свои стены и свой пол
      if (this.plan.tall && (name === 'floor' || name === 'wall')) continue;
      node.traverse((o) => {
        if (!(o instanceof T.Mesh)) return;
        if (name === 'glass' || name.startsWith('film')) o.material = this.glass;
        else if (name === 'beam') o.material = this.ray;
        else if (edge && o.geometry.hasAttribute('color')) {
          const s = baked(m.uniforms.map.value);
          s.defines = { FADE: 1 };
          s.transparent = true;
          s.depthWrite = false;
          o.material = s;
          o.renderOrder = -1;
          this.soft.push(s);
        } else o.material = m;
      });
      (edge ? this.group : this.cab).add(node);
      this.parts.set(name, { node, pos: node.position.clone(), rot: node.rotation.clone() });
    }
  }

  private readonly glass = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `out vec3 vP, vV; uniform vec3 home; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz - home; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `in vec3 vP, vV; out vec4 o; uniform float on, sx;
void main() { float x = vP.x * 1.1 + vP.y * .34 - sx * .35, a = smoothstep(.02, .0, abs(x - .40) - .05) * .5 + smoothstep(.02, .0, abs(x - .58) - .014) * .4; float f = pow(1. - abs(normalize(vV).z), 3.); o = vec4(vec3(.85, .92, 1.) * (a * .075 + f * .2) * (.25 + .75 * on), 1.); }`,
    uniforms: { on: { value: 1 }, sx: { value: 0 }, home: { value: new T.Vector3() } },
  });

  private readonly ray = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `out vec2 vUv; out vec3 vN, vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `in vec2 vUv; in vec3 vN, vV; out vec4 o; uniform float on; void main() { float e = abs(dot(normalize(vN), normalize(vV))); o = vec4(vec3(1., .93, .78) * pow(e, 1.6) * .22 * on, 1.); }`,
    uniforms: { on: { value: 1 } },
  });

  async load() {
    const a = this.assets,
      phone = a.phone,
      one = async (name: string, m: Baked) => {
        const [g, t] = await Promise.all([a.model(name), a.texture(name, { small: phone })]);
        m.uniforms.map.value = t;
        this.mount(g.scene, m);
      };
    await one('obj_machine', this.body);
    this.ready = true;
    this.ghost.mesh.visible = true;
    await Promise.all([one('obj_shelf', this.shelf), one('obj_pult', this.pult)]);
    this.hot.uniforms.map.value = this.shelf.uniforms.map.value;
  }

  /** Крупная коробка со своей картой приезжает, когда на неё посмотрели или набрали номер. Карт помним три последние. */
  fetch(no: number) {
    const b = this.boxes.get(no),
      name = `obj_box_${no}`,
      a = this.assets;
    if (no === EMPTY.no || this.coming.has(no) || (b && b.tex !== 'none')) return;
    this.coming.add(no);
    if (b) b.tex = 'load';
    void Promise.all([a.model(name), a.texture(name)])
      .then(([g, t]) => {
        const x = this.boxes.get(no) ?? { carton: new Printed(no, g.scene, this.glass, this.back.mesh), tex: 'load' };
        x.carton.mat.uniforms.map.value = t;
        x.tex = 'yes';
        this.boxes.set(no, x);
        this.recent.push(no);
        while (this.recent.length > 3) {
          const i = this.recent.findIndex((k) => k !== no && !this.film.holds(k)),
            old = this.recent.splice(i, 1)[0]!,
            o = this.boxes.get(old)!;
          o.tex = 'none';
          o.carton.mat.uniforms.map.value = null;
          a.free(`obj_box_${old}`);
        }
      })
      .catch(() => {
        if (b) b.tex = 'none';
      })
      .finally(() => this.coming.delete(no));
  }
  private readonly coming = new Set<number>();

  /** Коробка для фильма: белая своя, остальные когда приехала карта. */
  carton(no: number): Carton | null {
    if (no === EMPTY.no) return this.blank;
    const b = this.boxes.get(no);
    if (b?.tex !== 'yes') return null;
    b.carton.dress();
    return b.carton;
  }

  crate(no: number) {
    return this.parts.get(`p${no}`)?.node ?? null;
  }

  part(name: string) {
    return this.parts.get(name) ?? null;
  }

  burst(at: T.Vector3, hex: string) {
    if (!this.still) this.bits.fire(at, hex, 0.62);
  }

  /** Коробка ударилась о лоток: вздрагивает весь шкаф, соседи дребезжат. */
  bang(x: number, power: number) {
    this.jolt(x, TRAY, 1.15 * power);
    this.tiltV += (x > 0 ? 0.2 : -0.2) * power;
    this.shake = power;
  }

  /** Белая коробка в пустой ячейке. null: гость передумал, там снова свет. */
  mine(text: string | null, foot = '') {
    this.own.want = text === null ? 0 : 1;
    if (text !== null) this.blank.write(text, foot);
  }

  press(k: string) {
    this.down.set(k, 1);
  }

  point(no: number | null) {
    if (!this.rolling) this.hover = no;
  }

  /** Лотерея: подсветка бежит сама, рука гостя её не сбивает. */
  roll(no: number | null) {
    this.rolling = no !== null;
    this.hover = no;
  }
  private rolling = false;

  /** что набрал гость; пока ничего, экран показывает номер коробки под рукой */
  show(text: string) {
    this.typed = text;
    this.draw(text);
  }
  private typed = '--';
  private shown = '';

  private draw(text: string) {
    if (text === this.shown) return;
    this.shown = text;
    const x = this.screen.ctx,
      w = 256,
      h = 82;
    x.fillStyle = '#100904';
    x.fillRect(0, 0, w, h);
    x.font = "700 78px Sofia, 'Arial Narrow', sans-serif";
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#ff9a3c';
    x.shadowColor = '#ff7a1a';
    x.shadowBlur = 14;
    [...text.slice(0, 2)].forEach((c, i) => x.fillText(c, w / 2 + (i - 0.5) * 62, h / 2 + 5));
    x.shadowBlur = 0;
    this.screen.tex.needsUpdate = true;
  }

  /** Покупка. Обещание исполняется, когда камера уже в комнате, когда гость пропустил фильм или передумал. */
  vend(no: number, quick = false) {
    this.fetch(no);
    this.roll(null);
    return this.film.play(no, quick);
  }

  place(no: number) {
    const c = (no % 10) - 1,
      r = Math.floor(no / 10) - 1;
    return { x: CELL.x[c]!, y: CELL.y[r]! };
  }

  /** Толчок: коробки подпрыгивают, чем ближе к удару, тем выше. */
  private jolt(x: number, y: number, power: number) {
    if (this.still) return;
    for (const [no, s] of this.springs) {
      const at = this.place(no),
        d = Math.hypot(at.x - x, at.y - y),
        k = (power * (0.6 + 0.7 * Math.random())) / (1 + d * 2.4);
      s.vy += k * 0.55;
      s.vr += (Math.random() - 0.5) * k * 9;
    }
  }

  /** Стукнули по корпусу: он качнулся, коробки подпрыгнули. На третий раз автомат сдаётся и отдаёт что попало. */
  kick(x: number, y: number) {
    if (this.film.on) return;
    this.sound('thud');
    this.kicks = this.clock - this.lastKick < 2.6 ? this.kicks + 1 : 1;
    this.lastKick = this.clock;
    this.tiltV += (x > 0 ? 1 : -1) * 0.42;
    this.shake = Math.max(this.shake, 0.4);
    this.jolt(x, y, 0.8 + this.kicks * 0.35);
    if (this.kicks < 3) return;
    this.kicks = 0;
    const all = [...this.springs.keys()].filter((n) => n !== EMPTY.no && this.parts.has(`p${n}`));
    this.sound('coin');
    this.take(all[Math.floor(Math.random() * all.length)]!);
  }

  /** Пустое место выбрали: падать нечему, но коробка из света подпрыгивает. */
  nope(no: number) {
    if (no === EMPTY.no) this.ghost.hop();
  }

  /** Камера вздрагивает от удара, а к белой коробке подходит вплотную. close: кадр пустой ячейки. */
  lean(p: Pose, close: Pose) {
    const o = this.own;
    if (o.near > 0.001) between(p, close, smooth(o.near), p);
    this.tremble(p);
  }

  tremble(p: Pose) {
    const k = this.shake * (this.plan.tall ? 0.5 : 1);
    if (k < 0.002 || this.still) return;
    p.pos.y += Math.sin(this.clock * 71) * 0.007 * k;
    p.pos.x += Math.sin(this.clock * 53 + 1) * 0.004 * k;
  }

  /** Что под лучом: клавиша, коробка, корпус или ничего. */
  private find(ray: T.Raycaster): { key?: string; no?: number; x?: number; y?: number } | null {
    this.p.copy(ray.ray.origin).sub(this.group.position);
    const o = this.p,
      d = ray.ray.direction,
      at = (z: number) => {
        const k = (z - o.z) / d.z;
        return this.q.set(o.x + d.x * k, o.y + d.y * k, z);
      };
    const a = at(0);
    for (const [k, [x, y]] of Object.entries(KEYS)) if (Math.hypot(a.x - x, a.y - y) < 0.0155) return { key: k };
    const b = at(-0.16),
      c = Math.round((b.x - CELL.x[0]!) / PITCH.x),
      r = Math.floor((CELL.y[0]! + PITCH.y - b.y) / PITCH.y);
    if (c < 0 || c > 3 || r < 0 || r > 3 || Math.abs(b.x - CELL.x[c]!) > 0.092) {
      const f = at(0);
      return Math.abs(f.x) < 0.53 && f.y > 0.08 && f.y < 2.02 ? { x: f.x, y: f.y } : null;
    }
    return { no: (r + 1) * 10 + c + 1 };
  }

  over(ray: T.Raycaster): boolean | string {
    if (this.rolling) return false;
    const f = this.find(ray);
    this.hover = f?.no ?? null;
    if (this.hover === EMPTY.no) return this.words[0];
    if (this.hover) return this.name(this.hover) || true;
    if (f && f.key === undefined && f.no === undefined) return this.words[1];
    return f !== null;
  }
  /** имя работы по номеру: курсор подписывает коробку */
  name: (no: number) => string = () => '';
  /** подписи у курсора: ваш продукт, стукнуть */
  words: [string, string] = ['', ''];

  /** Ценник ячейки 32 запечён по-русски: на английских страницах поверх него лежит другой. */
  tag(text: string | null) {
    if (text !== null && !this.plate) {
      const c = document.createElement('canvas');
      c.width = 424;
      c.height = 64;
      const g = c.getContext('2d')!;
      g.fillStyle = '#e8a61c';
      g.fillRect(0, 0, 424, 64);
      g.fillStyle = '#1b1420';
      g.font = `700 41px ${getComputedStyle(document.body).fontFamily}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 212, 34);
      const tex = new T.CanvasTexture(c);
      tex.colorSpace = T.NoColorSpace;
      tex.anisotropy = 4;
      this.plate = new T.Mesh(new T.PlaneGeometry(0.1772, 0.0268), new T.MeshBasicMaterial({ map: tex, toneMapped: false }));
      this.plate.position.set(EMPTY.x, 0.882, -0.1425);
      this.cab.add(this.plate);
    }
    if (this.plate) this.plate.visible = text !== null;
  }
  private plate: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial> | null = null;

  /** Палец лёг: клавиша щёлкает сразу, остальное ждёт, пока его отпустят. */
  touch(ray: T.Raycaster) {
    const f = this.find(ray);
    if (f?.key) this.key(f.key);
    else this.hover = f?.no ?? null;
    return f !== null;
  }

  hit(ray: T.Raycaster) {
    const f = this.find(ray);
    if (!f || f.key) return;
    if (f.no) this.take(f.no);
    else this.kick(f.x!, f.y!);
  }

  update(dt: number, time: number, sx: number) {
    this.on = damp(this.on, this.want, 4, dt);
    this.clock += dt;
    this.live(dt, time);
    const f = this.film,
      lamp = this.on * (this.on < 0.98 && this.want > 0.5 && Math.sin(time * 61) * Math.sin(time * 23) > 0.35 ? 0.55 : 1);
    f.update(dt, lamp);
    const glow = lamp * f.dim;
    this.body.uniforms.on.value = this.pult.uniforms.on.value = glow;
    for (const m of this.soft) m.uniforms.on.value = glow;
    // взяли коробку на прицел: витрина чуть гаснет, а она остаётся на свету
    this.shade = damp(this.shade, this.hover !== null || (f.on && f.phase === 'coil') ? 1 : 0, 6, dt);
    this.shelf.uniforms.on.value = glow * (1 - 0.34 * this.shade);
    this.hot.uniforms.on.value = glow;
    this.hot.uniforms.lift.value = 0.1 * this.shade;
    this.glare(f.on ? f.no : this.hover);
    this.stare = this.hover === null ? 0 : this.stare + dt;
    if (this.stare > 0.12 && this.hover !== null && this.parts.has(`p${this.hover}`)) this.fetch(this.hover);
    this.glass.uniforms.on!.value = glow;
    this.ray.uniforms.on!.value = glow * (1 - 0.8 * Math.min(1, this.own.k));
    this.glass.uniforms.sx!.value = sx;
    (this.pane.material as T.MeshBasicMaterial).color.setScalar(0.15 + 0.85 * glow);
    this.plate?.material.color.setScalar(0.03 + 0.97 * glow);
    for (const [k, v] of this.down) {
      const p = this.parts.get(`k${k}`);
      if (p) p.node.position.z = p.pos.z - TRAVEL * v;
      const n = v - dt * 7;
      if (n <= 0) {
        this.down.delete(k);
        if (p) p.node.position.z = p.pos.z;
      } else this.down.set(k, n);
    }
    for (let r = 1; r < 5; r++)
      for (let c = 1; c < 5; c++) {
        const no = r * 10 + c,
          p = this.parts.get(`p${no}`);
        if (!p || f.holds(no)) continue;
        // ту, на которую смотрят, коробка выезжает и ловит свет; соседи по полке уступают место
        const w = this.hover === no ? 1 : 0,
          same = this.hover !== null && Math.floor(this.hover / 10) === r ? c - (this.hover % 10) : 0,
          aside = Math.abs(same) === 1 ? same * 0.011 : 0,
          s = this.springs.get(no)!,
          pass = this.wave < 2.4 ? Math.exp(-(((this.wave - 0.35 - (r + c - 2) * 0.13) * 6) ** 2)) : 0;
        p.node.position.x = damp(p.node.position.x, p.pos.x + aside, 9, dt);
        p.node.position.z = damp(p.node.position.z, p.pos.z + 0.034 * w + 0.016 * pass, 9, dt);
        p.node.position.y = p.pos.y + s.y;
        p.node.rotation.z = p.rot.z + s.r;
        p.node.rotation.y = damp(p.node.rotation.y, p.rot.y + (w ? sx * 0.5 + Math.sin(time * 2.6) * 0.1 : pass * 0.35), 9, dt);
        this.wrap(no, p.node);
      }
    const flap = this.parts.get('flap');
    if (flap) flap.node.rotation.x = flap.rot.x - f.flap;
    if (f.holds(f.no)) this.wrap(f.no, this.crate(f.no));
    this.white(dt);
    this.follow();
  }

  /** Светлый материал у той коробки, на которую смотрят. */
  private glare(no: number | null) {
    if (no === this.lit) return;
    for (const [n, m] of [
      [this.lit, this.shelf],
      [no, this.hot],
    ] as const)
      if (n !== null)
        this.crate(n)?.traverse((o) => {
          if (o instanceof T.Mesh) o.material = m;
        });
    this.lit = no;
  }

  /** Белая коробка вырастает из плоского листа, пока гость пишет название. */
  private white(dt: number) {
    const o = this.own,
      b = this.blank,
      held = this.film.holds(EMPTY.no);
    o.near = damp(o.near, o.want && !this.still ? 1 : 0, 3.4, dt);
    o.v += ((o.want - o.k) * 190 - o.v * 15) * dt;
    o.k = this.still ? o.want : Math.max(0, o.k + o.v * dt);
    this.ghost.mesh.visible = this.ready && o.k < 0.1 && !held;
    if (held) return;
    if (b.root.parent !== this.cab) this.cab.add(b.root);
    b.root.visible = o.k > 0.01;
    if (!b.root.visible) return;
    // чуть ближе к стеклу, чем соседи: у пустой ячейки виток пружины торчит вперёд
    b.root.position.set(EMPTY.x, EMPTY.y + 0.0194, -0.1935);
    b.root.scale.set(1, Math.max(0.02, o.k), 1);
    b.root.rotation.set(0, Math.sin(this.clock * 0.9) * 0.07 * Math.min(1, o.k), 0);
    b.open(-1.75 * Math.max(0, 1 - o.k * 1.02), 0, 0, 0, 0);
    // лампочка над ячейкой светит прямо на белый картон, поэтому луч и белизну убавляем
    b.on.value = this.on * this.film.dim * 0.88;
    b.lift.value = 0;
  }

  /** Автомат живёт и без гостя: по полкам проходит волна, корпус докачивается. */
  private live(dt: number, time: number) {
    const n = Math.max(1, Math.ceil(dt / 0.008)),
      h = dt / n;
    for (const s of this.springs.values()) {
      if (!s.y && !s.vy && !s.r && !s.vr) continue;
      for (let i = 0; i < n; i++) {
        s.vy -= 9.81 * 0.62 * h;
        s.y += s.vy * h;
        // коробка не проваливается сквозь полку, а стукается об неё
        if (s.y < 0) {
          s.y = 0;
          s.vy = Math.abs(s.vy) > 0.12 ? Math.abs(s.vy) * 0.34 : 0;
          s.vr *= 0.7;
        }
        s.vr += (-420 * s.r - 9 * s.vr) * h;
        s.r += s.vr * h;
      }
      if (!s.y && !s.vy && Math.abs(s.r) < 0.0008 && Math.abs(s.vr) < 0.01) s.r = s.vr = 0;
    }
    for (let i = 0; i < n; i++) {
      this.tiltV += (-190 * this.tilt - 7 * this.tiltV) * h;
      this.tilt += this.tiltV * h;
    }
    this.cab.rotation.z = this.still ? 0 : this.tilt * 0.35;
    this.shake *= Math.exp(-dt * 5.5);
    this.wave += dt;
    this.idle = this.hover !== null || this.film.on || this.want < 0.5 || this.still ? 0 : this.idle + dt;
    if (this.idle > 4.2) {
      this.idle = -3.2;
      this.wave = 0;
    }
    this.draw(this.typed === '--' && this.hover ? String(this.hover) : this.typed);
    this.ghost.want = this.hover === EMPTY.no ? 1 : 0;
    this.ghost.update(dt, this.still ? 0 : time, this.on);
    this.bits.update(dt);
  }

  /** Куда смотрит герой: на коробку под рукой, потом на ту, что падает и летит. */
  private follow() {
    const w = this.watch,
      f = this.film;
    if (f.on) {
      w.phase = f.phase === 'pay' || f.phase === 'coil' ? 'look' : f.phase === 'fall' || f.phase === 'tray' ? 'fall' : 'fly';
      w.at.copy(f.rig.position).add(this.group.position);
      return;
    }
    w.phase = this.hover ? 'look' : 'idle';
    if (!this.hover) return;
    const a = this.place(this.hover);
    w.at.set(a.x, a.y + 0.08, 0).add(this.group.position);
  }

  /** Плёнка едет вместе со своей коробкой. */
  private wrap(no: number, box: T.Object3D | null) {
    const f = this.parts.get(`film_p${no}`);
    if (!f || !box) return;
    f.node.position.copy(box.position);
    f.node.rotation.copy(box.rotation);
    f.node.visible = box.visible;
  }

  get busy() {
    return this.film.on;
  }

  /** фильм идёт: странице пора убрать текст */
  get close() {
    return this.film.on;
  }

  /** насколько экран закрыт цветом картона, если гость не стал ждать */
  get dive() {
    return this.film.skip;
  }
}
