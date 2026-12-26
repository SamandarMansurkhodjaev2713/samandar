# Запекание: сцена Blender -> лёгкая сетка + одна текстура со всем светом.
# Blender -b -P bake.py -- <сценарий.py> '{"chunk":"smile","size":2048,"spp":192}' ...
# Сценарий строит сцену и возвращает для куска: объекты, камеры, подвижные части.
import bpy, sys, os, json, time, math, importlib.util
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
ARG = sys.argv[sys.argv.index('--') + 1:]; SCRIPT, JOBS = ARG[0], [json.loads(a) for a in ARG[1:]]
T0 = time.time(); say = lambda *a: print('[%6.1f]' % (time.time() - T0), *a, flush=True)
sys.dont_write_bytecode = True


def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)


def gpu(sc, spp):
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'METAL'
    c = sc.cycles; sc.render.engine = 'CYCLES'; c.device = 'GPU'; c.samples = spp; c.use_adaptive_sampling = False
    c.max_bounces = 7; c.diffuse_bounces = 4; c.glossy_bounces = 4; c.transmission_bounces = 6; c.transparent_max_bounces = 24
    c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 4; c.sample_clamp_direct = 24; c.blur_glossy = .8; c.use_light_tree = True


def is_glass(m):
    """прозрачное в текстуру не ложится: оно станет отдельной тонкой плёнкой с бликом"""
    if m is None or not m.node_tree: return False
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_GLASS': return True
        if n.type == 'BSDF_TRANSPARENT' and not any(q.type in ('BSDF_PRINCIPLED', 'BSDF_DIFFUSE', 'EMISSION') for q in m.node_tree.nodes): return True
        if n.type == 'BSDF_PRINCIPLED':
            i = n.inputs.get('Transmission Weight')
            if i and not i.is_linked and i.default_value > .5: return True
    return False


DONE = {}


def lighten(o, limit):
    """тяжёлую скульптуру упрощаем до предела, гладкость держат нормали; одинаковые сетки один раз"""
    k = (o.data.name, limit)
    if k in DONE: o.data = DONE[k]; return
    t = tris(o)
    if t <= limit: return
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = limit / t
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.remove(m); o.data = me
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); DONE[k] = me; say('  упрощено', o.name, t, '->', tris(o))


def soup(o):
    """координаты вершин в мире, треугольники, грань каждого треугольника"""
    me = o.data; me.calc_loop_triangles(); n = len(me.vertices); v = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', v); M = np.array(o.matrix_world); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    k = len(me.loop_triangles); t = np.empty(k * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); p = np.empty(k, np.int32); me.loop_triangles.foreach_get('polygon_index', p); return v, t.reshape(-1, 3), p


def cull(objs, blockers, cams, keep=()):
    """выкидываем грани, которых не видно ни с одной точки пролёта; заодно вес: насколько крупно грань видна"""
    V, F, off = [], [], 0
    for o in blockers:
        v, t, _ = soup(o); V.append(v); F.append(t + off); off += len(v)
    bvh = BVHTree.FromPolygons(np.concatenate(V).tolist(), np.concatenate(F).tolist(), all_triangles=True); say('  дерево', off)
    C = np.array(cams, float); out = {}
    for o in objs:
        me = o.data; n = len(me.polygons); M = np.array(o.matrix_world); R = np.linalg.inv(M[:3, :3]).T
        c = np.empty(n * 3); me.polygons.foreach_get('center', c); c = c.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        nr = np.empty(n * 3); me.polygons.foreach_get('normal', nr); nr = nr.reshape(-1, 3) @ R.T; nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
        ar = np.empty(n); me.polygons.foreach_get('area', ar); big = ar * abs(np.linalg.det(M[:3, :3])) ** (2 / 3) > .004
        w = np.zeros(n); vs = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', vs); vs = vs.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        D = C[None] - c[:, None]; L = np.linalg.norm(D, axis=2); cosv = np.einsum('ijk,ik->ij', D, nr) / L; score = np.where(cosv > .015, cosv, 0) ** .5 / L; order = np.argsort(-score, axis=1)
        for i in range(n):
            pts = [c[i]]
            if big[i]: q = vs[list(me.polygons[i].vertices)]; pts += list(c[i] + (q - c[i]) * .94) + list(c[i] + (q - c[i]) * .5)
            for j in order[i]:
                if score[i, j] <= 0: break
                hit = False
                for p in pts:
                    a = Vector(p + nr[i] * .004); d = Vector(C[j]) - a; l = d.length
                    if bvh.ray_cast(a, d / l, l)[0] is None: hit = True; break
                if hit: w[i] = score[i, j]; break
        if o.name in keep: w = np.maximum(w, w.max() * .5)
        out[o.name] = w
    return out


