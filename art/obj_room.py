"""Семь комнат-обложек: vamos, wedding, baburism, carsuper, chat, ttyl, sentinel. Дом собирает его собственный сценарий с переменной ROOM, как в house_sc.py.
Метры. Ноль комнаты: середина проёма, пол, плоскость фасада. В каждой одна подвижная деталь; картина baburism печётся отдельно с настоящего рельефа."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from obj_lib import *
cam_ = sys.modules['obj_lib'].camera; J = JOBS[0]; G = J.get; nm = J['room']; os.environ['ROOM'] = nm; os.environ['LAY'] = 'wide'; HP = HERE + '/house_sc.py'; g_ = {'__file__': HP, '__name__': 'house_sc'}; exec(compile(open(HP).read(), 'house_sc.py', 'exec'), g_)
sc_ = bpy.context.scene; xc, zc_, rw = g_['XR'][nm]; Hh, DD = g_['Hh'], g_['D']; x0, z0 = xc - rw / 2, zc_ - Hh / 2; cx = rw / 2; A = lambda x, y, z: (x0 + x, y, z0 + z); base = lambda o: o.name.split('.')[0]
BUD = dict(vamos=56000, wedding=56000, baburism=42000, carsuper=58000, chat=56000, ttyl=56000, sentinel=58000)
# лампы, которые светят не всем: запоминаем, кому
LK = {}
for l in [o for o in bpy.data.objects if o.type == 'LIGHT' and o.light_linking.receiver_collection]: LK[l] = {o.name for o in l.light_linking.receiver_collection.objects}
for o in bpy.data.objects:
    if base(o) in ('gobo', 'gobo_card'): o['keep'] = 1
def lights_of(o): return tuple(sorted(l.name for l, s in LK.items() if o.name in s))
def tag(o, par, c):
    n = base(o)
    if o.get('keep') or n == 'name_m' or o.get('off'): return None
    if n in ('frame', 'cuts'): return dict(part='far', group='дом')
    return dict(part='room', group='к ' + ' '.join(lights_of(o)))
P = collect(tag); FAR = [p for p in P if p.part == 'far']; P = [p for p in P if p.part != 'far']
# ---------------------------------------------------------------- подвижные детали: выбор связного куска по материалу и месту
MOVE = {}
if nm == 'ttyl':
    X = cx + .20; hx, hy, ph = X - 1.06 + .040, 1.92 - .085, math.radians(83); R_ = np.array(Matrix.Rotation(ph, 3, 'Z')); H0 = np.array(A(hx, hy, 0))
    def pick(m, lo, hi, n): c = R_ @ ((lo + hi) / 2 - H0); return -.10 < c[0] < 1.95 and -.16 < c[1] < .34 and hi[1] < 1.98 and hi[2] < z0 + 2.5 and m not in ('opal_w', 'opal_a', 'copper', 'parquet', 'w_petrol', 'board')
    MOVE = dict(name='door', pivot=H0.tolist(), axis=[0, 0, 1], move='rz', range=[-6, 83], pick=pick)
if nm == 'vamos': MOVE = dict(name='clack', pivot=None, move='axis', range=[0, 28], pick=lambda m, lo, hi, n: m == 'laq' and (lo[1] + hi[1]) / 2 < FRONT)
if nm == 'vamos': FRONT = float(np.mean([p.v[:, 1].min() + p.v[:, 1].max() for p in P if p.mats[0] and p.mats[0].name.startswith('laq')])) / 2
if nm == 'wedding': MOVE = dict(name='card', pivot=A(cx, 1.6, 0), axis=[0, 0, 1], move='z', range=[-1.45, 0], pick=lambda m, lo, hi, n: None)
if nm == 'baburism': MOVE = dict(name='loupe', pivot=A(cx + .52, 2.60, 0), axis=[1, 0, 0], move='x', range=[-1.7, .6], pick=lambda m, lo, hi, n: m in ('brass2', 'turned', 'lens', 'brass', 'black_metal') and lo[0] > x0 + cx - .35 and hi[0] < x0 + cx + 1.40 and 2.0 < lo[1] and hi[1] < 3.2 and hi[2] < z0 + 2.7)
if nm == 'carsuper': MOVE = dict(name='car', pivot=A(cx + .02, 2.10, .80), axis=[0, 0, 1], move='z', range=[-.70, .55], pick=lambda m, lo, hi, n: lo[0] < x0 + cx + 1.2 and not (m == 'enamel' and lo[1] > 1.4) and m not in ('post', 'w_orange', 'garfl', 'board', 'zinc', 'yellow', 'workl', 'glass') and lo[2] > z0 + .62 and lo[1] > .2 and hi[1] < 3.86 and lo[0] > x0 + .95 and hi[0] < x0 + 4.4 and hi[2] < z0 + 2.62 and hi[2] - lo[2] < 1.6)
if nm == 'chat':                                                                           # реплика едет по бечёвке от банки к банке; сама бечёвка отдельным узлом, её можно качать волной в три пучности
    un = lambda a: np.array(a, float) / np.linalg.norm(a); N0 = np.array(A(cx - .80, .50, .90)); F1 = np.array(A(cx + .60, 2.85, 2.03)); nb = N0 + un((.28, 1, .13)) * .946; ax_ = un(F1 - nb); a0, a1 = nb - ax_ * .02, F1 + ax_ * .012; s0 = 104 / 159; q0 = a0 + (a1 - a0) * s0; Ln = float(np.linalg.norm(a1 - a0)); up_ = un(np.cross(np.cross(ax_, (0, 0, 1)), ax_))
    MOVE = dict(name='msg', pivot=q0.tolist(), axis=ax_.tolist(), move='axis_t', range=[round(-s0 * Ln + .12, 3), round((1 - s0) * Ln - .10, 3)], rope=dict(a=(a0 - [xc, 0, z0]).tolist(), b=(a1 - [xc, 0, z0]).tolist(), up=up_.tolist(), amp=.046, waves=3, sag=.035), pick=lambda m, lo, hi, n: m in ('wait', 'dotg') or (m in ('aspen', 'steel') and np.linalg.norm((lo + hi) / 2 - q0) < .32 and np.linalg.norm(hi - lo) < .5))
if nm == 'sentinel': MOVE = dict(name='waves', pivot=None, axis=[0, -1, 0], move='scale', range=[.6, 1.25], pick=lambda m, lo, hi, n: m == 'ringg')
Q = []; STAT = {}
for p in P:
    if nm == 'wedding': d = 4 <= int((p.name.split('.') + ['0'])[1]) <= 10 and base(bpy.data.objects[p.name]) == 'room'; k = np.zeros(len(p.t), int)
    k = loose(p.t, len(p.v)); q = p.v[p.t]; n = k.max() + 1; lo = np.full((n, 3), 9e9); hi = -lo
    for a in range(3): np.minimum.at(lo, k, q[:, a]); np.maximum.at(hi, k, q[:, a])
    first = np.zeros(n, int); first[k[::-1]] = np.arange(len(k))[::-1]; names = [m.name.split('.')[0] if m else '' for m in p.mats]; mm = p.m[first]; cnt = np.bincount(k, minlength=n); ar = np.bincount(k, area_(p), n)
    for i in range(n): s = STAT.setdefault(names[mm[i]], [0, 0, 0., 9e9]); s[0] += 1; s[1] += int(cnt[i]); s[2] += ar[i]; s[3] = min(s[3], float(np.linalg.norm(hi[i] - lo[i])))
    mv = np.array([bool(MOVE['pick'](names[mm[i]], lo[i], hi[i], cnt[i])) for i in range(n)]) if nm != 'wedding' else np.full(n, d); size = np.linalg.norm(hi - lo, axis=1); fine = (size < .045) & (cnt > 8) & (ar < 4e-4)      # ворс и волоски
    if nm == 'chat': gone = np.array([names[a] == 'jute_v' for a in mm]); rope_ = np.array([names[mm[i]] == 'jute' and lo[i][1] > nb[1] - .02 for i in range(n)]); mv &= ~gone
    for part, b in ((MOVE['name'], mv), ('room', ~mv)) if nm != 'chat' else ((MOVE['name'], mv), ('rope', rope_), ('room', ~mv & ~gone & ~rope_)):
        for m in np.unique(mm[b]):
            for f in (0, 1):
                z = b & (mm == m) & (fine == f)
                if z.any(): Q.append(sub(p, z[k], part=part, fine=f, area=float(ar[z].sum()), mname=names[m], canvas=names[m] == 'oil'))
say('материалы', {a: (s[0], s[1], round(s[2], 2)) for a, s in sorted(STAT.items(), key=lambda q: -q[1][1])[:40]}); say('подвижное', MOVE['name'], {p.mname: len(p.t) for p in Q if p.part == MOVE['name']})
OIL = [p for p in Q if p.canvas]; Q = [p for p in Q if not p.canvas]
# бюджет: мелкое остаётся как есть, тяжёлое делит остаток по площади и сложности
bud = G('bud', BUD[nm]) * G('over', dict(wedding=1.5, ttyl=1.5, sentinel=1.5, vamos=1.36).get(nm, 1.7)); n_ = np.array([len(p.t) for p in Q], float); w_ = np.array([(p.area ** .5 + .02) * len(p.t) ** .42 * (.25 if p.fine else 1.) * (2.2 if p.part == MOVE['name'] else 1.) for p in Q]); lo_, hi_ = 0., 1e7
for _ in range(60): k_ = (lo_ + hi_) / 2; lo_, hi_ = (k_, hi_) if np.minimum(n_, w_ * k_).sum() < bud else (lo_, k_)
t_ = time.time(); Q = [reduce(p, min(max(24, int(w_[i] * lo_)), 1600 if p.film else 10 ** 9)) for i, p in enumerate(Q)]; say('упрощено', int(n_.sum()), '->', sum(len(p.t) for p in Q), round(time.time() - t_), 'с'); say('  крупные', sorted([(len(p.t), p.mname, p.part) for p in Q], reverse=True)[:14])
# ---------------------------------------------------------------- оси
if nm == 'vamos':
    S = [np.concatenate([p.v for p in OIL + Q if p.mname == 'laq' and p.part == k]) for k in ('clack', 'room')]; ns = []
    for v in S: c = v - v.mean(0); w, u = np.linalg.eigh(c.T @ c); ns.append(u[:, 0])
    if ns[0] @ ns[1] < 0: ns[1] = -ns[1]
    ax = np.cross(ns[0], ns[1]); ang = math.degrees(math.asin(min(1, np.linalg.norm(ax)))); ax /= np.linalg.norm(ax); up = S[0][S[0][:, 2] > S[0][:, 2].max() - .12].mean(0); MOVE['pivot'] = [float(x0 + cx + .02), 1.62, float(z0 + 2.34)]; MOVE['axis'] = ax.tolist(); say('раствор кастаньет', round(ang, 1), 'ось', ax.round(3)); MOVE['open'] = ang
if nm == 'sentinel':                                                                        # кольца от датчика: круги с общей осью, ось находим подгонкой по их точкам
    v = np.concatenate([p.v for p in Q if p.part == 'waves']).astype(float); c = v.mean(0); n = np.linalg.eigh((v - c).T @ (v - c))[1][:, 0]
    R3 = lambda s: np.array(Matrix.Rotation(s, 3, 'Z')); n = R3(.30) @ np.array(Matrix.Rotation(-.085, 3, 'X')) @ [0, -1, 0]; e1 = np.cross([0, 0, 1], n); e1 /= np.linalg.norm(e1); e2 = np.cross(n, e1); k = loose(np.concatenate([p.t for p in Q if p.part == 'waves'][:1]), len([p for p in Q if p.part == 'waves'][0].v)); w0 = [p for p in Q if p.part == 'waves'][0]; C = []
    for i in range(k.max() + 1): q = w0.v[np.unique(w0.t[k == i])].astype(float); x, y = q @ e1, q @ e2; s = np.linalg.lstsq(np.stack([2 * x, 2 * y, x * 0 + 1], 1), x * x + y * y, rcond=None)[0]; C.append(np.r_[s[:2], (q @ n).mean(), math.sqrt(s[2] + s[0] ** 2 + s[1] ** 2)])
    C = np.array(C); say('кольца', C.round(3).tolist()); MOVE['pivot'] = (e1 * C[:, 0].mean() + e2 * C[:, 1].mean() + n * C[:, 2].min()).tolist(); MOVE['axis'] = n.tolist(); MOVE['radii'] = sorted(C[:, 3].round(3).tolist())
for p in Q: p.px = 1.; p.o = p.o
D0 = dict(oakfl=.6, garfl=.6, lino=.6, parquet=.6, cotto=.8, w_terra=.45, w_gal=.32, w_orange=.42, w_lush=.36, w_petrol=.38, w_violet=.36, w_peony=.27, w_peony2=.34, peonyf=.42, board=.3, resin=.6, labA=2., labB=1.6, pcb=2.4, fr4=1.2, ui_a=2.4, ui_car=2.4, silk_y=1.2, silk_r=1.2, laq=1.3, cream_paint=1.3, chrome=1.5, jute=1.2, epoxyk=1.8, pcream=1.2)
for p in Q: p.px = 700 * D0.get(p.mname, 1.) * (.8 if p.fine else 1.) * (1.5 if p.part == MOVE['name'] else 1.)
cams = [(xc + a * rw, -y, zc_ + b * 3) for a in (-.9, -.45, 0, .45, .9) for y, b in ((2.6, 0), (5.5, .25), (5.5, -.2))] + [(xc + a * rw, .15, zc_ + b) for a in (-.36, 0, .36) for b in (-.6, .3)] + [(xc, 1.0, zc_ + .3)]; E = cam_((xc, -7.0, zc_ + .15)); org = (xc, 0., z0); piv = {MOVE['name']: tuple(MOVE['pivot'])}; ex = {}
meta = dict(room=nm, unit='м', w=rw, h=Hh, d=DD, camera=dict(pos=[0, -7.0, round(Hh / 2 + .15, 3)], to=[0, 0, round(Hh / 2 + .15, 3)]), part=MOVE['name'], pivot=[MOVE['pivot'][0] - xc, MOVE['pivot'][1], MOVE['pivot'][2] - z0], axis=[round(float(x), 4) for x in MOVE.get('axis', [0, 0, 1])], move=MOVE['move'], range=MOVE['range'], open=MOVE.get('open'), radii=MOVE.get('radii'), rope=MOVE.get('rope'))
if nm == 'baburism':                                                                        # картина: ровный лист со своей развёрткой, рельеф ложится светом; линза: круг, через который страница увеличивает картину
    W_, H_, px, pz, yb = 3.4, 2.2, cx - 1.7, .52, DD - .085; q = grid_plane(W_, H_, 1, 1); F_ = lambda V, y: np.stack([V[..., 0] + x0 + px + W_ / 2, np.full(V.shape[:-1], y), V[..., 1] + z0 + pz + H_ / 2], -1); ex['canvas'] = dict(V=F_(q['V'], yb - .022), N=np.tile([0., -1., 0.], (2, 3, 1)), U=q['U'], mat='canvas', piv=A(cx, yb, pz + H_ / 2))
    a = np.linspace(0, 2 * np.pi, 97); r_ = np.linspace(0, .70, 9); i, j = np.meshgrid(np.arange(8), np.arange(96), indexing='ij'); f = lambda i, j: np.stack([r_[i] * np.cos(a[j]), r_[i] * np.sin(a[j])], -1); q2 = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j), (i + 1, j + 1), (i, j + 1)]; L2 = np.stack([f(*z) for z in q2], 2).reshape(-1, 3, 2); keep_ = np.abs(np.cross(L2[:, 1] - L2[:, 0], L2[:, 2] - L2[:, 0])) > 1e-9; L2 = L2[keep_]; ca, sa = math.cos(.04), math.sin(.04); LC = np.array(A(cx + .52, 2.60, 1.70)); ex['view'] = dict(V=np.stack([LC[0] + L2[..., 0] * ca, LC[1] + L2[..., 0] * sa, LC[2] + L2[..., 1]], -1), N=np.tile([math.sin(.04), -math.cos(.04), 0.], (len(L2), 3, 1)), U=L2 / 1.4 + .5, mat='view', piv=piv['loupe'])
    meta.update(canvas=dict(w=W_, h=H_, c=[0, yb, pz + H_ / 2]), lens=dict(c=[.52, 2.60, 1.70], r=.70, f=1.75))
json.dump(meta, open(OUT + '/obj_room_%s.json' % nm, 'w'), ensure_ascii=False)
lk = {}
for l, s in LK.items():
    for gname in {p.group for p in Q}:
        if l.name in gname[2:].split(' '): lk.setdefault(gname, []).append(l)
todo = G('do', 'room canvas')
PV, AX_ = np.array(MOVE['pivot']), np.array(MOVE.get('axis', [0, 0, 1]), float); base_c = np.array([c for c in cams if c[1] < 0]); MORE = []      # деталь в других положениях: камеры в её запечённой позе
for t in (MOVE['range'] if MOVE['move'] != 'rz' else [40, 83]):
    if MOVE['move'] in ('rz', 'axis'): R_m = np.array(Matrix.Rotation(math.radians(t), 3, Vector(AX_) if MOVE['move'] == 'axis' else 'Z')); MORE.append((base_c - PV) @ R_m + PV)
    elif MOVE['move'] in ('x', 'z', 'axis_t'): MORE.append(base_c - (np.array([t, 0, 0]) if MOVE['move'] == 'x' else np.array([0, 0, t]) if MOVE['move'] == 'z' else AX_ * t))
MORE = {MOVE['name']: np.concatenate(MORE)} if MORE else {}
if 'room' in todo: run('obj_room_' + nm, Q, cams, E, G('size', 4096), G('spp', 48), K=1., origin=org, pivots=piv, extra=ex, others=FAR + OIL, dry=G('dry'), dens=sorted({p.part for p in Q}), bounces=7, clamp=(24, 5), film=.8, link=lk, margin=6, more=MORE)
if nm == 'baburism' and 'canvas' in todo and not G('dry'):
    if 'room' not in todo: B['unwrap'] and None
    fresh(); hi_o = mesh_of('рельеф', OIL)[0]; mesh_of('комната', [p for p in Q if not p.film and p.part == 'room'] + [p for p in FAR if not p.film]); q = ex['canvas']; me = bpy.data.meshes.new('холст'); me.from_pydata(q['V'].reshape(-1, 3).tolist(), [], [[0, 1, 2], [3, 4, 5]]); u = me.uv_layers.new(name='bake'); u.data.foreach_set('uv', q['U'].astype(np.float32).ravel()); m = bpy.data.materials.new('холст'); m.use_nodes = True; me.materials.append(m); o = bpy.data.objects.new('холст', me); sc_.collection.objects.link(o); o.visible_camera = False; [setattr(o, 'visible_' + k, False) for k in ('diffuse', 'glossy', 'transmission', 'shadow', 'volume_scatter')]
    W2, H2 = G('cw', 3072), G('cw', 3072) * 2 // 3; B['gpu'](sc_, G('spp', 72)); im = bpy.data.images.new('холст', W2, H2, float_buffer=True, is_data=True); n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n; bpy.ops.object.select_all(action='DESELECT'); hi_o.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o; sc_.camera = E; b = sc_.render.bake; b.view_from = 'ACTIVE_CAMERA'; b.use_pass_direct = b.use_pass_indirect = b.use_pass_color = True; t_ = time.time()
    bpy.ops.object.bake(type='COMBINED', use_clear=True, margin=4, use_selected_to_active=True, cage_extrusion=.05, max_ray_distance=.12); a = np.empty(W2 * H2 * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(H2, W2, 4)[..., :3]; save(np.nan_to_num(a), OUT + '/obj_canvas.exr'); say('картина', round(time.time() - t_), 'с, средняя', a.mean((0, 1)).round(3).tolist())
