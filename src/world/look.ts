import * as T from 'three';

/** Общее для всех голограмм: время, шаг линий в точках экрана, высота кадра и рука гостя. */
export const holo = {
  time: { value: 0 },
  /** сколько точек экрана приходится на одну линию */
  pitch: { value: 3.6 },
  /** 0..1 линии редеют, как вязка, которую распустили */
  weave: { value: 0 },
  /** высота кадра в точках: от неё зависит размер частиц */
  tall: { value: 800 },
  /** софит гостя: точка в мире и сила */
  lamp: { value: new T.Vector4(0, -99, 0, 0) },
  /** вдох -1..1, моргание 0..1, удар музыки 0..1: у всех фигур одно на всех, потому что это один человек */
  life: { value: new T.Vector4() },
  /** тело чуть отстаёт от камеры, метры */
  drag: { value: new T.Vector3() },
};

/** Своё у каждой фигуры. Одни и те же значения читают все её проходы. */
export const own = (lines: number) => ({
  ...holo,
  seed: { value: Math.random() * 10 },
  lines: { value: lines },
  /** 0 нет никого, 1 стоит целиком */
  solve: { value: 1 },
  glitch: { value: 0 },
  beat: { value: 0 },
  /** касание: точка в мире и сколько секунд прошло */
  wave: { value: new T.Vector4(0, -99, 0, 99) },
  /** разлёт на частицы, 0..1 */
  burst: { value: 0 },
  /** откуда собираются частицы */
  root: { value: new T.Vector3() },
  /** 0..1 внимание: фигура светится сильнее */
  warm: { value: 0 },
  key: { value: new T.Vector3(-0.8, 0.5, 0.34) },
  /** второй свет сбоку и его цвет: берём от сцены, где стоит фигура */
  side: { value: new T.Vector3(0.95, 0.12, -0.12) },
  tint: { value: new T.Color(0.1, 0.16, 0.3) },
  /** поза покоя: из сжатых координат в метры */
  rest: { value: new T.Vector4(0, 0, 0, 1) },
  /** куда смотрят зрачки */
  eye: { value: new T.Vector2() },
  /** 0 ещё в общем месте, 1 на своей метке: так из одного выходят пятеро */
  go: { value: 1 },
  from: { value: new T.Vector3() },
  /** высота мысли, метры: полоса идёт по телу */
  idea: { value: -1 },
  squint: { value: 0 },
  /** свет своего прибора: точка в мире и спад, цвет */
  prop: { value: new T.Vector4(0, 0, 0, 2) },
  propC: { value: new T.Vector3() },
  /** откуда светит настоящий луч сцены: тёплая кромка */
  kick: { value: new T.Vector3(0.41, 0.33, -0.85) },
  /** насколько тело слушается отставания */
  loose: { value: 1 },
  /** плотность стекла между линиями: на красном занавесе выше, иначе синее с красным даёт сиреневую грязь */
  dense: { value: 0.72 },
  /** краска художника: докуда стекла 0..1 и сколько её осталось 0..1 */
  paint: { value: new T.Vector2() },
  /** рост фигуры в мире */
  size: { value: 1 },
  /** тёплые следы от руки: точка в мире и жар */
  mark: { value: Array.from({ length: 6 }, () => new T.Vector4(0, -99, 0, 0)) },
  /** поворот двенадцати поясов тела вокруг оси таз-шея */
  tw: { value: new Float32Array(12) },
  axis: { value: new T.Vector4() },
  /** высоты: подошвы, таз, шея */
  foot: { value: new T.Vector3(0, 0.96, 1.5) },
});
export type Own = ReturnType<typeof own>;

const noise = /* glsl */ `
float sq(float x) { return x * x; }
float h1(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`;

/** Волна от касания бежит по телу полтора метра в секунду и гаснет. */
const touch = /* glsl */ `
uniform vec4 wave;
float ripple(vec3 p) { float t = wave.w; if (t > 2.6) return 0.; float d = distance(p, wave.xyz) - t * 1.5; return sin(d * 26.) * exp(-d * d * 22.) * exp(-t * 1.25); }`;

