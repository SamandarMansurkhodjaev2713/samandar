// Сцены лаборатории павильона: сетка с нормалями, живой свет, запечённые куски рядом с кадром-образцом.
import { glslLight, glslShow as rough, lights, spots, syncLights, Shadow } from '/src/world/light.ts';

// точный цвет: таблица 32x32x32 вместо приближённой формулы (art/pav_agx.py); ?tone=old вернёт формулу
const old = new URLSearchParams(location.search).get('tone') === 'old', lut = { value: null };
const glslShow = old ? rough : `uniform highp sampler3D agx; vec3 show(vec3 v) { vec3 p = clamp((log2(max(v, 0.) + .001953125) + 9.) / 15., 0., 1.); return texture(agx, p * (31. / 32.) + .5 / 32.).rgb; }`;
export async function tone(T) { const b = new Uint8Array(await (await fetch('/world/pav_agx.bin')).arrayBuffer()), a = new Uint8Array(32768 * 4).fill(255); for (let i = 0; i < 32768; i++) a.set(b.subarray(i * 3, i * 3 + 3), i * 4); const t = new T.Data3DTexture(a, 32, 32, 32); t.minFilter = t.magFilter = T.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; lut.value = t; }

export const K = (t) => { // цвет лампы относительно 4300 К, как в src/take/kit.py
  const bb = (t) => { t /= 100; const r = t <= 66 ? 255 : 329.7 * (t - 60) ** -.1332, g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -.0755, b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; return [r, g, b].map((v) => Math.min(255, Math.max(1, v)) / 255); };
  const a = bb(t), b = bb(4300), c = a.map((v, i) => v ** 2.2 / b[i] ** 2.2), m = Math.max(...c); return c.map((v) => v / m);
};

