# Павильон: общая часть. Функции запекания берём из bake.py, здесь только то, чего там нет:
# запекание по группам (подвижная часть не кладёт тень на соседей), свои развёртки, цвет и шероховатость без ламп.
import bpy, bmesh, sys, os, json, time, math
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.dirname(HERE); SRC = os.path.join(os.path.dirname(SITE), 'src'); OUT = HERE + '/out'
JOB = {}
for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []): JOB.update(json.loads(a))
DRY = bool(JOB.get('dry')); sys.dont_write_bytecode = True
_a = sys.argv; sys.argv = ['x', '--', 'none']; BK = {'__file__': HERE + '/bake.py', '__name__': 'bake_defs'}
exec(compile(open(HERE + '/bake.py').read().split('\nspec = importlib')[0], 'bake.py', 'exec'), BK); sys.argv = _a; say, tris = BK['say'], BK['tris']
V3 = lambda *p: np.array(p, float)


# ---------- сцены из src
class LOD: tube = 1.; lathe = 1.; ch = 0.


def light_kit(B):
    """те же предметы, но легче: меньше граней у труб, у дальних брусков нет фаски"""
    t0, l0, b0 = B.tube, B.lathe, B.box

    def tube(s, pts, r, m, n=12, cap=True, closed=False): t0(s, pts, r, m, max(5, round(n * LOD.tube)), cap, closed)

    def lathe(s, c, axis, prof, m, n=32, up=None): l0(s, c, axis, prof, m, max(8, round(n * LOD.lathe)), up)

    def box(s, c, size, m, end=None, rot=None, ch=.003, ply=False, grain=None):
        if rot is not None and np.linalg.det(rot) < 0: rot = np.asarray(rot, float) * np.array([1., -1., 1.])      # у наклонных брусков нормали смотрели внутрь
        if ch >= LOD.ch and min(size) > ch * 2.2: return b0(s, c, size, m, end, rot, ch, ply, grain)
        c, h = np.asarray(c, float), np.asarray(size, float) / 2; Rm = np.asarray(rot, float) if rot is not None else np.eye(3); g = int(np.argmax(h)) if grain is None else grain; f0 = np.random.RandomState(len(s.v) % 9999).uniform(0, 50, 2)
        for k in range(3):
            i, j = [a for a in range(3) if a != k]
            if h[i] < 1e-5 or h[j] < 1e-5: continue
            for q in (-1, 1):
                Q = []
                for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): p = np.zeros(3); p[k] = q * h[k]; p[i] = a * h[i]; p[j] = b * h[j]; Q.append(p)
                if np.cross(Q[1] - Q[0], Q[2] - Q[1]) @ Q[0] < 0: Q = Q[::-1]
                u, w = (g, i if j == g else j) if g in (i, j) else (i, j); o = s.verts([c + Rm @ p for p in Q]); s.face([o, o + 1, o + 2, o + 3], [(p[u] + f0[0], p[w] + f0[1]) for p in Q], (end or m) if k == g else m)
    B.tube, B.lathe, B.box = tube, lathe, box


def take():
    """модули «Одного дубля» с героем из holo2: он нужен только ради точек рук"""
    sys.path.insert(0, SRC + '/take'); import take as T
    T.reload_all(); s = T.clear(); T.R.seed(7); T.materials(); light_kit(T.kit.B); T.hero2(dict(shot='hero'), 1890); return T, s


def made(fn, *a, **k):
    """сетки, которые появились за один вызов"""
    b = set(bpy.data.objects); r = fn(*a, **k); bpy.context.view_layer.update(); return [o for o in bpy.data.objects if o not in b and o.type == 'MESH'], r


def pose(T, name, at, rot, seed=.3, keep_light=True, spill=5.):
    """ставим голограмму, забираем точки рук и её свет, саму фигуру убираем"""
    b = set(bpy.data.objects); o, j = T.man(name, tuple(at), rot, seed, 5., 0, spill=spill); bpy.context.view_layer.update()
    for q in [q for q in bpy.data.objects if q not in b]:
        if q.type == 'LIGHT' and keep_light: continue
        bpy.data.objects.remove(q)
    return {k: np.array(v) for k, v in j.items()}


def centre(o): return np.array([o.matrix_world @ Vector(c) for c in o.bound_box]).mean(0)


