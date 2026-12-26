# Буквы имени: S A M N D R высотой 3,2 м, ноль в центре низа. Цвет и шероховатость без ламп: свет на сайте живой.
# В том же файле трос на метр, крюк и рым на верх буквы. Blender -b -P pav_letters.py -- '{"dry":1}'
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pav_lib import *
H, DEPTH, TH, RAD, BIG = 3.2, .60, .018, .0055, 1.35                                       # как в union.py: глубина .60, без подкосов; фаска чуть мягче, чтобы ловила блик издалека
T, s = take(); G = T.glyph; ground = None; np.random.seed(3)
FACE = T.letter_face(T.RED); M = T.M


def thin(cs, tol=.0006):
    """контур реже там, где он почти прямой; нормали остаются от плотной кривой"""
    big = max(cs, key=lambda c: abs(G.area(c))); sg = np.sign(G.area(big)); R, N = [], []
    for c, (n0, n1, hard, l) in zip(cs, turn(cs, sg)):
        n = len(c); keep = set(np.where(hard)[0].tolist()) or {0}
        if len(keep) == 1: keep.add((min(keep) + n // 2) % n)
        ks = sorted(keep)

        def split(a, b):
            idx = [(a + i) % n for i in range(1, (b - a) % n or n)]
            if not idx: return
            A, B_ = c[a], c[b]; e = B_ - A; L = np.linalg.norm(e) or 1.; q = c[idx] - A; d = np.abs(q[:, 0] * e[1] - q[:, 1] * e[0]) / L; k = int(np.argmax(d))
            if d[k] > tol or L > 1.2 and len(idx) > 3 and d[k] > tol * .3: keep.add(idx[k]); split(a, idx[k]); split(idx[k], b)
        for a, b in zip(ks, ks[1:] + ks[:1]): split(a, b)
        i = sorted(keep); R.append(c[i]); q = np.roll(c[i], -1, 0) - c[i]; N.append((n0[i], n1[i], hard[i], np.linalg.norm(q, axis=1)))
    return R, N, sg


def turn(cs, sg):
    """угол в каждой точке контура: где резко, нормали расходятся"""
    out = []
    for c in cs:
        d = np.roll(c, -1, 0) - c; l = np.linalg.norm(d, axis=1); d /= l[:, None]; n = np.stack([d[:, 1], -d[:, 0]], 1) * sg; p = np.roll(n, 1, 0); a = np.degrees(np.arccos(np.clip((n * p).sum(1), -1, 1))); w0, w1 = np.roll(l, 1), l; m = p * w1[:, None] + n * w0[:, None]; m /= np.linalg.norm(m, axis=1)[:, None]
        hard = a > 22; out.append((np.where(hard[:, None], p, m), np.where(hard[:, None], n, m), hard, l))      # нормаль слева, справа
    return out


def runs(hard, l, most=3.6):
    """режем полосу борта на куски: по острым углам, но не мельче метра"""
    n = len(l); st = next((i for i in range(n) if hard[i]), 0); cut = [st]; L = 0
    for k in range(n):
        i = (st + k) % n; L += l[i]; j = (i + 1) % n
        if (hard[j] and L > 1.0) or L > most: cut.append(j); L = 0
    if cut[-1] != st and len(cut) > 1: cut.append(st)
    elif len(cut) == 1: cut.append(st)
    return st, cut


class Sheet:
    """сетка с точными нормалями и готовой развёрткой в метрах"""
    def __init__(s, name): s.name, s.v, s.n, s.uv, s.bk, s.f, s.mi, s.mats, s.w, s.at = name, [], [], [], [], [], [], [], [], {}

    def quad(s, P, N, U, K, m, w=1.):
        I = []
        for p in P:
            key = tuple(round(float(x) * 1e5) for x in p)
            if key not in s.at: s.at[key] = len(s.v); s.v.append(tuple(map(float, p)))
            I.append(s.at[key])
        if len(set(I)) < len(I): return
        s.n += [tuple(n) for n in N]; s.uv += [tuple(u) for u in U]; s.bk += [tuple(k) for k in K]; s.f.append(tuple(I)); s.w.append(w)
        if m not in s.mats: s.mats.append(m)
        s.mi.append(s.mats.index(m))

    def build(s):
        me = bpy.data.meshes.new(s.name); me.from_pydata(s.v, [], s.f); [me.materials.append(m) for m in s.mats]; me.polygons.foreach_set('material_index', s.mi); me.polygons.foreach_set('use_smooth', [True] * len(s.f)); me.uv_layers.new(name='UV').data.foreach_set('uv', np.array(s.uv, np.float32).ravel()); me.uv_layers.new(name='bake').data.foreach_set('uv', np.array(s.bk, np.float32).ravel()); me.uv_layers['UV'].active_render = True; me.update()
        me.normals_split_custom_set([tuple(n) for n in s.n]); o = bpy.data.objects.new(s.name, me); bpy.context.scene.collection.objects.link(o); o['pre'] = 1; o['fw'] = s.w; return o


def ribs(ch, cs, sg):
    """рёбра из бруса 45x95, стойки и распорки: каждый брусок режем по обеим своим кромкам, чтобы он не вылезал сквозь скошенный борт"""
    ins = [T.off(c, -.026, sg) for c in cs]; big = max(ins, key=lambda c: abs(G.area(c))); x0, x1 = big[:, 0].min(), big[:, 0].max(); g = T.B('ribs'); P_, E_ = M['pine'], M['pend']; LOD.ch = .01

    def fit(at, half, axis):
        S = [T.spans(ins, at + d, axis, .0) for d in (-half, 0, half)]; out = []
        for a, e in S[1]:
            for a2, e2 in S[0]:
                for a3, e3 in S[2]:
                    lo, hi = max(a, a2, a3), min(e, e2, e3)
                    if hi - lo > .10 and min(e, e2) > max(a, a2) and min(e, e3) > max(a, a3): out.append((lo, hi))
        return out
    for z in np.arange(.075, H, .97):
        z = min(z, H - .085)
        for a, e in fit(z, .0475, 1):
            g.box(((a + e) / 2, .0235, z), (e - a, .045, .095), P_, E_); g.box(((a + e) / 2, DEPTH - .030, z), (e - a, .045, .095), P_, E_)
            for x in ([a + .05, e - .05] if e - a > .6 else [(a + e) / 2]): g.box((x, DEPTH / 2 - .004, z), (.045, DEPTH - .145, .070), P_, E_)
    for x in np.linspace(x0 + .16, x1 - .16, max(2, int((x1 - x0) / .55) + 1)):
        for a, e in fit(x, .0475, 0):
            if e - a > .55: g.box((x, DEPTH - .078, (a + e) / 2), (.095, .045, e - a - .01), P_, E_)
    LOD.ch = 0.; o = g.build(); o.name = 'ribs_' + ch; return o


def solid(ch, cs):
    """лицевой щит с круглой фаской, борт и изнанка борта полосами, рёбра и стойки берём у исходной буквы"""
    cs, ns, sg = thin(cs); a = Sheet('face_' + ch); shift = 0.
    prof = [(RAD * (1 - math.cos(t)), -TH + RAD * (1 - math.sin(t)), math.cos(t), math.sin(t)) for t in (math.pi / 2, math.pi / 3, math.pi / 6, 0.)] + [(0., .0, 1., 0.)]     # отступ внутрь, глубина, вес боковой нормали, вес лицевой
    prof[0] = (RAD, -TH, 0., 1.); rings = [[T.off(c, -d, sg) for c in cs] for d, *_ in prof]
    flat_ = [p for c in rings[0] for p in c]; tri = T.props.tessellate_polygon([[Vector((p[0], p[1], 0)) for p in c] for c in rings[0]])
    for t in tri:
        q = [flat_[i] for i in t]; ar = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1])
        if abs(ar) < 1e-9: continue
        q = q if ar > 0 else q[::-1]; a.quad([(p[0], -TH, p[1]) for p in q], [(0, -1, 0)] * 3, q, q, FACE, 1.)
    arc = np.cumsum([0] + [math.hypot(prof[k + 1][0] - prof[k][0], prof[k + 1][1] - prof[k][1]) for k in range(len(prof) - 1)])
    for ci, c in enumerate(cs):                                                      # фаска и торец щита полосой
        n0, n1, hard, l = ns[ci]; st, cut = runs(hard, l); N = len(c)
        for p, q in zip(cut[:-1], cut[1:]):
            L = 0; shift += 1; i = p
            while True:
                j = (i + 1) % N
                for k in range(len(prof) - 1):
                    A, B_ = rings[k][ci], rings[k + 1][ci]; P = [(A[i][0], prof[k][1], A[i][1]), (A[j][0], prof[k][1], A[j][1]), (B_[j][0], prof[k + 1][1], B_[j][1]), (B_[i][0], prof[k + 1][1], B_[i][1])]
                    nn = lambda v, r: (v[0] * prof[r][2], -prof[r][3], v[1] * prof[r][2]); Nn = [nn(n1[i], k), nn(n0[j], k), nn(n0[j], k + 1), nn(n1[i], k + 1)]; K = [(L + shift * 10, arc[k]), (L + l[i] + shift * 10, arc[k]), (L + l[i] + shift * 10, arc[k + 1]), (L + shift * 10, arc[k + 1])]
                    if sg < 0: P, Nn, K = P[::-1], Nn[::-1], K[::-1]
                    if np.cross(np.subtract(P[1], P[0]), np.subtract(P[2], P[0])) @ np.sum(Nn, 0) < 0: P, Nn, K = P[::-1], Nn[::-1], K[::-1]
                    a.quad(P, Nn, [(0, 0)] * 4, K, FACE, .8)
                L += l[i]; i = j
                if i == q: break
    b = Sheet('wall_' + ch); lip = [(.0, -.0, 'edge'), (.008, .0, None)]; W0, W1 = [T.off(c, -.008, sg) for c in cs], [T.off(c, -.023, sg) for c in cs]
    for ci, c in enumerate(cs):
        n0, n1, hard, l = ns[ci]; st, cut = runs(hard, l); N = len(c); R0 = T.R.uniform(0, 40)
        for p, q in zip(cut[:-1], cut[1:]):
            L = 0; shift += 3; i = p; f = .004
            while True:
                j = (i + 1) % N; lay = [((rings[-1][ci], 0.), (W0[ci], 0.), M['edge'], (0, 1), 0, .010, .4),                                      # полка щита сзади
                    ((W0[ci], 0.), (W0[ci], DEPTH - f), M['ply'], 'out', .012, .012 + DEPTH - f, .62), ((W0[ci], DEPTH - f), (T.off(c, -.008 - f, sg), DEPTH), M['edge'], 'ch', .012 + DEPTH - f, .017 + DEPTH, .5), ((None, DEPTH), (W1[ci], DEPTH), M['edge'], (0, 1), .017 + DEPTH, .030 + DEPTH, .5)]
                for (A, ya), (B_, yb), m, kind, va, vb, w in lay:
                    A = A if A is not None else T.off(c, -.008 - f, sg); P = [(A[i][0], ya, A[i][1]), (A[j][0], ya, A[j][1]), (B_[j][0], yb, B_[j][1]), (B_[i][0], yb, B_[i][1])]; side = lambda v: (v[0], 0, v[1]); back = (0, 1, 0)
                    Nn = [side(n1[i]), side(n0[j]), side(n0[j]), side(n1[i])] if kind == 'out' else ([side(n1[i]), side(n0[j]), back, back] if kind == 'ch' else [back] * 4); K = [(L + shift * 10, va), (L + l[i] + shift * 10, va), (L + l[i] + shift * 10, vb), (L + shift * 10, vb)]; U = [(R0 + k[0], (k[1] if m is M['ply'] else abs(P[x][1] - DEPTH) + .5 * (k[1] - va))) for x, k in enumerate(K)]
                    if np.cross(np.subtract(P[1], P[0]), np.subtract(P[2], P[0])) @ np.sum(Nn, 0) < 0: P, Nn, K, U = P[::-1], Nn[::-1], K[::-1], U[::-1]
                    b.quad(P, Nn, U, K, m, w)
                P = [(W1[ci][i][0], DEPTH, W1[ci][i][1]), (W1[ci][j][0], DEPTH, W1[ci][j][1]), (W1[ci][j][0], 0, W1[ci][j][1]), (W1[ci][i][0], 0, W1[ci][i][1])]; Nn = [(-n1[i][0], 0, -n1[i][1]), (-n0[j][0], 0, -n0[j][1]), (-n0[j][0], 0, -n0[j][1]), (-n1[i][0], 0, -n1[i][1])]; K = [(L + shift * 10 + 5, 0), (L + l[i] + shift * 10 + 5, 0), (L + l[i] + shift * 10 + 5, DEPTH), (L + shift * 10 + 5, DEPTH)]; U = [(R0 + k[0] + 7, 3 + k[1]) for k in K]
                if np.cross(np.subtract(P[1], P[0]), np.subtract(P[2], P[0])) @ np.sum(Nn, 0) < 0: P, Nn, K, U = P[::-1], Nn[::-1], K[::-1], U[::-1]
                b.quad(P, Nn, U, K, M['ply'], .30); L += l[i]; i = j
                if i == q: break
    # тыльная сторона щита изнутри: голая фанера
    d = Sheet('back_' + ch); ins = [T.off(c, -.023, sg) for c in cs]; fl = [p for c in ins for p in c]
    for t in T.props.tessellate_polygon([[Vector((p[0], p[1], 0)) for p in c] for c in ins]):
        q = [fl[i] for i in t]; ar = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1])
        if abs(ar) < 1e-9: continue
        q = q[::-1] if ar > 0 else q; d.quad([(p[0], .0, p[1]) for p in q], [(0, 1, 0)] * 3, [(p[1], p[0]) for p in q], q, M['ply'], .30)
    r = ribs(ch, cs, sg); return [a.build(), b.build(), d.build(), r], sg