def drop(o, w, keep=True):
    """видимые грани печём; невидимые остаются в сцене отдельным объектом, иначе свет пройдёт насквозь"""
    import bmesh
    if keep and (w <= 0).any():
        q = o.copy(); q.data = o.data.copy(); q.name = 'rest_' + o.name; bpy.context.scene.collection.objects.link(q); bm = bmesh.new(); bm.from_mesh(q.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if w[f.index] > 0], context='FACES'); bm.to_mesh(q.data); bm.free(); q['part'] = 'rest'
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if w[f.index] <= 0], context='FACES'); bm.to_mesh(o.data); bm.free(); return w[w > 0]


def merge(objs, W, key):
    """каждый объект запекается отдельным проходом, поэтому мелочь склеиваем"""
    G = {}; out = []; Q = {}
    for o in objs: k = key(o); G.setdefault((k, o['part']) if k else (o.name,), []).append(o)
    for k, g in G.items():
        if len(g) > 1:
            w = np.concatenate([W[o.name] for o in g])
            for o in g:
                if o.data.users > 1: o.data = o.data.copy()
            bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in g]; bpy.context.view_layer.objects.active = g[0]; bpy.ops.object.join(); g[0]['part'] = k[1]; Q[g[0].name] = w; assert len(w) == len(g[0].data.polygons); out.append(g[0])
        else: Q[g[0].name] = W[g[0].name]; out.append(g[0])
    say('  после склейки объектов', len(out)); return out, Q


def plot(objs, path):
    """развёртка на картинке: у каждой грани свой цвет, видно щели и наложения"""
    a = np.zeros((1024, 1024, 3), np.uint8); r = np.random.RandomState(1)
    for o in objs:
        me = o.data; me.calc_loop_triangles(); u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['bake'].data.foreach_get('uv', u); u = u.reshape(-1, 2) * 1024; li = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', li); T = u[li].reshape(-1, 3, 2)
        for t in T:
            x0, y0 = np.floor(t.min(0)).astype(int); x1, y1 = np.ceil(t.max(0)).astype(int); x0, y0 = max(x0, 0), max(y0, 0); X, Y = np.meshgrid(np.arange(x0, min(x1, 1024)) + .5, np.arange(y0, min(y1, 1024)) + .5)
            if not X.size: continue
            e = lambda p, q: (q[0] - p[0]) * (Y - p[1]) - (q[1] - p[1]) * (X - p[0]); A, B_, C_ = e(t[0], t[1]), e(t[1], t[2]), e(t[2], t[0]); m = ((A >= 0) & (B_ >= 0) & (C_ >= 0)) | ((A <= 0) & (B_ <= 0) & (C_ <= 0)); a[1023 - Y[m].astype(int), X[m].astype(int)] = r.randint(60, 255, 3)
    open(path, 'wb').write(b'P6 1024 1024 255 ' + a.tobytes())


def islands(me, uv):
    """острова развёртки через слияние общих вершин"""
    n = len(me.loops); lv = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', lv); u = np.empty(n * 2, np.float32); uv.data.foreach_get('uv', u); u = u.reshape(-1, 2)
    st = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', st); tot = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', tot); pf = np.repeat(np.arange(len(st)), tot)
    key = np.stack([lv, np.round(u[:, 0] * 2e5).astype(np.int64), np.round(u[:, 1] * 2e5).astype(np.int64)], 1); _, node = np.unique(key, axis=0, return_inverse=True); node = node.ravel(); lab = np.arange(node.max() + 1)
    while True:
        mn = np.full(len(st), 1 << 60); np.minimum.at(mn, pf, lab[node]); new = lab.copy(); np.minimum.at(new, node, mn[pf]); new = new[new]
        if (new == lab).all(): break
        lab = new
    return u, pf, lab[node]


