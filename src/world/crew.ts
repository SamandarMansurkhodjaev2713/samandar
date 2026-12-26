import * as T from 'three';
import type { Assets } from './assets.ts';
import { baked, type Baked } from './baked.ts';
import { clamp, damp, mix, ramp, smooth } from './camera.ts';
import type { Actor, Clip, Holos } from './holo.ts';
import { holo } from './look.ts';

const WHO: { clip: Clip; at: [number, number]; rot: number }[] = [
  { clip: 'guide', at: [-2.46, -7.65], rot: 3.5616 },
  { clip: 'idle', at: [-1.14, -6.42], rot: 3.4416 },
  { clip: 'idle', at: [0.1, -7.4], rot: 2.9816 },
  { clip: 'type', at: [1.18, -6.72], rot: 2.5216 },
  { clip: 'idle', at: [2.52, -7.45], rot: 2.7016 },
];
/** когда кто выходит из режиссёра после хлопка, с */
const CLAP = 0.9,
  LAG = [0.22, 0.05, 0, 0, 0.16],
  HELD = [[], ['cine'], [], ['laptop'], ['roller', 'bucket']];
/** свой прибор у каждого: точка в мире и спад, цвет. Лампа, огонёк записи, хлопушка, экран ноутбука, краска */
const PROP: [[number, number, number, number], [number, number, number]][] = [
  [
    [56.94, 1.4, -7.1, 1.6],
    [1.2, 0.72, 0.31],
  ],
  [
    [58.77, 1.62, -5.75, 9],
    [1, 0.05, 0.03],
  ],
  [
    [60.04, 1.3, -6.9, 1.2],
    [0, 0, 0],
  ],
  [
    [60.83, 0.87, -6.2, 2.4],
    [0.65, 0.82, 1],
  ],
  [
    [62.77, 0.66, -7.3, 2],
    [0.8, 0.07, 0.025],
  ],
];
const AT = new T.Vector3();
const AXIS = new T.Vector3(-0.1593, 0, 0.9872),
  OPEN = 0.3;

/** Подсказку показываем один раз за визит. Хранилища может не быть: тогда покажем ещё раз. */
const HINT = 'samandar:twist',
  hinted = () => {
    try {
      return sessionStorage.getItem(HINT) !== null;
    } catch {
      return false;
    }
  },
  remember = () => {
    try {
      sessionStorage.setItem(HINT, '1');
    } catch {
      // без хранилища обойдёмся
    }
  };

/** Групповой снимок: вся группа это один человек. */
export class Crew {
  readonly group = new T.Group();
  readonly cast: Actor[] = [];
  /** хлопушка: 1 закрыта */
  clap = 0;
  private readonly props: Baked = baked();
  private readonly ground: T.ShaderMaterial;
  private readonly parts = new Map<string, T.Object3D>();
  private readonly assets: Assets;

