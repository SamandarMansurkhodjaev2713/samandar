import * as T from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { CONTOUR } from '../ui/contour.ts';
import type { Plan } from './plan.ts';
import { glslLight, glslShow, lights } from './light.ts';

export type Glyphs = Record<string, { w: number; d: string }>;

/** сколько ламп бывает на одной букве */
export const LAMPS = 24;
const none = Array.from({ length: LAMPS }, () => new T.Vector2(9, 9));

/** Живой свет по двум картам: цвет (корень) и шероховатость, металл, затенение. */
export const painted = () =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    defines: { MAXB: LAMPS },
    vertexShader: /* glsl */ `out vec3 vN, vW, vP, vO; out vec2 vUv; void main() { vUv = uv; vP = position; vO = normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
in vec3 vN, vW, vP, vO; in vec2 vUv; out vec4 o; uniform sampler2D map, orm; uniform float has, glow, lamp, tone, seed; uniform vec3 paint; uniform vec2 bulb[MAXB]; uniform int bulbs;
${glslLight}
${glslShow}
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), col; float r = .42, m = 0., ao = 1.;
  if (has > .5) { col = texture(map, vUv).rgb; col *= col; vec3 q = texture(orm, vUv).rgb; r = q.r; m = q.g; ao = q.b; }
  else {
    // краска лежит на лице, торец фанерный; на кромке она сбита, у пола грязная, вдоль штриха видны следы валика
    float g = n(vP.xy * 3. + seed) * .6 + n(vP.xy * 14. + seed) * .4, chip = n(vP.xy * 46. + seed * 3.) * .7 + n(vP.xy * 120.) * .3, face = smoothstep(.55, .75, abs(vO.z) - .34 * chip * step(abs(vO.z), .985)), roll = n(vec2(vP.x * 55. + seed, vP.y * 2.2));
    vec3 wood = mix(vec3(.30, .19, .10), vec3(.42, .29, .17), n(vec2(vP.x * 2. + vP.y * 2., vP.z * 60.))) * (.8 + .35 * n(vP.xy * vec2(9., 70.)));
    col = mix(wood, paint * (.80 + .26 * g + .10 * roll) * mix(vec3(.62, .55, .46), vec3(1.), smoothstep(0., .07 + .06 * g, vP.y)), face); r = mix(.62, .30 + .22 * g + .08 * roll, face); ao = mix(.55 + .45 * smoothstep(-.3, .3, vP.z), 1., face);
  }
  // лампы вывески светят на саму букву: краска и фанера остаются видны
  vec3 own = vec3(0.);
  if (lamp > .001) { float e = .05; for (int i = 0; i < bulbs; i++) { vec2 d = vP.xy - bulb[i]; e += 1. / (1. + dot(d, d) * 620.); } own = col * lamp * vec3(1., .66, .36) * e * mix(.10, 1., step(.5, vO.z)) * ao; }
  vec3 c = show(shade(vW, N, V, col, r, m, ao) * tone + own); c = 1. - (1. - c) * (1. - glow * mix(vec3(1., .16, .10), vec3(1., .78, .5), .25) * step(.5, N.z)); o = vec4(c, 1.);
}`,
    uniforms: {
      ...lights,
      map: { value: null },
      orm: { value: null },
      has: { value: 0 },
      glow: { value: 0 },
      lamp: { value: 0 },
      bulb: { value: none },
      bulbs: { value: 0 },
      tone: { value: 1 },
      seed: { value: 0 },
      paint: { value: new T.Vector3(0.64, 0.014, 0.012) },
    },
  });

export interface Letter {
  ch: string;
  node: T.Group;
  mesh: T.Mesh;
  mat: T.ShaderMaterial;
  x: number;
  w: number;
  /** качание на тросе: угол и скорость */
  a: number;
  v: number;
  /** буква ещё падает: метры над местом и скорость */
  drop: number;
  dv: number;
  /** буква переезжает на новое место в слове: метры вбок */
  gx: number;
  /** висит на тросах крана, даже если слово уже стоит */
  rope: boolean;
  /** горит как вывеска: 0..1 */
  glow: number;
}

const loader = new SVGLoader();
const cache = new Map<string, T.BufferGeometry>();
/** лицо буквы контурами: по нему расставлены лампы */
const faces = new Map<string, T.Vector2[][]>();

function solid(ch: string, g: Glyphs[string]) {
  const old = cache.get(`g${ch}`);
  if (old) return old;
  const { paths } = loader.parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${g.d}"/></svg>`);
  const shapes = paths.flatMap((p) => p.toShapes());
  const geo = new T.ExtrudeGeometry(shapes, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelOffset: -0.006, bevelSegments: 3, curveSegments: 10 });
  geo.computeBoundingBox();
  const b = geo.boundingBox!.clone(),
    mid = (b.min.x + b.max.x) / 2,
    // Д, Ц, Щ и Q встают на свои ножки, а не проваливаются ими сквозь крышу и пол
    legs = b.min.y < -0.1,
    up = legs ? -b.min.y : 0,
    k = legs ? 1 / (b.max.y - b.min.y) : 1;
  geo.translate(-mid, up, -0.08);
  geo.scale(1, k, 1);
  geo.computeBoundingBox();
  faces.set(
    `g${ch}`,
    shapes.flatMap((s) => {
      const e = s.extractPoints(8);
      return [e.shape, ...e.holes].map((l) => l.map((p) => new T.Vector2(p.x - mid, (p.y + up) * k)));
    }),
  );
  cache.set(`g${ch}`, geo);
  return geo;
}

