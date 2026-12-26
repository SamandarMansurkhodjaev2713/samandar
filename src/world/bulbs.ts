import * as T from 'three';
import { LAMPS, type Sign } from './letters.ts';

type Loop = readonly T.Vector2[];

/** Лампа накаливания: чёрный патрон и колба грушей. Висит вниз от нуля, длина 1. */
const pear = () => {
  const p = [
    [0, 0],
    [0.15, 0],
    [0.17, -0.06],
    [0.17, -0.3],
    [0.14, -0.33],
    [0.19, -0.42],
    [0.29, -0.55],
    [0.33, -0.7],
    [0.29, -0.86],
    [0.17, -0.96],
    [0, -1],
  ].map(([x, y]) => new T.Vector2(x, y));
  return new T.LatheGeometry(p, 9);
};

/** Ряд ламп одним вызовом: у каждой своё место и своя яркость 0..1, выше 1 вспышка. */
export class Bulbs {
  readonly mesh: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly lit: T.InstancedBufferAttribute;
  private n = 0;

  constructor(max: number) {
    const g = pear();
    this.lit = new T.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(T.DynamicDrawUsage);
    g.setAttribute('lit', this.lit);
    this.mesh = new T.InstancedMesh(
      g,
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        vertexShader: /* glsl */ `in float lit; out vec3 vN, vV; out float vY, vL; void main() { mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.); vN = normalize(mat3(m) * normal); vV = cameraPosition - w.xyz; vY = position.y; vL = lit; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
in vec3 vN, vV; in float vY, vL; out vec4 o;
void main() {
  vec3 N = normalize(vN), V = normalize(vV); float f = max(dot(N, V), 0.), rim = (1. - f) * (1. - f), k = min(vL, 1.);
  // патрон ловит свет своей лампы снизу
  if (vY > -.34) { o = vec4(vec3(.030, .027, .025) * (.5 + f) + vec3(.34, .15, .04) * k * smoothstep(-.12, -.34, vY), 1.); return; }
  vec3 cold = vec3(.050, .043, .034) + vec3(.20, .19, .17) * rim, hot = mix(vec3(1., .46, .13), vec3(1., .90, .68), smoothstep(.12, .8, f + .4 * max(vL - 1., 0.)));
  o = vec4(mix(cold, hot, k), 1.);
}`,
      }),
      max,
    );
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  begin() {
    this.n = 0;
  }

  add(m: T.Matrix4, lit: number) {
    if (this.n >= this.lit.count) return;
    this.mesh.setMatrixAt(this.n, m);
    this.lit.setX(this.n++, lit);
  }

  end() {
    if (!this.n && !this.mesh.count) return;
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = this.lit.needsUpdate = true;
  }
}

const step = (loop: Loop, size: number) => {
  const out: { p: T.Vector2; t: T.Vector2 }[] = [];
  let rest = 0;
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % loop.length]!,
      d = b.clone().sub(a),
      len = d.length();
    if (len < 1e-5) return;
    d.divideScalar(len);
    for (; rest < len; rest += size) out.push({ p: a.clone().addScaledVector(d, rest), t: d });
    rest -= len;
  });
  return out;
};

/** Расстояние от точки до ближайшей кромки буквы. */
const edge = (loops: readonly Loop[], p: T.Vector2) => {
  let best = Infinity;
  for (const l of loops)
    l.forEach((a, i) => {
      const b = l[(i + 1) % l.length]!,
        x = b.x - a.x,
        y = b.y - a.y,
        u = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.y - a.y) * y) / Math.max(1e-9, x * x + y * y)));
      best = Math.min(best, Math.hypot(a.x + x * u - p.x, a.y + y * u - p.y));
    });
  return best;
};

/** Где на лице буквы стоят лампы: по середине каждого штриха, на равном расстоянии друг от друга. */
export const spread = (loops: readonly Loop[], gap = 0.118) => {
  /** куда выходит луч из точки p по направлению n */
  const exit = (p: T.Vector2, n: T.Vector2) => {
    let best = Infinity,
      odd = 0;
    for (const l of loops)
      l.forEach((a, i) => {
        const b = l[(i + 1) % l.length]!,
          ex = b.x - a.x,
          ey = b.y - a.y,
          den = n.x * ey - n.y * ex;
        if (Math.abs(den) < 1e-9) return;
        const s = ((a.x - p.x) * ey - (a.y - p.y) * ex) / den,
          u = ((a.x - p.x) * n.y - (a.y - p.y) * n.x) / den;
        if (s <= 1e-4 || u < 0 || u >= 1) return;
        odd++;
        best = Math.min(best, s);
      });
    return odd % 2 ? best : Infinity;
  };
  const out: T.Vector2[] = [],
    n = new T.Vector2();
  for (const l of loops)
    for (const { p, t } of step(l, 0.02))
      for (const s of [1, -1]) {
        n.set(-t.y * s, t.x * s);
        const w = exit(p, n);
        // толще штриха бывает только угол, тоньше только кончик: там лампу не ставим
        if (w > 0.3 || w < 0.07) continue;
        const c = p.clone().addScaledVector(n, w / 2);
        // не на самом краю: у колбы есть своё гнездо
        if (edge(loops, c) < 0.052) continue;
        if (out.every((o) => o.distanceToSquared(c) >= gap * gap)) out.push(c);
      }
  return out;
};

/** Лампы на буквах вывески. Ставятся по штрихам и видны, только когда вывеска горит. */
export class Marquee {
  readonly bulbs = new Bulbs(260);
  private readonly spots = new Map<string, T.Vector2[]>();
  /** те же точки, дополненные до полного списка: так их ждёт шейдер */
  private readonly lists = new Map<string, T.Vector2[]>();
  private readonly m = new T.Matrix4();
  private readonly own = new T.Matrix4();
  private readonly turn = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, 0));
  private readonly at = new T.Vector3();
  private readonly size = new T.Vector3();

  /** extra: общий свет вывески поверх своего у каждой буквы. */
  update(sign: Sign, extra: number, time: number) {
    const b = this.bulbs;
    b.begin();
    sign.letters.forEach((l, i) => {
      const lit = Math.max(l.glow, extra);
      if (lit < 0.004) return;
      const f = sign.face(l);
      let list = this.spots.get(f.key);
      if (!list) {
        list = spread(f.loops).slice(0, LAMPS);
        this.spots.set(f.key, list);
        this.lists.set(
          f.key,
          Array.from({ length: LAMPS }, (_, k) => list![k] ?? new T.Vector2(9, 9)),
        );
      }
      l.mat.uniforms.bulb!.value = this.lists.get(f.key);
      l.mat.uniforms.bulbs!.value = list.length;
      l.node.updateMatrixWorld();
      list.forEach((p, k) => {
        this.own.compose(this.at.set(p.x, p.y, f.z - 0.018), this.turn, this.size.setScalar(0.066));
        b.add(this.m.multiplyMatrices(l.mesh.matrixWorld, this.own), lit * (0.95 + 0.05 * Math.sin(time * 11 + i * 3 + k * 5)));
      });
    });
    b.end();
  }
}