def camera(at, to):
    c = bpy.data.cameras.new('bk'); o = bpy.data.objects.new('bk_cam', c); bpy.context.scene.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.view_layer.update(); return o


def ring(c, r, az, el): return [tuple(V3(*c) + r * V3(math.sin(math.radians(a)) * math.cos(math.radians(e)), -math.cos(math.radians(a)) * math.cos(math.radians(e)), math.sin(math.radians(e)))) for a in az for e in el]


# ---------- цвет и шероховатость без ламп
def chan(t, sock, what):
    """достаём из любой смеси шейдеров один канал: col, r или m"""
    n = sock.node
    if n.type == 'BSDF_PRINCIPLED': i = n.inputs[dict(col='Base Color', r='Roughness', m='Metallic')[what]]; return i.links[0].from_socket if i.is_linked else (tuple(i.default_value) if what == 'col' else (float(i.default_value),) * 3 + (1.,))
    if n.type == 'EMISSION': i = n.inputs[0]; return (i.links[0].from_socket if i.is_linked else tuple(i.default_value)) if what == 'col' else ((.5,) * 3 + (1.,) if what == 'r' else (0., 0., 0., 1.))
    if n.type == 'MIX_SHADER': a, b = (chan(t, n.inputs[k].links[0].from_socket, what) for k in (1, 2)); return mixc(t, n.inputs[0].links[0].from_socket if n.inputs[0].is_linked else n.inputs[0].default_value, a, b)
    if n.type == 'ADD_SHADER': return chan(t, n.inputs[0].links[0].from_socket, what)
    return (.02, .02, .02, 1.)


def feed(t, i, x):
    if hasattr(x, 'node'): t.links.new(x, i)
    else: i.default_value = x


def mixc(t, f, a, b): n = t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.clamp_factor = True; feed(t, n.inputs[0], f); feed(t, n.inputs[6], a); feed(t, n.inputs[7], b); return n.outputs[2]


def flat(mats, kind, ao=.5):
    """подменяем шейдер излучением нужного канала; возвращает функцию, которая всё ставит назад"""
    back = []
    for m in mats:
        t = m.node_tree; out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL' and n.inputs[0].is_linked); src = out.inputs[0].links[0].from_socket; keep = set(t.nodes); e = t.nodes.new('ShaderNodeEmission')
        if kind == 'col': feed(t, e.inputs[0], chan(t, src, 'col'))
        else:
            c = t.nodes.new('ShaderNodeCombineColor')
            for k, w in enumerate(('r', 'm')):
                v = chan(t, src, w)
                if hasattr(v, 'node'): t.links.new(v, c.inputs[k])
                else: c.inputs[k].default_value = v[0]
            a = t.nodes.new('ShaderNodeAmbientOcclusion'); a.samples = 16; a.inputs['Distance'].default_value = ao; t.links.new(a.outputs['AO'], c.inputs[2]); t.links.new(c.outputs[0], e.inputs[0])
        t.links.new(e.outputs[0], out.inputs[0]); back.append((t, out, src, keep))

    def undo():
        for t, out, src, keep in back:
            t.links.new(src, out.inputs[0])
            for n in list(t.nodes):
                if n not in keep: t.nodes.remove(n)
    return undo


