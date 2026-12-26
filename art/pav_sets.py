# Площадки павильона: что где стоит. Координаты Blender, метры, начало мира как в union.py.
# Первый кадр собран по take.hero: буквы там 4 м, здесь 3,2, поэтому дальний план ближе в 0,8 раза, люди и предметы настоящего роста.
from pav_lib import *

L1 = dict(cam=(0, 0, 2.3), lens=30, D=16.5, H=3.2, S=.8)                     # площадка имени
S_ = L1['S']; Z = lambda z: L1['cam'][2] + (z - 2.55) * S_
BEAM = V3(-11.5 * S_, 28.5 * S_, Z(8.7)); BEAM_TO = V3(.7 * S_, 16.7 * S_, 0); GRID = Z(6.75); GY = 13.6
RAIL = (V3(-4.4, 4.2), V3(-.25, 13.7)); RIG = 4.6; LAP = V3(3.1, 9.6, 0)
row_y = lambda x: L1['D'] - .88 * (x / 8) ** 2


def split(o, pick, name):
    """часть граней уходит в отдельный предмет"""
    c = np.empty(len(o.data.polygons) * 3); o.data.polygons.foreach_get('center', c); m = pick(c.reshape(-1, 3)); q = o.copy(); q.data = o.data.copy(); q.name = name; bpy.context.scene.collection.objects.link(q)
    for ob, k in ((o, ~m), (q, m)):
        bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if not k[f.index]], context='FACES'); bm.to_mesh(ob.data); bm.free()
    return q


def lean(objs, n):
    """мешки и прочая лепка: не больше n треугольников"""
    for o in objs:
        if tris(o) > n: BK['lighten'](o, n)
    return objs


