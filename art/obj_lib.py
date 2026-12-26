"""Печь предметов. Собирает сцену Blender в одну сетку с одной текстурой: всё печётся за один проход, части разделяются при выгрузке.
Берёт развёртку и упаковку из bake.py главного, своё здесь: слияние без потери координат материала, разные камеры для бликов,
отражения плёнок отдельным слоем, очистка от шума по цвету и нормали, открытые крышки, прозрачность по вершинам."""
import bpy, bmesh, sys, os, json, time, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + '/out'; SRC = os.path.abspath(HERE + '/../../src'); os.makedirs(OUT, exist_ok=True); sys.dont_write_bytecode = True
JOBS = [json.loads(a) for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else [{}]
_a = sys.argv; sys.argv = ['x', '--', 'x']; B = {'__file__': HERE + '/bake.py', '__name__': 'bake_lib'}; exec(compile(open(HERE + '/bake.py').read().split('\nspec = importlib')[0].replace('d = np.minimum(d, 12);', ''), 'bake.py', 'exec'), B); sys.argv = _a
say = B['say']; is_glass = lambda m: B['is_glass'](m) or bool(m and m.name.split('.')[0] == 'стекло'); sc = lambda: bpy.context.scene
rot = lambda ax, deg: np.array(Matrix.Rotation(math.radians(deg), 3, ax))


# ------------------------------------------------------------------ сбор: из любых объектов в простые массивы
class Piece:
    """v вершины в мире, t треугольники, m материал каждого, n нормаль каждого угла, uv, o координаты материала; part имя узла, group проход запекания"""
    def __init__(s, **k): s.__dict__.update(k)


GEO = {}
PLATE = {'лицо', 'карта', 'дверь', 'окантовка', 'пульт', 'поле клавиш', 'колодец', 'накладка монет', 'рамка лотка', 'рамка короба', 'короб', 'шторка', 'шторка возврата', 'цоколь', 'кромка лотка', 'рейка', 'щель двери', 'клапан', 'бок', 'низ', 'рама', 'лицо внутри'}
def raw(ob, dg, limit):
    k = (ob.original.name, limit)
    if k in GEO: return GEO[k]
    me = bpy.data.meshes.new_from_object(ob, preserve_all_data_layers=True, depsgraph=dg); me.calc_loop_triangles(); n0 = len(me.loop_triangles)
    if limit and n0 > limit:
        q = bpy.data.objects.new('tmp', me); sc().collection.objects.link(q); d = q.modifiers.new('d', 'DECIMATE'); d.ratio = limit / n0; d2 = bpy.context.evaluated_depsgraph_get(); me2 = bpy.data.meshes.new_from_object(q.evaluated_get(d2)); bpy.data.objects.remove(q); bpy.data.meshes.remove(me); me = me2
        if 'custom_normal' in me.attributes: me.attributes.remove(me.attributes['custom_normal'])
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(38)); me.calc_loop_triangles()
    if ob.original.name.split('.')[0] in PLATE:                                                # у широких листов нормаль держит плоскость, а не фаска
        q = bpy.data.objects.new('tmp', me); sc().collection.objects.link(q); d = q.modifiers.new('w', 'WEIGHTED_NORMAL'); d.keep_sharp = True; d.mode = 'FACE_AREA'; d.weight = 100; me2 = bpy.data.meshes.new_from_object(q.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(q); bpy.data.meshes.remove(me); me = me2; me.calc_loop_triangles()
    nv, nt, nl = len(me.vertices), len(me.loop_triangles), len(me.loops)
    if not nt: GEO[k] = None; return None
    v = np.empty(nv * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); t = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); l = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', l); m = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', m)
    cn = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', cn); u = np.zeros((nt * 3, 2), np.float32); lay = me.uv_layers.active_render or (me.uv_layers[0] if me.uv_layers else None) if hasattr(me.uv_layers, 'active_render') else next((q for q in me.uv_layers if q.active_render), None)
    if lay: a = np.empty(nl * 2, np.float32); lay.data.foreach_get('uv', a); u = a.reshape(-1, 2)[l]
    at = {}
    for a in me.attributes:
        if a.name.startswith('.') or a.name in ('position', 'material_index', 'custom_normal', 'sharp_face', 'sharp_edge', 'uv_seam', 'crease_edge') or a.domain not in ('POINT', 'CORNER') or a.data_type not in ('FLOAT', 'FLOAT2', 'FLOAT_VECTOR', 'FLOAT_COLOR', 'BYTE_COLOR') or (lay and a.name == lay.name): continue
        w, f = {'FLOAT': (1, 'value'), 'FLOAT2': (2, 'vector'), 'FLOAT_VECTOR': (3, 'vector'), 'FLOAT_COLOR': (4, 'color'), 'BYTE_COLOR': (4, 'color')}[a.data_type]; q = np.empty(len(a.data) * w, np.float32); a.data.foreach_get(f, q); q = q.reshape(-1, w); at[a.name] = q[t] if a.domain == 'POINT' else q[l]
    r = dict(v=v, t=t.reshape(-1, 3), m=m, n=cn.reshape(-1, 3)[l].reshape(-1, 3, 3), uv=u.reshape(-1, 3, 2), at=at, mats=list(me.materials) or [None], n0=n0); bpy.data.meshes.remove(me); GEO[k] = r; return r


