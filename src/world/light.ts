import * as T from 'three';

/** Живой свет для того, что движется: буквы, пол, голограммы. Первый прибор даёт тени и виден в воздухе. */
export const SPOTS = 6;

export interface Spot {
  pos: T.Vector3;
  to: T.Vector3;
  color: T.Color;
  power: number;
  angle: number;
  soft: number;
}

const spot = (): Spot => ({ pos: new T.Vector3(), to: new T.Vector3(0, 0, -1), color: new T.Color(1, 1, 1), power: 0, angle: 0.3, soft: 0.3 });

export const spots: Spot[] = Array.from({ length: SPOTS }, spot);

export const lights = {
  sPos: { value: Array.from({ length: SPOTS }, () => new T.Vector4()) },
  sDir: { value: Array.from({ length: SPOTS }, () => new T.Vector4()) },
  sCol: { value: Array.from({ length: SPOTS }, () => new T.Vector3()) },
  shadow: { value: null as T.Texture | null },
  shadowM: { value: new T.Matrix4() },
  sky: { value: new T.Vector3(0.012, 0.018, 0.034) },
  time: { value: 0 },
  agx: { value: null as T.Data3DTexture | null },
  /** насыщенность кадра до проявки: площадка снята чуть сочнее, чем дом */
  sat: { value: 1.15 },
};

const d = new T.Vector3();
export function syncLights() {
  spots.forEach((s, i) => {
    d.copy(s.to).sub(s.pos).normalize();
    const out = Math.cos(s.angle);
    lights.sPos.value[i]!.set(s.pos.x, s.pos.y, s.pos.z, out);
    lights.sDir.value[i]!.set(d.x, d.y, d.z, 1 / Math.max(1e-4, Math.cos(s.angle * (1 - s.soft)) - out));
    lights.sCol.value[i]!.set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.power);
  });
}

/** Проявка кадра как у Blender (AgX): готовая таблица 32×32×32, посчитанная заранее. */
export const glslShow = /* glsl */ `
uniform highp sampler3D agx; uniform float sat;
vec3 show(vec3 v) { v = max(mix(vec3(dot(v, vec3(.2126, .7152, .0722))), v, sat), 0.); vec3 p = clamp((log2(max(v, 0.) + .001953125) + 9.) / 15., 0., 1.); return texture(agx, p * (31. / 32.) + .5 / 32.).rgb; }`;

export async function loadTone(base: string) {
  const b = new Uint8Array(await (await fetch(`${base}world/pav_agx.bin`)).arrayBuffer()),
    a = new Uint8Array(32768 * 4).fill(255);
  for (let i = 0; i < 32768; i++) a.set(b.subarray(i * 3, i * 3 + 3), i * 4);
  const t = new T.Data3DTexture(a, 32, 32, 32);
  t.minFilter = t.magFilter = T.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  lights.agx.value = t;
}

export const glslLight = /* glsl */ `
#define SPOTS ${SPOTS}
uniform vec4 sPos[SPOTS]; uniform vec4 sDir[SPOTS]; uniform vec3 sCol[SPOTS]; uniform vec3 sky; uniform float time;
uniform highp sampler2DShadow shadow; uniform mat4 shadowM;
float shad(vec3 p) {
  vec4 q = shadowM * vec4(p, 1.); if (q.w <= 0.) return 1.; q.xyz /= q.w; if (any(lessThan(q.xy, vec2(0.))) || any(greaterThan(q.xy, vec2(1.)))) return 1.;
  float s = 0., e = 1.1 / float(textureSize(shadow, 0).x); q.z -= .0006;
  s += texture(shadow, q.xyz + vec3(-e, -e, 0.)); s += texture(shadow, q.xyz + vec3(e, -e, 0.)); s += texture(shadow, q.xyz + vec3(-e, e, 0.)); s += texture(shadow, q.xyz + vec3(e, e, 0.)); return s * .25;
}
vec3 beam(int i, vec3 p, out vec3 L) {
  vec3 d = sPos[i].xyz - p; float r2 = dot(d, d); L = d / sqrt(r2); float c = dot(-L, sDir[i].xyz);
  float a = clamp((c - sPos[i].w) * sDir[i].w, 0., 1.); a *= a * (3. - 2. * a); if (a > 0. && i == 0) a *= shad(p);
  return sCol[i] * a / r2;
}
vec3 shade(vec3 p, vec3 N, vec3 V, vec3 col, float rough, float metal, float ao) {
  vec3 F0 = mix(vec3(.04), col, metal), dif = col * (1. - metal) * .3183, sum = (dif * 3.14 * sky) * ao * (.6 + .4 * N.y);
  float a = rough * rough, a2 = a * a, nv = max(dot(N, V), 1e-3);
  for (int i = 0; i < SPOTS; i++) {
    if (sCol[i].x + sCol[i].z < 1e-5) continue; vec3 L; vec3 e = beam(i, p, L); float nl = dot(N, L); if (nl <= 0.) continue;
    vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.), vh = max(dot(V, H), 0.), q = nh * nh * (a2 - 1.) + 1.;
    float D = a2 / (3.1416 * q * q), G = .25 / (mix(nl, 1., a * .5) * mix(nv, 1., a * .5)); vec3 F = F0 + (1. - F0) * pow(1. - vh, 5.);
    sum += e * nl * (dif * (.55 + .45 * ao) + min(D, 60.) * G * F);
  }
  return sum;
}`;

/** Карта теней главного прибора: рисуем в неё только буквы и крупные предметы. */
export class Shadow {
  readonly target: T.WebGLRenderTarget;
  readonly camera = new T.PerspectiveCamera(40, 1, 1, 70);
  readonly scene = new T.Scene();
  private readonly mat = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
  private readonly bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  constructor(size: number) {
    const depth = new T.DepthTexture(size, size, T.UnsignedIntType);
    depth.compareFunction = T.LessEqualCompare;
    depth.minFilter = depth.magFilter = T.LinearFilter;
    this.target = new T.WebGLRenderTarget(size, size, { depthTexture: depth, type: T.UnsignedByteType });
    lights.shadow.value = depth;
  }

  render(r: T.WebGLRenderer, casters: T.Object3D[]) {
    const s = spots[0]!,
      c = this.camera;
    c.position.copy(s.pos);
    c.fov = Math.min(150, (s.angle * 2.1 * 180) / Math.PI);
    c.lookAt(s.to);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    lights.shadowM.value.copy(this.bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    r.setRenderTarget(this.target);
    r.clear();
    if (s.power <= 0) return;
    const keep: [T.Object3D, T.Object3D | null][] = [];
    for (const o of casters) {
      if (!o.visible) continue;
      keep.push([o, o.parent]);
      this.scene.children.push(o);
    }
    this.scene.overrideMaterial = this.mat;
    this.scene.matrixWorldAutoUpdate = false;
    r.render(this.scene, c);
    this.scene.children.length = 0;
  }
}