/** Рука гостя: следы греют линии, а тело скручивается, как стопка пластинок. Отражение в полу рисуется перевёрнутым, поэтому высоту берём со знаком. */
const guest = /* glsl */ `
uniform vec4 mark[6], axis; uniform vec3 foot; uniform float tw[12], size;
float heat(vec3 p) { float s = 0.; for (int i = 0; i < 6; i++) { vec3 d = (p - mark[i].xyz) / size; s += mark[i].w * exp(-dot(d, d) * 70.); } return min(s, 1.); }
void twist(inout vec3 p, inout vec3 n, float up) {
  float y = p.y * up - foot.x, s = clamp(y / (1.9 * size), 0., 1.), f = s * 11.; int i = int(min(f, 10.));
  float a = mix(tw[i], tw[i + 1], f - float(i)); mat2 m = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec2 c = mix(axis.xy, axis.zw, clamp((y - foot.y) / max(foot.z - foot.y, .1), -.3, 1.2)); p.xz = c + m * (p.xz - c); n.xz = m * n.xz;
}`;

/** Общее движение тела: вдох, отставание от камеры и дорога от общего места к своей метке, полоса за полосой. */
const move = /* glsl */ `
uniform float time, seed, glitch, solve, burst, go, loose; uniform vec4 rest, life; uniform vec3 from, drag; out float vGo;
vec4 place(vec4 w, vec3 n, float y, float k) {
  float up = clamp(y / 1.85, 0., 1.), row = floor(y * 30.), x = position.x * rest.w + rest.x;
  w.xyz += n * smoothstep(1.02, 1.28, y) * smoothstep(1.55, 1.42, y) * smoothstep(.20, .14, abs(x)) * life.x * .008 * k;
  w.xyz += drag * vec3(up * up, up, up * up) * loose * k; w.y -= life.z * .012 * up * k * loose;
  float late = .42 * up + .18 * h1(row * 1.7 + seed), s = smoothstep(0., 1., clamp(go * 1.6 - late, 0., 1.)); vGo = s;
  w.xyz += from * (1. - s) + vec3(0., .10 * (h1(row) - .3), .30 * (h1(row + 3.) - .5)) * sin(3.1416 * s); return w;
}`;

const skin = /* glsl */ `
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>`;

const vert = /* glsl */ `
in vec2 uv1, uv2; in vec4 color; out vec2 vL, vM, vA, vU, vH; out vec3 vN, vW, vP, vF; invariant gl_Position;
#include <common>
#include <skinning_pars_vertex>
${noise}${touch}${move}${guest}
void main() {${skin}
  float band = floor(uv1.x * 9. + time * 2.), tick = floor(time * 11. + seed * 7.), g = step(.9994 - glitch * .25, h1(tick + band * 3.1 + seed));
  vec4 w = modelMatrix * vec4(transformed, 1.); float k = length(modelMatrix[0].xyz) / rest.w; vN = normalize(mat3(modelMatrix) * objectNormal); w = place(w, vN, uv1.x, k);
  w.x += (h1(band + tick) - .5) * mix(.05, .14, glitch * 2.) * g * k;
  w.xyz += vN * k * (ripple(w.xyz) * .035 + burst * .10 * (h1(floor(uv1.y * 24.) + seed) - .2));
  float up = sign(modelMatrix[1].y); vec3 q = vec3(w.x, w.y * up, w.z); vH = vec2(heat(q), (q.x + q.z * .6) / size); w.xyz += vN * vH.x * .014 * size; twist(w.xyz, vN, up);
  vF = position * rest.w + rest.xyz; vL = uv1; vM = uv2; vA = color.ra; vU = uv; vW = w.xyz; vec4 v = viewMatrix * w; vP = v.xyz; gl_Position = projectionMatrix * v;
}`;

/** Гравюра светом: линия толще там, где светло, и тоньше в тени. Поэтому читаются лицо, складки и руки. */
const line = /* glsl */ `
/** точная доля точки шириной w под штрихом полушириной e: тон не плывёт от расстояния */
float cov(float d, float e, float w) { return clamp((min(d + .5 * w, e) - max(d - .5 * w, -e)) / w, 0., 1.); }
/** порядок спектра на канавках: синий, зелёный, янтарный и темнота. Без розового */
vec3 order(float x) { float t = fract(x) * 1.7; return clamp(1. - abs(vec3(t - 1.15, t - .90, t - .45)) * vec3(2., 1.6, 2.2), 0., 1.); }`;

