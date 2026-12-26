import * as T from 'three';

/** Всё в мире рисуется сразу в цвете показа: свет уже проявлен при запекании, поэтому цель кадра восьмибитная. */
export interface Quality {
  phone: boolean;
  /** вертикальный экран: другой план дома и другие кадры */
  tall: boolean;
  dpr: number;
  samples: number;
  mirror: number;
  steps: number;
}

export const pass = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const down = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D map; uniform vec2 px; uniform float cut;
vec3 s(vec2 d) { return texture(map, vUv + d * px).rgb; }
void main() {
  vec3 c = s(vec2(0.)) * 4. + s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.));
  c /= 8.;
  if (cut > 0.) { float m = max(c.r, max(c.g, c.b)); c *= smoothstep(cut, 1., m); }
  o = vec4(c, 1.);
}`;

const up = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D map; uniform vec2 px; uniform float gain;
vec3 s(vec2 d) { return texture(map, vUv + d * px).rgb; }
void main() {
  vec3 c = s(vec2(-2., 0.)) + s(vec2(2., 0.)) + s(vec2(0., -2.)) + s(vec2(0., 2.));
  c += 2. * (s(vec2(-1., 1.)) + s(vec2(1., 1.)) + s(vec2(-1., -1.)) + s(vec2(1., -1.)));
  o = vec4(c / 12. * gain, 1.);
}`;