def collect(tag, limit=lambda o, p: 0):
    """tag(объект, имя родителя-копии, центр в мире) -> None (выбросить) или словарь part, group, gain, film"""
    dg = bpy.context.evaluated_depsgraph_get(); L = []; twice = set()
    for i in dg.object_instances:
        o = i.object; key = (o.original.name, tuple(round(x, 4) for r in i.matrix_world for x in r))          # кривая с толщиной приходит дважды: собой и своей сеткой
        if key in twice: continue
        if o.type not in ('MESH', 'CURVE', 'FONT', 'SURFACE') or (not i.is_instance and (o.original.hide_render or not o.original.visible_camera)): continue
        twice.add(key); L.append((o.original, i.matrix_world.copy(), i.parent.original if i.is_instance and i.parent else None))
    out = []; heavy = []; rng = np.random.default_rng(3)
    for o, M, par in L:
        bb = np.array([M @ Vector(c) for c in o.bound_box]); k = tag(o, par, Vector(bb.mean(0)))
        if k is None: continue
        dg = bpy.context.evaluated_depsgraph_get(); g = raw(o.evaluated_get(dg), dg, limit(o, par))
        if g is None: continue
        A = np.array(M, np.float64); R = A[:3, :3]; v = (g['v'] @ R.T + A[:3, 3]).astype(np.float32); n = g['n'] @ np.linalg.inv(R); n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9); t = g['t']
        if np.linalg.det(R) < 0: t = t[:, ::-1]; n = n[:, ::-1]; uv = g['uv'][:, ::-1]; at = {a: q.reshape(-1, 3, q.shape[-1])[:, ::-1] for a, q in g['at'].items()}
        else: uv = g['uv']; at = {a: q.reshape(-1, 3, q.shape[-1]) for a, q in g['at'].items()}
        gl = np.array([is_glass(m) for m in g['mats']])[np.clip(g['m'], 0, len(g['mats']) - 1)]; heavy.append((len(t), g['n0'], o.name))
        for film in (False, True):
            s_ = gl == film
            if s_.any(): out.append(Piece(**{**dict(part='main', group='all', gain=1.), **k}, name=o.name, v=v, t=t[s_], m=g['m'][s_], n=n[s_], uv=uv[s_], at={a: q[s_] for a, q in at.items()}, o=g['v'], on=g['n'][s_], mats=g['mats'], film=film, rnd=float(rng.random())))
    say('собрано', len(out), 'кусков, треугольников', sum(len(p.t) for p in out)); heavy.sort(reverse=True); say('  тяжёлые', [(a, b, c) for a, b, c in heavy[:14]]); return out


# ------------------------------------------------------------------ материал помнит свои координаты после слияния
SEEN = set()
def remember(m):
    if m is None or m.name in SEEN or not m.node_tree: return
    SEEN.add(m.name); N, L = m.node_tree.nodes, m.node_tree.links
    for n in list(N):
        if n.type == 'TEX_COORD':
            for k, a in (('Object', 'oco'), ('Normal', 'onr'), ('Generated', 'ogen')):
                ls = list(n.outputs[k].links)
                if ls and not n.object: q = N.new('ShaderNodeAttribute'); q.attribute_name = a; [L.new(q.outputs['Vector'], l.to_socket) for l in ls]
        elif n.type == 'TANGENT' and n.direction_type == 'UV_MAP': n.uv_map = 'UVMap'             # после слияния развёртка зовётся иначе; без неё касательная нулевая, и металл печётся чёрным
        elif n.type == 'OBJECT_INFO' and n.outputs['Random'].links: q = N.new('ShaderNodeAttribute'); q.attribute_name = 'ornd'; [L.new(q.outputs['Fac'], l.to_socket) for l in list(n.outputs['Random'].links)]


