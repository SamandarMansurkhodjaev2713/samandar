import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Assets } from './assets.ts';
import { clamp, damp } from './camera.ts';

const POSES = 16,
  WIDE = 1024,
  /** радиус круга фигурок и масштаб: рост 2,6 см */
  ROUND = 0.0572,
  SCALE = 0.0142;

/** Нормаль в одно число: восьмигранник, по 12 бит на ось. */
const pack = (n: T.Vector3) => {
  const s = Math.abs(n.x) + Math.abs(n.y) + Math.abs(n.z) || 1;
  let x = n.x / s,
    y = n.y / s;
  if (n.z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
  const q = (v: number) => Math.round(clamp(v * 0.5 + 0.5) * 4095);
  return q(x) * 4096 + q(y);
};

/** Зоотроп: вокруг этикетки стоят маленькие Самандары, каждый в своей фазе шага. На 33⅓ они идут на месте, рукой назад пятятся. */
export class Zoe {
  readonly group = new T.Group();
  /** зовут ли фигурки: растут из канавок по одной */
  want = 0;
  /** 0..1 сколько их уже выросло */
  grow = 0;
  /** гость снял кадр: фигурки замерли, секунды */
  freeze = 0;
  ready = false;
  /** рука, от которой убегают: угол в мире и сила */
  readonly chase = new T.Vector2();
  private shift = 0;
  private walk = 0;
  private readonly count: number;
  readonly u;
  private readonly push = new Float32Array(16);

  constructor(center: T.IUniform<T.Vector3>, phone: boolean) {
    this.count = phone ? 12 : 16;
    this.u = {
      poses: { value: null as T.DataTexture | null },
      size: { value: new T.Vector3(1, 1, 1) },
      center,
      shift: { value: 0 },
      walk: { value: 0 },
      grow: { value: 0 },
      lines: { value: phone ? 9.5 : 13 },
      flash: { value: 0 },
      /** стоит ли большой бюст: у него фигурки растворяются */
      man: { value: 0 },
      off: { value: this.push },
    };
  }

  async load(assets: Assets) {
    const src = await assets.model('holo'),
      rig = clone(src.scene),
      clip = src.animations.find((c) => c.name === 'walk');
    if (!clip) return;
    const mixer = new T.AnimationMixer(rig),
      act = mixer.clipAction(clip).play(),
      body: { m: T.Mesh; red: number }[] = [];
    rig.traverse((n) => {
      const k = /^(hero|phones)_far$/.exec(n.name) ?? /^(hero|phones)_far$/.exec(n.parent?.name ?? '');
      if (n instanceof T.Mesh && k) body.push({ m: n, red: k[1] === 'phones' ? 1 : 0 });
    });
    const n = body.reduce((s, b) => s + b.m.geometry.getAttribute('position').count, 0),
      rows = Math.ceil(n / WIDE),
      data = new Float32Array(WIDE * rows * POSES * 4),
      look = new Float32Array(n * 3),
      index: number[] = [];
    let at = 0;
    for (const { m, red } of body) {
      const g = m.geometry as T.BufferGeometry,
        L = g.getAttribute('uv1'),
        M = g.getAttribute('uv2'),
        c = g.getAttribute('position').count;
      for (let i = 0; i < c; i++) look.set([L.getX(i), L.getY(i), Math.max(red, clamp(M.getY(i)))], (at + i) * 3);
      for (const i of g.index!.array) index.push(at + i);
      at += c;
    }
    const v = new T.Vector3(),
      q = new T.Vector3(),
      nm = new T.Matrix3();
    for (let p = 0; p < POSES; p++) {
      act.time = (p / POSES) * clip.duration;
      mixer.update(0);
      rig.updateMatrixWorld(true);
      let k = p * rows * WIDE * 4;
      for (const { m } of body) {
        const P = m.geometry.getAttribute('position'),
          N = m.geometry.getAttribute('normal');
        nm.getNormalMatrix(m.matrixWorld);
        for (let i = 0; i < P.count; i++, k += 4) {
          v.fromBufferAttribute(P, i);
          q.fromBufferAttribute(N, i);
          if (m instanceof T.SkinnedMesh) {
            // нормаль крутим той же позой: берём точку чуть выше кожи
            const e = 0.01 / m.scale.x;
            q.multiplyScalar(e).add(v);
            m.applyBoneTransform(i, v);
            m.applyBoneTransform(i, q);
            v.applyMatrix4(m.matrixWorld);
            q.applyMatrix4(m.matrixWorld).sub(v).normalize();
          } else {
            v.applyMatrix4(m.matrixWorld);
            q.applyMatrix3(nm).normalize();
          }
          data[k] = v.x;
          data[k + 1] = v.y;
          data[k + 2] = v.z;
          data[k + 3] = pack(q);
        }
      }
      // одна поза за кадр: загрузка никого не дёргает
      await new Promise((done) => requestAnimationFrame(done));
    }
    const t = new T.DataTexture(data, WIDE, rows * POSES, T.RGBAFormat, T.FloatType);
    t.needsUpdate = true;
    this.u.poses.value = t;
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(look, 3));
    g.setIndex(index);
    g.instanceCount = this.count;
    for (const mirror of [false, true]) {
      const m = new T.Mesh(g, this.skin(rows, mirror));
      m.frustumCulled = false;
      m.renderOrder = mirror ? 1 : 2;
      this.group.add(m);
    }
    this.group.visible = false;
    this.ready = true;
  }

  /** mirror: отражение в гладком кольце у этикетки. Глубина берётся у самой пластинки, поэтому его закрывает всё, что стоит на ней. */
  private skin(rows: number, mirror: boolean) {
    return new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      defines: mirror ? { MIRROR: 1 } : {},
      transparent: mirror,
      side: mirror ? T.BackSide : T.FrontSide,
      depthWrite: !mirror,
      blending: mirror ? T.AdditiveBlending : T.NoBlending,
      uniforms: this.u,
      vertexShader: /* glsl */ `out vec3 vN, vW; out vec3 vL; out float vY, vK; uniform highp sampler2D poses; uniform vec3 center; uniform float shift, walk, grow; uniform float off[16];
vec4 pick(float p) { int i = gl_VertexID; return texelFetch(poses, ivec2(i % ${WIDE}, i / ${WIDE} + int(p) * ${rows}), 0); }
vec3 oct(float w) { float a = floor(w / 4096.), b = w - a * 4096.; vec2 e = vec2(a, b) / 4095. * 2. - 1.; vec3 n = vec3(e, 1. - abs(e.x) - abs(e.y)); if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1., n.y < 0. ? -1. : 1.); return normalize(n); }
void main() {
  float id = float(gl_InstanceID), k = mod(2. * (walk - id), ${POSES}.), f = fract(k), a = floor(k); vec4 A = pick(a), B = pick(mod(a + 1., ${POSES}.)); vec3 p = mix(A.xyz, B.xyz, f), n = normalize(mix(oct(A.w), oct(B.w), f) + 1e-4);
  float th = 6.28319 * id / ${this.count}. + shift + off[gl_InstanceID], g = clamp(grow * ${((this.count * 0.05) / 0.4 + 1).toFixed(3)} - id * .125, 0., 1.); g = g * g * (3. - 2. * g);
  // лицом против хода диска: идут, как по беговой дорожке
  float c = -cos(th), s = sin(th); mat2 m = mat2(c, -s, s, c); p.xz = m * p.xz; n.xz = m * n.xz;
  vY = p.y - (1. - g) * 1.95; vK = g; vec3 w = center + vec3(cos(th) * ${ROUND}, .0006, sin(th) * ${ROUND}) + vec3(p.x, vY, p.z) * ${SCALE};
#ifdef MIRROR
  w.y = 2. * center.y - w.y; n.y = -n.y;
#endif
  vN = n; vW = w; vL = position; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`,
      fragmentShader: /* glsl */ `in vec3 vN, vW; in vec3 vL; in float vY, vK; out vec4 o; uniform vec3 center; uniform float lines, flash, man; uniform mat4 projectionMatrix;
float cov(float d, float e, float w) { return clamp((min(d + .5 * w, e) - max(d - .5 * w, -e)) / w, 0., 1.); }
void main() {
  if (vY < 0. || vK <= 0.) discard;
  // у большого бюста маленькие растворяются линия за линией и выходят с другой стороны
  float hide = 1. - man * (1. - smoothstep(.044, .064, distance(vW.xz - center.xz, vec2(0., -.078))));
  float c = vL.y * lines, w = max(fwidth(c), 1e-4); if (fract(sin(floor(c) * 91.7 + 1.) * 4375.5) > hide * 1.002 - .001) discard;
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float nl = max(dot(N, normalize(vec3(-.72, .52, .46))), 0.), rim = pow(1. - clamp(dot(N, V), 0., 1.), 2.5), back = max(dot(N, normalize(vec3(.1, .3, -1.))), 0.);
  float T = clamp(.10 + nl * .95 + back * .35 + flash, 0., 1.), e = mix(.16, .40, T), ln = cov(abs(fract(c) - .5), e, w);
  vec3 ink = mix(mix(vec3(.05, .10, .28), vec3(.46, .66, 1.), smoothstep(0., .5, T)), vec3(1., .985, .96), smoothstep(.45, 1., T)) * mix(.35, 1.05, T), col = mix(vec3(.004, .006, .012) + rim * vec3(.02, .06, .14), ink, ln);
  col = mix(col, vec3(1., .085, .035) * (.20 + 1.1 * T) + pow(nl, 12.) * .25, smoothstep(.4, .6, vL.z));
#ifdef MIRROR
  vec3 d = vW - cameraPosition; float t = (center.y + .0004 - cameraPosition.y) / d.y; vec3 h = cameraPosition + d * t; float r = distance(h.xz, center.xz); if (r > .147 || r < .0497) discard;
  vec4 q = projectionMatrix * viewMatrix * vec4(h, 1.); gl_FragDepth = q.z / q.w * .5 + .5; float nv = abs(normalize(d).y), F = .05 + .95 * pow(1. - nv, 5.); o = vec4(pow(col * F * (r < .0722 ? 1.1 : .55) * exp(-(center.y - vW.y) * 40.) * hide, vec3(.62)), 1.);
#else
  o = vec4(pow(clamp(col, 0., 1.), vec3(.4545)), 1.);
#endif
}`,
    });
  }

  /** v и dt диска: фигурки держатся за время вспышек, рука частично уносит их с собой. */
  update(dt: number, turned: number, held: boolean, still: boolean) {
    this.grow = still ? this.want : clamp(this.grow + (this.want > this.grow ? dt / 1.15 : -dt / 0.8), 0, 1);
    this.group.visible = this.ready && this.grow > 0.001;
    if (!this.group.visible) return;
    this.freeze = Math.max(0, this.freeze - dt);
    const u = this.u;
    if (this.freeze <= 0) {
      const k = held ? 0.3 : 0;
      this.shift = (this.shift + turned * k) % (Math.PI * 2);
      this.walk = (this.walk + (turned * (1 - k) * this.count) / (Math.PI * 2) + 8 * POSES) % POSES;
    }
    for (let i = 0; i < this.count; i++) {
      // убегают от руки: чем ближе, тем дальше отскочил
      let d = (i / this.count) * Math.PI * 2 + this.shift - this.chase.x;
      d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
      const to = this.chase.y * Math.sign(d || 1) * 0.62 * Math.exp(-Math.abs(d) * 1.1);
      this.push[i] = damp(this.push[i]!, to, 7, dt);
    }
    u.shift.value = this.shift;
    u.walk.value = this.walk;
    u.grow.value = this.grow;
    u.flash.value = this.freeze > 0 ? 0.5 * Math.min(1, this.freeze * 2) : 0;
  }
}
