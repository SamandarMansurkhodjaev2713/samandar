import * as T from 'three';
import type { Cut } from './film.ts';

const kinds: Partial<Record<Cut, number>> = { brush: 1, red: 2, flash: 3, iris: 4, label: 5, print: 6, box: 7, shutter: 8 };

/** Склейки, спрятанные в самом фильме: щётка мойки, бок автомата, луч в объектив, круг света, этикетка пластинки. */
export class Veil {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;

  constructor() {
    this.mesh = new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        transparent: true,
        depthFunc: T.AlwaysDepth,
        depthWrite: false,
        vertexShader: `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
        fragmentShader: /* glsl */ `
in vec2 vUv; out vec4 o; uniform float k, t, time, asp; uniform vec3 paint;
float h(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(float x) { float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.), f * f * (3. - 2. * f)); }
void main() {
  vec2 p = vUv; vec3 c = vec3(0.); float a = 0.;
  if (k < 1.5) {
    float w = 1.9, x0 = mix(1.25, -w - .25, t), u = (p.x - x0) / w, spin = time * 5. + t * 26.; float a0 = 0.;
    for (int L = 0; L < 3; L++) {
      float fl = float(L), row = p.y * (46. + fl * 21.) + fl * 7.3, id = floor(row), jag = .045 * (h(id + fl * 31.) - .5) + .02 * sin(spin * 2. + id);
      float in1 = smoothstep(-.02, .015, u + jag - fl * .03) * smoothstep(1.02, .985, u + jag + fl * .03); float an = acos(clamp(1. - 2. * u, -1., 1.)), th = an * 26. + spin * 4. + h(id) * 9. + p.y * 5.;
      float str = floor(th + fl * 3.), f = abs(fract(th) - .5) * 2.; float q = h2(vec2(str, id)); vec3 s = q < .52 ? vec3(.04, .09, .62) : q < .78 ? vec3(.07, .16, .82) : q < .9 ? vec3(.72, .05, .06) : vec3(.80, .84, .92);
      float lum = (.25 + .85 * pow(max(sin(an), 0.), .8)) * (.55 + .45 * (1. - f)) * (.55 + .45 * h2(vec2(id, str + fl))); float cov = in1 * mix(1., step(.25, q), step(1.5, fl) * .0 + .0);
      c = mix(c, s * lum * (1.25 - fl * .22), cov * step(f, .96 - fl * .12)); a0 = max(a0, in1);
    }
    a = a0;
    float drops = step(.9965, h2(floor(vec2(p.x * asp, p.y) * 90. + vec2(time * 60., -time * 90.)))) * smoothstep(.0, .3, t) * smoothstep(1., .7, t); c += drops * .7; a = max(a, drops * .6);
  } else if (k < 2.5) {
    float x0 = mix(1.12, -1.75, t), w = 1.62, u = (p.x - x0) / w; a = smoothstep(-.012, .0, u) * smoothstep(1.012, 1., u);
    float fold = smoothstep(.25, .85, t), z = p.x * 9. * asp + n(p.x * 7.) * 3.; float cloth = .32 + .68 * pow(.5 + .5 * sin(z * 2.4 + .4 * sin(p.y * 2.)), 1.6); float metal = .55 + .5 * exp(-pow((u - .16) * 9., 2.)) + .25 * exp(-pow((u - .8) * 5., 2.));
    c = vec3(.66, .045, .03) * mix(metal, cloth, fold) * (1. - .45 * abs(p.y - .55)); c += vec3(1., .82, .7) * exp(-pow((u - .07) * 60., 2.)) * .5 * (1. - fold);
  } else if (k < 3.5) {
    float e = 1. - abs(t * 2. - 1.); vec2 q = (p - vec2(.84, .93)) * vec2(asp, 1.); float r = length(q); float g = smoothstep(.0, 1., e * 1.35); a = clamp(g * g * (1.6 / (1. + r * 1.6 * (1.2 - e))) , 0., 1.); a = mix(a, 1., smoothstep(.75, .97, e)); c = mix(vec3(1., .86, .66), vec3(1., .98, .94), a);
  } else if (k < 4.5) {
    vec2 q = (p - .5) * vec2(asp, 1.); float r = length(q), m = length(vec2(asp, 1.)) * .55; float R = t < .5 ? mix(m, .30, smoothstep(0., .42, t)) : mix(.30, m, smoothstep(.58, 1., t)); a = smoothstep(R - .012, R + .012, r); float inside = smoothstep(.36, .46, t) * (1. - smoothstep(.54, .64, t));
    float an = atan(q.y, q.x), gr = .5 + .5 * sin(r * 900.), sheen = pow(abs(cos(an - .7 + time * .3)), 24.); vec3 vin = vec3(.012) + sheen * .22 * mix(vec3(.6, .8, 1.), vec3(1., .5, .8), fract(r * 7.)) * (.6 + .4 * gr); vin = mix(vin, vec3(.86, .19, .10), smoothstep(.102, .098, r)); vin = mix(vin, vec3(.02), smoothstep(.008, .006, r));
    c = mix(vec3(0.), vin, step(r, R)); a = max(a, inside);
  } else if (k > 7.5) {
    // рулонная дверь: падает, стукается о пол и поднимается уже в другом месте
    float down = t < .5 ? min(1., (t / .42) * (t / .42)) : 1. - smoothstep(.56, 1., t); if (t > .42 && t < .5) down -= .03 * sin((t - .42) / .08 * 3.1416);
    float s = p.y - (1. - down), row = s * 15., f = fract(row), id = floor(row), an = (f - .52) * 2.3, wear = n(p.x * 9. + id * 7.) * .6 + n(p.x * 140. + id * 31.) * .4;
    float lum = .16 + .30 * max(cos(an + .75), 0.) + .85 * pow(max(cos(an - .55), 0.), 26.) * (.5 + .7 * wear); lum *= smoothstep(0., .10, f) * smoothstep(1., .93, f) * (.72 + .4 * wear) * (1. - .35 * abs(p.x - .42)) * (1. - .45 * smoothstep(.2, 1., p.y));
    c = vec3(.40, .43, .50) * lum; float bar = smoothstep(.058, .054, s); c = mix(c, mix(vec3(.05), vec3(.86, .36, .03), step(.5, fract((p.x * asp - s) * 5.))) * (.45 + .6 * smoothstep(.0, .05, s)), bar); c = mix(c, vec3(.012), smoothstep(.013, .010, s)); a = step(0., s);
  } else if (k > 6.5) {
    // внутри коробки: сперва цвет картона, потом четыре клапана откидываются к краям
    vec2 q = (p - .5) * vec2(asp, 1.); float e = smoothstep(.5, 1., t), R = e * e * 1.02 * max(asp, 1.), m = max(abs(q.x), abs(q.y)), side = step(abs(q.x), abs(q.y)); a = t < .5 ? smoothstep(.0, .42, t) : smoothstep(R - .002, R + .002, m);
    float crease = abs(abs(q.x) - abs(q.y)), sh = mix(.80, 1., side) * (.72 + .28 * smoothstep(0., .5, m - R)) * (.9 + .1 * smoothstep(0., .02, crease)); c = paint * mix(1., sh, smoothstep(.44, .56, t)); c += .10 * exp(-(m - R) * 90.) * step(R, m) * e;
  } else if (k > 5.5) {
    vec2 q = (p - .5) * vec2(asp, 1.); float e = t < .5 ? smoothstep(.0, .46, t) : 1. - smoothstep(.54, 1., t); float w = n(p.x * 5. + time * .6) * .5 + n(p.y * 7. - time * .5 + 9.) * .5, r = length(q) / length(vec2(asp, 1.)) * 1.9 + (w - .5) * .55;
    a = smoothstep(1. - e * 1.55, 1. - e * 1.55 + .14, r); a = max(a, smoothstep(.80, .97, e)); float rimd = exp(-pow((r - (1. - e * 1.55 + .05)) * 16., 2.)); c = vec3(.30, .012, .006) * (.5 + .8 * w) + vec3(1., .30, .16) * rimd * .55 * (1. - smoothstep(.8, 1., e));
  } else {
    float e = t < .5 ? smoothstep(.05, .46, t) : 1. - smoothstep(.56, 1., t); vec2 q = (p - vec2(.5, t < .5 ? .30 : .5)) * vec2(asp, 1.) * vec2(1., mix(2.4, 1., e)); float r = length(q), R = e * length(vec2(asp, 1.)) * 1.15; a = t < .5 ? smoothstep(R + .004, R - .004, r) : e; c = mix(vec3(.86, .19, .10), vec3(.42, .02, .012), smoothstep(.3, .62, t));
  }
  // дверь и круг плотные: пишут глубину, и дымка сцены сквозь них не просвечивает
  if ((k > 7.5 || (k > 3.5 && k < 4.5)) && a < .5) discard;
  o = vec4(c, a);
}`,
        uniforms: { k: { value: 0 }, t: { value: 0 }, time: { value: 0 }, asp: { value: 1 }, paint: { value: new T.Vector3(1, 1, 1) } },
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000;
    this.mesh.visible = false;
  }

  /** цвет коробки изнутри */
  paint(hex: string) {
    const n = parseInt(hex.slice(1), 16);
    (this.mesh.material.uniforms.paint!.value as T.Vector3).set((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  }

  set(cut: Cut, t: number, time: number, asp: number) {
    const k = kinds[cut] ?? 0,
      u = this.mesh.material.uniforms;
    this.mesh.visible = k > 0 && t > 0 && t < 1;
    this.mesh.material.depthWrite = k === 8 || k === 4;
    u.k!.value = k;
    u.t!.value = t;
    u.time!.value = time;
    u.asp!.value = asp;
  }
}
