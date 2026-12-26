import * as T from 'three';
import { glslLight, glslShow, lights } from './light.ts';

/** Мокрый бетон: отражает дом, буквы и голограммы. Отражение рисуется отдельно и размывается по шероховатости. */
export class Floor {
  readonly mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>;
  readonly target: T.WebGLRenderTarget;

  constructor(phone: boolean, size: number) {
    this.target = new T.WebGLRenderTarget(size, size, { type: T.UnsignedByteType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: true });
    const g = new T.PlaneGeometry(44, 36);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, -14);
    const mat = new T.ShaderMaterial({
      glslVersion: T.GLSL3,
      defines: phone ? { PHONE: 1 } : {},
      vertexShader: /* glsl */ `out vec3 vW; out vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
in vec3 vW; in vec2 vUv; out vec4 o;
uniform sampler2D mirror, map, detail, ao; uniform vec4 aoW; uniform vec2 res; uniform float has, wet, house, tone;
${glslLight}
${glslShow}
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
void main() {
  vec3 col; float rough; vec2 bump;
  if (has > .5) {
    vec4 t = texture(map, vUv); col = t.rgb * t.rgb; rough = t.a; float near = 1. - smoothstep(6., 26., length(cameraPosition - vW));
    vec3 d = texture(detail, vec2(vW.x, -vW.z) / 1.5).rgb; bump = (d.xy - .5) * .5 * near; bump.y = -bump.y; col *= mix(1., .8 + .4 * d.b, near);
    // швы плит: в большой текстуре они мягкие, резкую линию даёт формула
    vec2 j = abs(fract(vec2(vW.x, -vW.z) / 6. + vec2(.23, .31)) - .5), w = fwidth(j) + .0001, s = smoothstep(.4992 - w, .4992 + w, j) * clamp(.0016 / w, 0., 1.); col *= 1. - .75 * max(s.x, s.y); rough = mix(rough, .8, max(s.x, s.y));
    col *= mix(1., dot(texture(ao, vUv), aoW), min(1., dot(aoW, vec4(1.))));
  }
  else {
    vec2 p = vW.xz; float a = n(p * .55) * .6 + n(p * 1.7) * .3 + n(p * 5.) * .1, g = n(p * 38.); col = vec3(.050, .051, .053) * (.55 + .9 * a) * (.86 + .28 * g);
    rough = mix(.09, .42, smoothstep(.38, .62, a)); bump = vec2(n(p * 22.) - .5, n(p * 22. + 9.) - .5) * .06 * rough * 3.;
  }
  rough = mix(rough, rough * .6, wet); vec3 N = normalize(vec3(bump.x, 1., bump.y)), V = cameraPosition - vW; float dist = length(V); V /= dist;
  vec3 c = show(shade(vW, N, V, col, max(rough, .08), 0., 1.) * tone);
  vec2 uv = gl_FragCoord.xy / res + N.xz * vec2(.10, .22) / (1. + dist * .12); float lod = clamp(rough * 11. - .4, 0., 5.);
  vec3 r = textureLod(mirror, uv, lod).rgb;
#ifndef PHONE
  r = r * .4 + .3 * textureLod(mirror, uv + vec2(0., .012 + rough * .03), lod + .8).rgb + .3 * textureLod(mirror, uv - vec2(0., .012 + rough * .03), lod + .8).rgb;
#endif
  float f = .035 + .965 * pow(1. - max(dot(N, V), 0.), 5.); r *= clamp(f * 2.3 + .10, 0., .92) * (1. - rough * .7);
  c = 1. - (1. - c) * (1. - r);
  float far = smoothstep(26., 44., length(vW.xz - vec2(0., -14.))); o = vec4(c * (1. - far * .8), 1.);
}`,
      uniforms: {
        ...lights,
        mirror: { value: this.target.texture },
        map: { value: null },
        detail: { value: null },
        ao: { value: null },
        aoW: { value: new T.Vector4(0, 0, 0, 0) },
        res: { value: new T.Vector2(1, 1) },
        has: { value: 0 },
        wet: { value: 0.6 },
        house: { value: 0 },
        tone: { value: 1 },
      },
    });
    this.mesh = new T.Mesh(g, mat);
  }

  shaded = false;
  dress(map: T.Texture, detail: T.Texture, ao: T.Texture | null) {
    const u = this.mesh.material.uniforms;
    u.map!.value = map;
    u.detail!.value = detail;
    u.ao!.value = ao;
    u.has!.value = 1;
    this.shaded = ao !== null;
  }

  /** Мир зеркалится по полу: та же камера видит отражение ровно в той точке экрана, где оно лежит. */
  reflect(r: T.WebGLRenderer, scene: T.Scene, root: T.Object3D, camera: T.Camera) {
    this.mesh.visible = false;
    root.scale.y = -1;
    root.updateMatrixWorld(true);
    r.setRenderTarget(this.target);
    r.clear();
    camera.layers.disable(1);
    r.render(scene, camera);
    camera.layers.enable(1);
    root.scale.y = 1;
    root.updateMatrixWorld(true);
    this.mesh.visible = true;
  }
}