const frag = /* glsl */ `
in vec2 vL, vM, vA, vU, vH; in vec3 vN, vW, vP, vF; in float vGo; out vec4 o;
uniform float time, seed, lines, pitch, solve, beat, burst, warm, idea, squint, weave, dense; uniform vec4 lamp, prop, life; uniform vec3 key, side, tint, kick, propC; uniform vec2 eye, paint;
${noise}${touch}${line}
vec3 enc(vec3 v) { return pow(clamp(v, 0., 1.), vec3(.4545)); }
void main() {
  // отражение в полу рисуется перевёрнутым миром: свет считаем в настоящем
  float fl = vW.y < 0. ? -1. : 1.; vec3 W = vec3(vW.x, vW.y * fl, vW.z), N = normalize(vN) * vec3(1., fl, 1.), V = normalize(vec3(cameraPosition.x, cameraPosition.y * fl, cameraPosition.z) - W), L = normalize(key);
#ifdef BACK
  N = -N;
#endif
  float cut = h2(vec2(floor(vL.y * lines), seed)) * .10 + vL.x / 1.85 * .90, edge = 0.;
  if (solve < 1. || burst > 0.) { float q = burst > 0. ? h2(vec2(floor(vL.y * lines), floor(atan(N.x, N.z) * 3.) + seed)) : cut; if (burst > 0. ? q < burst * 1.15 : q > solve * 1.12) discard; edge = burst > 0. ? burst : smoothstep(.12, 0., solve * 1.12 - cut); }
#ifdef DEPTH
  if (vGo >= .999) { o = vec4(0.); return; }
#endif
  // свет: рисующий, отсвет сбоку, свой прибор, луч сцены со спины, софит гостя
  float ao = pow(max(vA.x, 0.), 2.2), nv = clamp(dot(N, V), 0., 1.), nl = clamp(dot(N, L), 0., 1.) * ao, n2 = pow(clamp(dot(N, normalize(side)), 0., 1.), 1.4) * ao, rim = pow(1. - nv, 3.), wv = ripple(W);
  vec3 P = prop.xyz - W, G = lamp.xyz - W; float pd = dot(P, P) + 1e-4, gd = dot(G, G) + 1e-4; G /= sqrt(gd);
  float pl = max(dot(N, P / sqrt(pd)) * .8 + .2, 0.) / (1. + pd * prop.w), pw = max(propC.r, max(propC.g, propC.b)), bk = sq(1. - nv) * max(dot(N, kick), 0.), gl = lamp.w * 1.6 * max(dot(N, G), 0.) / (1. + gd * 1.2);
  float c = lines * (vL.y - vH.x / 61. * (.9 + .8 * sin(vH.y * 61. + vL.y * 23. - time * 8.) + .5 * sin(vH.y * 97. - vL.y * 40. + time * 11.)) + wv * .013);
  vec3 px = dFdx(vP), py = dFdy(vP); vec2 g = vec2(dFdx(c), dFdy(c)); float a = dot(px, px), b = dot(px, py), e = dot(py, py), grad = sqrt(max(0., e * g.x * g.x - 2. * b * g.x * g.y + a * g.y * g.y) / max(a * e - b * b, 1e-14)), mm = length(fwidth(vF)) * .7;
#ifdef RINGS
  float fine = 1., q = vM.x;
#else
  float fine = clamp(max(vM.x, max(gl * 1.2, vH.x)), 0., 1.), q = 0.;
#endif
  // густота: на лице и под рукой линии раздваиваются, но не чаще одной на 2,8 точки
  float w = max(length(g), 1e-5), lod = log2(max(w * max(2.8, pitch * mix(1., .58, fine)), 1.)) + weave * 2.6;
#ifdef BACK
  lod += 1.; w *= 4.;
#endif
  float st = exp2(floor(lod)), odd = 1. - smoothstep(.08, .92, fract(lod)), pr = 2. * st, keep = 1.;
#ifdef RINGS
  float m = mod(floor(c / st + .5) * st, 4.); keep = (m < .5 ? 1. : abs(m - 2.) < .5 ? 1. - smoothstep(.66, .92, q) : 1. - smoothstep(.30, .62, q)) * vA.y; nl += beat * .5 * exp(-sq((fract(q * 2. - time * .35) - .5) * 5.)) * step(.001, q);
#endif
  // тон: сумма света сжата плечом, поэтому лицо и грудь не выбиваются в белое
  float body = .05 + nl * 1.05 + n2 * .22 + .16 * vU.x + .10 * vM.x * (1. - step(.001, q)) + rim * .14 * ao + pl * pw * .55 + bk * .45 + gl * .6 + warm * .08;
  // волосы темнее лица, иначе причёска читается полосатой шапкой
  body *= 1. - .45 * smoothstep(1.66, 1.72, vL.x) * (1. - smoothstep(.05, .45, vM.x)) * (1. - step(.001, q));
  float T = smoothstep(.05, .94, 1. - exp(-1.5 * max(body, 0.))), th = exp(-sq((vL.x - idea) / .055));
  float thick = mix(mix(.045, .36, T), .15, step(.001, q)) + th * .16; if (vGo < .999) thick = max(thick, .16);
  thick = clamp(thick + wv * .14 + vH.x * .10 + edge * .2, .03, .46);
  float hf = 2. * thick * st / (1. + odd) * mix(1., min(1., grad / lines), .7), de = abs(c - floor(c / pr + .5) * pr), dd = abs(c - (floor(c / pr) + .5) * pr), ln = min(1., cov(de, hf, w) + cov(dd, hf * odd, w)) * keep;
  if (vGo < .999 && ln < .35) discard;
#ifdef SILVER
  vec3 lo = vec3(.06, .11, .30), mid = vec3(.50, .68, 1.), hi = vec3(1., .985, .96), g0 = vec3(.003, .004, .007), g1 = vec3(.05, .07, .11);
#else
  vec3 lo = vec3(.02, .05, .42), mid = vec3(.05, .42, 1.), hi = vec3(1., .965, .90), g0 = vec3(.0012, .0025, .015), g1 = vec3(.008, .050, .22);
#endif
  vec3 ink = mix(mix(lo, mid, smoothstep(0., .45, T)), hi, smoothstep(.50, 1., T)) * mix(.32, 1., T);
  // канавки под светом расходятся в спектр, как на пластинке: стоит всё, и цвет стоит
  vec3 D = vec3(0., 1., 0.) - N * N.y; D /= max(length(D), .05); float u = dot(D, normalize(mix(L, G, .6 * clamp(lamp.w, 0., 1.)) + 1e-4) + V);
  ink = mix(ink, order(u * 1.3 + .1) * (.35 + 1.1 * T), clamp(.04 + .35 * gl + .40 * rim, 0., .42) * (1. - .7 * fine));
  // краска художника стекает сверху вниз потёками
  float pt = paint.y * smoothstep(0., .10, paint.x * 1.25 - (1. - vL.x / 1.9) - .14 * h1(floor(vU.y * 36.) + seed));
  ink = mix(ink, mix(mix(vec3(.30, .012, .006), vec3(1., .15, .05), smoothstep(0., .5, T)), hi, smoothstep(.6, 1., T)) * mix(.4, 1., T), pt);
  ink = mix(ink, vec3(1., .40, .14), th * .85);
  float coral = clamp(vM.y, 0., 1.);
  vec3 lit = mix(ink, tint * (.35 + T), n2 * .5 * (1. - nl)) * (1. - coral * .85) + vec3(1., .085, .035) * coral * (.35 + T) + propC * pl * .8 + vec3(1., .72, .42) * bk * 1.1;
  lit *= 1.08 + warm * .25 + max(wv, 0.) * 2. + th * .6 + .4 * smoothstep(.985, 1., sin(W.y * 1.7 - time * 1.5 + seed)); lit += vec3(1., .5, .28) * edge * 1.6;
  // след руки: белый в центре, дальше коралл наушников
  lit = mix(lit, mix(vec3(1., .30, .08), hi, smoothstep(.6, 1., vH.x)) * (.55 + T * .6 + vH.x * .7), smoothstep(.06, .5, vH.x));
#ifdef BACK
  if (ln < .01) discard; o = vec4(enc(lit * .55), ln * .55); return;
#endif
  vec3 glass = mix(g0, g1, T * T) + rim * vec3(.012, .10, .26) + propC * pl * .05 + vec3(.5, .22, .08) * bk * .4 + vec3(.10, .010, .004) * pt * T; float al = mix(dense, .95, max(rim, .9 * fine)) * (1. - edge * .5);
#ifdef SOLID
  al = 1.;
#endif
#ifdef RINGS
  al = max(ln, 1. - smoothstep(.02, .30, q)); if (al < .01) discard;
#endif
  o = vec4(enc(mix(glass, lit, ln)), mix(al, 1., ln));
#ifdef EYES
  // глаза: миндаль 30 на 9 мм, верхнее веко прикрывает зрачок; моргнул, и остаётся одна черта. Издали глаз нет, есть тень глазницы
  float see = smoothstep(.0045, .0026, mm);
  if (see > 0. && vF.y > 1.68 && vF.y < 1.715 && vF.z > .095) {
    float s = max(mm * .6, .0005), shut = max(life.y, squint), sd = sign(vF.x), x = abs(vF.x) - .0305, y = vF.y - 1.698, al2 = max(0., 1. - sq(x / .0150)), up = mix(.0052, -.0036, shut) * al2, dn = -.0040 * al2;
    float zone = smoothstep(-s, s, up - y) * smoothstep(-s, s, y - dn) * smoothstep(0., .15, al2) * see, lash = exp(-sq((y - up) / max(.0011, mm * .7))) * step(.02, al2) * see; vec2 pu = vec2(vF.x - sd * .0305 - eye.x * .0050, y - .0004 - eye.y * .0024);
    float iris = smoothstep(.0058 + s, .0058 - s, length(pu)), spark = smoothstep(.0013 + s, .0013 - s, length(pu - vec2(.0019, .0021)));
    o.rgb = mix(o.rgb, enc(mix(vec3(.10, .28, .62) * (.30 + .9 * T), vec3(.002, .006, .03), iris) + spark * .8), zone * .92); o.rgb += vec3(.45, .75, 1.) * lash * mix(.22, .75, shut); o.a = max(o.a, zone);
  }
#endif
}
`;