  constructor(assets: Assets, mirror: T.Texture) {
    this.assets = assets;
    this.ground = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      vertexShader: `out vec2 vUv; out vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `in vec2 vUv; in vec3 vW; out vec4 o; uniform sampler2D map, mirror; uniform vec2 res; uniform float hall;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
void main() {
  vec3 c = texture(map, vUv).rgb * mix(.10, 1., hall), V = normalize(cameraPosition - vW); float a = n(vW.xz * 1.3) * .6 + n(vW.xz * 4.) * .4, rough = mix(.05, .4, smoothstep(.35, .7, a)), d = length(cameraPosition - vW);
  vec2 uv = gl_FragCoord.xy / res + (vec2(n(vW.xz * 22.), n(vW.xz * 22. + 9.)) - .5) * rough * .05 / (1. + d * .1);
  vec3 r = textureLod(mirror, uv, clamp(rough * 11. - .3, 0., 5.)).rgb * .6 + textureLod(mirror, uv + vec2(0., .01 + rough * .03), 2.5).rgb * .4;
  r *= clamp(.14 + 2.2 * pow(1. - max(V.y, 0.), 5.), 0., .85) * (1. - rough * .6); o = vec4(1. - (1. - c) * (1. - r), 1.);
}`,
      uniforms: { map: { value: null }, mirror: { value: mirror }, hall: { value: 1 }, res: { value: new T.Vector2(1, 1) } },
    });
  }

  readonly floor = new T.Group();
  /** секунды от входа в сцену */
  private t = 0;
  still = false;
  /** 1 пока он один: на телефоне камера в это время стоит по центру */
  get solo() {
    return 1 - smooth(ramp(this.t - CLAP, 0.1, 1.4));
  }
  sound: (name: 'clap' | 'shutter' | 'lamp' | 'brush' | 'spiral') => void = () => {};
  flash: (k: number) => void = () => {};
  /** осветитель гасит зал, 1 светло */
  hall = 1;
  /** плёнка после снимка оператора, 1..0 */
  film = 0;
  phone = false;
  /** режиссёр ещё один: телефон держит его в середине кадра. 1..0 */
  centre = 0;
  private alone = 0;
  /** чья сейчас мысль: страница зажигает его слово в абзаце */
  onTurn: (i: number) => void = () => {};
  private turnNow = -1;
  private struck = false;
  private readonly own = [false, false, true, false, false];
  private readonly spot: T.Vector3[] = [];
  private readonly lens = new T.Vector3();
  private readonly stick = new T.Vector3();

  /** Гость вошёл в сцену. Если он был здесь недавно, группа уже в сборе. */
  enter(fresh: boolean) {
    this.alone = this.centre = this.phone && fresh && !this.still ? 1 : 0;
    this.t = fresh && !this.still ? 0 : 4;
    this.struck = this.t > 0;
    this.own.fill(this.t > 0);
    this.own[2] = true;
    this.cast.forEach((a, i) => a.play(this.own[i] ? WHO[i]!.clip : 'idle', 0.01, this.t > 0 ? i * 0.19 : 0));
  }

  /** из кого сейчас выходят остальные: сначала режиссёр, потом тот, кого коснулся гость */
  private from = 2;
  private pull = 0;
  private hold = 9;

  /** Гость коснулся одного: все пятеро сходятся в него, хлопок, и расходятся снова. */
  gather(i: number) {
    if (this.t < CLAP + 1.8 || this.hold < 2.6) return false;
    this.from = i;
    this.hold = 0;
    return true;
  }

  private busy = 9;
  private lampT = 9;
  private shotT = 9;
  private weaveT = 9;
  private paintT = 9;

  /** У каждого своё дело, и оно меняет всю сцену. */
  craft(i: number) {
    if (this.t < CLAP + 1.8 || this.busy < 1.2 || this.hold < 2.6) return false;
    this.busy = 0;
    this.told = true;
    if (i === 2) return this.gather(2);
    if (this.still && i !== 4) return false;
    if (i === 0) {
      // зал темнеет, и лампой становится рука гостя
      this.lampT = 0;
      this.sound('lamp');
    } else if (i === 1) {
      // снимок: вспышка, все замерли и смотрят в объектив, кадр становится плёнкой
      this.shotT = 0;
      this.sound('shutter');
      this.flash(0.6);
    } else if (i === 3) {
      // пересобрать всех: линии редеют и сплетаются заново
      this.weaveT = 0;
      this.sound('spiral');
    } else {
      // новый цвет расходится от валика по группе
      this.paintT = 0;
      this.sound('brush');
    }
    return true;
  }
  /** гость уже что-то трогал: подсказка не нужна */
  private told = hinted();

  private over: Actor | null = null;
  /** на ком сейчас рука гостя */
  notice(a: Actor | null) {
    this.over = a && this.cast.includes(a) ? a : null;
    if (this.over) this.told = true;
  }
  /** слово из абзаца под курсором или в фокусе */
  word = -1;

  /** Телефон: поднимает глаза тот, кто оказался в середине экрана. */
  private middle(camera: T.Camera) {
    let best = 0.3,
      who: Actor | null = null;
    for (const a of this.cast) {
      const x = Math.abs(a.eye(AT).project(camera).x);
      if (x < best) [best, who] = [x, a];
    }
    return who;
  }

  private crafts(dt: number) {
    this.busy += dt;
    this.lampT += dt;
    this.shotT += dt;
    this.weaveT += dt;
    this.paintT += dt;
    const dark = this.lampT < 4.4 ? smooth(ramp(this.lampT, 0, 0.5)) * (1 - smooth(ramp(this.lampT, 3.6, 4.4))) : 0;
    this.hall = 1 - dark * 0.72;
    this.props.uniforms.on.value = this.hall;
    this.ground.uniforms.hall!.value = this.hall;
    this.beam.material.uniforms.power!.value = 1 - dark * 0.8;
    this.film = this.shotT < 2.6 ? 1 - smooth(ramp(this.shotT, 1.7, 2.6)) : 0;
    const freeze = this.shotT < 0.95,
      loose = this.weaveT < 1.5 ? Math.sin(Math.PI * smooth(this.weaveT / 1.5)) : 0;
    holo.weave.value = loose;
    this.cast.forEach((a, i) => {
      a.speed = freeze ? 0 : 1;
      // краска стекает с головы за 0,9 с, держится 2,4 с и сходит за 1,6 с; дальний получает её позже
      const far = WHO[4]!.at[0] - WHO[i]!.at[0],
        t = this.paintT - far * 0.14;
      a.u.paint.value.set(this.still ? 1 : clamp(t / 0.9), t < 0 || t > 5 ? 0 : 1 - smooth(ramp(t, 3.3, 4.9)));
      if (this.paintT < 2 && Math.abs(this.paintT - far * 0.14) < dt) a.touch(a.eye(AT).setY(0.9));
    });
    // огонёк записи мигает, хлопушка вспыхивает на удар
    const on = this.still || (this.t * 0.8) % 1 > 0.5 ? 1 : 0.35,
      hit = Math.exp(-9 * Math.max(0, this.t - CLAP)) * (this.t > CLAP ? 1 : 0);
    this.cast[0]?.u.propC.value.set(1.2 * this.hall, 0.72 * this.hall, 0.31 * this.hall);
    this.cast[1]?.u.propC.value.set(on, 0.05 * on, 0.03 * on);
    this.cast[2]?.u.propC.value.set(hit * 1.6, hit * 1.55, hit * 1.45);
    // подсказка делом: один раз режиссёр сам скручивается и отпускает
    if (!this.told && !this.still && this.t > CLAP + 3) {
      this.told = true;
      remember();
      this.cast[2]?.twist.show();
    }
  }

  /** Один, хлопок, пятеро; потом мысль обходит группу слева направо. */
  private direct(dt: number, camera: T.Vector3, open: boolean) {
    this.t += dt;
    if (this.t > CLAP + 1.4) this.alone = 0;
    this.centre = this.alone ? 1 : damp(this.centre, 0, 2.2, dt);
    // пока склейка закрывает кадр, хлопок ждёт
    if (!open && this.t < CLAP) this.t = Math.min(this.t, 0.3);
    // сошлись в одного: 0,85 с туда, 1,2 с он один, потом хлопок и обратно
    this.hold += dt;
    if (this.hold < 2.05) {
      this.pull = smooth(clamp(this.hold / 0.85));
      this.t = 4;
      if (this.hold + dt >= 2.05) {
        this.t = CLAP - 0.001;
        this.struck = false;
        this.pull = 0;
        this.own.fill(false);
        this.own[this.from] = true;
        this.hold = 2.05;
      }
    }
    const t = this.t - CLAP,
      mid = WHO[this.from]!;
    if (t > 0 && !this.struck) {
      this.struck = true;
      this.sound('clap');
      this.flash(0.35);
    }
    this.lens.copy(camera);
    // круг мысли: 5 шагов по 0,95 с, потом все смотрят на гостя 3 с
    const loop = t < 3.4 ? -1 : (t - 3.4) % 7.8,
      who = loop >= 0 && loop < 4.75 ? Math.floor(loop / 0.95) : -1,
      u = who < 0 ? 0 : (loop - who * 0.95) / 0.95;
    const lit = this.over ? this.cast.indexOf(this.over) : who;
    if (lit !== this.turnNow) this.onTurn((this.turnNow = lit));
    this.cast.forEach((a, i) => {
      const w = WHO[i]!,
        lead = i === this.from,
        k = lead ? 1 : ramp(t, LAG[i]!, LAG[i]! + 1.25) * (1 - this.pull),
        near = this.over !== null;
      a.u.go.value = k;
      a.rig.visible = k > 0;
      a.shy = k < 0.98;
      a.warm = this.over === a || (lead && this.pull > 0.5) ? 1 : 0;
      a.u.from.value.set(mid.at[0] - w.at[0], 0, mid.at[1] - w.at[1]);
      a.node.rotation.y = mix(mid.rot, w.rot, smooth(ramp(k, 0.15, 0.85))) + Math.PI;
      if (!this.own[i] && k > 0.45) {
        this.own[i] = true;
        a.play(w.clip, 0.55, i * 0.19);
      }
      const got = lead ? 1 : 1 - this.pull;
      a.hands = lead ? 1 : smooth(ramp(t, LAG[i]! + 1.0, LAG[i]! + 1.5)) * got;
      for (const n of HELD[i]!) this.parts.get(n)?.scale.setScalar(Math.max(0.001, lead ? 1 : smooth(ramp(t, LAG[i]! + 0.95, LAG[i]! + 1.25)) * got));
      // волна поднимается от круга к голове и уходит обратно в пол
      a.u.idea.value = who === i && !near ? 1.95 * Math.sin(Math.PI * u) - 0.02 : lead && this.pull > 0.5 ? 1.9 * ((this.hold * 0.9) % 1) : -1;
      // оператор держит глаз у камеры, инженер печатает: отрываются, только когда мысль у них или все смотрят на гостя
      a.gaze = who < 0 || who === i ? 0.9 : i === 1 || i === 3 ? 0.3 : 0.7;
      if (this.shotT < 1.6) {
        a.gaze = 1;
        a.see = this.lens;
      } else if (near) {
        // гость тронул одного: остальные смотрят на него, а он на гостя
        a.gaze = a === this.over ? 1 : 0.75;
        a.see = a === this.over ? a.guest : this.spot[this.cast.indexOf(this.over!)]!;
      } else a.see = who < 0 || (who === i && u < 0.55) ? this.lens : who === i ? this.spot[Math.min(4, i + 1)]! : this.spot[who]!;
    });
  }

  /** луч с мостика через всю сцену */
  private readonly beam = new T.Mesh(
    new T.CylinderGeometry(0.22, 3.4, 15.4, 48, 1, true).translate(0, -7.7, 0),
    new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      vertexShader: `out vec2 vUv; out vec3 vN, vV; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vN = mat3(modelMatrix) * normal; vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `in vec2 vUv; in vec3 vN, vV; out vec4 o; uniform float time, power; void main() { float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.2), s = sin(vUv.x * 40. + time * .3) * .5 + sin(vUv.x * 17. - time * .2) * .5; o = vec4(vec3(1., .88, .70) * power * e * (.26 * pow(vUv.y, 1.7) + .02) * (.9 + .1 * s), 1.); }`,
      uniforms: { time: { value: 0 }, power: { value: 1 } },
    }),
  );

  async load(holos: Holos) {
    const a = this.assets,
      name = 'pav_crew',
      small = a.phone;
    const [m, t, f, ft] = await Promise.all([a.model(name), a.texture(name, { small }), a.model('pav_crew_floor'), a.texture('pav_crew_floor', { small })]);
    this.props.uniforms.map.value = t;
    m.scene.traverse((o) => {
      if (o instanceof T.Mesh) o.material = this.props;
    });
    for (const n of [...m.scene.children]) {
      this.group.add(n);
      this.parts.set(n.name, n);
    }
    this.ground.uniforms.map!.value = ft;
    f.scene.traverse((o) => {
      if (o instanceof T.Mesh) o.material = this.ground;
    });
    this.floor.add(f.scene);
    WHO.forEach((w, i) => {
      const h = holos.make(w.clip, { near: true }).at(w.at[0], 0, w.at[1], w.rot + Math.PI);
      this.group.add(h.node);
      this.cast.push(h);
      // отсвет занавеса красный, а стекло плотнее, чтобы синее с красным не давало сиреневого
      h.u.dense.value = 0.86;
      h.u.loose.value = 0.35;
      h.u.tint.value.setRGB(0.42, 0.035, 0.02);
      const [p, c] = PROP[i]!;
      h.u.prop.value.set(...p);
      h.u.propC.value.set(...c);
      // в руках предмет: сильно скрутить нельзя, выронит
      h.twist.limit = i === 2 ? 0.9 : 0.5;
      h.onTap = () => void this.craft(i);
    });
    // предметы запечены со светом, поэтому руки идут к ним, а не наоборот
    const at = (x: number, y: number, z: number) => this.group.localToWorld(new T.Vector3(x, y, z)),
      [light, cam, clap, , brush] = this.cast;
    this.group.updateWorldMatrix(true, false);
    WHO.forEach((w, i) => this.spot.push(at(w.at[0], i === 3 ? 1.25 : 1.68, w.at[1])));
    light!.grab('R', at(-2.86, 1.36, -7.36));
    cam!.grab('R', at(-1.23, 1.42, -6.1)).grab('L', at(-1.0, 1.5, -6.1));
    clap!.grab('L', at(0.27, 1.13, -7.08)).grab('R', this.stick.copy(at(-0.02, 1.36, -7.06)));
    brush!.grab('R', at(2.12, 1.2, -7.42)).grab('L', at(2.76, 0.88, -7.32));
    // прибор отодвинут по своему лучу за край кадра: в кадре только свет, под шапкой сайта ничего не торчит
    const from = new T.Vector3(8.6, 8.2, -25),
      along = new T.Vector3(-3, 0, -19).sub(from).normalize();
    this.beam.position.copy(from).addScaledVector(along, -3.6);
    this.beam.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), along);
    this.parts.get('beam')?.position.addScaledVector(along, -3.6);
    this.group.add(this.beam);
  }

  size(w: number, h: number) {
    (this.ground.uniforms.res!.value as T.Vector2).set(w, h);
  }

  update(dt: number, time: number, h: number, camera: T.PerspectiveCamera, open: boolean) {
    if (this.word >= 0) this.over = this.cast[this.word] ?? null;
    else if (this.phone && !this.over && this.t > CLAP + 1.6) this.over = this.middle(camera);
    this.direct(dt, camera.position, open);
    this.crafts(dt);
    // дубль: в начале сцены хлопушка раскрыта, посередине хлопает
    const want = Math.abs(this.t - CLAP - 0.12) < 0.14 || (h > 0.42 && h < 0.98) ? 1 : 0;
    this.clap = damp(this.clap, want, want ? 26 : 6, dt);
    this.beam.material.uniforms.time!.value = time;
    const top = this.parts.get('clap_top');
    if (top) top.quaternion.setFromAxisAngle(AXIS, OPEN * this.clap + (want ? 0 : Math.sin(time * 1.7) * 0.02));
    // рука лежит на планке и опускается вместе с ней
    if (top) this.stick.set(-0.186, -0.018, -0.081).applyMatrix4(top.matrixWorld);
  }
}
