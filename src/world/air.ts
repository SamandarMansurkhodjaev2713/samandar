import * as T from 'three';
import { pass, type Gl } from './gl.ts';
import { glslLight, glslShow, lights } from './light.ts';

/** Луч прожектора в дымке. Считается в половину экрана, видит глубину сцены и тени букв, поэтому между буквами идут полосы света. */
export class Air {
  target = new T.WebGLRenderTarget(4, 4, { depthBuffer: false, type: T.UnsignedByteType });
  readonly mat: T.RawShaderMaterial;
  readonly state = { haze: 1 };

  constructor(steps: number) {
    this.mat = new T.RawShaderMaterial({
      glslVersion: T.GLSL3,
      depthTest: false,
      depthWrite: false,
      defines: { STEPS: steps },
      vertexShader: `precision highp float; in vec3 position; in vec2 uv; ${pass}`,
      fragmentShader: /* glsl */ `
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 o; uniform sampler2D depth; uniform mat4 inv; uniform vec3 eye; uniform float haze;
${glslLight}
${glslShow}
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); float z = i.z * 17.; vec2 a = i.xy + z, b = i.xy + z + 17.;
  return mix(mix(mix(h(a), h(a + e.yx), f.x), mix(h(a + e.xy), h(a + e.yy), f.x), f.y), mix(mix(h(b), h(b + e.yx), f.x), mix(h(b + e.xy), h(b + e.yy), f.x), f.y), f.z); }
void main() {
  float z = texture(depth, vUv).r; vec4 q = inv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); vec3 p = q.xyz / q.w, d = p - eye; float tm = min(length(d), 70.); d = normalize(d);
  vec3 P = sPos[0].xyz, D = sDir[0].xyz; float k = sPos[0].w * sPos[0].w; vec3 w = eye - P; float dv = dot(d, D), wd = dot(w, D);
  float A = dv * dv - k, B = 2. * (dv * wd - dot(d, w) * k), C = wd * wd - dot(w, w) * k, S = B * B - 4. * A * C; if (S <= 0. || haze <= 0.) { o = vec4(0.); return; }
  S = sqrt(S); float t0 = (-B - S) / (2. * A), t1 = (-B + S) / (2. * A); if (t0 > t1) { float t = t0; t0 = t1; t1 = t; }
  bool a0 = wd + t0 * dv > 0., a1 = wd + t1 * dv > 0.; if (A > 0.) { if (a0 && !a1) { t1 = t0; t0 = 0.; } else if (a1 && !a0) { t0 = t1; t1 = tm; } else if (!a0 && !a1) { o = vec4(0.); return; } }
  else if (!a0 && !a1) { o = vec4(0.); return; }
  t0 = max(t0, 0.); t1 = min(t1, tm); if (t1 <= t0) { o = vec4(0.); return; }
  float dt = (t1 - t0) / float(STEPS), t = t0 + dt * h(gl_FragCoord.xy + fract(time) * 91.); vec3 sum = vec3(0.);
  for (int i = 0; i < STEPS; i++) { vec3 x = eye + d * t, L; vec3 e = beam(0, x, L); float g = dot(d, L); sum += e * (.55 + .45 * n3(x * vec3(.7, .9, .7) + vec3(time * .10, -time * .04, 0.))) * (.35 + .65 * pow(.5 + .5 * g, 3.)); t += dt; }
  vec3 c = show(sum * dt * haze * .0042); c = max(c - .012, 0.) * vec3(1., .945, .86); o = vec4(c, 1.);
}`,
      uniforms: { ...lights, depth: { value: null }, inv: { value: new T.Matrix4() }, eye: { value: new T.Vector3() }, haze: { value: 1 } },
    });
  }

  resize(w: number, h: number) {
    this.target.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1));
  }

  render(gl: Gl, camera: T.PerspectiveCamera, depth: T.Texture | null) {
    const u = this.mat.uniforms;
    u.depth!.value = depth;
    u.haze!.value = this.state.haze;
    (u.inv!.value as T.Matrix4).multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    (u.eye!.value as T.Vector3).setFromMatrixPosition(camera.matrixWorld);
    gl.blit(this.mat, this.target);
  }
}