BLACK = {}
def mirror(m):
    """плёнка без прозрачности: остаётся только отражение, страница прибавляет его к тому, что позади"""
    if m.name not in BLACK:
        q = m.copy(); q.name = 'отражение ' + m.name; BLACK[m.name] = q
        for n in q.node_tree.nodes:
            if n.type in ('BSDF_TRANSPARENT', 'BSDF_TRANSLUCENT'): [q.node_tree.links.remove(l) for l in list(n.inputs[0].links)]; n.inputs[0].default_value = (0, 0, 0, 1)
            if n.type in ('BSDF_GLASS', 'BSDF_REFRACTION'): n.inputs['Color'].default_value = (0, 0, 0, 1)
    return BLACK[m.name]


def mesh_of(name, P, mats=None):
    """один объект из кусков; возвращает объект и номер куска каждого треугольника"""
    ms = []; mi = {}; V, T, MI, N, U, O, ON, RN, PI = [], [], [], [], [], [], [], [], []; off = 0; names = sorted({a for p in P for a in p.at}); AT = {a: [] for a in names}
    for i, p in enumerate(P):
        for j, m in enumerate(p.mats):
            m = mirror(m) if p.film and m and mats == 'film' else m
            if m not in mi: mi[m] = len(ms); ms.append(m)
        lut = np.array([mi[mirror(m) if p.film and m and mats == 'film' else m] for m in p.mats]); used, inv = np.unique(p.t, return_inverse=True); V.append(p.v[used]); O.append(p.o[used]); T.append(inv.reshape(-1, 3) + off); off += len(used); MI.append(lut[np.clip(p.m, 0, len(lut) - 1)]); N.append(p.n); U.append(p.uv); ON.append(p.on); RN.append(np.full(len(used), p.rnd, np.float32)); PI.append(np.full(len(p.t), i))
        for a in names: q = p.at.get(a); AT[a].append(np.zeros((len(p.t), 3, max((r.at[a].shape[-1] for r in P if a in r.at))), np.float32) if q is None else q)
    V, O, RN, T, MI, N, U, ON, PI = map(np.concatenate, (V, O, RN, T, MI, N, U, ON, PI)); nt = len(T)
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.loops.add(nt * 3); me.loops.foreach_set('vertex_index', T.astype(np.int32).ravel()); me.polygons.add(nt); me.polygons.foreach_set('loop_start', np.arange(0, nt * 3, 3, dtype=np.int32)); [me.materials.append(m) for m in ms]; me.polygons.foreach_set('material_index', MI.astype(np.int32)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(nt, bool))
    u = me.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', U.astype(np.float32).ravel()); u.active_render = True
    def put(n, kind, dom, a, f='vector'): q = me.attributes.new(n, kind, dom); q.data.foreach_set(f, a.astype(np.float32).ravel())
    put('oco', 'FLOAT_VECTOR', 'POINT', O); put('ornd', 'FLOAT', 'POINT', RN, 'value'); put('onr', 'FLOAT_VECTOR', 'CORNER', ON.reshape(-1, 3))
    for a, q in AT.items(): q = np.concatenate(q); w = q.shape[-1]; put(a, {1: 'FLOAT', 2: 'FLOAT2', 3: 'FLOAT_VECTOR', 4: 'FLOAT_COLOR'}[w], 'CORNER', q, {1: 'value', 2: 'vector', 3: 'vector', 4: 'color'}[w])
    me.normals_split_custom_set(N.reshape(-1, 3).tolist()); [remember(m) for m in ms]; o = bpy.data.objects.new(name, me); sc().collection.objects.link(o); return o, PI


# ------------------------------------------------------------------ разбор слитых сеток: на куски по связности и упрощение
def loose(t, nv):
    """номер связного куска каждого треугольника"""
    lab = np.arange(nv); a = np.concatenate([t[:, 0], t[:, 1]]); b = np.concatenate([t[:, 1], t[:, 2]])
    while True:
        m = np.minimum(lab[a], lab[b]); n = lab.copy(); np.minimum.at(n, lab[a], m); np.minimum.at(n, lab[b], m); n = n[n]; n = n[n]
        if (n == lab).all(): break
        lab = n
    _, k = np.unique(lab[t[:, 0]], return_inverse=True); return k.ravel()
def sub(p, k, **kw):
    """часть куска по маске треугольников, лишние вершины убраны"""
    u, inv = np.unique(p.t[k], return_inverse=True); return Piece(**{**p.__dict__, 'v': p.v[u], 'o': p.o[u], 't': inv.reshape(-1, 3), 'm': p.m[k], 'n': p.n[k], 'uv': p.uv[k], 'on': p.on[k], 'at': {a: q[k] for a, q in p.at.items()}, **kw})