# ---------- развёртка: готовые острова остаются, остальное режется само
def unwrap(objs, W, size, margin):
    raw = [o for o in objs if not o.get('pre')]; bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        if o.get('pre'): o.data.uv_layers.active = o.data.uv_layers['bake']; o.data.uv_layers['UV'].active_render = True
    for o in raw:
        me = o.data; r = me.uv_layers.active_render or (me.uv_layers[0] if me.uv_layers else None); rn = r.name if r else None; k = me.uv_layers.new(name='bake', do_init=False); me.uv_layers.active = k
        if rn: me.uv_layers[rn].active_render = True
        o.select_set(True)
    if raw: bpy.context.view_layer.objects.active = raw[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    top = np.percentile(np.concatenate([w for w in W.values() if len(w)]), 97); R = []; w_, h_ = [], []; LEAST = BK['LEAST']
    for o in objs:
        me = o.data; u, pf, lab = BK['islands'](me, me.uv_layers['bake']); M = np.array(o.matrix_world); s3 = abs(np.linalg.det(M[:3, :3])) ** (2 / 3); ar = np.empty(len(me.polygons)); me.polygons.foreach_get('area', ar); ar *= s3; w = W[o.name]; st = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', st)
        ids, li = np.unique(lab, return_inverse=True); li = li.ravel(); fi = li[st]; n = len(ids); nx = np.r_[1:len(u), 0]; end = np.r_[st[1:], len(u)] - 1; nx[end] = st; a2 = np.zeros(len(st)); np.add.at(a2, pf, (u[:, 0] * u[nx, 1] - u[nx, 0] * u[:, 1]) / 2); a2 = np.abs(a2)
        A3 = np.bincount(fi, ar, n); A2 = np.bincount(fi, a2, n); We = np.bincount(fi, ar * w, n) / np.maximum(A3, 1e-12); k = np.sqrt(A3 / np.maximum(A2, 1e-14)) * np.clip(We / top, .08, 1.15); k[A2 < 1e-13] = 0
        lo = np.full((n, 2), 1e9); hi = np.full((n, 2), -1e9); np.minimum.at(lo, li, u); np.maximum.at(hi, li, u); d = np.minimum((hi - lo) * k[:, None], 30); R.append((o, u, li, lo, k, len(w_))); w_ += list(d[:, 0]); h_ += list(d[:, 1])
    w, h = np.array(w_), np.array(h_); rot = h > w; pw, ph = np.where(rot, h, w), np.where(rot, w, h); k0, x, y, mm = BK['pack'](pw, ph, size, margin); say('  островов', len(w), 'точек на метр', round(k0), 'занято', round(float((w * h).sum() * k0 * k0 / size / size), 3))
    for o, u, li, lo, k, off in R:
        i = li + off; dd = np.stack([w[i], h[i]], 1) * k0; q = (u - lo[li]) * k[li][:, None] * k0 * (np.maximum(dd, LEAST) / np.maximum(dd, 1e-7)); r = rot[i]; a = np.where(r, q[:, 1], q[:, 0]); b = np.where(r, q[:, 0], q[:, 1]); b = np.where(r, np.maximum(ph[i] * k0, LEAST) - b, b); e = np.stack([(a + x[i] + mm[i] / 2 + .5) / size, (b + y[i] + mm[i] / 2 + .5) / size], 1).astype(np.float32); o.data.uv_layers['bake'].data.foreach_set('uv', e.ravel())
    return k0


def chop(o, step=2.6):
    """длинное режем плоскостями мира на куски и разрываем, иначе одна труба в тридцать метров задаёт масштаб всей развёртки. Свет запечён, поэтому разрыв нормалей не виден"""
    M = np.array(o.matrix_world); c = np.array([M[:3, :3] @ np.array(q) + M[:3, 3] for q in o.bound_box]); lo, hi = c.min(0), c.max(0)
    if (hi - lo).max() < step * 1.3: return
    bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
    for ax in range(3):
        n = int(math.ceil((hi[ax] - lo[ax]) / step)); co = [0, 0, 0]; no = [0, 0, 0]; no[ax] = 1
        if hi[ax] - lo[ax] < step * 1.3: continue
        for i in range(1, n): co[ax] = lo[ax] + (hi[ax] - lo[ax]) * i / n + .0137; q = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=co, plane_no=no); bmesh.ops.split_edges(bm, edges=[e for e in q['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_valid])
    bm.transform(o.matrix_world.inverted()); bm.to_mesh(o.data); bm.free()


def outward(o, d=.008):
    """у ткани из двух слоёв лица иногда смотрят внутрь: Cycles всё равно, а в браузере слой пропадает. Разворачиваем"""
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); t = BVHTree.FromBMesh(bm); names = [m.name for m in o.data.materials]; bad = []
    for f in bm.faces:
        if 'canvas' not in names[f.material_index]: continue
        c = f.calc_center_median(); a, b = (t.ray_cast(c + f.normal * k * 2e-4, f.normal * k, d)[0] for k in (1, -1))
        if a is not None and b is None: bad.append(f)
    bmesh.ops.reverse_faces(bm, faces=bad); bm.to_mesh(o.data); bm.free(); say('  развёрнуто граней', len(bad)); return o


# ---------- запекание
def spread(a, m, n=8):
    """край островов растягиваем, остальное заливаем пирамидой: меньше вес и нет чёрных кромок на мелких уровнях"""
    a = a.copy(); m = m.astype(np.float32)
    for _ in range(n):
        s = np.zeros_like(a); k = np.zeros_like(m)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): r = np.roll(m, d, ax); s += np.roll(a, d, ax) * r[..., None]; k += r
        g = (m == 0) & (k > 0); a[g] = s[g] / k[g][:, None]; m[g] = 1
    P = [(a * m[..., None], m)]
    while min(P[-1][1].shape) > 2 and all(q % 2 == 0 for q in P[-1][1].shape): x, w = P[-1]; P.append((x[::2, ::2] + x[1::2, ::2] + x[::2, 1::2] + x[1::2, 1::2], w[::2, ::2] + w[1::2, ::2] + w[::2, 1::2] + w[1::2, 1::2]))
    x, w = P[-1]; c = x / np.maximum(w, 1e-6)[..., None]
    if (w == 0).any(): c[w == 0] = (x.reshape(-1, x.shape[-1]).sum(0) / max(w.sum(), 1e-6))
    for x, w in P[-2::-1]: c = np.repeat(np.repeat(c, 2, 0), 2, 1); g = w > 0; c[g] = x[g] / w[g][:, None]
    return c


def nodes_for(mats, im):
    L = []
    for m in mats:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
        for q in m.node_tree.nodes: q.select = q == n
        L.append((m, n))
    return L


def bake(groups, size, spp, cam, kind, path, ao=.5, fill=True):
    """groups: [(объекты, что скрыть на это время)]; size число или (ширина, высота); kind: light, col, orm"""
    sw, sh = (size, size) if np.isscalar(size) else size; sc = bpy.context.scene; im = bpy.data.images.new('pav', sw, sh, alpha=True, float_buffer=True, is_data=True); im.generated_color = (0, 0, 0, 0); objs = [o for g, _ in groups for o in g]; mats = list({s.material for o in objs for s in o.material_slots if s.material}); undo = flat(mats, kind, ao) if kind != 'light' else None
    N = nodes_for(mats, im); BK['gpu'](sc, spp); sc.camera = cam; b = sc.render.bake; b.use_pass_direct = b.use_pass_indirect = b.use_pass_color = True; b.view_from = 'ACTIVE_CAMERA' if cam else 'ABOVE_SURFACE'; b.target = 'IMAGE_TEXTURES'; b.margin = 0; t = time.time()
    if JOB.get('cpu'): sc.cycles.device = 'CPU'
    for k, (g, hide) in enumerate(groups):
        was = [(o, o.hide_render) for o in hide]; [setattr(o, 'hide_render', True) for o in hide]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in g]; bpy.context.view_layer.objects.active = g[0]
        bpy.ops.object.bake(type='COMBINED' if kind == 'light' else 'EMIT', use_clear=k == 0, margin=0); [setattr(o, 'hide_render', h) for o, h in was]
    a = np.empty(sw * sh * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(sh, sw, 4); m = a[..., 3] > .5; say('  ', kind, 'запечено за', round(time.time() - t, 1), 'с, накрыто', round(float(m.mean()), 3)); a = np.nan_to_num(a, nan=0., posinf=50.)
    if fill: c = spread(a[..., :3], m)
    else: c = a[..., :3]
    [m_.node_tree.nodes.remove(n) for m_, n in N]; bpy.data.images.remove(im); undo and undo(); np.save(path + '.npy', c.astype(np.float16)); return c


def contact(name, objs, w=2048, h=1676, dist=.75):
    """мягкая тень от предметов на полу павильона: только затенение углов, без ламп. Один канал, строка 0 это y=-4"""
    if JOB.get('size', 9999) < 1000: w, h = w // 4, h // 4
    bpy.context.view_layer.update(); high = lambda o: max((o.matrix_world @ Vector(q)).z for q in o.bound_box); keep = {o.name for o in objs if len(o.data.polygons) and high(o) > .004}      # сам пол из помех убираем
    was = [(o, o.hide_render) for o in bpy.data.objects if o.type in ('MESH', 'LIGHT')]
    for o, _ in was: o.hide_render = o.name not in keep
    me = bpy.data.meshes.new('ao'); me.from_pydata([(-22, -4, 0), (22, -4, 0), (22, 32, 0), (-22, 32, 0)], [], [(0, 1, 2, 3)]); me.uv_layers.new(name='bake').data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); m = bpy.data.materials.new('ao'); me.materials.append(m); t = m.node_tree; t.nodes.clear(); a = t.nodes.new('ShaderNodeAmbientOcclusion'); a.samples = 8; a.inputs['Distance'].default_value = dist; e = t.nodes.new('ShaderNodeEmission'); u = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(a.outputs['AO'], e.inputs[0]); t.links.new(e.outputs[0], u.inputs[0]); f = bpy.data.objects.new('ao', me); bpy.context.scene.collection.objects.link(f)
    im = bpy.data.images.new('ao', w, h, alpha=True, float_buffer=True, is_data=True); N = nodes_for([m], im); BK['gpu'](bpy.context.scene, JOB.get('aospp', 24)); b = bpy.context.scene.render.bake; b.view_from = 'ABOVE_SURFACE'; b.target = 'IMAGE_TEXTURES'; b.margin = 0; ts = time.time()
    if JOB.get('cpu'): bpy.context.scene.cycles.device = 'CPU'
    bpy.ops.object.select_all(action='DESELECT'); f.select_set(True); bpy.context.view_layer.objects.active = f; bpy.ops.object.bake(type='EMIT', use_clear=True, margin=0); x = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(x); x = x.reshape(h, w, 4)[..., 0]; np.save(OUT + '/pav_ao.' + name + '.npy', np.clip(x, 0, 1).astype(np.float16)); say('   тень на полу', name, round(time.time() - ts, 1), 'с, темнее 0,9:', round(float((x < .9).mean()) * 100, 1), '%')
    bpy.data.images.remove(im); bpy.data.objects.remove(f)
    for o, h_ in was: o.hide_render = h_


