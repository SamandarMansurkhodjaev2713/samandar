import * as T from 'three';

/** Общие для всех запечённых кусков: прожектор гостя и время. */
export const shared = {
  lamp: { value: new T.Vector3(0, 3, -20) },
  lampR: { value: 2.4 },
  lampI: { value: 0 },
  time: { value: 0 },
};

const vert = /* glsl */ `
out vec2 vUv; out vec3 vN, vW;
#ifdef FADE
in vec4 color; out float vA;
#endif
void main() {
#ifdef FADE
  vA = color.r * color.a;
#endif
  vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const frag = /* glsl */ `
in vec2 vUv; in vec3 vN, vW; out vec4 o;
#ifdef FADE
in float vA;
#endif
uniform sampler2D map; uniform float on, lampR, lampI, time, blink, lift; uniform vec3 lamp, night;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 c = texture(map, vUv).rgb;
  vec3 L = lamp - vW; float d = length(L.xy); vec3 N = normalize(vN);
  float near = exp(-d * d / (lampR * lampR)) * (.5 + .5 * max(dot(N, normalize(L)), 0.)) * lampI;
  float a = clamp(on + near * (1. - on), 0., 1.);
  if (blink > 0.) { float g = max(c.g, max(c.r, c.b)); float t = h(floor(vUv * 420.)); c *= mix(1., .35 + .9 * step(.32, fract(t * 7. + time * (.25 + t))), blink * smoothstep(.45, .8, g)); }
  vec3 dark = c * c * night * 1.4 + c * night;
  vec3 r = mix(dark, c, a) + c * near * on * .14 + lift * c;
  o = vec4(r, 1.);
#ifdef FADE
  o.a = vA;
#endif
}`;

export type Baked = T.ShaderMaterial & { uniforms: { map: T.IUniform<T.Texture | null>; on: T.IUniform<number>; blink: T.IUniform<number>; lift: T.IUniform<number>; night: T.IUniform<T.Vector3> } };

export const baked = (map: T.Texture | null = null, night = new T.Vector3(0.035, 0.05, 0.085)): Baked =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: vert,
    fragmentShader: frag,
    uniforms: { map: { value: map }, on: { value: 1 }, blink: { value: 0 }, lift: { value: 0 }, night: { value: night }, ...shared },
  }) as Baked;

/** Тонкое стекло: почти прозрачное, у края светлее, блик идёт за прожектором гостя. */
export const glass = () =>
  new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: vert,
    fragmentShader: /* glsl */ `
in vec2 vUv; in vec3 vN, vW; out vec4 o; uniform vec3 lamp; uniform float on;
void main() {
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
  float f = .03 + .5 * pow(1. - max(dot(N, V), 0.), 4.); vec3 R = reflect(-V, N);
  float s = pow(max(dot(R, normalize(lamp - vW)), 0.), 60.) * .6 + smoothstep(.35, .9, R.y) * .10;
  o = vec4(vec3(.75, .88, 1.) * (f * .25 + s) * (.25 + .75 * on), 1.);
}`,
    uniforms: { on: { value: 1 }, ...shared },
  });