LEAST = 2.2                                                                    # ни один остров не тоньше: иначе он не накроет ни одной точки


def pack(w, h, size, m):
    """крупное по линии горизонта, мелочь рядами сверху; масштаб подбираем делением пополам. Размеры в долях, поле m в точках"""
    n = len(w); best = None; lo, hi = 0., 8.
    lo = 0; hi = 1.6 * size / math.sqrt(max((w * h).sum(), 1e-12))
    for it in range(11):
        k = (lo + hi) / 2; W = np.ceil(np.maximum(w * k, LEAST)) + 1; H = np.ceil(np.maximum(h * k, LEAST)) + 1; big = np.maximum(W, H) > 10; mm = np.where(big, m, 2); W, H = W + mm, H + mm; ok = True; x = np.zeros(n); y = np.zeros(n)
        if (W.max() > size) or (H.max() > size) or (W * H).sum() > size * size: hi = k; continue
        sky = np.zeros(size // 2, np.int32); order = np.argsort(-H * 4096 - W)
        for i in order[big[order]]:
            a = int(math.ceil(W[i] / 2)); q = np.lib.stride_tricks.sliding_window_view(sky, a) if a < 24 else None
            if q is not None: t = q.max(1)
            else:                                                                   # максимум в окне за несколько сдвигов
                t = sky.copy(); s_ = 1
                while s_ * 2 <= a: t = np.maximum(t[:-s_], t[s_:]); s_ *= 2
                r = a - s_; t = np.maximum(t[:len(t) - r], t[r:]) if r else t
            p = int(t.argmin()); y0 = t[p]
            if y0 + H[i] > size: ok = False; break
            x[i], y[i] = p * 2, y0; sky[p:p + a] = y0 + H[i]
        if ok:
            top = int(sky.max()); cx = 0; row = 0                                    # сначала закрываем впадины горизонта рядами по 64 столбца
            sm = [i for i in order if not big[i]]; g = 0
            for c in range(0, size // 2, 32):
                yy = int(sky[c:c + 32].max()); x0 = c * 2; xx = x0; rh = 0
                while g < len(sm):
                    i = sm[g]
                    if xx + W[i] > x0 + 64: xx = x0; yy += rh; rh = 0
                    if yy + H[i] > size: break
                    x[i], y[i] = xx, yy; xx += W[i]; rh = max(rh, H[i]); g += 1
            ok = g == len(sm)
        if ok: lo = k; best = (k, x.copy(), y.copy(), mm.copy())
        else: hi = k
    return best


def unwrap(objs, W, size, margin):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        me = o.data; r = me.uv_layers.active_render or (me.uv_layers[0] if me.uv_layers else None); rn = r.name if r else None
        k = me.uv_layers.new(name='bake', do_init=False); me.uv_layers.active = k
        if rn: me.uv_layers[rn].active_render = True
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); say('  развёртка')
    top = np.percentile(np.concatenate([w for w in W.values() if len(w)]), 97); R = []; w_, h_ = [], []
    for o in objs:
        me = o.data; uv = me.uv_layers['bake']; u, pf, lab = islands(me, uv); M = np.array(o.matrix_world); s3 = abs(np.linalg.det(M[:3, :3])) ** (2 / 3)
        ar = np.empty(len(me.polygons)); me.polygons.foreach_get('area', ar); ar *= s3; w = W[o.name]; st = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', st)
        ids, li = np.unique(lab, return_inverse=True); fi = li[st]; n = len(ids); nx = np.r_[1:len(u), 0]; end = np.r_[st[1:], len(u)] - 1; nx[end] = st; a2 = np.zeros(len(st)); np.add.at(a2, pf, (u[:, 0] * u[nx, 1] - u[nx, 0] * u[:, 1]) / 2); a2 = np.abs(a2)
        A3 = np.bincount(fi, ar, n); A2 = np.bincount(fi, a2, n); We = np.bincount(fi, ar * w, n) / np.maximum(A3, 1e-12); k = np.sqrt(A3 / np.maximum(A2, 1e-14)) * np.clip(We / top, .10, 1.15); k[A2 < 1e-13] = 0
        lo = np.full((n, 2), 1e9); hi = np.full((n, 2), -1e9); np.minimum.at(lo, li, u); np.maximum.at(hi, li, u); d = (hi - lo) * k[:, None]; d = np.minimum(d, 12); R.append((o, u, li, lo, k, len(w_))); w_ += list(d[:, 0]); h_ += list(d[:, 1])
    w, h = np.array(w_), np.array(h_); rot = h > w; pw, ph = np.where(rot, h, w), np.where(rot, w, h); say('  островов', len(w), 'мелких', int((np.maximum(w, h) < .02).sum())); k0, x, y, mm = pack(pw, ph, size, margin)
    say('  упаковка: точек на метр', round(k0), 'занято', round(float((w * h).sum() * k0 * k0 / size / size), 3))
    for o, u, li, lo, k, off in R:
        i = li + off; dd = np.stack([w[i], h[i]], 1) * k0; q = (u - lo[li]) * k[li][:, None] * k0 * (np.maximum(dd, LEAST) / np.maximum(dd, 1e-7)); r = rot[i]; a = np.where(r, q[:, 1], q[:, 0]); b = np.where(r, q[:, 0], q[:, 1]); b = np.where(r, np.maximum(ph[i] * k0, LEAST) - b, b); e = np.stack([(a + x[i] + mm[i] / 2 + .5) / size, (b + y[i] + mm[i] / 2 + .5) / size], 1).astype(np.float32); o.data.uv_layers['bake'].data.foreach_set('uv', e.ravel())


def bake(objs, size, spp, cam, path, margin):
    im = bpy.data.images.new('bake', size, size, alpha=True, float_buffer=True, is_data=True); im.generated_color = (0, 0, 0, 0); nodes = []
    for m in {s.material for o in objs for s in o.material_slots if s.material}:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
        for q in m.node_tree.nodes: q.select = q == n
        nodes.append((m, n))
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]
    sc = bpy.context.scene; sc.camera = cam; b = sc.render.bake; b.use_pass_direct = b.use_pass_indirect = b.use_pass_color = True; b.view_from = 'ACTIVE_CAMERA'; b.margin = margin; b.margin_type = 'EXTEND'; b.use_clear = True; b.target = 'IMAGE_TEXTURES'
    t = time.time(); bpy.ops.object.bake(type='COMBINED', use_clear=True, margin=margin); say('  запечено за', round(time.time() - t, 1), 'с')
    im.filepath_raw = path; im.file_format = 'OPEN_EXR'; im.save(); [m.node_tree.nodes.remove(n) for m, n in nodes]; bpy.data.images.remove(im)