const vs = `out vec3 vN, vW; out vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
const live = (T, map, orm) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: vs, side: T.FrontSide, uniforms: { ...lights, agx: lut, map: { value: map }, orm: { value: orm }, has: { value: map ? 1 : 0 } }, fragmentShader: `in vec3 vN, vW; in vec2 vUv; out vec4 o; uniform sampler2D map, orm; uniform float has; ${glslLight} ${glslShow}
void main() { vec3 col = vec3(.4, .02, .015), q = vec3(.35, 0., 1.); if (has > .5) { col = texture(map, vUv).rgb; col *= col; q = texture(orm, vUv).rgb; } o = vec4(show(shade(vW, normalize(vN), normalize(cameraPosition - vW), col, q.r, q.g, q.b)), 1.); }` });
const flat = (T, map) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: vs, uniforms: { map: { value: map }, has: { value: map ? 1 : 0 } }, fragmentShader: `in vec3 vN, vW; in vec2 vUv; out vec4 o; uniform sampler2D map; uniform float has; void main() { vec3 n = normalize(vN); float d = .25 + .6 * max(dot(n, normalize(vec3(-.4, .7, .6))), 0.) + .15 * max(dot(n, normalize(vec3(.9, -.1, .3))), 0.); o = vec4(has > .5 ? texture(map, vUv).rgb : vec3(d), 1.); }` });
const normals = (T) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: vs, side: T.DoubleSide, fragmentShader: `in vec3 vN; out vec4 o; void main() { o = vec4(gl_FrontFacing ? normalize(vN) * .5 + .5 : vec3(1., 0., 1.), 1.); }` });
const num = (s, d) => (s ? s.split(',').map(Number) : d);

/** общая камера: at, to, fov в градусах по вертикали; координаты Blender x,y,z */
const cam = (T, c, q, at, to, fov) => { const a = num(q.get('at'), at), b = num(q.get('to'), to); c.fov = +(q.get('fov') ?? fov); c.position.set(a[0], a[2], -a[1]); c.lookAt(b[0], b[2], -b[1]); c.updateProjectionMatrix(); };

export const scenes = {
  /** сетка куска: m=имя, v=n нормали, иначе серая глина; t=текстура */
  async mesh({ T, r, S, c, q, model, tex }) {
    const m = await model(q.get('m')), t = q.get('t') ? await tex(q.get('t')) : null, mt = q.get('v') === 'n' ? normals(T) : flat(T, t), only = q.get('only')?.split(','); let x = 0;
    m.traverse((o) => { if (o.isMesh) { o.material = mt; } });
    for (const o of [...m.children]) { if (only && !only.includes(o.name)) o.visible = false; else if (q.get('row')) { o.position.set(x, 0, 0); x += +q.get('row'); } if (q.get('rot')) o.rotation.y = +q.get('rot'); }
    S.add(m); cam(T, c, q, [0, -12, 2], [0, 0, 1.5], 30); r.render(S, c); console.log(m.children.map((o) => o.name).join(' '), r.info.render.triangles, r.info.render.calls);
  },

  /** первый кадр: буквы и пол под живым светом. v=hero|home|near|back, z=высота низа букв */
  async letters({ T, r, S, c, q, model, tex }) {
    const [m, map, orm, meta, f, d] = await Promise.all([model('pav_letters'), tex('pav_letters'), tex('pav_letters_orm'), (await fetch('/art/out/pav_letters.json')).json(), tex('pav_floor'), tex('pav_detail', 1)]), mt = live(T, map, orm), v = q.get('v') ?? 'hero';
    const part = Object.fromEntries(m.children.map((o) => [o.name, o])), G = new T.Group(), home = v === 'home', y0 = home ? 25.6 : 16.5, z0 = +(q.get('z') ?? (home ? 10.63 : 0)), casters = [];
    for (const L of meta.row) {
      const o = part[L.ch].clone(); o.traverse((n) => { if (n.isMesh) n.material = mt; }); o.position.set(L.x, z0, -(home ? y0 : y0 - .88 * (L.x / 8) ** 2)); o.rotation.y = home ? 0 : -L.x * .015; if (q.get('turn')) o.rotation.y += +q.get('turn'); G.add(o); casters.push(o);
      for (const [x, y, z] of meta.letters[L.ch].eyes) for (const [n, dz, len] of [['eye', 0, 1], ['hook', meta.hook.seat, 1], ['rope', meta.hook.seat + meta.hook.top, 9]]) { const e = part[n].clone(); e.traverse((k) => { if (k.isMesh) k.material = mt; }); e.position.set(x, z + dz, -y); e.scale.y = len; o.add(e); }
    }
    S.add(G); const B = (x, y, z) => new T.Vector3(x, z, -y), put = (i, at, to, W, cone, blend, k) => { const s = spots[i], a = cone / 2 * Math.PI / 180; s.pos.copy(at); s.to.copy(to); s.color.setRGB(...K(k)); s.angle = a; s.soft = blend; s.power = W / (4 * Math.PI); };
    if (home) { [-6.4, -2.1, 2.1, 6.4].forEach((x, i) => put(i, B(x, 19, 14.6), B(x * .95, 26, 12.2), 820, 70, .8, 4000)); put(4, B(-13, 11, 9), B(0, 26, 4.5), 5200, 60, .6, 7500); put(5, B(-16.45, 24, 15.53), B(-2.2, 12.8, 0), 17000, 19, .1, 4300); }
    else { put(0, B(-9.2, 22.8, 7.22), B(.56, 13.36, 0), 35840, 33, .06, 4200); put(1, B(-6.4, 5.6, 5.06), B(1.2, 16.5, 1.44), 2304, 74, .9, 4300); [-6.5, -2.2, 2.2, 6.5].forEach((x, i) => put(2 + i, B(x, 13.6, 4.74), B(x * 1.05, 16.4, 1.36), 736 * [.8, 1, 1.1, 1.15][i], 84, .9, 3900)); }
    if (q.get('marks')) { const [mm, a, b] = await Promise.all([model('pav_marks'), tex('pav_marks'), tex('pav_marks_orm')]), m3 = live(T, a, b); mm.traverse((o) => { if (o.isMesh) o.material = m3; }); S.add(mm); }
    if (q.get('top')) { put(0, B(-9, 13.5, 6), B(-.5, 7.4, 0), 33000, 57, .16, 3400); for (let i = 1; i < 6; i++) spots[i].power = 0; const [rm, rt] = await Promise.all([model('pav_rails'), tex('pav_rails')]), m4 = flat(T, rt); rm.traverse((o) => { if (o.isMesh) o.material = m4; }); S.add(rm); G.visible = false; }
    if (q.get('stage')) { const [st, sm] = await Promise.all([model('pav_stage'), tex('pav_stage')]), fm = flat(T, sm); st.traverse((o) => { if (o.isMesh) o.material = fm; }); S.add(st); }
    syncLights(); const sh = new Shadow(2048); G.updateMatrixWorld(true); sh.render(r, casters); r.setRenderTarget(null);
    const g = new T.PlaneGeometry(44, 36); g.rotateX(-Math.PI / 2); g.translate(0, 0, -14); const fl = new T.Mesh(g, new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: vs, uniforms: { ...lights, agx: lut, map: { value: f }, detail: { value: d }, has: { value: f ? 1 : 0 } }, fragmentShader: `in vec3 vN, vW; in vec2 vUv; out vec4 o; uniform sampler2D map, detail; uniform float has; ${glslLight} ${glslShow}