def exr(c, path):
    h, w = c.shape[:2]; im = bpy.data.images.new('w', w, h, alpha=True, float_buffer=True, is_data=True); im.pixels.foreach_set(np.dstack([c, np.ones((h, w), np.float32)]).astype(np.float32).ravel()); im.filepath_raw = path; im.file_format = 'OPEN_EXR'; im.save(); bpy.data.images.remove(im)


class Part:
    def __init__(s, name, objs, piv=None, cams=(), gain=1., hide=(), join=True, block=None): s.name, s.objs, s.piv, s.cams, s.gain, s.hide, s.join, s.block = name, list(objs), piv, list(cams), gain, hide, join, block


def prepare(parts, size, margin=6, extra=(), step=0):
    """невидимое выбрасываем, вес граней по виду, склейка, развёртка"""
    W = {}; every = [o for p in parts for o in p.objs]
    for p in parts:
        for o in p.objs:
            o['part'] = p.name
            if o.data.users > 1: o.data = o.data.copy()
    bpy.context.view_layer.update(); still = [o for p in parts if p.piv is None for o in p.objs] + list(extra)
    if step:
        for p in parts: [chop(o, step) for o in p.objs if not o.get('pre')]
    seen = [BK['cull'](p.objs, p.block if p.block is not None else (still if p.piv is None else p.objs), p.cams) for p in parts]
    for p, w in zip(parts, seen):
        g = p.gain if callable(p.gain) else (lambda o, k=p.gain: k)
        was = set(bpy.data.objects)
        for o in p.objs: W[o.name] = BK['drop'](o, w[o.name] * g(o), True)
        p.rest = [o for o in bpy.data.objects if o not in was]
        p.objs = [o for o in p.objs if len(o.data.polygons)]
        if p.join and len(p.objs) > 1: p.objs, Q = BK['merge'](p.objs, {o.name: W[o.name] for o in p.objs}, lambda o: 'all'); W.update(Q)
    objs = [o for p in parts for o in p.objs]; W = {o.name: W[o.name] for o in objs}; say('  видимых треугольников', sum(map(tris, objs)), {p.name: sum(map(tris, p.objs)) for p in parts}); k = unwrap(objs, W, size, margin); return k


def export(parts, name, origin=(0, 0, 0)):
    for o in bpy.data.objects: o.name = '_' + o.name
    for m in bpy.data.meshes: m.name = '_' + m.name
    P = {}
    for p in parts: P[p.name] = (p.objs, tuple(p.piv) if p.piv is not None else None)
    BK['export'](P, OUT + '/' + name + '.glb', origin, []); say('  сетка', os.path.getsize(OUT + '/' + name + '.glb') >> 10, 'КБ')


def plot(parts, name): BK['plot']([o for p in parts for o in p.objs], OUT + '/uv_' + name + '.ppm')
def meta(name, d): json.dump(d, open(OUT + '/' + name + '.json', 'w'), ensure_ascii=False, indent=1)