/** Вывеска: ряд объёмных букв. Высота буквы 1, масштаб задаёт группа. */
export class Sign {
  readonly group = new T.Group();
  readonly letters: Letter[] = [];
  width = 0;
  private readonly glyphs: Glyphs;
  private readonly made: { parts: Map<string, T.Mesh>; map: T.Texture; orm: T.Texture } | null;

  constructor(glyphs: Glyphs, made: Sign['made'] = null) {
    this.glyphs = glyphs;
    this.made = made;
  }

  /** Меняем слово так, чтобы уже стоящие буквы остались на месте, а новые появились отдельно. */
  set(text: string, gap = 0.0095) {
    const old = this.letters.splice(0);
    let x = 0;
    const row: { ch: string; x: number; w: number }[] = [];
    for (const ch of text.toUpperCase()) {
      if (ch === ' ') {
        x += 0.24;
        continue;
      }
      if (!this.made?.parts.has(ch) && !this.glyphs[ch]) continue;
      const geo = this.shape(ch),
        w = geo.boundingBox!.max.x - geo.boundingBox!.min.x;
      row.push({ ch, x: x + w / 2, w });
      x += w + gap;
    }
    this.width = Math.max(0.001, x - gap);
    for (const r of row) {
      const i = old.findIndex((o) => o.ch === r.ch),
        have = i >= 0 ? old.splice(i, 1)[0]! : null;
      const l = have ?? this.make(r.ch);
      l.x = r.x - this.width / 2;
      l.w = r.w;
      this.letters.push(l);
    }
    for (const o of old) {
      o.node.removeFromParent();
      o.mat.dispose();
    }
    return this.letters;
  }

  /** Размер слова на крыше и сдвиг влево: длинное не заезжает на Самандара у правого края. */
  roof(p: Plan) {
    const k = Math.min(p.sign.h, (p.w - 1.45) / this.width);
    return { k, x: -Math.max(0, (k * this.width) / 2 - p.w / 2 + 1.25) };
  }

  /** Контуры лица буквы и глубина, на которой оно лежит. */
  face(l: Letter): { key: string; loops: T.Vector2[][]; z: number } {
    const own = this.made?.parts.has(l.ch) ?? false,
      key = (own ? 'b' : 'g') + l.ch;
    let loops = faces.get(key);
    if (!loops) {
      loops = (CONTOUR[l.ch] ?? []).map((c) => Array.from({ length: c.length / 2 }, (_, i) => new T.Vector2(c[i * 2]! / 1000, c[i * 2 + 1]! / 1000)));
      faces.set(key, loops);
    }
    return { key, loops, z: l.mesh.geometry.boundingBox!.max.z };
  }

  /** Готовая фанерная буква приведена к высоте 1, остальные выдавливаются из шрифта. */
  private shape(ch: string) {
    const part = this.made?.parts.get(ch);
    if (!part) return solid(ch, this.glyphs[ch]!);
    const old = cache.get(`b${ch}`);
    if (old) return old;
    const g = part.geometry.clone();
    part.updateWorldMatrix(true, false);
    const m = new T.Matrix4()
      .makeScale(1 / 3.2, 1 / 3.2, 1 / 3.2)
      .multiply(new T.Matrix4().extractRotation(part.matrixWorld))
      .scale(part.getWorldScale(new T.Vector3()));
    const pos = g.attributes.position!,
      flat = new Float32Array(pos.count * 3),
      v = new T.Vector3();
    for (let i = 0; i < pos.count; i++)
      v.fromBufferAttribute(pos, i)
        .applyMatrix4(m)
        .toArray(flat, i * 3);
    g.setAttribute('position', new T.BufferAttribute(flat, 3));
    g.computeBoundingBox();
    const b = g.boundingBox!;
    g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -b.max.z + 0.006);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    cache.set(`b${ch}`, g);
    return g;
  }

  private make(ch: string): Letter {
    const mat = painted(),
      part = this.made?.parts.get(ch);
    mat.uniforms.seed!.value = this.letters.length * 7.3;
    if (part && this.made) {
      mat.uniforms.map!.value = this.made.map;
      mat.uniforms.orm!.value = this.made.orm;
      mat.uniforms.has!.value = 1;
    }
    const mesh = new T.Mesh(this.shape(ch), mat),
      node = new T.Group();
    node.add(mesh);
    this.group.add(node);
    return { ch, node, mesh, mat, x: 0, w: 0, a: 0, v: 0, drop: 0, dv: 0, gx: 0, rope: false, glow: 0 };
  }
}