def rig(T, at, rot, screen=1.6):
    """тележка и камера порознь: камера поворачивается на колонне"""
    scr = T.image('screen', SRC + '/take/cache/monitor.png', screen); LOD.tube, LOD.lathe, LOD.ch = .75, .62, .0021; ob, _ = made(T.camrig, at, rot, scr); LOD.tube = LOD.lathe = 1.; LOD.ch = 0.
    body = next(o for o in ob if o.name.startswith('dolly')); head = split(body, lambda c: c[:, 2] > .972, 'head'); cab = [o for o in ob if o is not body]; R = T.rz(rot); lift = lambda p: V3(at[0], at[1], 0) + R @ V3(*p)
    mc = V3(.255, .12, 1.3 + .235); Rm = T.rz(-.30); quad = [[round(float(v), 4) for v in lift(mc + Rm @ V3(u * .093, -.0176, w * .051))] for u, w in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return [body, cab[1]], [head, cab[0], cab[2]], lift((0, 0, 0)), lift((0, .10, .98)), quad


def jacks(T, X, H, wdt, rot, y):
    """подкосы за буквой: стойка, лежень, два раскоса, мешки с песком. Как в props.letter, но отдельно от буквы"""
    M = T.M; out = []; top = H * .68; e = 1.5; b = T.B('jack'); LOD.ch = .01; R = T.rz(rot); d = .60; bags = []
    for x in (-wdt * .26, wdt * .28):
        b.box((x, d + .024, top / 2 + .02), (.095, .045, top), M['pine'], M['pend']); b.box((x, d + e / 2 + .05, .0235), (.095, e, .045), M['pine'], M['pend'])
        b.beam((x + .072, d + .02, top - .10), (x + .072, d + e - .08, .05), .045, .095, M['pine'], M['pend'], up=(1, 0, 0)); b.beam((x - .072, d + .02, top * .40), (x - .072, d + e * .52, .05), .045, .095, M['pine'], M['pend'], up=(1, 0, 0)); bags.append((x + T.R.uniform(-.02, .02), d + e * .74, T.R.uniform(-.12, .12), T.R.random() < .3))
        if T.R.random() < .5: bags.append((x + .03, d + e * .40, T.R.uniform(-.2, .2), False))
    LOD.ch = 0.; o = b.build((X, y, 0), rot); out.append(o)
    for x, q, a, c in bags: p = V3(X, y, 0) + R @ V3(x, q, .026); out += lean([T.npz('sandbag', M['bag2'] if c else M['bag'], tuple(p), rot + a)], 260)
    return out


def stage(T, row):
    """всё, что стоит и висит вокруг имени в первом кадре. Возвращает части, свет и точки для голограмм"""
    M = T.M; P = {}; J = {}; T.R.seed(7); add = lambda n, o, piv=None: P.__setitem__(n, (P.get(n, ([], piv))[0] + o, piv))
    man = lambda name, at, rot, seed, **k: J.__setitem__(name, dict(at=[round(float(v), 4) for v in at], rot=round(float(rot), 4))) or pose(T, name, at, rot, seed, **k)
    # фермы и четыре прибора перед именем
    LOD.tube = .42; g, _ = made(lambda: [T.truss((-15, y, GRID), (15, y, GRID)) for y in (GY - 6, GY)] + [T.truss((x, 3.2, GRID + .42), (x, 21.6, GRID + .42)) for x in (-6, 6)]); LOD.tube = 1.; add('grid', g, V3(0, GY, GRID)); wash = []
    for i, x in enumerate((-6.5, -2.2, 2.2, 6.5)):
        t = V3(x * 1.05, row_y(x), 1.36); LOD.tube = LOD.lathe = .6; LOD.ch = .003; f, _ = made(T.fresnel, x, GY, GRID - .92, tuple(t), on=0, size=.20, hang=GRID - .2); LOD.tube = LOD.lathe = 1.; LOD.ch = 0.; add('grid', f, V3(0, GY, GRID)); p = V3(x, GY, GRID - .92); u = T.unit(t - p); wash.append((p + u * .30, t, 736 * (.8, 1, 1.1, 1.15)[i], 84, .9, .10, 3900))
    # мостик и главный прибор
    cz, cy = BEAM[2] - .75, BEAM[1] + .95; LOD.tube = LOD.lathe = .45; LOD.ch = .006; c, _ = made(T.catwalk, cy, cz, BEAM[0] - 11, BEAM[0] + 21, BEAM[2] + 5); t, _ = made(T.truss, (BEAM[0] - 11, BEAM[1], BEAM[2] + 1.55), (BEAM[0] + 21, BEAM[1], BEAM[2] + 1.55)); LOD.ch = 0.; add('bridge', c + t, V3(BEAM[0], cy, cz)); LOD.tube = LOD.lathe = .8
    s = .42; f, _ = made(T.fresnel, *BEAM, tuple(BEAM_TO), on=16, col=(1.0, .88, .70), size=s, hang=BEAM[2] + 1.3, doors=(.30, .30, .30, .30)); LOD.tube = LOD.lathe = 1.
    pole = split(f[0], lambda q: q[:, 2] > BEAM[2] + s * 1.44, 'pole'); add('bridge', [pole], V3(BEAM[0], cy, cz)); add('beam', f, BEAM); man('gaffer', (BEAM[0] + 1.7, cy - .05, cz), 1.9, .37)
    # рельсы, тележка, камера
    p, q = RAIL; LOD.tube = .7; LOD.ch = .0035; r, _ = made(T.rails, p, q); LOD.tube = 1.; LOD.ch = 0.; add('rails', r); d = T.unit(q - p); a = math.atan2(-d[0], d[1]); at = p + d * RIG; ca = a - .06; body, head, p0, p1, quad = rig(T, at, ca); add('dolly', body, p0); add('camrig', head, p1); rr = T.rz(ca); o = at + (rr @ V3(-.13, -.72, 0))[:2]; man('operator', (o[0], o[1], 0), ca + .04, .13)
    # ноутбук на кофре, ящики
    an = 1.05; LOD.tube = LOD.lathe = .6; LOD.ch = .0035; f, _ = made(T.flightcase, LAP, an + math.pi); add('case', f, V3(*LAP)); j = man('laptop', tuple(LAP), an, .71); m = (j['RW'] + j['LW']) / 2; fw = V3(-math.sin(an), math.cos(an), 0); lp = m + fw * .07 - V3(0, 0, .050); l, _ = made(T.laptop, tuple(lp), an, 6.0); add('laptop', l, lp)
    b1, _ = made(T.applebox, (4.5, 9.8, 0), .5); b2, _ = made(T.applebox, (4.52, 9.82, .2045), .32, .10); add('boxes', b1 + b2 + lean([T.npz('sandbag', M['bag'], (6.7, 9.6, 0), 1.9), T.npz('sandbag', M['bag'], (6.86, 10.0, 0), 1.6)], 900), V3(4.5, 9.8, 0))
    # звук
    by = V3(8.55 * S_, 15.2 * S_, 0); j = man('boom', tuple(by), .80, .53); gp = j['RW'] + V3(0, 0, .05); LOD.tube = LOD.lathe = .7; b, _ = made(T.boom, gp, T.unit(T.unit(j['LW'] - j['RW']) + V3(0, 0, .16)), .6, 3.0); add('boom', b, gp)
    # маляр у первой буквы
    x0 = row[0]['x']; lx, ly, la = x0 - .72, row_y(x0) - 1.2, -1.25; LOD.ch = .0035; l, _ = made(T.ladder, (lx, ly, 0), la, 2.35); add('ladder', l, V3(lx, ly, 0)); rl = T.rz(la); w = V3(lx, ly, 0) + rl @ V3(0, -.42, .80); j = man('painter', tuple(w), la, .29); gp = j['RW'] + (rl @ V3(.02, .06, .02)); r, _ = made(T.roller, gp, rl @ V3(.10, .9, .45)); add('roller', r, gp); LOD.tube = LOD.lathe = 1.; LOD.ch = 0.
    # кабели
    LOD.tube = .75; c, _ = made(lambda: [T.cable([(-8.8, 12.0, 0), (-6.8, 11.3, 0), (-5.4, 11.9, 0), (-4.4, 10.8, 0), (-5.0, 9.2, 0), (-8.6, 8.0, 0)], .0075, n=12), T.coil((-4.75, 9.9, 0), .23, 6), T.cable([(LAP[0] + .3, LAP[1] + .3, .3), (4.2, 10.5, 0), (4.9, 9.9, 0), (5.9, 10.7, 0), (7.8, 10.1, 0), (13, 10.3, 0)], .006, n=12), T.cable([(1.0, 14.7, 0), (1.6, 13.4, 0), (.7, 12.6, 0), (1.9, 11.4, 0), (3.0, 10.5, 0), (3.5, 10.1, .2)], .005, n=12)]); LOD.tube = 1.; add('cables', c)
    k = []
    for i, r in enumerate(row): k += jacks(T, r['x'], L1['H'], r['w'], -r['x'] * .015, row_y(r['x']))
    add('jacks', k)
    lights = dict(beam=dict(at=BEAM + T.unit(BEAM_TO - BEAM) * (s * .82), to=BEAM_TO, power=56000 * .64, cone=33, blend=.06, rad=.10, k=4200), key=dict(at=V3(-6.4, 5.6, Z(6)), to=V3(1.2, L1['D'], 1.44), power=2304, cone=74, blend=.9, rad=.25, k=4300)); lights.update({'wash%d' % i: dict(zip(('at', 'to', 'power', 'cone', 'blend', 'rad', 'k'), w)) for i, w in enumerate(wash)})
    return P, lights, J, dict(screen=quad, dolly=dict(at=[float(v) for v in p0], rot=ca), rails=[[float(v) for v in q] for q in RAIL], catwalk=[float(cy), float(cz)])


def lit(T, L):
    for d in L.values(): T.spot(tuple(d['at']), tuple(d['to']), d['power'], d['cone'], d['blend'], d['rad'], T.K(d['k']), vol=0)


def name_row(T, row, H=3.2, jit=0.):
    """буквы на своих местах, чтобы закрывали свет; в запечённое не попадают"""
    face = T.letter_face(T.RED); wd, W = T.glyph.heavy(T.FONT, 0, 'SAMANDAR', H, .020 * H / 4, .030, 9); out = []
    for ch, cs in wd: x = [p for c in cs for p in c[:, 0]]; m = (min(x) + max(x)) / 2; X = m - W / 2; o, _ = made(lambda: T.place(T.letter([c - np.array([m, 0]) for c in cs], H, face, depth=.60, jacks=False), (X, row_y(X), 0), -X * .015)); out += o
    return out


TOP_C, TOP_D, STEP = V3(-.35, 8.0, 0), V3(.89664, .44279, 0), 2.50


def topset(T):
    """вид сверху из more.topdown: рельсы через кадр, пять меток, тележка на второй, кресло в конце"""
    T.R.seed(7); c, d = TOP_C, TOP_D; n = V3(-d[1], d[0], 0); P = {}; LOD.tube = .8; LOD.ch = .0021; r, _ = made(T.rails, (c - d * 10.5)[:2], (c + d * 10.5)[:2]); P['main'] = (r, None); marks = []
    for i in range(5): q = c + d * (i - 2) * STEP - n * .98; marks.append((q[:2], math.atan2(d[1], d[0]) + T.R.uniform(-.06, .06), .52, 'X' if i != 1 else 'T', 't_white' if i != 1 else 't_yel', .078))
    at = c - d * STEP; ca = math.atan2(-d[0], d[1]); body, head, p0, p1, quad = rig(T, at[:2], ca, 1.4); P['dolly'] = (body + head, p0); q = c + d * (2 * STEP + .95) - n * .55; LOD.tube = LOD.lathe = .45; LOD.ch = .004; ch, _ = made(T.director_chair, (q[0], q[1], 0), 1.15); [outward(x) for x in ch]; P['chair'] = (ch, V3(q[0], q[1], 0)); o = at + T.rz(ca) @ V3(-.13, -.72, 0); pose(T, 'operator', (o[0], o[1], 0), ca + .04, .13)
    w = at - n * 1.9 - d * .4; LOD.tube = .75; cb, _ = made(T.cable, [tuple(at - d * .9), tuple(at - d * 1.6 - n * .8), tuple(w), tuple(w - n * 1.0 - d * 1.4), tuple(w - n * 3 - d * 1.8)], .008); P['cord'] = (cb, p0); cl, _ = made(T.coil, tuple((c + n * 1.75 + d * 4.2)[:2]) + (0,), .22); P['main'][0].extend(cl); LOD.tube = LOD.lathe = 1.; LOD.ch = 0.
    lights = dict(key=dict(at=V3(-9.0, 13.5, 6.0), to=V3(-.5, 7.4, 0), power=33000, cone=57, blend=.16, rad=.10, k=3400)); info = dict(marks=[dict(at=[float(v) for v in m[0]], rot=float(m[1]), kind=m[3], color=m[4]) for m in marks], rails=[[float(v) for v in (c - d * 10.5)[:2]], [float(v) for v in (c + d * 10.5)[:2]]], dolly=dict(at=[float(v) for v in p0], rot=ca), operator=dict(at=[float(o[0]), float(o[1]), 0], rot=ca + .04), chair=dict(at=[float(q[0]), float(q[1]), 0], rot=1.15), camera=dict(at=[0, 5.55, 10.6], pitch=-80.5, lens=28), step=STEP, dir=[float(d[0]), float(d[1])]); return P, lights, info, marks


def floor_marks():
    """скотч первого кадра"""
    L = [((.4, 11.9), .1, .34, 'T', 't_white', .048), ((1.15, 8.3), .35, .36, 'T', 't_yel', .048), ((-.6, 9.7), -.2, .30, 'X', 't_white', .048), ((4.9, 8.3), 1.2, .30, 'L', 't_pink', .048), ((5.4, 12.0), .0, .32, 'T', 't_blue', .048), ((-.35, 7.3), -.4, .30, 'L', 't_white', .048)]
    return L + [((x, row_y(x) - 1.32), -x * .015, .42, '-', 't_white', .046) for x in np.linspace(-7.7, 7.7, 17)]
