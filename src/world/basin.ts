import * as T from 'three';

/** Сетка воды и её размер в метрах. Шире ванночки не бывает: края сетки и есть борта. */
const NX = 96,
  NZ = 72,
  H = 0.0045,
  W = NX + 2;
export const POOL = { w: NX * H, d: NZ * H, level: 0.031 };
/** Мелкая вода: скорость волны это корень из g и глубины, здесь 0,45 м/с. */
const STEP = 1 / 180,
  K = (STEP * 9.81 * 0.021) / (H * H),
  DAMP = Math.exp(-1.15 * STEP),
  /** Вязкость гасит рябь размером с клетку и почти не трогает длинную волну. */
  VISC = 5.4,
  TOP = 0.017;

const clamp = (v: number, a: number, b: number) => (v > b ? b : v > a ? v : a);

/** Вода в ванночке. Волны бегут по сетке, отражаются от бортов и помнят руку; наклонили ванночку, и вода перетекла. */
export class Basin {
  /** наклон поверхности по x и z, кривизна и высота: этим картинка рисует блик, преломление и солнечные зайчики на дне */
  readonly map: T.DataTexture;
  /** куда сейчас уходит вода: наклон ванночки в её собственных осях */
  readonly lean = { x: 0, z: 0 };
  /** средняя скорость воды, м/с */
  energy = 0;
  private readonly e = new Float32Array(W * (NZ + 2));
  private readonly v = new Float32Array(W * (NZ + 2));
  private readonly f = new Float32Array(NX * NZ * 4);
  private readonly bits = new Uint32Array(this.f.buffer);
  private readonly half = new Uint16Array(NX * NZ * 4);
  /** кривизна поверхности на прошлом шаге */
  private readonly c = new Float32Array(W * (NZ + 2));
  private rest = 0;
  private count = 0;

  constructor() {
    this.map = new T.DataTexture(this.half, NX, NZ, T.RGBAFormat, T.HalfFloatType);
    this.map.minFilter = this.map.magFilter = T.LinearFilter;
    this.map.needsUpdate = true;
  }

  /** Толчок сверху: палец, капля, упавший лист. */
  poke(x: number, z: number, r: number, power: number) {
    const cx = x / H + NX / 2 + 0.5,
      cz = z / H + NZ / 2 + 0.5,
      n = Math.ceil((r / H) * 2.4),
      q = (H * H) / (r * r);
    if (!Number.isFinite(cx + cz + power)) return;
    for (let j = Math.max(1, Math.floor(cz) - n); j <= Math.min(NZ, Math.floor(cz) + n); j++)
      for (let i = Math.max(1, Math.floor(cx) - n); i <= Math.min(NX, Math.floor(cx) + n); i++) this.v[j * W + i]! -= power * Math.exp(-((i - cx) ** 2 + (j - cz) ** 2) * q);
  }

  private look(a: Float32Array, x: number, z: number) {
    const u = clamp(x / H + NX / 2 + 0.5, 1, NX - 0.001),
      w = clamp(z / H + NZ / 2 + 0.5, 1, NZ - 0.001),
      i = Math.floor(u),
      j = Math.floor(w),
      s = u - i,
      t = w - j,
      k = j * W + i;
    return (a[k]! * (1 - s) + a[k + 1]! * s) * (1 - t) + (a[k + W]! * (1 - s) + a[k + W + 1]! * s) * t;
  }
  /** Высота волны над спокойной водой. */
  at(x: number, z: number) {
    return this.look(this.e, x, z);
  }
  /** С какой скоростью вода движется в этой точке. */
  flow(x: number, z: number) {
    return Math.abs(this.look(this.v, x, z));
  }

  private step() {
    const { e, v, c } = this,
      gx = H * this.lean.x,
      gz = H * this.lean.z;
    // борта: снаружи та же высота с поправкой на наклон, поэтому волна отражается, а вода встаёт по горизонту
    for (let r = W; r <= NZ * W; r += W) {
      e[r] = e[r + 1]! - gx;
      e[r + NX + 1] = e[r + NX]! + gx;
    }
    for (let i = 1, b = (NZ + 1) * W; i <= NX; i++) {
      e[i] = e[i + W]! - gz;
      e[b + i] = e[b + i - W]! + gz;
    }
    for (let j = 1; j <= NZ; j++)
      for (let k = j * W + 1, n = k + NX; k < n; k++) {
        const q = e[k - 1]! + e[k + 1]! + e[k - W]! + e[k + W]! - 4 * e[k]!;
        v[k] = (v[k]! + q * K + (q - c[k]!) * VISC) * DAMP;
        c[k] = q;
      }
    for (let j = 1; j <= NZ; j++)
      for (let k = j * W + 1, n = k + NX; k < n; k++) {
        const h = e[k]! + v[k]! * STEP;
        e[k] = h > TOP ? TOP : h > -TOP ? h : -TOP;
      }
    if (++this.count % 24) return;
    // воды не прибавилось и не убавилось
    let a = 0,
      b = 0;
    for (let j = 1; j <= NZ; j++)
      for (let k = j * W + 1, n = k + NX; k < n; k++) {
        a += e[k]!;
        b += v[k]!;
      }
    a /= NX * NZ;
    b /= NX * NZ;
    for (let j = 1; j <= NZ; j++)
      for (let k = j * W + 1, n = k + NX; k < n; k++) {
        e[k]! -= a;
        v[k]! -= b;
      }
  }

  update(dt: number) {
    this.rest = Math.min(this.rest + dt, STEP * 8);
    for (; this.rest >= STEP; this.rest -= STEP) this.step();
    const { e, v, f, bits, half } = this;
    let sum = 0;
    for (let j = 1, o = 0; j <= NZ; j++)
      for (let k = j * W + 1, n = k + NX; k < n; k++, o += 4) {
        const l = e[k - 1]!,
          r = e[k + 1]!,
          b = e[k - W]!,
          t = e[k + W]!;
        f[o] = (r - l) / (2 * H);
        f[o + 1] = (t - b) / (2 * H);
        f[o + 2] = ((l + r + b + t - 4 * e[k]!) / (H * H)) * 0.01;
        f[o + 3] = e[k]! * 100;
        sum += Math.abs(v[k]!);
      }
    // float32 в float16 прямо по битам: текстура такая фильтруется на любом телефоне
    for (let i = 0; i < half.length; i++) {
      const b = bits[i]!,
        x = ((b >>> 23) & 255) - 112;
      half[i] = x <= 0 ? 0 : ((b >>> 16) & 0x8000) | (Math.min(x, 30) << 10) | ((b >>> 13) & 0x3ff);
    }
    this.map.needsUpdate = true;
    this.energy += (sum / (NX * NZ) - this.energy) * (1 - Math.exp(-dt * 6));
  }
}
