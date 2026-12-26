import * as T from 'three';
import { clamp } from './camera.ts';

const MANY = 24,
  STEPS = 16,
  ROWS = 6,
  TAU = Math.PI * 2,
  /** ряды от середины к краю: чем дальше, тем выше нота */
  row = (i: number) => 0.0655 + i * 0.0152,
  /** угол, под которым игла стоит на радиусе r */
  stylus = (r: number) => 0.867 - Math.asin((r * r - 0.00699) / (0.4328 * r));

/** Бусины на пластинке: гость ставит их рукой, и каждая звенит, когда проходит под иглой. */
export class Beads {
  readonly mesh: T.InstancedMesh;
  ring: (row: number, power: number) => void = () => {};
  /** ряд и шаг каждой бусины, и сколько она ещё светится */
  private readonly at: { row: number; step: number; hot: number; size: number }[] = [];
  private readonly m = new T.Matrix4();
  private readonly tint = new T.Color();

  constructor() {
    const mat = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      vertexShader: `out vec3 vN, vW; out float vH; void main() { vH = instanceColor.r; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `in vec3 vN, vW; in float vH; out vec4 o; void main() { vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(vec3(-.6, .6, -.5)); float nl = max(dot(N, L), 0.), f = pow(1. - max(dot(N, V), 0.), 3.), s = pow(max(dot(N, normalize(L + V)), 0.), 60.);
  vec3 c = vec3(1., .145, .055) * (.30 + nl * .85) + f * vec3(.30, .12, .06) + s * .8; c = mix(c, vec3(1., .62, .22) * 1.2, vH); o = vec4(pow(clamp(c, 0., 1.), vec3(.4545)), 1.); }`,
    });
    this.mesh = new T.InstancedMesh(new T.SphereGeometry(0.0026, 20, 14), mat, MANY);
    for (let i = 0; i < MANY; i++) this.mesh.setColorAt(i, this.tint.setRGB(0, 0, 0));
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    // ритм уже начат: гостю остаётся добавить своё
    for (const [r, s] of [
      [0, 0],
      [2, 4],
      [4, 6],
      [1, 10],
      [3, 12],
    ] as const)
      this.at.push({ row: r, step: s, hot: 0, size: 0 });
  }

  /** Коснулись диска: поставить бусину или снять ту, что уже стоит. */
  put(q: T.Vector2, spin: number) {
    const r = Math.round(clamp((q.length() - row(0)) / 0.0152, 0, ROWS - 1)),
      a = Math.atan2(q.y, q.x) + spin,
      s = ((Math.round((a / TAU) * STEPS) % STEPS) + STEPS) % STEPS,
      i = this.at.findIndex((b) => b.row === r && b.step === s);
    if (i >= 0) this.at.splice(i, 1);
    else {
      if (this.at.length >= MANY) this.at.shift();
      this.at.push({ row: r, step: s, hot: 1, size: 0 });
      this.ring(r, 1);
    }
  }

  update(dt: number, spin: number, was: number, playing: boolean, shown: boolean) {
    this.mesh.visible = shown || this.at.some((b) => b.size > 0.02);
    if (!this.mesh.visible) return;
    this.mesh.count = this.at.length;
    for (const [i, b] of this.at.entries()) {
      const r = row(b.row),
        a = (b.step / STEPS) * TAU,
        go = stylus(r);
      // между прошлым и этим кадром бусина прошла под иглой
      if (playing && shown && was !== spin && Math.floor((a - was - go) / TAU) !== Math.floor((a - spin - go) / TAU)) {
        b.hot = 1;
        this.ring(b.row, 0.8);
      }
      b.hot *= Math.exp(-dt * 5);
      b.size = clamp(b.size + (shown ? dt : -dt) / 0.28);
      const k = b.size * b.size * (3 - 2 * b.size) * (1 + b.hot * 0.45);
      this.m.makeScale(k, k, k).setPosition(Math.cos(a - spin) * r, 0.09066 + 0.0019 * k + b.hot * 0.0016, Math.sin(a - spin) * r);
      this.mesh.setMatrixAt(i, this.m);
      this.mesh.setColorAt(i, this.tint.setRGB(b.hot, 0, 0));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