def area_(p): q = p.v[p.t].astype(np.float64); return np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) / 2
def reduce(p, n, angle=38):
    """упростить до n треугольников; координаты материала и развёртка едут вместе с вершинами"""
    if len(p.t) <= n: return p
    o, _ = mesh_of('проще', [p]); w = o.data; M0 = list(w.materials); [w.attributes.remove(w.attributes[a]) for a in ('custom_normal',) if a in w.attributes]
    bm = bmesh.new(); bm.from_mesh(w); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bm.to_mesh(w); bm.free(); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = n / len(p.t); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); bpy.data.meshes.remove(w); me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(angle)); q = bpy.data.objects.new('готово', me); sc().collection.objects.link(q); bpy.context.view_layer.update(); GEO.pop((q.name, 0), None); g = raw(q.evaluated_get(bpy.context.evaluated_depsgraph_get()), bpy.context.evaluated_depsgraph_get(), 0); GEO.pop((q.name, 0), None); bpy.data.objects.remove(q); bpy.data.meshes.remove(me)
    at = {a: x.reshape(-1, 3, x.shape[-1]) for a, x in g['at'].items() if a not in ('oco', 'onr', 'ornd')}; oc = g['v'].copy(); oc[g['t'].ravel()] = g['at']['oco'].reshape(-1, 3); return Piece(**{**p.__dict__, 'v': g['v'], 'o': oc, 't': g['t'], 'm': g['m'], 'n': g['n'], 'uv': g['uv'], 'on': g['at']['onr'].reshape(-1, 3, 3), 'at': at, 'mats': M0})


# ------------------------------------------------------------------ что видно с точек съёмки
def tree(P): 
    V, T, off = [], [], 0
    for p in P: V.append(p.v); T.append(p.t + off); off += len(p.v)
    return BVHTree.FromPolygons(np.concatenate(V).tolist(), np.concatenate(T).tolist(), all_triangles=True)
def crowd(f, tasks, n=6):
    """раздать задания процессам: лучей миллионы, а Python считает их в один поток. tasks: [(вес, задание)], f(задание) -> массив"""
    sys.stdout.flush(); load = [0.] * n; mine = [[] for _ in range(n)]; res = [None] * len(tasks); kids = []
    for i in sorted(range(len(tasks)), key=lambda i: -tasks[i][0]): k = load.index(min(load)); load[k] += tasks[i][0]; mine[k].append(i)
    for q in mine:
        if not q: continue
        r, w = os.pipe(); pid = os.fork()
        if pid == 0:
            try:
                os.close(r)
                with os.fdopen(w, 'wb') as h: [h.write(np.asarray(f(tasks[i][1]), np.float64).tobytes()) for i in q]
            finally: os._exit(0)
        os.close(w); kids.append((q, r, pid))
    for q, r, pid in kids:
        with os.fdopen(r, 'rb') as h: d = h.read()
        os.waitpid(pid, 0); o = 0
        for i in q:
            m = len(tasks[i][1][1]) * 8; res[i] = np.frombuffer(d[o:o + m], np.float64) if o + m <= len(d) else f(tasks[i][1]); o += m
    return res
def seen(p, bvh, C, eps, big, every=False):
    """вес треугольника: насколько крупно он виден с ближайшей свободной точки; ноль значит, что его не видно никогда. Минус: видна изнанка, грань надо вывернуть"""
    q = p.v[p.t].astype(np.float64); c = q.mean(1); nr = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); ar = np.linalg.norm(nr, axis=1) / 2; nr /= np.maximum(ar * 2, 1e-12)[:, None]; w = np.zeros(len(c)); ed = np.max([np.linalg.norm(q[:, i] - q[:, i - 1], axis=1) for i in range(3)], 0)
    for a in range(0, len(c), 40000):
        s = slice(a, a + 40000); D = C[None] - c[s][:, None]; L = np.linalg.norm(D, axis=2); cv = np.einsum('ijk,ik->ij', D, nr[s]) / L; S = np.where(np.abs(cv) > .015, np.abs(cv), 0) ** .5 / L; od = np.argsort(-S, axis=1)
        if every: j = S.argmax(1); w[s] = S.max(1) * np.sign(cv[np.arange(len(j)), j]); continue
        for i in range(len(od)):
            k = a + i; pts = [c[k]]
            if ed[k] > big: pts += list(c[k] + (q[k] - c[k]) * .93) + list(c[k] + (q[k] - c[k]) * .5) + [c[k] + ((q[k][i] + q[k][i - 1]) / 2 - c[k]) * .93 for i in range(3)]
            for j in od[i]:
                if S[i, j] <= 0: break
                ok = False; g = 1. if cv[i, j] > 0 else -1.
                for x in pts:
                    f = Vector(x + nr[k] * eps * g); d = Vector(C[j]) - f; l = d.length
                    if bvh.ray_cast(f, d / l, l)[0] is None: ok = True; break
                if ok: w[k] = S[i, j] * g; break
    w[ar < 1e-12] = 0; return w