def lift_points(cs, w):
    """два рыма на верхней кромке, поровну от центра тяжести, чтобы буква висела прямо"""
    sp = T.spans(cs, H - .06, 1, .0); lo, hi = sp[0][0] + .07, sp[-1][1] - .07; a = [G.area(c) for c in cs]; big = max(map(abs, a)); tot = cx = 0.
    for c, k in zip(cs, a):
        x, y = c.T; x1, y1 = np.roll(x, -1), np.roll(y, -1); m = (x * y1 - x1 * y); g = np.sum((x + x1) * m) / 6; q = np.sum(m) / 2; tot += q; cx += g
    cx /= tot; r = min(cx - lo, hi - cx, .55); r = max(r, .10); return [float(cx - r), float(cx + r)], float(cx)


# ---------- трос, крюк, рым
def rig():
    y = M['orange']; b = T.B('ropeb'); n = 7; b.tube([(0, 0, 0), (0, 0, 1)], .011, M['steel'], n, cap=False); rope = b.build()
    b = T.B('hookb'); red = T.simple('hookred', (.50, .020, .014), .36, 0, .14, 24, .0004); yl = T.simple('hookyel', (.62, .36, .03), .40, 0, .16, 20, .0004); R0 = .058
    a = np.radians(np.linspace(158, 398, 26)); P = np.stack([R0 * np.cos(a), np.zeros(26), R0 * np.sin(a) + R0 - .020], 1); P = np.concatenate([[P[0] + V3(-.013, 0, .021), P[0] + V3(-.0045, 0, .010)], P, [(.030, 0, .108), (.014, 0, .128), (.003, 0, .146), (0, 0, .160), (0, 0, .172), (0, 0, .186)]]); r = np.interp(np.linspace(0, 1, len(P)), [0, .05, .12, .30, .48, .80, 1], [.0065, .010, .0125, .0185, .021, .0175, .0145])
    b.tube(P, r, red, 12); zt = .185; b.lathe((0, 0, zt - .015), (0, 0, 1), [(.014, 0), (.026, .004), (.026, .030), (.018, .036), (.018, .05), (0, .05)], M['steel'], 16); b.beam((.030, 0, .102), (-.060, 0, .066), .016, .005, M['steel'], ch=.001)
    z = zt + .035
    for sx in (-1, 1): b.box((0, sx * .030, z + .115), (.150, .010, .23), yl, ch=.004); b.lathe((0, sx * .035, z + .125), (0, sx, 0), [(.026, 0), (.026, .008), (.016, .014), (0, .015)], M['steel'], 14)
    b.box((0, 0, z + .012), (.12, .05, .020), M['steel'], ch=.003); b.lathe((0, -.020, z + .125), (0, 1, 0), [(0, 0), (.080, .0), (.088, .004), (.070, .014), (.070, .026), (.088, .036), (.080, .040), (0, .040)], M['black'], 28); top = z + .23
    for sx in (-1, 1): b.box((sx * .045, 0, top - .012), (.012, .052, .040), yl, ch=.002)
    b.lathe((0, 0, top - .02), (0, 0, 1), [(.019, 0), (.019, .055), (.011, .070)], M['alu'], 14); b.v = [tuple(np.array(p) * BIG) for p in b.v]; hook = b.build(smooth_angle=math.radians(35)); top *= BIG
    b = T.B('eyeb'); b.box((0, 0, .004), (.13, .09, .008), M['steel'], ch=.002); a = np.linspace(-.55, math.pi + .55, 18); b.tube(np.stack([.026 * np.cos(a), np.zeros(18), .038 + .026 * np.sin(a)], 1), .0075, M['steel'], 10)
    for x in (-.048, .048):
        for q in (-.028, .028): b.lathe((x, q, .008), (0, 0, 1), [(.009, 0), (.009, .005), (0, .006)], M['screw'], 6)
    b.v = [tuple(np.array(p) * BIG) for p in b.v]; eye = b.build(smooth_angle=math.radians(35)); return rope, hook, eye, float(top + .045 * BIG), .0565 * BIG


