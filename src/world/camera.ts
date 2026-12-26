import * as T from 'three';

/** Кадр: где стоит камера и куда на экране смещён предмет. Вертикали держим сдвигом кадра, а не наклоном. */
export interface Pose {
  pos: T.Vector3;
  yaw: number;
  pitch: number;
  fov: number;
  sx: number;
  sy: number;
}

export interface Area {
  l: number;
  r: number;
  t: number;
  b: number;
}

const rad = Math.PI / 180;

/** Прямоугольник мира (центр, ширина, высота в плоскости z) вписать в часть экрана. Камера стоит против центра. */
export function frame(o: { x: number; y: number; z: number; w: number; h: number; area: Area; fov: number; aspect: number; cover?: boolean; eye?: [number, number]; yaw?: number }): Pose {
  const { area: a, aspect } = o,
    aw = a.r - a.l,
    ah = a.b - a.t,
    t = Math.tan((o.fov * rad) / 2);
  const dw = o.w / (aw * aspect) / (2 * t),
    dh = o.h / ah / (2 * t),
    d = o.cover ? Math.min(dw, dh) : Math.max(dw, dh);
  const [ex, ey] = o.eye ?? [0, 0],
    yaw = (o.yaw ?? 0) * rad;
  const vh = 2 * t * d,
    vw = vh * aspect;
  return {
    pos: new T.Vector3(o.x + ex * Math.cos(yaw) + Math.sin(yaw) * d, o.y + ey, o.z + Math.cos(yaw) * d - ex * Math.sin(yaw)),
    yaw,
    pitch: 0,
    fov: o.fov,
    sx: ((a.l + a.r) / 2 - 0.5) * 2 + (ex / vw) * 2,
    sy: (0.5 - (a.t + a.b) / 2) * 2 + (ey / vh) * 2,
  };
}

export const pose = (x: number, y: number, z: number, fov: number, yaw = 0, pitch = 0, sx = 0, sy = 0): Pose => ({ pos: new T.Vector3(x, y, z), yaw: yaw * rad, pitch: pitch * rad, fov, sx, sy });

export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (t: number) => {
  const x = clamp(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** Доля пути от a до b. Отрезок без длины это ступенька, а не деление на ноль. */
export const ramp = (v: number, a: number, b: number) => (a === b ? (v >= a ? 1 : 0) : clamp((v - a) / (b - a)));
export const damp = (a: number, b: number, k: number, dt: number) => mix(a, b, 1 - Math.exp(-k * dt));

const c0 = new T.Vector3(),
  c1 = new T.Vector3(),
  c2 = new T.Vector3();

/** Проезд между кадрами. via: точки, через которые камера пролетает по дуге. */
export function between(a: Pose, b: Pose, t: number, out: Pose, via?: T.Vector3[]): Pose {
  if (via?.length) {
    const pts = [a.pos, ...via, b.pos],
      n = pts.length - 1,
      f = clamp(t) * n,
      i = Math.min(n - 1, Math.floor(f)),
      u = f - i;
    const p0 = pts[Math.max(0, i - 1)]!,
      p1 = pts[i]!,
      p2 = pts[i + 1]!,
      p3 = pts[Math.min(n, i + 2)]!;
    c0.copy(p2).sub(p0).multiplyScalar(0.5);
    c1.copy(p3).sub(p1).multiplyScalar(0.5);
    const u2 = u * u,
      u3 = u2 * u;
    c2.copy(p1)
      .multiplyScalar(2 * u3 - 3 * u2 + 1)
      .addScaledVector(c0, u3 - 2 * u2 + u)
      .addScaledVector(p2, -2 * u3 + 3 * u2)
      .addScaledVector(c1, u3 - u2);
    out.pos.copy(c2);
  } else out.pos.lerpVectors(a.pos, b.pos, t);
  out.yaw = mix(a.yaw, b.yaw, t);
  out.pitch = mix(a.pitch, b.pitch, t);
  out.fov = mix(a.fov, b.fov, t);
  out.sx = mix(a.sx, b.sx, t);
  out.sy = mix(a.sy, b.sy, t);
  return out;
}

export function apply(c: T.PerspectiveCamera, p: Pose, aspect: number) {
  c.position.copy(p.pos);
  c.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
  c.fov = p.fov;
  c.aspect = aspect;
  c.updateProjectionMatrix();
  c.projectionMatrix.elements[8] = -p.sx;
  c.projectionMatrix.elements[9] = -p.sy;
  c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  c.updateMatrixWorld(true);
}