def turn(p, w):
    """вывернуть грани, у которых видна только изнанка"""
    k = w < 0
    if k.any(): p.t = p.t.copy(); p.t[k] = p.t[k][:, ::-1]; p.n = p.n.copy(); p.n[k] = -p.n[k][:, ::-1]; p.uv = p.uv.copy(); p.uv[k] = p.uv[k][:, ::-1]; p.on = p.on.copy(); p.on[k] = -p.on[k][:, ::-1]; p.at = {a: np.where(k[:, None, None], q[:, ::-1], q) for a, q in p.at.items()}
    return np.abs(w)


# ------------------------------------------------------------------ запекание
def pixels(im, size): a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(size, size, 4)
def one(groups, size, spp, kind, flt=None):
    """один проход по всем группам: у каждой своя камера для бликов. Возвращает массив, альфа это покрытие"""
    im = bpy.data.images.new('bake', size, size, alpha=True, float_buffer=True, is_data=True); im.generated_color = (0, 0, 0, 0); T = []; s = sc(); s.cycles.samples = spp; b = s.render.bake; first = True
    for m in {q.material for o, _, _ in groups for q in o.material_slots if q.material}: n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n; [setattr(q, 'select', q == n) for q in m.node_tree.nodes]; T.append((m, n))
    b.view_from = 'ACTIVE_CAMERA'; b.margin = 0; b.target = 'IMAGE_TEXTURES'; b.use_pass_direct = b.use_pass_indirect = b.use_pass_color = True
    for o, cam, film in groups:
        o.hide_render = False; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; s.camera = cam; t = time.time(); k = dict(type=kind, use_clear=first, margin=0)
        if flt: k['pass_filter'] = flt
        if kind == 'NORMAL': k['normal_space'] = 'OBJECT'
        bpy.ops.object.bake(**k); first = False; say('   ', kind, o.name, round(time.time() - t, 1), 'с'); o.hide_render = film
    a = pixels(im, size); [m.node_tree.nodes.remove(n) for m, n in T]; bpy.data.images.remove(im); return a
def spread(a, k=10):
    """поля вокруг островов, чтобы мелкие уровни текстуры не тянули чёрное"""
    c = a[..., :3].copy(); w = (a[..., 3] > .5).astype(np.float32); c *= w[..., None]
    for _ in range(k):
        S = np.zeros_like(c); W = np.zeros_like(w)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): S += np.roll(c, d, ax); W += np.roll(w, d, ax)
        f = (w == 0) & (W > 0); c[f] = S[f] / W[f][:, None]; w[f] = 1.
    return c
def save(a, path):
    import OpenImageIO as oi
    q = np.ascontiguousarray(a[::-1, :, :3].astype(np.float32)); h, w = q.shape[:2]; sp = oi.ImageSpec(w, h, 3, 'half'); sp.attribute('compression', 'zip'); f = oi.ImageBuf(sp); f.set_pixels(oi.ROI(0, w, 0, h), q); assert f.write(path), f.geterror()
def load(path):
    import OpenImageIO as oi
    f = oi.ImageBuf(path); return np.ascontiguousarray(f.get_pixels(oi.FLOAT)[::-1, :, :3])
def clean(col, alb, nor, tmp):
    """шумодав по атласу: цвет поверхности и нормаль не дают размыть надписи"""
    h, w = col.shape[:2]; s = sc(); P = []
    for n, a in (('c', col), ('a', alb), ('n', nor)): save(a, tmp + n + '.exr'); im = bpy.data.images.load(tmp + n + '.exr', check_existing=False); im.colorspace_settings.name = 'Non-Color'; P.append(im)
    g = bpy.data.node_groups.new('чистка', 'CompositorNodeTree'); g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); d = g.nodes.new('CompositorNodeDenoise'); o = g.nodes.new('NodeGroupOutput')
    for im, k in zip(P, ('Image', 'Albedo', 'Normal')): n = g.nodes.new('CompositorNodeImage'); n.image = im; g.links.new(n.outputs[0], d.inputs[k])
    g.links.new(d.outputs[0], o.inputs[0]); s.compositing_node_group = g; r = s.render; r.use_compositing = True; r.use_sequencer = False; r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100; r.filepath = tmp + 'o.exr'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; vt = s.view_settings.view_transform; s.view_settings.view_transform = 'Raw'; t = time.time(); bpy.ops.render.render(write_still=True); s.view_settings.view_transform = vt; r.use_compositing = False
    a = load(tmp + 'o.exr').copy(); [bpy.data.images.remove(q) for q in P]; [os.remove(tmp + q + '.exr') for q in 'cano']; say('  шум убран', round(time.time() - t, 1), 'с'); return a