wd, W = G.heavy(T.FONT, 0, 'SAMANDAR', H, .020 * H / 4, 0.030, 26); parts, info, k = [], {}, 0; row = []
for ch, cs in wd:
    x = [p for c in cs for p in c[:, 0]]; m = (min(x) + max(x)) / 2; row.append(dict(ch=ch, x=round(float(m - W / 2), 4), w=round(float(max(x) - min(x)), 4)))
    if ch in info: continue
    cs = [c - np.array([m, 0]) for c in cs]; o, sg = solid(ch, cs); at = V3(k * 6., 0, 0); [setattr(q, 'location', tuple(at)) for q in o]; pts, cx = lift_points(cs, max(x) - min(x)); info[ch] = dict(w=row[-1]['w'], eyes=[[round(p, 4), DEPTH / 2, round(float(T.spans(cs, p, 0, .0)[-1][1]) - .008, 4)] for p in pts], mass=round(cx, 4)); k += 1
    bpy.context.view_layer.update(); c = at + V3(0, .3, H / 2); parts.append(Part(ch, o, tuple(at), ring(c, 9, (-75, -50, -25, 0, 25, 50, 75), (-12, 4, 26)) + ring(c, 26, (105, 140, 180, 220, 255), (0, 20)), join=False))
rope, hook, eye, top, seat = rig()
for i, (n, o) in enumerate((('rope', rope), ('hook', hook), ('eye', eye))): o.location = (k * 6. + i * 2, 0, 0); bpy.context.view_layer.update(); parts.append(Part(n, [o], (k * 6. + i * 2, 0, 0), ring((k * 6. + i * 2, 0, .2), 7, range(0, 360, 45), (-25, 5, 40)), gain=.75))
for p in parts:                                                                    # желаемая плотность из построения сильнее расстояния до камеры
    for o in p.objs:
        if o.get('fw') is not None:
            at = o.data.attributes.new('fw', 'FLOAT', 'FACE'); at.data.foreach_set('value', np.array(list(o['fw']), np.float32)); del o['fw']
size = JOB.get('size', 2048); q0 = BK['cull']


def cull(objs, blockers, cams, keep=()):
    w = q0(objs, blockers, cams, keep)
    for o in objs:
        f = o.data.attributes.get('fw'); v = np.ones(len(o.data.polygons), np.float32) * (.22 if o.name.startswith('ribs') else .5)
        if f: f.data.foreach_get('value', v)
        w[o.name] = np.where(w[o.name] > 0, v, 0)
    return w


BK['cull'] = cull; ppm = prepare(parts, size); plot(parts, 'letters')
meta('pav_letters', dict(H=H, depth=DEPTH, front=-TH, width=round(float(W), 4), row=row, letters=info, hook=dict(top=round(top, 4), seat=round(seat, 4)), track=.030, note='координаты Blender: x вправо, y вглубь, z вверх'))
if JOB.get('geo') or DRY: export(parts, 'pav_letters')
if not DRY:
    groups = [(p.objs, []) for p in parts]; bake(groups, size, JOB.get('spp', 24), None, 'col', OUT + '/pav_letters.col'); bake(groups, size, JOB.get('spp', 24), None, 'orm', OUT + '/pav_letters.orm', ao=.55); export(parts, 'pav_letters'); say('ГОТОВО буквы')