type Kind = 'front' | 'back' | 'depth';
const G3 = { glslVersion: T.GLSL3, vertexShader: vert, fragmentShader: frag };

/** Тело в три прохода: дальняя стенка просвечивает, глубина прячет дальнюю руку, поверх ложатся ближние линии. */
export const body = (u: Own, kind: Kind, o: { silver?: boolean; rings?: boolean; solid?: boolean } = {}) => {
  const defines: Record<string, number> = { ...(o.silver ? { SILVER: 1 } : {}), ...(o.rings ? { RINGS: 1 } : {}), ...(o.solid ? { SOLID: 1 } : {}), ...(kind === 'back' ? { BACK: 1 } : kind === 'depth' ? { DEPTH: 1 } : o.rings ? {} : { EYES: 1 }) };
  const m = new T.ShaderMaterial({ ...G3, transparent: true, uniforms: u, defines });
  if (kind === 'back') {
    m.side = T.BackSide;
    m.depthWrite = false;
  }
  if (kind === 'depth') m.colorWrite = false;
  return m;
};

/** Наушники: настоящий лак, не линии. */
export const ears = (u: Own) =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    transparent: true,
    uniforms: u,
    vertexShader: `in vec2 uv1; out vec3 vN, vW; out float vH; uniform float go; uniform vec3 from, drag; ${guest} void main() { vec4 w = modelMatrix * vec4(position, 1.); w.xyz += from * (1. - smoothstep(0., 1., clamp(go * 1.6 - .50, 0., 1.))) + drag; vN = mat3(modelMatrix) * normal; twist(w.xyz, vN, sign(modelMatrix[1].y)); vW = w.xyz; vH = uv1.x; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `in vec3 vN, vW; in float vH; out vec4 o; uniform vec3 key; uniform float solve, burst, warm, beat;
