import * as T from 'three';

/** Стена перекидных пластин перед камерой. show: 0 пластины стоят ребром и видно насквозь, 1 закрыты и показывают картину. */
export class Flaps {
  readonly mesh: T.InstancedMesh<T.PlaneGeometry, T.ShaderMaterial>;
  private readonly canvas = document.createElement('canvas');
  private readonly tex = new T.CanvasTexture(this.canvas);
  private cols = 0;
  private rows = 0;
  private rowsText: [string, string][] = [];

  constructor() {
    this.tex.colorSpace = T.NoColorSpace;
    this.tex.generateMipmaps = true;
    this.tex.minFilter = T.LinearMipmapLinearFilter;
    this.tex.anisotropy = 8;
    const mat = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      side: T.DoubleSide,
      depthTest: false,
      transparent: true,
      vertexShader: /* glsl */ `
in vec2 cell; uniform vec2 grid, ptr; uniform float asp, show, gone, dir, time; out vec2 vUv, vP; out float vA, vF, vL;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec2 c = (cell + .5) / grid; float n = h(cell), w = dir > .5 ? c.x : 1. - c.y; float dl = w * .55 + n * .16;
  float a = smoothstep(dl, dl + .29, show), b = smoothstep(dl, dl + .29, gone); float bounce = sin(a * 3.1416 * 2.) * (1. - a) * .25;
  float near = exp(-pow(length((c - ptr) * vec2(asp, 1.)) * 5.5, 2.)); float an = (1. - a) * -1.5708 + b * 1.5708 + bounce + near * .62 * sin(time * 2.2 + n * 6.) * a * (1. - b);
  vec2 s = 1. / grid; vec3 q = vec3(position.xy * s * vec2(.965, .955), 0.); float cy = cos(an), sy = sin(an); vec3 r = vec3(q.x, q.y * cy, q.y * sy * asp);
  vec2 g = (c * 2. - 1.) + r.xy * 2.; float pz = 1. - r.z * 2.6; gl_Position = vec4(g, 0., pz); vUv = c + position.xy * s; vP = position.xy + .5; vA = an; vF = a * (1. - b); vL = n;
}`,
      fragmentShader: /* glsl */ `
in vec2 vUv, vP; in float vA, vF, vL; out vec4 o; uniform sampler2D map; uniform float lit;
void main() {
  vec3 t = texture(map, vUv).rgb; float c = abs(cos(vA)); float shade = mix(.10, 1., c) * (sin(vA) > 0. ? 1. : 1. + .35 * -sin(vA));
  float seam = smoothstep(.0, .05, abs(vP.y - .5)); float edge = smoothstep(0., .03, vP.x) * smoothstep(1., .97, vP.x); vec3 k = t * shade * (.72 + .28 * seam) * (.86 + .14 * edge) * (.94 + .1 * vL);
  k += vec3(.10, .10, .11) * (1. - c) * .5; o = vec4(k * lit, 1.);
}`,
      uniforms: { map: { value: this.tex }, grid: { value: new T.Vector2(1, 1) }, ptr: { value: new T.Vector2(-9, -9) }, asp: { value: 1 }, show: { value: 0 }, gone: { value: 0 }, dir: { value: 0 }, time: { value: 0 }, lit: { value: 1 } },
    });
    this.mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1), mat, 1);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 900;
    this.mesh.visible = false;
  }

  text(rows: [string, string][]) {
    this.rowsText = rows;
  }

  resize(w: number, h: number) {
    const phone = w < h,
      cols = phone ? 18 : Math.round(clampN(w / 46, 26, 46)),
      rows = Math.max(12, Math.round((cols * h) / w / (phone ? 1.25 : 1.35)));
    if (cols !== this.cols || rows !== this.rows) {
      this.cols = cols;
      this.rows = rows;
      const a = new Float32Array(cols * rows * 2);
      for (let i = 0; i < cols * rows; i++) {
        a[i * 2] = i % cols;
        a[i * 2 + 1] = Math.floor(i / cols);
      }
      this.mesh.geometry.setAttribute('cell', new T.InstancedBufferAttribute(a, 2));
      this.mesh.count = cols * rows;
      const id = new T.Matrix4(),
        m = new T.InstancedBufferAttribute(new Float32Array(cols * rows * 16), 16);
      this.mesh.instanceMatrix = m;
      for (let i = 0; i < cols * rows; i++) this.mesh.setMatrixAt(i, id);
    }
    const u = this.mesh.material.uniforms;
    (u.grid!.value as T.Vector2).set(cols, rows);
    u.asp!.value = w / h;
    this.paint(w, h, phone);
  }

  /** Числа набраны вровень с пластинами: строка занимает целое число рядов. */
  private paint(w: number, h: number, phone: boolean) {
    const k = Math.min(2, 2200 / w),
      c = this.canvas,
      W = (c.width = Math.round(w * k)),
      H = (c.height = Math.round(h * k)),
      x = c.getContext('2d')!;
    x.fillStyle = '#151416';
    x.fillRect(0, 0, W, H);
    const cw = W / this.cols,
      ch = H / this.rows,
      n = this.rowsText.length;
    for (let j = 0; j < this.rows; j++)
      for (let i = 0; i < this.cols; i++) {
        const q = Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758.5) % 1;
        x.fillStyle = q > 0.965 ? '#c22a16' : q > 0.94 ? '#23407e' : q > 0.92 ? '#d9b25a' : `rgb(${17 + q * 9},${16 + q * 9},${19 + q * 9})`;
        x.fillRect(i * cw, j * ch, cw, ch);
      }
    if (!n) return void (this.tex.needsUpdate = true);
    const pad = Math.max(1, Math.round(this.cols * 0.05)) * cw,
      top = Math.ceil(0.115 * this.rows) * ch,
      each = Math.floor((this.rows * 0.82) / n) * ch,
      head = (px: number) => `800 ${px}px Sofia, 'Arial Narrow', sans-serif`;
    let size = phone ? each * 0.8 : each * 1.2;
    x.textBaseline = 'alphabetic';
    const long = (px: number) => {
      x.font = head(px);
      const a = Math.max(...this.rowsText.map(([v]) => x.measureText(v).width));
      x.font = head(px * 0.62);
      return { a, b: Math.max(...this.rowsText.map(([, v]) => x.measureText(v).width)) };
    };
    if (!phone) while (size > 40 && pad * 2 + long(size).a + cw * 0.9 + long(size).b > W) size *= 0.96;
    const col = long(size).a;
    this.rowsText.forEach(([a, b], i) => {
      const y0 = top + i * each,
        base = phone ? y0 + each * 0.6 : y0 + each * 0.86;
      x.fillStyle = '#151416';
      x.fillRect(0, y0, W, each);
      x.font = head(size);
      x.fillStyle = i === n - 1 ? '#ff5a3f' : '#f4f1ea';
      x.fillText(a, pad, base);
      x.fillStyle = '#f4f1ea';
      x.font = head(phone ? Math.min(each * 0.34, W * 0.105) : size * 0.62);
      x.fillText(b, phone ? pad : pad + col + cw * 0.9, phone ? y0 + each * 0.94 : base);
    });
    this.tex.dispose();
    this.tex.needsUpdate = true;
  }

  set(show: number, gone: number, time: number, ptr: { sx: number; sy: number; inside: boolean }, dir = 0) {
    const u = this.mesh.material.uniforms;
    this.mesh.visible = show > 0.001 && gone < 0.999;
    u.show!.value = show;
    u.gone!.value = gone;
    u.time!.value = time;
    u.dir!.value = dir;
    (u.ptr!.value as T.Vector2).set(ptr.inside ? ptr.sx * 0.5 + 0.5 : -9, ptr.sy * 0.5 + 0.5);
  }
}

const clampN = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
