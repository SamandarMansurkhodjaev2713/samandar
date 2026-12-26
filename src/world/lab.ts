import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { POOL } from './basin.ts';

/** Лист 20 на 25 сантиметров, на верёвке он чуть дальше и чуть меньше. */
export const PAPER = { w: 0.2, h: 0.25, hung: 0.84 };

/** Общее для всей тёмной комнаты: белый свет, вода и место ванночки. */
export const lab = {
  /** 0 красный фонарь, 1 белый свет */
  white: { value: 0 },
  /** где щель двери: на телефоне её не видно, поэтому отражение сдвинуто в кадр */
  slit: { value: 0.48 },
  time: { value: 0 },
  water: { value: null as T.Texture | null },
  /** из мира в оси ванночки: она качается, и вода с дном качаются вместе с ней */
  seat: { value: new T.Matrix4() },
  home: { value: new T.Vector3() },
  /** откуда до куда по экрану разгорается белый свет: под текстом остаётся темно; z: 0 по ширине, 1 по высоте */
  edge: { value: new T.Vector3(-0.3, 0.12, 0) },
  /** тень поднятого листа: место на столе, размер и сила */
  shade: { value: new T.Vector4(0, 0, 0.16, 0) },
  /** лежит ли лист в ванночке: от него тень на дне */
  laid: { value: 0 },
};

/** Что видно в мокром: красный фонарь, холодная щель двери, а на белом свету лампа под потолком. p считаем от середины комнаты. */
const ROOM = /* glsl */ `
uniform float white, slit; uniform vec3 home;
vec3 room(vec3 p, vec3 r) {
  vec3 c = mix(vec3(.10, .006, .003), vec3(.20, .21, .22), white) * smoothstep(-.1, .9, r.y), n = vec3(-.55, .63, -.55), f = vec3(-.4, .491, -.4);
  float t = dot(f - p, n) / dot(r, n);
  if (t > 0.) { float d = length(p + r * t - f); c += vec3(24., 2.6, 1.) * (smoothstep(.066, .05, d) + .03 * exp(-d * d * 60.)) * (1. - white * .9); }
  float q = (-1.38 - p.z) / min(r.z, -.0001);
  if (r.z < 0.) {
    vec3 h = p + r * q; c += vec3(4.6, 7.4, 10.5) * smoothstep(.028, .010, abs(h.x - slit)) * smoothstep(2.05, 1.6, h.y) * step(.02, h.y);
    c += vec3(13., 13.4, 13.6) * white * smoothstep(.52, .50, abs(h.x + .02)) * smoothstep(.014, .007, abs(h.y - .655));
  }
  return c;
}
vec3 show(vec3 c) { c = max(c, 0.); return pow(c / (1. + c * .35), vec3(.4545)); }`;

const WATER = /* glsl */ `
uniform sampler2D water; uniform mat4 seat;
const vec2 POOL = vec2(${POOL.w.toFixed(4)}, ${POOL.d.toFixed(4)});
vec4 wave(vec3 l) { return texture(water, l.xz / POOL + .5); }`;

const SIDE = /* glsl */ `
uniform vec3 edge;
float side(vec3 c) { return smoothstep(edge.x, edge.y, mix(c.x, c.y, edge.z) / c.z); }`;

const bakedVert = /* glsl */ `
uniform mat4 seat; out vec2 vUv; out vec3 vN, vW, vL, vC;
#ifdef FADE
in vec4 color; out float vA;
#endif
void main() {
#ifdef FADE
  vA = color.r * color.a;
#endif
  vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vL = (seat * w).xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w; vC = gl_Position.xyw;
}`;

