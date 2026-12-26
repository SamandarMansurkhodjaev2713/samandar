import * as T from 'three';
import { BAND, loudness, STEPS, TURNS } from './groove.ts';
import { holo } from './look.ts';
import { RECORD } from './vinyl.ts';

const rim = BAND[0]![0] - 0.001,
  core = BAND[2]![1] + 0.001;

/** Та же запись, размазанная на несколько градусов: гребень плавный, а не зубчатый. */
const swell = () => {
  const n = TURNS * STEPS,
    out = new Uint8Array(loudness.length);
  for (let k = 0; k < BAND.length; k++)
    for (let i = 0; i < n; i++) {
      let s = 0,
        w = 0;
      for (let d = -14; d <= 14; d++) {
        const g = Math.exp(-((d / 6) ** 2));
        s += loudness[k * n + ((i + d + n) % n)]! * g;
        w += g;
      }
      out[k * n + i] = (s / w) * 255;
    }
  const t = new T.DataTexture(out, STEPS, BAND.length * TURNS, T.RedFormat);
  t.wrapS = T.RepeatWrapping;
  t.magFilter = t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
};

/** Звук виден: канавки за иглой приподнимаются грядой и ложатся обратно. Ближняя гряда закрывает дальнюю, поэтому линии не путаются. Две отрисовки на все линии. */
export class Waves {
  readonly mesh: T.Mesh;
  /** невидимые склоны гор: пишут только глубину */
  readonly skirt: T.Mesh;
  readonly u: Record<'spin' | 'needle' | 'dir' | 'power', T.IUniform<number>>;

  constructor(center: T.IUniform<T.Vector3>, phone: boolean) {
    const lines = phone ? 18 : 28,
      steps = phone ? 150 : 240,
      side = new Float32Array((steps + 1) * 6),
      ix: number[] = [];
    for (let i = 0; i <= steps; i++) {
      side.set([i / steps, -1, 0, i / steps, 1, 0], i * 6);
      if (i < steps) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(side, 3));
    g.setIndex(ix);
    g.instanceCount = lines;
    this.u = { spin: { value: 0 }, needle: { value: 0.14 }, dir: { value: 1 }, power: { value: 0 } };
    const uniforms = { ...this.u, center, groove: { value: swell() }, tall: holo.tall };
    const head = /* glsl */ `uniform vec3 center; uniform float spin, needle, dir, power, tall;
${RECORD}
// на одном круге витки сменяются посреди оборота: соседние смешиваем, чтобы гребень не рвался
float soft(float r, float an) {
  vec3 b = band(r); float t = fract((stylus(r) - an) / TAU), x = (b.x - r) / b.y * ${TURNS}. - t + .5, f = smoothstep(0., .6, fract(x)), j = floor(x);
  return mix(texture(groove, vec2(t, (b.z * ${TURNS}. + mod(j - 1., ${TURNS}.) + .5) / ${BAND.length * TURNS}.)).r, texture(groove, vec2(t, (b.z * ${TURNS}. + mod(j, ${TURNS}.) + .5) / ${BAND.length * TURNS}.)).r, f);
}
vec3 at(float r, float d, out float h) {
  float aw = stylus(needle) + dir * d, an = aw + spin; h = soft(r, an); h = h * h * smoothstep(0., .34, d) * exp(-d / 1.7) * mix(.22, 1., exp(-abs(r - needle) * 30.)) * smoothstep(${core.toFixed(4)} - .001, ${core.toFixed(4)} + .006, r) * power;
  return center + vec3(cos(aw) * r, .0006 + .0155 * h, sin(aw) * r);
}
float row() { return mix(${rim.toFixed(4)}, ${core.toFixed(4)}, (float(gl_InstanceID) + .5) / ${lines}.); }`;
    const line = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      uniforms,
      vertexShader: /* glsl */ `out vec4 vC; out float vE; ${head}
void main() {
  float r = row(), d = position.x * 4.6, h, k; vec3 p = at(r, d, h), q = at(r, d + .012, k);
  vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.), b = projectionMatrix * viewMatrix * vec4(q, 1.); float asp = projectionMatrix[1][1] / projectionMatrix[0][0];
  vec2 t = (b.xy / b.w - a.xy / a.w) * vec2(asp, 1.); t /= max(length(t), 1e-6); float px = mix(.9, 1.5, smoothstep(.03, .35, h));
  a.xy += vec2(-t.y / asp, t.x) * position.y * (px + .6) / tall * a.w; gl_Position = a; vE = position.y * (px + .6) / px;
  // у самой иглы звук ещё тёплый, дальше остывает до света бюста
  float hot = exp(-d * 5.) * exp(-abs(r - needle) * 260.); vC = vec4(mix(mix(vec3(.14, .30, .66), vec3(.90, .95, 1.), smoothstep(.01, .28, h)), vec3(1., .44, .14), hot), min(1., smoothstep(.004, .16, h) * .9 + hot * .8 * power) * smoothstep(4.6, 3.6, d));
}`,
      fragmentShader: `in vec4 vC; in float vE; out vec4 o; void main() { o = vec4(vC.rgb * vC.a * smoothstep(1.6, .6, abs(vE)), 1.); }`,
    });
    const hill = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      colorWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 3,
      polygonOffsetUnits: 60,
      transparent: true,
      side: T.DoubleSide,
      uniforms,
      vertexShader: `${head}\nvoid main() { float h; vec3 p = at(row(), position.x * 4.6, h); p.y = mix(center.y + .0002, p.y - .0011, position.y * .5 + .5); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: `out vec4 o; void main() { o = vec4(0.); }`,
    });
    this.mesh = new T.Mesh(g, line);
    this.skirt = new T.Mesh(g, hill);
    this.mesh.frustumCulled = this.skirt.frustumCulled = false;
    this.skirt.renderOrder = 3.5;
    this.mesh.renderOrder = 4;
  }
}