def export(parts, path, origin, glass):
    """каждая часть отдельным узлом; одна развёртка, нормали, без материалов"""
    for m in list(bpy.data.objects): m.select_set(False)
    made = []; mat = bpy.data.materials.new('b'); gm = bpy.data.materials.new('g')
    for name, (objs, piv) in list(parts.items()) + ([('glass', (glass, None))] if glass else []):
        V, N, F, U, off = [], [], [], [], 0
        for o in objs:
            me = o.data
            if not len(me.polygons): continue
            v, t, _ = soup(o); li = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', li); cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn); M = np.array(o.matrix_world); cn = cn.reshape(-1, 3) @ np.linalg.inv(M[:3, :3]); cn /= np.maximum(np.linalg.norm(cn, axis=1, keepdims=True), 1e-9)
            lay = me.uv_layers.get('bake'); u = np.zeros(len(me.loops) * 2, np.float32); lay and lay.data.foreach_get('uv', u); u = u.reshape(-1, 2)
            V.append(v[t.ravel()]); N.append(cn[li]); U.append(u[li])
        if not V: continue
        V, N, U = map(np.concatenate, (V, N, U)); p = np.array(piv if piv else origin, float); key = np.concatenate([np.round(V * 4000), np.round(N * 60), np.round(U * 16384)], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); v, n, u = V[first] - p, N[first], U[first]; f = inv.reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        me = bpy.data.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32)); me.update(calc_edges=True); q = me.uv_layers.new(name='uv'); q.data.foreach_set('uv', u[f.ravel()].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.normals_split_custom_set(n[f.ravel()].tolist()); me.materials.append(gm if name == 'glass' else mat)
        o = bpy.data.objects.new(name, me); o.location = p - np.array(origin); bpy.context.scene.collection.objects.link(o); made.append(o); say('  часть', name, len(f), 'треугольников', len(v), 'вершин')
    for o in made: o.select_set(True)
    bpy.context.view_layer.objects.active = made[0]; bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False, export_yup=True, export_materials='EXPORT', export_normals=True, export_texcoords=True, export_animations=False)
    for o in made: bpy.data.objects.remove(o)