def camera(loc, to=None, lens=50):
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); sc().collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(to if to is not None else (loc[0], loc[1] + 1, loc[2])) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens; c.clip_end = 1e5; bpy.context.view_layer.update(); return o


# ------------------------------------------------------------------ выгрузка
def node(name, V, N, U, piv, K, matn, col=None):
    """V, N, U по углам треугольников (n, 3, 3), (n, 3, 3), (n, 3, 2)"""
    v, n, u = V.reshape(-1, 3), N.reshape(-1, 3), U.reshape(-1, 2); p = np.array(piv, float); c = np.zeros((len(v), 1)) if col is None else col.reshape(-1, 1); key = np.concatenate([np.round(v * K * 40000), np.round(n * 60), np.round(u * 16384), np.round(c * 255)], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); f = inv.ravel().reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; _, uq = np.unique(np.sort(f, 1), axis=0, return_index=True); f = f[np.sort(uq)]; x = (v[first] - p) * K
    me = bpy.data.meshes.new(name); me.vertices.add(len(x)); me.vertices.foreach_set('co', x.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32)); me.update(calc_edges=True); q = me.uv_layers.new(name='uv'); q.data.foreach_set('uv', u[first][f.ravel()].astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool)); me.normals_split_custom_set(n[first][f.ravel()].tolist())
    if col is not None: a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); w = np.ones((len(x), 4), np.float32); w[:, :3] = c[first]; w[:, 3] = 1; a.data.foreach_set('color', w.ravel()); me.color_attributes.render_color_index = 0
    m = bpy.data.materials.get('v_' + matn) or bpy.data.materials.new('v_' + matn); me.materials.append(m)
    if col is not None and not m.get('vc'): m['vc'] = 1; m.use_nodes = True; bs = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); q = m.node_tree.nodes.new('ShaderNodeVertexColor'); q.layer_name = 'Color'; m.node_tree.links.new(q.outputs[0], bs.inputs['Base Color'])
    o = bpy.data.objects.new(name, me); sc().collection.objects.link(o); return o, len(f)


def write(nodes, path, origin, K):
    """nodes: {имя: dict(V, N, U, piv, mat, col)}"""
    for o in bpy.data.objects: o.select_set(False)
    made, rep = [], {}
    for name, d in nodes.items():
        piv = d.get('piv') if d.get('piv') is not None else origin; o, n = node(name, d['V'], d['N'], d['U'], piv, K, d.get('mat', 'b'), d.get('col')); o.location = (np.array(piv, float) - np.array(origin, float)) * K; made.append(o); rep[name] = n
    for o in made: o.select_set(True)
    bpy.context.view_layer.objects.active = made[0]; bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False, export_yup=True, export_materials='EXPORT', export_normals=True, export_texcoords=True, export_animations=False, export_vertex_color='MATERIAL')
    for o in made: bpy.data.objects.remove(o)
    say('  узлы', len(rep), 'треугольников', sum(rep.values()), dict(sorted(rep.items(), key=lambda q: -q[1])[:30])); return rep


def fresh():
    for o in list(sc().objects):
        if o.type in ('MESH', 'CURVE', 'EMPTY', 'FONT') and not o.get('keep'): bpy.data.objects.remove(o)