void main() { if (solve < .97 || burst > .25) discard; vec3 N = normalize(vN), V = normalize(cameraPosition - vW), L = normalize(key), H = normalize(L + V); float nl = clamp(dot(N, L) * .8 + .2, 0., 1.), rim = pow(1. - clamp(dot(N, V), 0., 1.), 3.);
  vec3 c = vec3(.95, .060, .022) * (.13 + 1.25 * nl + warm * .3 + beat * .3) + vec3(1., .75, .65) * pow(max(dot(N, H), 0.), 46.) * .45 + vec3(.25, .45, 1.) * rim * .30; o = vec4(pow(clamp(c, 0., 1.), vec3(.4545)), 1.); }`,
  });

/** Частицы сидят в каждой вершине: пылят с тела, собирают фигуру из круга на полу и разлетаются от удара. */
export const dust = (u: Own) =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: u,
    vertexShader: /* glsl */ `
in vec2 uv1, uv2; out vec4 vC; uniform float tall, warm; uniform vec3 root;
#include <common>
#include <skinning_pars_vertex>
${noise}${touch}${move}${guest}
void main() {${skin}
  float id = float(gl_VertexID), r = h1(id * .137 + seed), q = h1(id * .311 + 3.), z = h1(id * .071 + 7.); vec4 w = modelMatrix * vec4(transformed, 1.); vec3 N = normalize(mat3(modelMatrix) * objectNormal); float k = length(modelMatrix[0].xyz) / rest.w, a = 0., s = 1.; w = place(w, N, uv1.x, k); twist(w.xyz, N, sign(modelMatrix[1].y));
  if (burst > 0.) {
    // удар: частицы срываются наружу, кружат и возвращаются на место
    float t = burst * burst * (3. - 2. * burst); vec3 out3 = N * (.12 + .75 * r) + vec3(sin(q * 6.28 + time * 1.7), .25 + .6 * z, cos(q * 6.28 + time * 1.7)) * .30; w.xyz += out3 * t * k; a = .35 + .65 * t; s = 1.1 + q; a *= step(z, .85);
  } else if (solve < 1.) {
    // сборка: из круга на полу вверх, каждая к своей линии
    float at = uv1.x / 1.85 * .9 + r * .1, t = clamp((solve * 1.12 - at + .30) / .30, 0., 1.), e = t * t * (3. - 2. * t), an = q * 6.2832 + (1. - t) * 5. + time * .4; vec3 from = root + vec3(cos(an) * (.30 + .30 * r), .02 + at * .9 * t, sin(an) * (.30 + .30 * r)) * k; w.xyz = mix(from, w.xyz, e); a = sin(clamp(t, 0., 1.) * 3.1416) * 1.3; s = 1.4;
  } else {
    // покой: редкая пыль поднимается с плеч и рук; от волны её больше
    float t = fract(time * (.10 + .08 * q) + r), rp = abs(ripple(w.xyz)); w.xyz += (N * (.015 + .05 * t) + vec3(sin(time * .9 + r * 40.) * .03 * t, t * t * .34, cos(time * .8 + q * 40.) * .03 * t)) * k; a = sin(t * 3.1416) * .55 * step(z, .10 + .25 * warm); a = max(a, rp * 2.2 * step(q, .7)); s = .85;
  }
  if (vGo < .999) { w.xyz += vec3(r - .5, q - .5, z - .5) * .16 * k * sin(vGo * 3.1416); a = max(a, step(.45, z) * sin(vGo * 3.1416)); }
  a *= mix(1., .3, step(1.5, uv1.x)); vC = vec4(mix(vec3(.42, .74, 1.), vec3(1., .42, .16), step(.86, h1(id * .53 + 5.))), a);
  vec4 v = viewMatrix * w; gl_Position = projectionMatrix * v; gl_PointSize = clamp(s * k * .0075 * tall * projectionMatrix[1][1] / max(-v.z, .05), 1., 14.); if (a < .01) gl_Position = vec4(2., 2., 2., 1.);
}`,
    fragmentShader: `in vec4 vC; out vec4 o; void main() { float d = length(gl_PointCoord - .5) * 2.; o = vec4(vC.rgb * vC.a * exp(-d * d * 3.2) * (1. - smoothstep(.8, 1., d)), 1.); }`,
  });

/** Пол под фигурой: те же линии ложатся кругами, как канавки. От касания и шага по ним бежит волна. */
export const pool = (u: Own) =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: u,
    vertexShader: `out vec3 vW; out vec2 vU; void main() { vU = uv * 2. - 1.; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `in vec3 vW; in vec2 vU; out vec4 o; uniform float time, solve, burst, warm, beat, pitch, seed; uniform vec4 wave; uniform vec3 key;
${noise}${line}
void main() {
  float r = length(vU) * 1.15, t = wave.w, run = t < 2. ? exp(-sq((r - t * .92) * 6.)) * exp(-t * 1.2) : 0., beam = fract(time * .22 + seed); run += .35 * exp(-sq((r - beam * 1.3) * 8.)) * (1. - beam) + (1. - step(1., solve)) * .8 * exp(-sq((r - .63) * 4.4));
  // те же линии, что на теле: 61 на метр, лишние сходят на нет
  float c = r * 61. + run * .35, w = max(length(vec2(dFdx(c), dFdy(c))), 1e-5), lod = log2(max(w * max(2.8, pitch), 1.)), st = exp2(floor(lod)), odd = 1. - smoothstep(.08, .92, fract(lod)), pr = 2. * st, T = clamp(.70 * exp(-r * r * 3.2) + .5 * run + .15 * warm + .2 * beat, 0., 1.);
  float hf = 2. * mix(.04, .30, T) * st / (1. + odd), ln = min(1., cov(abs(c - floor(c / pr + .5) * pr), hf, w) + cov(abs(c - (floor(c / pr) + .5) * pr), hf * odd, w));
  // блик пластинки: два веера поперёк канавок, внутри спектр
  vec3 V = normalize(cameraPosition - vW), R = vec3(vU.x, 0., -vU.y) / max(length(vU), 1e-3), H = normalize(normalize(key) + V); float q = dot(vec3(-R.z, 0., R.x), H), fan = pow(max(1. - q * q, 0.), 60.);
  vec3 col = mix(vec3(.03, .26, 1.), vec3(.75, .93, 1.), T) * (.10 + T) + (.35 + 1.1 * order(abs(dot(R, normalize(key) + V)) * 1.6)) * fan * .45;
  float a = (1. - smoothstep(.80, 1.12, r)) * smoothstep(.04, .10, r); o = vec4((col * ln + vec3(.02, .13, .42) * exp(-r * r * 2.6) * .30) * a * min(1., solve * 1.6) * (1. - burst * .35), 1.);
}
`,
  });

