import * as T from 'three';

/** Как глубоко бюст ушёл в пластинку: 0 стоит, 1 весь стал канавками. pan: середина диска и его верх, рост бюста. */
export const melt = (x: number, top: number, tall: number) => ({
  pour: { value: 0 },
  /** куда и насколько линии уносит диск, радианы */
  flow: { value: 0 },
  pan: { value: new T.Vector4(x, 0, top, tall) },
});
export type Melt = ReturnType<typeof melt>;

/** Бюст опускается сквозь пластинку, как лифт сквозь пол. Каждая линия, дойдя до канавок, расходится по ним и уезжает вместе с диском. */
const vert = /* glsl */ `
uniform float pour, flow; uniform vec4 pan; out float vS;
void sink(inout vec3 p) {
  float y = p.y - pan.z, d = y - pour * (pan.w + .045); vS = 0.;
  if (pour <= 0.) return;
  if (d >= 0.) { p.y = pan.z + d; return; }
  float s = clamp(-d / .045, 0., 1.), e = s * s * (3. - 2. * s), a = flow * e; vec2 q = axis.xy + (p.xz - axis.xy) * (1. + e * .9) - pan.xy;
  // круг расходится от плеч, как волна, и уезжает вместе с диском
  p.xz = pan.xy + mat2(cos(a), sin(a), -sin(a), cos(a)) * q; p.y = pan.z + .0009 + .006 * sin(3.1416 * s) * (1. - s); vS = max(s, .0011);
}`;

const swap = (src: string, at: string, to: string) => {
  if (!src.includes(at)) throw new Error(`бюст: в шейдере нет места «${at}»`);
  return src.replace(at, to);
};

/** Вписать стекание в готовый материал голограммы. Общий шейдер других фигур не меняется. */
export const pourable = (m: T.ShaderMaterial, u: Melt) => {
  Object.assign(m.uniforms, u);
  const skin = m.vertexShader.includes('vF = position');
  m.vertexShader = swap(swap(m.vertexShader, 'void main() {', `${vert}\nvoid main() {`), skin ? 'vF = position' : 'vW = w.xyz;', skin ? 'sink(w.xyz); vF = position' : 'sink(w.xyz); vW = w.xyz;');
  m.fragmentShader = swap(m.fragmentShader, 'void main() {', 'in float vS; uniform vec4 pan;\nvoid main() {');
  // за край диска круги не выходят, а ушедшие в канавки гаснут
  m.fragmentShader = skin
    ? swap(
        m.fragmentShader,
        'o = vec4(enc(mix(glass, lit, ln)), mix(al, 1., ln));',
        'if (distance(vW.xz, pan.xy) > .1462) discard; if (vS > 0.) { if (ln < .2) discard; al = 0.; } o = vec4(enc(mix(glass, lit, ln)), mix(al, 1., ln) * (vS > 0. ? 1. - smoothstep(.35, 1., vS) : 1.));',
      )
    : swap(m.fragmentShader, 'if (solve < .97', 'if (vS > .02) discard; if (solve < .97');
  m.needsUpdate = true;
};

/** Бюст отражается в пластинке. Глубина берётся у самого винила, поэтому отражение закрывает всё, что стоит на диске. */
const glassy = (m: T.ShaderMaterial) => {
  const c = new T.ShaderMaterial({ glslVersion: T.GLSL3, transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending, uniforms: m.uniforms, defines: { ...m.defines }, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader }),
    skin = c.vertexShader.includes('vF = position'),
    end = skin ? 'vec4 v = viewMatrix * w;' : 'gl_Position = projectionMatrix * viewMatrix * w;';
  c.vertexShader = swap(swap(c.vertexShader, 'void main() {', 'out vec3 vR;\nvoid main() {'), end, `w.y = 2. * pan.z - w.y; vR = w.xyz; ${end}`);
  c.fragmentShader = `${swap(c.fragmentShader, 'void main() {', 'in vec3 vR; uniform mat4 projectionMatrix;\nvoid facing() {')}
void main() {
  ${skin ? 'if (vS > 0. || vM.x > .02) discard;' : ''} facing(); vec3 d = vR - cameraPosition, h = cameraPosition + d * ((pan.z + .0004 - cameraPosition.y) / d.y); float r = distance(h.xz, pan.xy); if (r > .1462 || r < .0497) discard;
  vec4 q = projectionMatrix * viewMatrix * vec4(h, 1.); gl_FragDepth = q.z / q.w * .5 + .5;
  // в гладком кольце зеркало чистое, на канавках свет рассыпан
  float F = .05 + .95 * pow(1. - abs(normalize(d).y), 5.), ring = fract(sin(floor(r * 900.) * 91.3) * 4745.5); o = vec4(pow(max(o.rgb, 0.), vec3(1.5)) * o.a * F * (r < .0722 ? 1.9 : .75 + .45 * ring) * exp((vR.y - pan.z) * 7.), 1.);
}`;
  return c;
};

/** Поставить отражения рядом с самими деталями: те же кости, та же поза. */
export const reflectBust = (root: T.Object3D) => {
  const made = new Map<T.Material, T.ShaderMaterial>(),
    list: T.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof T.Mesh) list.push(o);
  });
  for (const o of list) {
    const m = o.material as T.ShaderMaterial,
      g = made.get(m) ?? glassy(m),
      c = o instanceof T.SkinnedMesh ? new T.SkinnedMesh(o.geometry, g) : new T.Mesh(o.geometry, g);
    made.set(m, g);
    if (c instanceof T.SkinnedMesh && o instanceof T.SkinnedMesh) c.bind(o.skeleton, o.bindMatrix);
    c.position.copy(o.position);
    c.quaternion.copy(o.quaternion);
    c.scale.copy(o.scale);
    c.frustumCulled = false;
    c.renderOrder = 1;
    o.parent!.add(c);
  }
};