const bakedFrag = /* glsl */ `
in vec2 vUv; in vec3 vN, vW, vL, vC; out vec4 o; uniform sampler2D map; uniform vec3 tint, dusk, home; uniform float gain; uniform vec4 shade; uniform float white, laid;
#ifdef FADE
in float vA;
#endif
${WATER}${SIDE}
void main() {
  vec2 uv = vUv; vec3 N = normalize(vN), p = vW - home; float glint = 0.;
#ifdef WET
  // дно видно сквозь воду: наклон волны сдвигает его, а гребень собирает свет в зайчик
  vec4 v = wave(vL); float deep = POOL_Y + v.a * .01 - vL.y;
  float under = step(max(abs(vL.x) - .216, abs(vL.z) - .166), 0.) * smoothstep(0., .0025, deep);
  vec2 a = dFdx(vL.xz), b = dFdy(vL.xz), s = v.xy * deep * -.7; float det = a.x * b.y - a.y * b.x;
  if (abs(det) > 1e-12) uv += (dFdx(vUv) * (s.x * b.y - s.y * b.x) + dFdy(vUv) * (a.x * s.y - a.y * s.x)) / det * under * smoothstep(.75, .95, N.y);
  glint = under * clamp(-v.b * .55, -.4, 1.1);
#endif
  vec3 c = textureGrad(map, uv, dFdx(vUv), dFdy(vUv)).rgb;
#ifdef WET
  // под листом и вокруг него тень
  vec2 q = max(abs(vL.xz) - vec2(PAPER_W, PAPER_H), 0.); c *= 1. - .42 * laid * under * exp(-length(q) * 130.);
#endif
  c *= (1. + glint) * gain;
  float dim = 1. - shade.w * exp(-dot(p.xz - shade.xy, p.xz - shade.xy) / (shade.z * shade.z)) * smoothstep(.12, .0, p.y); c *= dim;
  // белый свет без второй карты: запечённая яркость хранит форму и краску, тень и цвет даём заново
  vec3 L = normalize(vec3(.35, 1.45, .25) - p); float lit = .42 + .62 * max(dot(N, L), 0.); float g = pow(max(max(c.r, c.b * .7), 0.), .62); vec3 w = g * mix(dusk, tint, smoothstep(.16, .5, g)) * lit * dim * .86;
  o = vec4(mix(c, w, white * side(vC)), 1.);
#ifdef EDGE
  o.rgb *= smoothstep(-.34, -.08, vC.x / vC.z);
#endif
#ifdef FADE
  o.a = vA;
#endif
}`
  .replace('POOL_Y', POOL.level.toFixed(4))
  .replace('PAPER_W', (PAPER.w / 2 - 0.004).toFixed(4))
  .replace('PAPER_H', (PAPER.h / 2 - 0.004).toFixed(4));

export type LabMaterial = T.ShaderMaterial & { uniforms: { map: T.IUniform<T.Texture | null> } };

const paint = (c: T.ColorRepresentation) => new T.Color(c).convertLinearToSRGB();
/** Запечённый предмет, который умеет белый свет. wet: под ним стоит вода; dusk: цвет тёмных мест, например коричневого стекла. */
export const labBaked = (map: T.IUniform<T.Texture | null>, tint: T.ColorRepresentation, o: { fade?: boolean; edge?: boolean; wet?: boolean; dusk?: T.ColorRepresentation; gain?: number } = {}) => {
  const m = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: bakedVert,
    fragmentShader: bakedFrag,
    transparent: Boolean(o.fade),
    uniforms: { map, tint: { value: paint(tint) }, dusk: { value: paint(o.dusk ?? tint) }, gain: { value: o.gain ?? 1 }, white: lab.white, water: lab.water, seat: lab.seat, home: lab.home, edge: lab.edge, shade: lab.shade, laid: lab.laid },
  });
  m.defines = { ...(o.edge ? { EDGE: 1 } : {}), ...(o.fade ? { FADE: 1 } : {}), ...(o.wet ? { WET: 1 } : {}) };
  return m as unknown as LabMaterial;
};