spec = importlib.util.spec_from_file_location('scenario', SCRIPT if os.path.isabs(SCRIPT) else os.path.join(HERE, SCRIPT)); SC = importlib.util.module_from_spec(spec); spec.loader.exec_module(SC)
for J in JOBS:
    say('КУСОК', J); sc = bpy.context.scene; G = SC.chunk(J); size, spp, mg = J.get('size', 2048), J.get('spp', 192), J.get('margin', 6)
    # G: objs (что печём), cams (точки пролёта), cam (откуда блики), limit(o), parts {имя: (выбор(o, материал, центр), ось)}, origin
    objs = []; glass = []
    for o in G['objs']: lighten(o, G['limit'](o))
    import bmesh
    for o in G['objs']:                                                                 # стекло отдельно, подвижные части отдельно
        if o.data.users > 1: o.data = o.data.copy()
        me = o.data; gl = [is_glass(s.material) for s in o.material_slots]; cen = np.empty(len(me.polygons) * 3); me.polygons.foreach_get('center', cen); M = np.array(o.matrix_world); cen = cen.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi); nm = np.array([s.material.name.split('.')[0] if s.material else '' for s in o.material_slots] or ['']); lab = np.zeros(len(me.polygons), int)
        for i, (pn, (pick, piv)) in enumerate(G.get('parts', {}).items()): lab[pick(o, nm[mi], cen)] = i + 2
        if gl: lab[np.array(gl)[mi] & (lab == 0)] = 1
        for v in np.unique(lab):
            if v == 0 and (lab == 0).all(): q = o; q['part'] = 'main'
            else:
                q = o.copy(); q.data = o.data.copy(); sc.collection.objects.link(q); bm = bmesh.new(); bm.from_mesh(q.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if lab[f.index] != v], context='FACES'); bm.to_mesh(q.data); bm.free(); q['part'] = 'main' if v == 0 else 'glass' if v == 1 else list(G['parts'])[v - 2]
            (glass if v == 1 else objs).append(q)
        if not (lab == 0).all(): o.hide_render = True; o.hide_set(True); o['off'] = 1
    bpy.context.view_layer.update(); say('  объектов', len(objs), 'стекла', len(glass), 'треугольников', sum(map(tris, objs)))
    block = [o for o in sc.objects if o.type == 'MESH' and not o.get('off') and o.get('part') not in ('glass',) and not (o.get('part') not in (None, 'main')) and o.visible_camera and G.get('block', lambda o: True)(o)]
    W = cull(objs, block, G['cams'], ()); W = {o.name: drop(o, W[o.name] * G.get('gain', lambda o: 1.)(o)) for o in objs}; objs = [o for o in objs if len(o.data.polygons)]; say('  видимых треугольников', sum(map(tris, objs)))
    if glass: GW = cull(glass, block, G['cams']); [drop(o, GW[o.name], False) for o in glass]; glass = [o for o in glass if len(o.data.polygons)]
    objs, W = merge(objs, W, G.get('join', lambda o: None)); unwrap(objs, W, size, mg)
    if J.get('dry'): plot(objs, OUT + '/uv_' + J['chunk'] + '.ppm'); continue
    gpu(sc, spp); name = OUT + '/' + J.get('name', J['chunk'])
    bake(objs, size, spp, G['cam'], name + '.exr', mg)
    P = {'main': ([o for o in objs if o['part'] == 'main'], None)}
    for pn, (_, piv) in G.get('parts', {}).items(): P[pn] = ([o for o in objs if o['part'] == pn], piv)
    export(P, name + '.glb', G['origin'], glass); json.dump(G.get('meta', {}), open(name + '.json', 'w')); say('ГОТОВО', J['chunk'])
    for o in list(bpy.data.objects):
        if o.get('part') or o.get('off'): bpy.data.objects.remove(o)
