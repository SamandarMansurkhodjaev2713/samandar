import * as T from 'three';
import { clamp } from './camera.ts';
import { glslLight, glslShow, lights } from './light.ts';

/** Пыль от удара: вылетает из-под подошвы буквы, тормозит о воздух и тает. Освещена теми же приборами, что и сцена. */
export class Dust {
  readonly points: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  private readonly n: number;
  private readonly pos: Float32Array;
  private readonly age: Float32Array;
  private readonly vel: Float32Array;
  private readonly len: Float32Array;
  private next = 0;
  private live = 0;

  constructor(n: number) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.age = new Float32Array(n).fill(1);
    this.len = new Float32Array(n).fill(1);
    const seed = new Float32Array(n).map(() => Math.random()),
      g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('age', new T.BufferAttribute(this.age, 1).setUsage(T.DynamicDrawUsage));
    g.setAttribute('seed', new T.BufferAttribute(seed, 1));
    this.points = new T.Points(
      g,
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
in float age, seed; out float vA, vS; out vec3 vL; uniform float tall;
${glslLight}
void main() {
  // клуб стоит на полу, а не тонет в нём наполовину
  float size = mix(.2, .8 + .6 * seed, sqrt(age)); vec4 p = modelViewMatrix * vec4(position + vec3(0., size * .34, 0.), 1.); gl_Position = projectionMatrix * p; vS = seed; float left = 1. - age; vA = age >= 1. ? 0. : .42 * left * left * smoothstep(0., .06, age);
  vec3 sum = sky * 6. + .012; for (int i = 0; i < SPOTS; i++) { vec3 L; sum += beam(i, position, L) * .22; } vL = sum * vec3(.75, .68, .58);
  gl_PointSize = vA <= 0. ? 0. : min(size * tall * projectionMatrix[1][1] * .5 / max(.1, -p.z), 180.);
}`,
        fragmentShader: /* glsl */ `
in float vA, vS; in vec3 vL; out vec4 o;
${glslShow}
void main() { vec2 q = gl_PointCoord * 2. - 1.; float a = vS * 6.28, r = length(q) * (1. + .22 * sin(atan(q.y, q.x) * 3. + a) + .12 * sin(atan(q.y, q.x) * 7. - a)); float k = smoothstep(1., .1, r) * vA; if (k < .003) discard; o = vec4(show(vL) * k, k * .75); }`,
        uniforms: { ...lights, tall: { value: 800 } },
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.points.visible = false;
    // пыль не отражаем в полу: она и так лежит у самой земли
    this.points.layers.set(1);
  }

  /** Удар о пол: w ширина подошвы, force сила 0..1. */
  puff(x: number, y: number, z: number, w: number, force: number, count = 16) {
    for (let i = 0; i < count; i++) {
      const k = (this.next = (this.next + 1) % this.n),
        u = Math.random() * 2 - 1,
        side = Math.abs(u) > 0.55 ? Math.sign(u) : Math.random() < 0.5 ? -1 : 1,
        fast = 0.6 + Math.random();
      this.pos.set([x + (u * w) / 2, y + 0.05 + Math.random() * 0.06, z + (Math.random() - 0.3) * 0.3], k * 3);
      this.vel.set([side * fast * 1.5 * force * (0.35 + Math.abs(u)), (0.3 + Math.random() * 0.9) * force, (0.5 + Math.random() * 1.5) * force], k * 3);
      this.age[k] = 0;
      this.len[k] = 0.8 + Math.random() * 0.9;
    }
    this.live = 2;
  }

  update(dt: number, tall: number) {
    this.live = Math.max(0, this.live - dt);
    this.points.visible = this.live > 0;
    if (!this.live) return;
    const stop = Math.exp(-3.2 * dt);
    for (let i = 0; i < this.n; i++) {
      if (this.age[i]! >= 1) continue;
      this.age[i] = clamp(this.age[i]! + dt / this.len[i]!);
      for (let a = 0; a < 3; a++) {
        const j = i * 3 + a;
        this.vel[j]! *= stop;
        this.pos[j]! += this.vel[j]! * dt;
      }
    }
    this.points.material.uniforms.tall!.value = tall;
    this.points.geometry.attributes.position!.needsUpdate = this.points.geometry.attributes.age!.needsUpdate = true;
  }
}
