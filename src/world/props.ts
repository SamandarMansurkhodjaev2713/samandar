import * as T from 'three';
import type { Baked } from './baked.ts';

/** Стекло лупы: луч проходит сквозь линзу до холста, и холст виден крупнее. */
export function lens(room: Baked, scene: T.Object3D) {
  // где холст лежит в развёртке комнаты: две точки задают прямую зависимость
  const canvas = scene.getObjectByName('canvas'),
    rect = { a: new T.Vector4(), b: new T.Vector3(), c: new T.Vector3() };
  scene.updateMatrixWorld(true);
  canvas?.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const g = o.geometry as T.BufferGeometry,
      p = g.getAttribute('position'),
      uv = g.getAttribute('uv'),
      v = new T.Vector3();
    let lo = { x: 1e9, y: 1e9, i: 0, s: 1e9 },
      hi = { x: -1e9, y: -1e9, i: 0, s: -1e9 },
      mx = { i: 0, s: -1e9, x: 0, y: 0 };
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (v.x + v.y < lo.s) lo = { x: v.x, y: v.y, i, s: v.x + v.y };
      if (v.x + v.y > hi.s) hi = { x: v.x, y: v.y, i, s: v.x + v.y };
      if (v.x - v.y > mx.s) mx = { x: v.x, y: v.y, i, s: v.x - v.y };
      rect.b.z = v.z;
    }
    const w = mx.x - lo.x || 1,
      h = hi.y - mx.y || 1;
    rect.a.set(lo.x, lo.y, uv.getX(lo.i), uv.getY(lo.i));
    rect.b.set((uv.getX(mx.i) - uv.getX(lo.i)) / w, (uv.getY(mx.i) - uv.getY(lo.i)) / w, rect.b.z);
    rect.c.set((uv.getX(hi.i) - uv.getX(mx.i)) / h, (uv.getY(hi.i) - uv.getY(mx.i)) / h, 0);
  });
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: `out vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `in vec3 vW; out vec4 o; uniform sampler2D map; uniform float on; uniform vec4 a; uniform vec3 b, c, mid, home, size;
void main() {
  vec3 p = (vW - home) / size, e = (cameraPosition - home) / size, d = normalize(p - e), dc = normalize(mid - e); vec2 h = (e + d * ((b.z - e.z) / d.z)).xy, q = (e + dc * ((b.z - e.z) / dc.z)).xy; float r = length(p.xy - mid.xy) / .7;
  vec2 m = q + (h - q) / mix(1.9, 1.55, r * r), uv = a.zw + (m.x - a.x) * b.xy + (m.y - a.y) * c.xy; vec3 k = texture(map, uv).rgb * on; float rim = smoothstep(.8, 1., r); o = vec4(k * (1. - .35 * rim) + rim * .05 * on, 1.);
}`,
    uniforms: {
      map: room.uniforms.map,
      on: room.uniforms.on,
      a: { value: rect.a },
      b: { value: rect.b },
      c: { value: rect.c },
      mid: { value: new T.Vector3(0.52, 1.7, -2.6) },
      home: { value: new T.Vector3() },
      /* рост комнаты: в коробке автомата она игрушечная */ size: { value: new T.Vector3(1, 1, 1) },
    },
  });
}

/** Волны от колокола сервера: тонкие светящиеся кольца, бегут наружу и гаснут. */
export function rings() {
  const g = new T.Group();
  for (let i = 0; i < 5; i++) {
    const m = new T.Mesh(new T.TorusGeometry(0.75, 0.008, 6, 72), new T.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
    g.add(m);
  }
  g.position.set(-0.5334, 1.7437, -1.1346);
  g.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(0.2945, 0.0849, 0.9519).normalize());
  return g;
}