/** Поверхность воды: сама прозрачная, видно только то, что в ней отразилось. */
export const waterMaterial = () =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
uniform sampler2D water; out vec3 vW, vL;
void main() {
  vec3 p = position; float h = textureLod(water, p.xz / vec2(${POOL.w.toFixed(4)}, ${POOL.d.toFixed(4)}) + .5, 0.).a * .01;
  p.y += h; p.xz *= 1. + max(h, 0.) * 1.2; vL = p; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `
in vec3 vW, vL; out vec4 o; uniform float time; ${WATER}${ROOM}
float rim(vec2 p) { vec2 q = abs(p) - vec2(.215, .165) + .032; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .032; }
void main() {
  vec4 v = wave(vL); vec2 p = vL.xz, s = v.xy; float d = rim(p);
  // мелкая дрожь поверхности и мениск у борта
  vec2 q = p + .011 * vec2(sin(p.y * 47. + time * .7), sin(p.x * 39. - time * .6)); float calm = .0042 * (.55 + .45 * sin(p.x * 21. + time * .35) * sin(p.y * 33. - time * .3));
  s += calm * vec2(sin(q.x * 118. + q.y * 71. + time * 2.3) + .8 * sin(q.y * 163. - q.x * 43. - time * 2.9) + .45 * sin(q.y * 319. + time * 4.1), sin(q.y * 127. - q.x * 82. + time * 2.1) + .8 * sin(q.x * 191. + time * 3.1));
  vec2 out2 = normalize(vec2(sign(p.x) * smoothstep(.183, .215, abs(p.x)) + 1e-5, sign(p.y) * smoothstep(.133, .165, abs(p.y)) + 1e-5));
  s += out2 * smoothstep(-.007, .0, d) * .55;
  vec3 N = normalize(inverse(mat3(seat)) * vec3(-s.x, 1., -s.y)), V = normalize(cameraPosition - vW), R = reflect(-V, N);
  float f = .02 + .98 * pow(1. - clamp(dot(N, V), 0., 1.), 5.);
  vec3 c = show(room(vW - home, R) * f); float l = max(c.r, max(c.g, c.b));
  o = vec4(c, clamp(.035 + f * .5 + l * .8, 0., 1.)) * smoothstep(.0005, -.0012, d);
}`,
    uniforms: { time: lab.time, water: lab.water, seat: lab.seat, home: lab.home, white: lab.white, slit: lab.slit },
  });

/** Бумага. Рисунок проступает по карте проявления, под водой дрожит, на воздухе блестит мокрой плёнкой. */
export const paperMaterial = (map: T.Texture, dev: T.Texture) =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    side: T.DoubleSide,
    vertexShader: /* glsl */ `
uniform mat4 seat; out vec2 vUv; out vec3 vW, vN, vL, vC;
void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vL = (seat * w).xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; vC = gl_Position.xyw; }`,
    fragmentShader: /* glsl */ `
in vec2 vUv; in vec3 vW, vN, vL, vC; out vec4 o; uniform sampler2D map, dev; uniform float fog, wet, time; ${WATER}${ROOM}${SIDE}
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
void main() {
  vec4 v = wave(vL); float under = step(max(abs(vL.x) - .216, abs(vL.z) - .166), 0.) * smoothstep(-.0004, .0012, ${POOL.level.toFixed(4)} + v.a * .01 - vL.y);
  vec2 uv = vUv + v.xy * vec2(-1., 1.) * under * .022;
  float ink = 1. - pow(dot(textureGrad(map, uv, dFdx(vUv), dFdy(vUv)).rgb, vec3(.3, .59, .11)), 1.8), d = texture(dev, vUv).r;
  // тени приходят раньше светов, и пятна идут неровно
  float slow = n(vUv * 5.) * .42 + n(vUv * 14.) * .22 + (1. - ink) * .28, k = smoothstep(slow * .72, slow * .72 + .36, d * 1.06);
  ink = mix(ink * k * k, 1., fog); float paper = .012 + .93 * (1. - ink) * (1. - ink * .15) + (n(vUv * 260.) - .5) * .02;
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), p = vW - home; if (dot(N, V) < 0.) N = -N; if (!gl_FrontFacing) paper = .7;
  vec3 A = vec3(-.4, .491, -.4) - p, B = vec3(.14, .78, .42) - p; float a = dot(A, A), b = dot(B, B);
  float wrap = max(dot(N, A / sqrt(a)) * .7 + .3, 0.) * .26 / (a + .10) + max(dot(N, B / sqrt(b)) * .7 + .3, 0.) * .46 / (b + .20);
  vec3 red = vec3(1., .085, .036) * wrap + vec3(.10, .006, .003), clean = vec3(1., .985, .95) * (.30 + .62 * max(dot(N, normalize(vec3(.35, 1.2, .9) - p)), 0.));
  float s = side(vC); vec3 light = mix(red, clean, white * mix(.25, 1., s)), c = paper * light;
  c *= 1. + under * clamp(-v.b * .5, -.35, 1.) - under * .16;
  // мокрая плёнка: вода сбегает вниз полосами и отражает комнату
  float run = n(vec2(vUv.x * 34., vUv.y * 3. + time * .22)) - .5, w2 = wet * (1. - under); vec3 G = normalize(N + vec3(run * .16, 0., run * .05) * w2), R = reflect(-V, G);
  float f = .025 + .9 * pow(1. - clamp(dot(G, V), 0., 1.), 5.);
  c += room(p, R) * f * w2 * .55 + light * w2 * .05 * smoothstep(.18, .5, run);
  o = vec4(show(c), 1.);
}`,
    uniforms: { map: { value: map }, dev: { value: dev }, fog: { value: 0 }, wet: { value: 0 }, time: lab.time, water: lab.water, seat: lab.seat, home: lab.home, white: lab.white, slit: lab.slit, edge: lab.edge },
  });