const final = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D map, bloom, air; uniform float airOn; uniform vec2 px, sweep; uniform float time, glow, dark, flash, film, filmMix, red;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 look(vec3 c, float n) {
  float l = dot(c, vec3(.3, .59, .11));
  if (n < .5) return mix(vec3(l), c, .72) * vec3(1.08, 1., .84) + vec3(.03, .012, 0.);
  if (n < 1.5) return vec3(smoothstep(.02, .92, l) * 1.04);
  if (n < 2.5) return mix(vec3(l), c, 1.35) * vec3(.92, 1.03, 1.12) + vec3(0., .015, .05) * (1. - l);
  if (n < 3.5) return pow(c, vec3(.82, .95, 1.12)) * vec3(1.1, .94, .86);
  return mix(vec3(l), c, .4) * vec3(.86, 1.05, .9) + vec3(.02, .05, .02);
}
void main() {
  vec2 v = vUv; vec3 c;
  if (dot(sweep, sweep) > 1e-7) {
    float j = h(gl_FragCoord.xy) - .5; c = vec3(0.);
    for (int i = 0; i < 7; i++) c += texture(map, v + sweep * ((float(i) + j) / 6. - .5)).rgb;
    c /= 7.;
  } else c = texture(map, v).rgb;
  vec3 b = texture(bloom, v).rgb * glow;
  if (airOn > 0.) { vec2 e = 1. / vec2(textureSize(air, 0)); vec3 a = (texture(air, v + e * vec2(.7, .3)).rgb + texture(air, v + e * vec2(-.7, -.3)).rgb + texture(air, v + e * vec2(-.3, .7)).rgb + texture(air, v + e * vec2(.3, -.7)).rgb) * .25; c = 1. - (1. - c) * (1. - a * airOn); }
  c = 1. - (1. - c) * (1. - clamp(b, 0., 1.));
  vec2 q = v - .5; q.x *= .9; float r = dot(q, q);
  c *= 1. - smoothstep(.12, .62, r) * .55;
  if (filmMix > 0.) {
    vec3 f = look(c, film); float leak = smoothstep(.55, 0., length((v - vec2(1.02, .25 + .1 * sin(time * .4))) * vec2(1., .7)));
    f += vec3(.9, .28, .06) * leak * .55; c = mix(c, f, filmMix);
  }
  c = mix(c, vec3(dot(c, vec3(.5, .4, .1)) * 1.15, c.gb * .06), red);
  float g = h(gl_FragCoord.xy + fract(time) * 517.) - .5;
  c += g * (.020 + .030 * filmMix) * (1. - .6 * c);
  c = c * (1. - dark) + flash * vec3(1., .98, .94);
  o = vec4(c, 1.);
}`;

const makePass = (frag: string, uniforms: Record<string, T.IUniform>) =>
  new T.RawShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: `precision highp float; in vec3 position; in vec2 uv; ${pass}`,
    fragmentShader: frag,
    uniforms,
    depthTest: false,
    depthWrite: false,
  });

export class Gl {
  readonly renderer: T.WebGLRenderer;
  readonly q: Quality;
  readonly look = { dark: 1, flash: 0, film: 0, filmMix: 0, red: 0, glow: 0.5, sweep: new T.Vector2() };
  width = 1;
  height = 1;
  main!: T.WebGLRenderTarget;
  private chain: T.WebGLRenderTarget[] = [];
  private readonly quad = new T.Mesh(new T.PlaneGeometry(2, 2));
  private readonly flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly downM: T.RawShaderMaterial;
  private readonly upM: T.RawShaderMaterial;
  private readonly finalM: T.RawShaderMaterial;

  constructor(canvas: HTMLCanvasElement, q: Quality) {
    this.q = q;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
    this.renderer.outputColorSpace = T.LinearSRGBColorSpace;
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    const v2 = () => new T.Vector2();
    this.downM = makePass(down, { map: { value: null }, px: { value: v2() }, cut: { value: 0 } });
    this.upM = makePass(up, { map: { value: null }, px: { value: v2() }, gain: { value: 1 } });
    this.upM.blending = T.AdditiveBlending;
    this.upM.transparent = true;
    this.finalM = makePass(final, {
      map: { value: null },
      bloom: { value: null },
      px: { value: v2() },
      sweep: { value: this.look.sweep },
      time: { value: 0 },
      glow: { value: 0 },
      dark: { value: 1 },
      flash: { value: 0 },
      film: { value: 0 },
      filmMix: { value: 0 },
      red: { value: 0 },
      air: { value: null },
      airOn: { value: 0 },
    });
    this.quad.frustumCulled = false;
  }

  resize(w: number, h: number, dpr = this.q.dpr) {
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const W = Math.round(w * dpr),
      H = Math.round(h * dpr);
    this.main?.dispose();
    this.chain.forEach((r) => r.dispose());
    this.main = new T.WebGLRenderTarget(W, H, { samples: this.q.samples, type: T.UnsignedByteType, depthTexture: new T.DepthTexture(W, H, T.UnsignedIntType) });
    this.chain = [];
    for (let i = 1, x = W >> 1, y = H >> 1; i < 6 && Math.min(x, y) > 8; i++, x >>= 1, y >>= 1) this.chain.push(new T.WebGLRenderTarget(x, y, { depthBuffer: false, type: T.UnsignedByteType }));
  }

  get pixels() {
    return this.main.width * this.main.height;
  }

  blit(m: T.RawShaderMaterial, to: T.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.flat);
  }

  render(scene: T.Scene, camera: T.Camera, time: number, air?: { target: T.WebGLRenderTarget; draw: () => void } | null) {
    const r = this.renderer,
      l = this.look;
    r.setRenderTarget(this.main);
    r.clear();
    r.render(scene, camera);
    air?.draw();
    let src: T.WebGLRenderTarget = this.main;
    const d = this.downM.uniforms,
      u = this.upM.uniforms,
      f = this.finalM.uniforms;
    this.chain.forEach((t, i) => {
      d.map!.value = src.texture;
      d.px!.value.set(1 / src.width, 1 / src.height);
      d.cut!.value = i ? 0 : 0.86;
      this.blit(this.downM, t);
      src = t;
    });
    for (let i = this.chain.length - 1; i > 0; i--) {
      const a = this.chain[i]!,
        b = this.chain[i - 1]!;
      u.map!.value = a.texture;
      u.px!.value.set(1 / a.width, 1 / a.height);
      u.gain!.value = 0.62;
      this.blit(this.upM, b);
    }
    f.map!.value = this.main.texture;
    f.bloom!.value = this.chain[0]?.texture ?? null;
    f.air!.value = air?.target.texture ?? null;
    f.airOn!.value = air ? 1 : 0;
    f.time!.value = time;
    f.glow!.value = l.glow;
    f.dark!.value = l.dark;
    f.flash!.value = l.flash;
    f.film!.value = l.film;
    f.filmMix!.value = l.filmMix;
    f.red!.value = l.red;
    this.blit(this.finalM, null);
  }
}