def run(name, P, cams, cam, size=2048, spp=64, K=1., origin=(0, 0, 0), pivots={}, extra={}, bounces=7, margin=6, dry=False, unposes={}, views={}, keep=(), film=.55, clamp=(24, 4), link={}, vcol={}, denoise=True, allv=False, dens=None, others=(), soft=(), more={}):
    """P: куски; cams: откуда бывает камера; cam: точка бликов; views: {группа: своя камера}; unposes: {часть: (R, ось)} крышка печётся открытой, выгружается закрытой;
    link: {группа: [лампы]} свет только на эту группу; vcol: {часть: f(V) -> вес} плавный край;
    more: {часть: камеры} что ещё видно у подвижной части в других её положениях: камеры пересчитаны в запечённую позу, заслоняет только она сама"""
    C = np.array(cams, float); eps = .0004 / K; big = .003 / K; P = [p for p in P if len(p.t)]; others = [p for p in others if len(p.t)]; ok_ = [p for p in P + others if not p.film and p.group != 'floor']; B1 = {}
    def blockers(part, bare):
        """подвижная часть не заслоняет другие; дверь заслоняет, но то, что видно только при открытой двери, остаётся в сетке с малой плотностью"""
        k = (part if part in pivots else '', bare)
        if k not in B1: q = [p for p in ok_ if p.part not in pivots or p.part == part or (p.part in soft and not bare)]; B1[k] = tree(q) if q else None
        return B1[k]; W = []; t = time.time()
    t = time.time(); import hashlib; sig = hashlib.md5(b''.join([p.v[p.t[:50, 0]].tobytes() + str(len(p.t)).encode() + p.part.encode() for p in P] + [C.tobytes(), b"v3"] + [k.encode() + np.array(v, float).tobytes() for k, v in sorted(more.items())])).hexdigest()[:12]; cf = OUT + '/obj_vis_' + name + '.npz'; old = np.load(cf) if os.path.exists(cf) else {}
    if str(old.get('sig', '')) == sig: q = old['w']; k = np.cumsum([0] + [len(p.t) for p in P]); W = [q[a:b].astype(np.float64) for a, b in zip(k, k[1:])]; say('видимость из запаса')
    else:
        TK = [(len(q) + 60, (i, q)) for i, p in enumerate(P) for q in np.array_split(np.arange(len(p.t)), max(1, len(p.t) // 1500))]; [blockers(p.part, b) for p in P for b in ((False, True) if soft and p.part not in soft else (False,))]
        own = {k: tree([p for p in P if p.part == k and not p.film]) for k in more}
        def look(z):
            p, u = P[z[0]], z[1]; q = Piece(v=p.v, t=p.t[u]); w = seen(q, blockers(p.part, False), C, eps, big, every=allv or p.part in keep)
            if soft and p.part not in soft and (w == 0).any(): u = w == 0; w[u] = seen(Piece(v=p.v, t=q.t[u]), blockers(p.part, True), C, eps, big) * 1e-3
            if p.part in more: w2 = seen(q, own[p.part], np.array(more[p.part], float), eps, big); w = np.where((w == 0) | (np.abs(w) < 1e-6), w2, w)
            return w
        W = [np.zeros(len(p.t)) for p in P]
        for (_, (i, q)), w in zip(TK, crowd(look, TK)): W[i][q] = w
        np.savez_compressed(cf, sig=sig, w=np.concatenate(W).astype(np.float32))
    asis = [Piece(**p.__dict__) for p in P + others if p.film]                                    # плёнка в деле остаётся как построена: вывернутая, она заперла бы свет внутри коробки
    W = [turn(p, w) for p, w in zip(P, W)]; W = [(np.where(w > 0, p.px * p.gain * np.where(w < 2e-3 / 10 ** 1.5, .3, 1.), 0.) if p.__dict__.get('px') else w * p.gain) * (film if p.film else 1.) for p, w in zip(P, W)]
    say('видимость', round(time.time() - t, 1), 'с, видно', sum(int((w > 0).sum()) for w in W), 'из', sum(len(w) for w in W))
    def cut(p, k): return Piece(**{**p.__dict__, 't': p.t[k], 'm': p.m[k], 'n': p.n[k], 'uv': p.uv[k], 'on': p.on[k], 'at': {a: q[k] for a, q in p.at.items()}})
    vis = [cut(p, w > 0) for p, w in zip(P, W)]; VW = [w[w > 0] for w in W]; hid = [cut(p, w <= 0) for p, w in zip(P, W) if not p.film and (w <= 0).any()] + [p for p in others if not p.film]; fil = asis
    fresh(); G = {}
    for p, w in zip(vis, VW):
        if len(p.t): G.setdefault((p.group, p.film), []).append((p, w))
    objs, OW, info, groups = [], {}, {}, []
    for (g, fl), L in G.items():
        o, PI = mesh_of(('плёнки ' if fl else 'печь ') + g, [p for p, _ in L], 'film' if fl else None); objs.append(o); OW[o.name] = np.concatenate([w for _, w in L]); info[o.name] = ([p for p, _ in L], PI, fl); groups.append((o, camera(*views[g]) if g in views else cam, fl))
        if fl: o.hide_render = True
    rest = mesh_of('невидимое', hid)[0] if hid else None; through = mesh_of('плёнки в деле', fil)[0] if fil else None
    if through: through.visible_camera = True
    by = {}                                                                                    # лампа светит только названным группам; если их нет в этой печи, она не светит никому
    for g, lamps in link.items():
        for l in lamps: by.setdefault(l, []).append(g)
    for l, gs in by.items(): cl = bpy.data.collections.new('свет ' + l.name); [cl.objects.link(o) for o, _, _ in groups if o.name.split(' ', 1)[1] in gs]; l.light_linking.receiver_collection = cl
    say('объектов', len(objs), 'к печи', sum(len(o.data.polygons) for o in objs)); B['unwrap'](objs, OW, size, margin); path = OUT + '/' + name
    if dens:                                                                                   # точек на метр у выбранных частей
        for o in objs:
            pl, PI, _ = info[o.name]; u = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers['bake'].data.foreach_get('uv', u); u = u.reshape(-1, 3, 2) * size; au = np.abs(np.cross(u[:, 1] - u[:, 0], u[:, 2] - u[:, 0])) / 2; v = np.concatenate([p.v[p.t] for p in pl]); av = np.linalg.norm(np.cross(v[:, 1] - v[:, 0], v[:, 2] - v[:, 0]), axis=1) / 2 * K * K; nm = np.array([p.part for p in pl])[PI]
            for q in dens:
                k = nm == q
                if k.any(): say('  точек на метр', q, round(math.sqrt(au[k].sum() / av[k].sum())))
        eat = {}
        for o in objs:
            pl, PI, _ = info[o.name]; u = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers['bake'].data.foreach_get('uv', u); u = u.reshape(-1, 3, 2); au = np.bincount(PI, np.abs(np.cross(u[:, 1] - u[:, 0], u[:, 2] - u[:, 0])) / 2, len(pl))
            for p, a in zip(pl, au): k = (p.part[:1] + '*' if p.part[:1] == 'p' and p.part[1:].isdigit() else p.part) + ' ' + (p.__dict__.get('mname') or p.name.split('.')[0]); eat[k] = eat.get(k, 0) + a
        say('  место, %', [(k, round(a * 100, 1)) for k, a in sorted(eat.items(), key=lambda q: -q[1])[:16]])
    # выгрузка сразу: сетка и развёртка не зависят от света
    N_ = {}
    for o in objs:
        pl, PI, fl = info[o.name]; u = np.empty(len(o.data.loops) * 2, np.float32); o.data.uv_layers['bake'].data.foreach_get('uv', u); u = u.reshape(-1, 3, 2)
        for i, p in enumerate(pl): part = ('film' + ('_' + p.part if p.part != 'main' else '') if fl and not p.__dict__.get('own') else p.part); d = N_.setdefault(part, dict(V=[], N=[], U=[], base=p.part, mat='film' if fl else 'b')); d['V'].append(p.v[p.t]); d['N'].append(p.n); d['U'].append(u[PI == i])
    for k, d in N_.items():
        for a in 'VNU': d[a] = np.concatenate(d[a]).astype(np.float64)
        b = d['base']; d['piv'] = pivots.get(b)
        if b in unposes: R, ax = unposes[b]; d['V'] = (d['V'] - ax) @ R + ax; d['N'] = d['N'] @ R      # обратный поворот: R ортогональна
        if b in vcol: d['col'] = vcol[b](d['V'].reshape(-1, 3))
    N_.update(extra); rep = write(N_, path + '.glb', origin, K)
    if dry: B['plot'](objs, OUT + '/uv_' + name + '.ppm'); return rep
    B['gpu'](sc(), spp); c = sc().cycles; c.max_bounces = bounces; c.sample_clamp_direct, c.sample_clamp_indirect = clamp; c.use_denoising = False; t = time.time(); col = one(groups, size, spp, 'COMBINED'); cov = col[..., 3].copy(); say('свет запечён', round(time.time() - t, 1), 'с, занято', round(float((cov > .5).mean()), 3)); a = spread(col)
    if denoise:
        g8 = 8; al = one(groups, size, g8, 'DIFFUSE', {'COLOR'})[..., :3]; al += one(groups, size, g8, 'GLOSSY', {'COLOR'})[..., :3]; al += one(groups, size, g8, 'EMIT')[..., :3]; al = np.clip(np.nan_to_num(al), 0, 1); nr = one(groups, size, g8, 'NORMAL')[..., :3] * 2 - 1; mk = np.concatenate([al, cov[..., None]], -1); al = spread(mk); nr = spread(np.concatenate([nr, cov[..., None]], -1)); a = clean(np.nan_to_num(a), al, nr, path + '.tmp_')
        a = spread(np.concatenate([np.maximum(a, 0), cov[..., None]], -1), 12)
    save(a, path + '.exr'); say('ГОТОВО', name); return rep


def grid_plane(W, D, nx, ny, z=0., f=None):
    """ровная сетка с развёрткой 0..1: V, N, U по углам"""
    x, y = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1), indexing='ij'); P = np.stack([(x - .5) * W, (y - .5) * D, np.full_like(x, z)], -1) if f is None else f(x, y); U = np.stack([x, y], -1); i, j = np.meshgrid(np.arange(nx), np.arange(ny), indexing='ij'); q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j), (i + 1, j + 1), (i, j + 1)]; V = np.stack([P[a, b] for a, b in q], 2).reshape(-1, 3, 3); u = np.stack([U[a, b] for a, b in q], 2).reshape(-1, 3, 2); n = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); return dict(V=V, N=np.repeat(n[:, None], 3, 1), U=u)