/** Номера вершин треугольников, у которых все углы прошли проверку, и всех остальных. Меш при этом один, буферы общие. */
export const split = (m: T.Mesh, test: (x: number, y: number, z: number) => boolean, long = Infinity) => {
  const g = m.geometry as T.BufferGeometry,
    p = g.getAttribute('position'),
    ix = g.getIndex()!,
    v = new T.Vector3(),
    ok = new Uint8Array(p.count),
    xs = new Float32Array(p.count),
    yes: number[] = [],
    no: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
    xs[i] = v.x;
    ok[i] = test(v.x, v.y, v.z) ? 1 : 0;
  }
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i),
      b = ix.getX(i + 1),
      c = ix.getX(i + 2),
      far = Math.max(xs[a]!, xs[b]!, xs[c]!) - Math.min(xs[a]!, xs[b]!, xs[c]!) > long;
    (ok[a] && ok[b] && ok[c] && !far ? yes : no).push(a, b, c);
  }
  return { yes, no };
};

/** Где на столе стоят ванночки: x, z и поворот. */
const TRAYS = [
  [0, 0, 0],
  [0.12, -0.47, 0.03],
  [0.66, -0.46, -0.04],
] as const;
/** Точка дна в осях своей ванночки и сама ванночка. */
const seatOf = (x: number, z: number) => {
  let best = [0, 0, 0, 1] as [number, number, number, number],
    d = Infinity;
  for (const [cx, cz, a] of TRAYS) {
    const q = Math.hypot(x - cx, z - cz);
    if (q >= d) continue;
    d = q;
    const c = Math.cos(a),
      s = Math.sin(a);
    best = [(x - cx) * c - (z - cz) * s, (x - cx) * s + (z - cz) * c, a, cx];
  }
  return best;
};
/** По краю дна у каждой ванночки лежат две грани в одной плоскости, и одна из них чёрная. Красим обе цветом соседнего дна. */
export const mend = (m: T.Mesh, index: number[]) => {
  const src = m.geometry as T.BufferGeometry,
    [P, N, U] = [src.getAttribute('position'), src.getAttribute('normal'), src.getAttribute('uv')],
    v = new T.Vector3(),
    keep: number[] = [],
    bad: number[] = [],
    good: { t: number; p: number[]; uv: number[] }[] = [];
  /** место вершины на дне */
  const at = (i: number) => {
    v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
    return seatOf(v.x, v.z);
  };
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i]!, index[i + 1]!, index[i + 2]!],
      p: number[] = [];
    let y = 0,
      tray = 0;
    for (const k of t) {
      const q = at(k);
      p.push(q[0], q[1]);
      tray = q[3];
      y += v.y / 3;
    }
    const x = Math.abs(p[0]! + p[2]! + p[4]!) / 3,
      z = Math.abs(p[1]! + p[3]! + p[5]!) / 3,
      floor = y > 0.0097 && y < 0.0106,
      inside = Math.max(x - 0.1652, z - 0.1158);
    if (floor && inside > 0 && Math.max(x - 0.1872, z - 0.1385) < 0) {
      bad.push(...t);
      continue;
    }
    keep.push(...t);
    const area = Math.abs((p[2]! - p[0]!) * (p[5]! - p[1]!) - (p[4]! - p[0]!) * (p[3]! - p[1]!)) / 2;
    if (floor && inside < 0 && area > 1e-4) good.push({ t: tray, p, uv: t.flatMap((k) => [U.getX(k), U.getY(k)]) });
  }
  const n = P.count,
    extra = bad.length,
    pos = new Float32Array((n + extra) * 3),
    nor = new Float32Array((n + extra) * 3),
    uv = new Float32Array((n + extra) * 2);
  const put = (o: number, i: number) => {
    v.fromBufferAttribute(P, i).toArray(pos, o * 3);
    v.fromBufferAttribute(N, i).toArray(nor, o * 3);
    uv[o * 2] = U.getX(i);
    uv[o * 2 + 1] = U.getY(i);
  };
  for (let i = 0; i < n; i++) put(i, i);
  for (let i = 0; i < extra; i += 3) {
    const q = [at(bad[i]!), at(bad[i + 1]!), at(bad[i + 2]!)],
      x = (q[0]![0] + q[1]![0] + q[2]![0]) / 3,
      z = (q[0]![1] + q[1]![1] + q[2]![1]) / 3;
    let g = good[0],
      d = Infinity;
    for (const k of good) {
      const e = k.t === q[0]![3] ? ((k.p[0]! + k.p[2]! + k.p[4]!) / 3 - x) ** 2 + ((k.p[1]! + k.p[3]! + k.p[5]!) / 3 - z) ** 2 : 9;
      if (e < d) [d, g] = [e, k];
    }
    for (let k = 0; k < 3; k++) {
      const o = n + i + k;
      put(o, bad[i + k]!);
      keep.push(o);
      if (!g) continue;
      // та же точка, но чуть ближе к середине дна, в развёртке большого треугольника
      const [ax, az, bx, bz, cx, cz] = g.p as [number, number, number, number, number, number],
        px = Math.max(-0.158, Math.min(0.158, q[k]![0])) - ax,
        pz = Math.max(-0.108, Math.min(0.108, q[k]![1])) - az,
        w = (bx - ax) * (cz - az) - (cx - ax) * (bz - az),
        a = (px * (cz - az) - (cx - ax) * pz) / w,
        b = ((bx - ax) * pz - px * (bz - az)) / w;
      for (const h of [0, 1]) uv[o * 2 + h] = g.uv[h]! + a * (g.uv[2 + h]! - g.uv[h]!) + b * (g.uv[4 + h]! - g.uv[h]!);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(keep);
  return g;
};

/** Кусок меша отдельной лёгкой геометрией в метрах: его можно ставить в другие места. */
export const lift = (m: T.Mesh, index: number[]) => {
  const src = m.geometry as T.BufferGeometry,
    p = src.getAttribute('position'),
    n = src.getAttribute('normal'),
    u = src.getAttribute('uv'),
    at = new Map<number, number>(),
    pos: number[] = [],
    nor: number[] = [],
    uv: number[] = [],
    v = new T.Vector3();
  const ix = index.map((i) => {
    let k = at.get(i);
    if (k === undefined) {
      at.set(i, (k = at.size));
      pos.push(...v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).toArray());
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(u.getX(i), u.getY(i));
    }
    return k;
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return g;
};

/** Ближняя верёвка с парами прищепок: деревянные прищепки сняты с модели, верёвка тоже. */
export const ropeGeometry = (dark: T.Mesh, rope: { y: number; z: number; step: number; from: number; pairs: number }) => {
  const near = (x: number) => (a: number, y: number, z: number) => Math.abs(a - x) < 0.02 && y > 0.4 && y < 0.49 && z < -0.765 && z > -0.8,
    pegs = [0.184, 0.296].map((x) => lift(dark, split(dark, near(x), 0.03).yes)),
    all = split(dark, (_, y, z) => y > 0.44 && y < 0.51 && z < -0.77 && z > -0.79).yes,
    thin = lift(dark, all);
  // у верёвки длинные треугольники, у прищепок и листов короткие
  const p = thin.getAttribute('position'),
    ix: number[] = [],
    old = thin.getIndex()!;
  for (let i = 0; i < old.count; i += 3) {
    const t = [old.getX(i), old.getX(i + 1), old.getX(i + 2)],
      xs = t.map((k) => p.getX(k));
    if (Math.max(...xs) - Math.min(...xs) > 0.05) ix.push(...t);
  }
  thin.setIndex(ix);
  for (let i = 0; i < p.count; i++) p.setY(i, 0.451 + (p.getY(i) - 0.451) * 0.25);
  const out = [thin.translate(0, rope.y - 0.451, rope.z + 0.78)];
  for (let i = 0; i < rope.pairs; i++) for (const g of pegs) out.push(g.clone().translate(rope.from + rope.step * i - 0.24, rope.y - 0.451 - 0.003, rope.z + 0.78));
  return mergeGeometries(out);
};

/** Шнурок выключателя: цепочка из шариков и янтарная капля. Качается от руки. */
export class Cord {
  readonly group = new T.Group();
  readonly knob = new T.Vector3();
  /** натянут рукой вниз, метры */
  pull = 0;
  private a = 0;
  private v = 0;
  private drop = 0;
  private readonly high: number;
  private readonly glow: T.IUniform<number>;

  constructor(x: number, y: number, z: number) {
    const top = 0.95,
      ball = new T.SphereGeometry(0.0019, 6, 4),
      list: T.BufferGeometry[] = [],
      paint = (g: T.BufferGeometry, k: number) => {
        g.setAttribute('kind', new T.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(k), 1));
        g.deleteAttribute('uv');
        return g;
      };
    this.high = top - y;
    for (let s = 0.024; s < this.high; s += 0.0052) list.push(paint(ball.clone().translate(0, -this.high + s, 0), 0));
    const line = [
      [0, 0.03],
      [0.0034, 0.0295],
      [0.0042, 0.026],
      [0.0036, 0.0232],
      [0.0058, 0.02],
      [0.0096, 0.012],
      [0.0112, 0.003],
      [0.0104, -0.0055],
      [0.0072, -0.0118],
      [0.003, -0.0146],
      [0, -0.015],
    ].map(([r, h]) => new T.Vector2(r, h! - this.high));
    list.push(paint(new T.LatheGeometry(line.reverse(), 28), 1));
    const m = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      vertexShader: `in float kind; out vec3 vW, vN; out float vK; void main() { vK = kind; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `in vec3 vW, vN; in float vK; out vec4 o; uniform float glow; ${ROOM}
void main() {
  vec3 p = vW - home, N = normalize(vN), V = normalize(cameraPosition - vW), A = normalize(vec3(-.4, .491, -.4) - p), R = reflect(-V, N);
  float f = mix(.55, .05, vK) + (1. - mix(.55, .05, vK)) * pow(1. - clamp(dot(N, V), 0., 1.), 5.), l = max(dot(N, A) * .7 + .3, 0.);
  vec3 body = mix(vec3(.30, .29, .27), vec3(.95, .34, .05), vK), light = mix(vec3(.75, .07, .03) * l + vec3(.05, .004, .002), vec3(.75) * (.4 + .6 * max(N.y, 0.)), white);
  // янтарь: чем толще, тем гуще цвет; свет собирается у дальнего от фонаря бока, спереди остаётся острый блик
  float thick = clamp(dot(N, V), 0., 1.), far = clamp(dot(N, normalize(vec3(.45, -.8, .35))) * .5 + .5, 0., 1.);
  vec3 gold = exp(-thick * vec3(.35, 1.5, 4.2)) * vec3(2.3, 1.5, .8) * glow * (.12 + 1.5 * far * far * far);
  vec3 c = mix(body * light, gold + body * light * .12, vK) + room(p, R) * f * .8;
  c += vK * mix(vec3(2.4, .9, .5), vec3(2.6), white) * (smoothstep(.955, .985, dot(R, A)) + .5 * smoothstep(.93, .99, dot(R, normalize(vec3(.5, .35, .6)))) * glow);
  o = vec4(show(c), 1.);
}`,
      uniforms: { white: lab.white, home: lab.home, glow: (this.glow = { value: 0.3 }) },
    });
    this.group.add(new T.Mesh(mergeGeometries(list), m));
    this.group.position.set(x, top, z);
  }

  push(v: number) {
    this.v += v;
  }

  update(dt: number, time: number, hot: boolean, still: boolean) {
    this.v += (-24 * this.a - 0.9 * this.v + (still ? 0 : Math.sin(time * 0.7) * 0.02)) * dt;
    this.a = Math.max(-0.35, Math.min(0.35, this.a + this.v * dt));
    this.drop += (this.pull - this.drop) * (1 - Math.exp(-dt * 26));
    this.glow.value += ((hot ? 0.75 : 0.3) * (1 - lab.white.value * 0.7) - this.glow.value) * (1 - Math.exp(-dt * 10));
    const g = this.group;
    g.rotation.z = this.a;
    g.position.y = 0.95 - this.drop;
    this.knob.set(g.position.x + Math.sin(this.a) * this.high, g.position.y - Math.cos(this.a) * this.high, g.position.z);
  }
}

/** Капли с поднятого листа: падают в ванночку и будят воду. */
export class Drops {
  readonly points: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  /** капля долетела */
  land: (x: number, z: number) => void = () => {};
  private readonly list = Array.from({ length: 14 }, () => ({ x: 0, y: -1, z: 0, v: 0, floor: 0, wait: -1 }));
  private readonly pos = new Float32Array(14 * 3).fill(-9);
  private next = 0;

  constructor() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage));
    this.points = new T.Points(
      g,
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float size; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = size * projectionMatrix[1][1] * .5 * .0075 / gl_Position.w; }`,
        fragmentShader: `uniform float white; out vec4 o; void main() { vec2 p = (gl_PointCoord - .5) * 2.; p.x *= 1.9; float d = length(p * vec2(1., 1. + .35 * p.y)); if (d > 1.) discard; float s = smoothstep(.42, .1, length(p - vec2(-.3, -.35))); vec3 c = mix(vec3(.62, .08, .04), vec3(.75, .78, .8), white); o = vec4(c * (.35 + .5 * d) + s, .35 + .5 * d * d + s); }`,
        uniforms: { size: { value: 900 }, white: lab.white },
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
  }

  set size(px: number) {
    this.points.material.uniforms.size!.value = px;
  }

  shed(x: number, y: number, z: number, wait = 0, floor: number = POOL.level) {
    Object.assign(this.list[this.next++ % this.list.length]!, { x, y, z, v: 0, floor, wait });
  }

  update(dt: number) {
    let any = false;
    this.list.forEach((d, i) => {
      if (d.y > d.floor) {
        any = true;
        if (d.wait > 0) d.wait -= dt;
        else {
          d.v += 9.81 * dt;
          d.y -= d.v * dt;
          if (d.y <= d.floor) {
            this.land(d.x, d.z);
            d.y = -1;
          }
        }
      }
      const off = d.wait > 0 || d.y <= d.floor;
      this.pos[i * 3] = d.x;
      this.pos[i * 3 + 1] = off ? -9 : d.y;
      this.pos[i * 3 + 2] = d.z;
    });
    this.points.visible = any;
    if (any) this.points.geometry.getAttribute('position').needsUpdate = true;
  }
}