/** Один раз при загрузке: нормали резче, как грим под свет; uv0 в файле пустой, в него ложатся выступ (−1..1) и место вдоль линии. */
export const carve = (m: T.Mesh, neck = 1.52, wide = 14, fine = 4) => {
  const g = m.geometry,
    P = g.getAttribute('position'),
    N = g.getAttribute('normal'),
    H = g.getAttribute('uv1'),
    ix = g.index!.array,
    n = P.count,
    mm = m.getWorldScale(new T.Vector3()).x * 1000;
  let a = new Float32Array(n * 6),
    b = new Float32Array(n * 6);
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) a.set([P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)], i * 6);
  for (let t = 0; t < ix.length; t++) c[ix[t]!]! += 2;
  let mid = a;
  for (let k = 0; k < wide; k++) {
    b.fill(0);
    for (let t = 0; t < ix.length; t += 3)
      for (let q = 0; q < 6; q++) {
        const x = ix[t]! * 6 + q,
          y = ix[t + 1]! * 6 + q,
          z = ix[t + 2]! * 6 + q;
        b[x]! += a[y]! + a[z]!;
        b[y]! += a[x]! + a[z]!;
        b[z]! += a[x]! + a[y]!;
      }
    for (let i = 0; i < n * 6; i++) b[i] = 0.5 * a[i]! + (0.5 * b[i]!) / Math.max(1, c[(i / 6) | 0]!);
    [a, b] = [b, a];
    if (k === fine - 1) mid = a.slice();
  }
  const nn = new Float32Array(n * 3),
    uv = new Float32Array(n * 2),
    p = new T.Vector3(),
    q = new T.Vector3(),
    l = new T.Vector3();
  for (let i = 0; i < n; i++) {
    const f = T.MathUtils.smoothstep(H.getX(i), neck, neck + 0.08),
      s = (k: number) => mid[i * 6 + k]! * (1 - f) + a[i * 6 + k]! * f;
    q.fromBufferAttribute(N, i);
    p.fromBufferAttribute(P, i).sub(l.set(s(0), s(1), s(2)));
    uv[i * 2] = T.MathUtils.clamp((p.dot(q) * mm) / (f > 0.5 ? 7 : 10), -1, 1);
    uv[i * 2 + 1] = ((P.getX(i) + P.getZ(i)) * mm) / 1000;
    l.set(s(3), s(4), s(5)).normalize();
    p.copy(q)
      .sub(l)
      .multiplyScalar(0.9)
      .add(q)
      .normalize()
      .toArray(nn, i * 3);
  }
  g.setAttribute('normal', new T.BufferAttribute(nn, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
};
