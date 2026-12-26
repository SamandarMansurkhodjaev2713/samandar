import * as T from 'three';

/** Обрезки цветного картона вылетают из коробки. Полёт считает видеокарта: на кадр одно число. */
export class Burst {
  readonly mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>;
  private t = 9;

  constructor(count: number) {
    const g = new T.InstancedBufferGeometry(),
      quad = new T.PlaneGeometry(1, 1);
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    const a = new Float32Array(count * 4);
    for (let i = 0; i < a.length; i++) a[i] = Math.random();
    g.setAttribute('seed', new T.InstancedBufferAttribute(a, 4));
    g.instanceCount = count;
    this.mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        side: T.DoubleSide,
        uniforms: { t: { value: 9 }, paint: { value: new T.Color(1, 1, 1) }, power: { value: 1 } },
        vertexShader: /* glsl */ `in vec4 seed; out vec3 vC; out vec3 vN; uniform float t, power; uniform vec3 paint;
mat3 rot(vec3 a, float r) { float c = cos(r), s = sin(r); return mat3(c + a.x * a.x * (1. - c), a.x * a.y * (1. - c) + a.z * s, a.x * a.z * (1. - c) - a.y * s, a.y * a.x * (1. - c) - a.z * s, c + a.y * a.y * (1. - c), a.y * a.z * (1. - c) + a.x * s, a.z * a.x * (1. - c) + a.y * s, a.z * a.y * (1. - c) - a.x * s, c + a.z * a.z * (1. - c)); }
void main() {
  float an = seed.x * 6.2832, up = .75 + 1.15 * seed.y, late = seed.w * .10, k = max(t - late, 0.); vec3 v = vec3(cos(an) * (.15 + .75 * seed.z), up, sin(an) * .55 + .35) * power;
  float drag = (1. - exp(-k * 2.2)) / 2.2; vec3 p = v * drag - vec3(0., .5 * 1.9 * k * k, 0.); p.x += sin(k * (5. + 6. * seed.x) + an) * .03 * k;
  mat3 R = rot(normalize(vec3(seed.x - .5, seed.y - .5, seed.z - .5) + 1e-3), k * (5. + 9. * seed.w) + an); vec2 s = vec2(.012 + .022 * seed.z, .010 + .012 * seed.w) * smoothstep(0., .06, k) * smoothstep(1.7, 1.2, k);
  vN = R * vec3(0., 0., 1.); float q = seed.w; vC = q < .45 ? paint : q < .62 ? vec3(.96, .93, .86) : q < .78 ? vec3(.91, .26, .17) : q < .9 ? vec3(.98, .74, .16) : vec3(.16, .32, .86);
  gl_Position = projectionMatrix * viewMatrix * vec4((modelMatrix * vec4(p, 1.)).xyz + R * vec3(position.xy * s, 0.), 1.);
}`,
        fragmentShader: `in vec3 vC, vN; out vec4 o; void main() { vec3 n = normalize(vN); float l = .42 + .58 * abs(dot(n, normalize(vec3(.3, .8, .5)))); o = vec4(vC * l + pow(abs(n.z), 24.) * .18, 1.); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  fire(at: T.Vector3, paint: string, power = 1) {
    this.mesh.position.copy(at);
    // цвет пишем как есть: сцена запечена в sRGB
    (this.mesh.material.uniforms.paint!.value as T.Color).setStyle(paint, T.LinearSRGBColorSpace);
    this.mesh.material.uniforms.power!.value = power;
    this.t = 0;
    this.mesh.visible = true;
  }

  update(dt: number) {
    if (!this.mesh.visible) return;
    this.t += dt;
    this.mesh.material.uniforms.t!.value = this.t;
    if (this.t > 1.9) this.mesh.visible = false;
  }
}

/** Пустое место номер 32: там стоит коробка, которой ещё нет. Она собрана из тех же линий, что и герой. */
export class Ghost {
  readonly mesh: T.Mesh<T.BoxGeometry, T.ShaderMaterial>;
  /** 0..1 на неё смотрят */
  want = 0;
  private k = 0;
  private jump = 9;

  constructor() {
    this.mesh = new T.Mesh(
      new T.BoxGeometry(0.108, 0.17, 0.062).translate(0, 0.088, 0),
      new T.ShaderMaterial({
        glslVersion: T.GLSL3,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        uniforms: { time: { value: 0 }, k: { value: 0 }, on: { value: 1 }, wave: { value: 9 } },
        vertexShader: `out vec3 vP, vN, vV; out vec2 vUv; void main() { vUv = uv; vP = position; vec4 w = modelMatrix * vec4(position, 1.); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `in vec3 vP, vN, vV; in vec2 vUv; out vec4 o; uniform float time, k, on, wave;
void main() {
  float c = vP.y * 210. + time * .6, w = max(fwidth(c), 1e-3), d = abs(fract(c) - .5), nv = abs(dot(normalize(vN), normalize(vV)));
  vec2 e = abs(vUv - .5); float edge = smoothstep(.5 - .035, .5 - .008, max(e.x, e.y)), th = .14 + .16 * k + .2 * exp(-pow((vP.y - wave * .45) * 26., 2.)), line = (1. - smoothstep(th - w * .5, th + w * .8, d)) / max(1., w * 1.4);
  // вопрос на лицевой стороне: вместо обложки
  vec2 q = (vUv - vec2(.5, .53)) * vec2(1., 1.55); float r = length(q - vec2(0., .13)), a = atan(q.x, q.y - .13), ask = 0.; if (abs(vN.y) < .5 && abs(vP.z) > .03) { ask = (1. - smoothstep(.028, .040, abs(r - .15))) * step(-2.2, -abs(a - .55) + .55); ask = max(ask * step(-1.75, a), (1. - smoothstep(.028, .040, abs(q.x))) * step(-.14, q.y) * step(q.y, -.01)); ask = max(ask, 1. - smoothstep(.034, .046, length(q - vec2(0., -.24)))); }
  vec3 blue = mix(vec3(.10, .30, 1.), vec3(.45, .85, 1.), k), warm = vec3(1., .55, .25);
  vec3 col = blue * line * (.22 + .5 * (1. - nv) + .35 * k) + blue * edge * (.55 + .4 * k) + mix(vec3(.8, .92, 1.), warm, k) * ask * (.7 + .3 * k); float tear = step(.985, fract(sin(floor(vP.y * 60.) * 13.7 + floor(time * 9.)) * 437.5)); o = vec4(col * on * (1. - .6 * tear), 1.);
}`,
      }),
    );
    this.mesh.renderOrder = 2;
  }

  /** выбрали пустое место: коробка подпрыгивает, по ней бежит волна */
  hop() {
    this.jump = 0;
  }

  update(dt: number, time: number, on: number) {
    const u = this.mesh.material.uniforms;
    this.jump += dt;
    this.k += (this.want - this.k) * (1 - Math.exp(-7 * dt));
    u.time!.value = time;
    u.k!.value = Math.max(this.k, Math.exp(-this.jump * 1.6));
    u.on!.value = on;
    u.wave!.value = this.jump;
    this.mesh.rotation.y = time * 0.5 + this.k * Math.sin(time * 2.4) * 0.2;
    this.mesh.position.y = this.base + 0.004 * Math.sin(time * 1.3) + 0.03 * Math.abs(Math.sin(this.jump * 7)) * Math.exp(-this.jump * 3.2);
  }
  base = 0;
}