void main() { vec3 col = vec3(.03), N = vec3(0., 1., 0.); float ro = .3; if (has > .5) { vec4 t = texture(map, vUv); vec3 k = texture(detail, vW.xz / 1.5).rgb; col = t.rgb * t.rgb * (.8 + .4 * k.b); ro = t.a; N = normalize(vec3((k.x - .5) * .5, 1., (k.y - .5) * .5)); } o = vec4(show(shade(vW, N, normalize(cameraPosition - vW), col, max(ro, .08), 0., 1.)), 1.); }` })); S.add(fl);
    const view = { hero: [[0, 0, 2.3], [0, 16.5, 2.0], 38], home: [[-1.6, -9.5, 1.5], [0, 26, 5.6], 34], near: [[-1.2, 11.2, 1.7], [-3.4, 16.4, 1.9], 34], back: [[7, 27, 5], [0, 16.6, 1.5], 40] }[v]; cam(T, c, q, ...view); if (v === 'hero' && !q.get('at')) { c.rotation.set(0, 0, 0); c.fov = 2 * Math.atan(18 / 30 / c.aspect) * 180 / Math.PI; c.setViewOffset(innerWidth, innerHeight, 0, .036 * innerWidth, innerWidth, innerHeight); c.updateProjectionMatrix(); } r.render(S, c); console.log(r.info.render.triangles, r.info.render.calls);
  },

  /** дом: каркас k=w|t, комнаты какие уже запечены, буквы на крыше живые */
  async house({ T, r, S, c, q, model, tex }) {
    const k = q.get('k') ?? 'w', [F, map, meta, M, lm, orm, lj] = await Promise.all([model('pav_frame_' + k), tex('pav_frame_' + k), (await fetch(`/art/out/pav_frame_${k}.json`)).json(), model('pav_letters'), tex('pav_letters'), tex('pav_letters_orm'), (await fetch('/art/out/pav_letters.json')).json()]);
    const fm = flat(T, map); F.traverse((o) => { if (o.isMesh) o.material = fm; }); S.add(F); const mt = live(T, lm, orm), part = Object.fromEntries(M.children.map((o) => [o.name, o])), f = meta.sign.h / 3.2;
    for (const L of lj.row) { const o = part[L.ch].clone(); o.traverse((n) => { if (n.isMesh) n.material = mt; }); o.position.set(L.x * f, meta.sign.y, -meta.sign.front); o.scale.multiplyScalar(f); S.add(o); }
    const B = (x, y, z) => new T.Vector3(x, z, -y), put = (i, at, to, W, cone, blend, col) => { const s = spots[i], a = cone / 2 * Math.PI / 180; s.pos.copy(at); s.to.copy(to); s.color.setRGB(...col); s.angle = a; s.soft = blend; s.power = W / (4 * Math.PI); }, zl = meta.sign.y + meta.sign.h / 2, n = k === 'w' ? 4 : 2;
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * meta.tw / n * 1.05; put(i, B(x, 19, meta.top + 4.3), B(x * .97, 26.3, zl), 820 * [.8, 1, 1.1, 1.15][i], 62, .9, K(3900)); } put(4, B(-13, 11, 9), B(0, 26, 4.5), 5200, 62, .9, [.55, .7, 1]); put(5, B(0, 25.2, meta.top - .4), B(0, 26.6, zl), k === 'w' ? 90 : 60, 170, .9, [1, .8, .55]); syncLights();
    await Promise.all(Object.entries(meta.cells).map(async ([id, cell]) => { if (!(await has(`/world/${id}.glb`)) || !(await has(`/world/${id}.ktx2`))) return; const [g, t] = await Promise.all([model(id), tex(id)]), m = flat(T, t); g.traverse((o) => { if (o.isMesh) o.material = o.name.startsWith('glass') ? new T.MeshBasicMaterial({ visible: false }) : m; }); g.position.set(cell.x, cell.z, -26); S.add(g); }));
    { const [ct, cm] = await Promise.all([model('pav_city'), tex('pav_city')]), m = flat(T, cm); ct.traverse((o) => { if (o.isMesh) o.material = m; }); S.add(ct); }
    const v = { w: [[1.2, .6, 3.2], [1.2, 26, 6.6], 38], t: [[0, -9, 6], [0, 26, 9.4], 38] }[k]; cam(T, c, q, ...v); r.render(S, c); console.log(r.info.render.triangles, r.info.render.calls);
  },

  /** площадка группы и вид сверху: запечённое как есть; n=pav_crew|pav_rails, кадр по образцу */
  async set({ T, r, S, c, q, model, tex }) {
    const n = q.get('n') ?? 'pav_crew', J = await (await fetch(`/art/out/${n}.json`)).json();
    for (const k of n === 'pav_crew' ? [n, n + '_floor'] : [n]) { const [g, t] = await Promise.all([model(k), tex(k)]), m = flat(T, t); g.traverse((o) => { if (o.isMesh) o.material = m; }); S.add(g); }
    if (q.get('at')) cam(T, c, q, [0, 0, 1.15], [0, 7, 1.15], 30); else { const k = J.camera; c.position.set(k.at[0], k.at[2], -k.at[1]); c.rotation.set((k.pitch ?? 0) * Math.PI / 180, 0, 0); c.fov = 2 * Math.atan(18 / k.lens / c.aspect) * 180 / Math.PI; c.setViewOffset(innerWidth, innerHeight, 0, -(k.shift?.[1] ?? 0) * innerWidth, innerWidth, innerHeight); c.updateProjectionMatrix(); }
    r.render(S, c); console.log(r.info.render.triangles, r.info.render.calls);
  },
};
const has = async (u) => (await fetch(u, { method: 'HEAD' })).headers.get('content-type')?.includes('html') === false;
