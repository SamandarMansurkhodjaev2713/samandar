# Площадка «Вся группа это я»: красный занавес, пол, прибор на стойке, реквизит пяти ролей. Собрано по more.crew.
# Ноль на полу под камерой кадра, люди стоят на y 6,4..7,7. Blender -b -P pav_crew.py -- '{"dry":1}'
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pav_lib import *
import pav_sets as SETS
T, s = take(); M = T.M; T.R.seed(7); P = {}; J = {}; J_ = {}; add = lambda n, o, piv=None: P.__setitem__(n, (P.get(n, ([], piv))[0] + o, P.get(n, (0, piv))[1]))
G = ((-2.46, 7.65, .42), (-1.14, 6.42, .30), (.10, 7.40, -.16), (1.18, 6.72, -.62), (2.52, 7.45, -.44)); eye = (0, 0, 1.35)


def put(name, k, seed):
    x, y, da = G[k]; a = math.pi + da; j = pose(T, name, (x, y, 0), a, seed, spill=3.); J[name] = dict(at=[x, y, 0.], rot=a); R_ = T.rz(a); return lambda p: V3(x, y, 0) + R_ @ V3(*p), a, j


# занавес: та же волна, что в props.drapes, полосами по восемь метров; развёртка это вид спереди
def curtain(y, w, h, n, rows=6, strips=7):
    out = []; xs = np.linspace(-w / 2, w / 2, n * strips + 1)
    for i in range(strips):
        x = xs[i * n:(i + 1) * n + 1]; f = x * 7.5 + 1.6 * np.sin(x * .9) + .9 * np.sin(x * 2.3 + 1); g = np.sin(f) * .5 + np.sin(f * 1.63 + 1) * .3 + np.sin(f * .37) * .4; b = T.B('curtain%d' % i)
        t = np.linspace(0, 1, rows); q = np.array([np.stack([x + .05 * np.sin(f * 1.3) * (1 - k), y + g * (.16 + .10 * (1 - k)), np.full(len(x), k * h)], 1) for k in t]); b.grid(q, M['drape'], uv=np.stack(np.meshgrid(t * h / 10, x / 10, indexing='ij'), -1)); o = b.build(); me = o.data; me.flip_normals()
        k = me.uv_layers.new(name='bake', do_init=False); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)[vi]; k.data.foreach_set('uv', np.stack([(v[:, 0] - xs[i * n]) / 20, v[:, 2] / 20], 1).astype(np.float32).ravel()); me.uv_layers[0].name = 'UV'; o['pre'] = 1; out.append(o)
    return out


def ground(half=lambda y: 1.7 + .74 * y, y0=2.6, y1=34.2, nx=24, ny=56):
    """пол: у камеры густо, вдали редко, поэтому 2048 хватает и на крупный план"""
    v, u, F = [], [], []
    for j in range(ny + 1):
        t = j / ny; y = y0 * (y1 / y0) ** t
        for i in range(nx + 1): a = i / nx; v.append(((a * 2 - 1) * half(y), y, 0)); u.append((a, t))
    for j in range(ny):
        for i in range(nx): k = j * (nx + 1) + i; F.append((k, k + 1, k + nx + 2, k + nx + 1))
    me = bpy.data.meshes.new('ground'); me.from_pydata(v, [], F); l = me.uv_layers.new(name='bake'); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); l.data.foreach_set('uv', np.array(u, np.float32)[vi].ravel()); me.materials.append(T.concrete(gloss=.09)); o = bpy.data.objects.new('ground', me); s.collection.objects.link(o); return o


add('curtain', curtain(34, 56, 16, JOB.get('fold', 80))); fl = ground()
LOD.tube = .45; LOD.lathe = .5; LOD.ch = .006; t, _ = made(T.truss, (-20, 13, 6.9), (20, 13, 6.9)); add('set', t)
BL, BT = V3(8.6, 25., 8.2), V3(-3., 19., 0); c, _ = made(T.catwalk, BL[1] + .95, BL[2] - .75, BL[0] - 30, BL[0] + 14, BL[2] + 5); t, _ = made(T.truss, (BL[0] - 30, BL[1], BL[2] + 1.55), (BL[0] + 14, BL[1], BL[2] + 1.55)); add('set', c + t); LOD.ch = 0.; LOD.tube = LOD.lathe = .8
f, _ = made(T.fresnel, *BL, tuple(BT), on=16, col=(1.0, .88, .70), size=.42, hang=BL[2] + 1.3, doors=(.30, .30, .30, .30)); pole = SETS.split(f[0], lambda q: q[:, 2] > BL[2] + .42 * 1.44, 'pole'); add('set', [pole]); add('beam', f, BL)
# осветитель: прибор на стойке, голова отдельно
w, a, j = put('k_light', 0, .31); q = w((.70, .10, 1.40)); LOD.tube = LOD.lathe = 1.; f, r = made(T.fresnel, *q, (.9, 0, 1.3), on=5., col=(1, .76, .46), size=.20, yaw=.5); z1 = q[2] - .20 * 1.50; stem = SETS.split(f[0], lambda c: (c[:, 2] < z1 - .035) & (np.hypot(c[:, 0] - q[0], c[:, 1] - q[1]) < 3), 'stem'); add('lamp', f, q); add('set', [stem])
# оператор
w, a, j = put('k_cam', 1, .53); q = w((.232, -.08, 0)); LOD.ch = .0015; o, _ = made(T.camrig, (q[0], q[1], .31), a, T.glow('mon', (.75, .10, .06), 1.0), only=True); LOD.ch = 0.; [bpy.data.objects.remove(x) for x in o if x.parent is None]; o = [x for x in bpy.data.objects if x.type == 'MESH' and x.parent == _]; Rq = T.rz(a); lift = lambda p: V3(q[0], q[1], .31) + Rq @ V3(*p); add('cine', o, j['RW'])
mc = V3(.255, .12, 1.3 + .235); Rm = T.rz(-.30); quad = [[float(v) for v in lift(mc + Rm @ V3(u * .093, -.0176, k * .051))] for u, k in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
# хлопушка: доска и верхняя планка
w, a, j = put('k_clap', 2, .71); q = w((0, .405, 1.225)); OPEN = .30; o, _ = made(T.MR.clapper, tuple(q), a, OPEN); o = o[0]; h0 = V3(-.15, 0, .215 / 2 + .001 + .031); ca_, sa_ = math.cos(-OPEN), math.sin(-OPEN)
def top(c): d = c - h0; x = d[:, 0] * ca_ - d[:, 2] * sa_; z = d[:, 0] * sa_ + d[:, 2] * ca_; near = np.hypot(d[:, 0] - .018, d[:, 2] - .0) < .034; return (z > -.0004) & (z < .0306) & (x > -.002) & (x < .302) & ~((np.abs(c[:, 1]) > .0069) | (near & (np.abs(c[:, 1]) > .0071)))
stick = SETS.split(o, top, 'stick'); hinge = q + T.rz(a) @ (h0 + V3(.018, 0, .013)); add('clap', [o], j['LW']); add('clap_top', [stick], hinge)
# постановщик на кофре
LOD.tube = LOD.lathe = .8; LOD.ch = .0025; f, _ = made(T.flightcase, (G[3][0], G[3][1], 0), math.pi + G[3][2] + math.pi); add('case', f, V3(G[3][0], G[3][1], 0)); LOD.ch = 0.; w, a, j = put('k_sit', 3, .13); m = (j['RW'] + j['LW']) / 2; fw = V3(-math.sin(a), math.cos(a), 0); lp = m + fw * .07 - V3(0, 0, .050); l, _ = made(T.laptop, tuple(lp), a, 5.); add('laptop', l, lp)
# маляр
w, a, j = put('k_brush', 4, .88); q = w((.375, .215, 0)); r, _ = made(T.MR.staff_roller, tuple(q[:2])); add('roller', r, V3(q[0], q[1], float(j['RW'][2]))); h = j['LW'] + V3(0, 0, -.075); b, _ = made(T.MR.bucket, h - V3(0, 0, .36), h); add('bucket', b, h)
LOD.tube = .7; c, _ = made(lambda: [T.cable([(-3.2, 7.4, 0), (-3.9, 6.6, 0), (-3.1, 5.6, 0), (-4.4, 4.9, 0), (-8, 5.2, 0)], .008, n=12), T.coil((3.45, 6.2, 0), .22)]); add('set', c); tag, _ = made(lambda: [T.mark((G[i][0] + .02, G[i][1] - .02), T.R.uniform(-.2, .2), .42, 'T', 't_white') for i in (0, 1, 2, 4)]); LOD.tube = LOD.lathe = 1.
# свет как в more.crew
L = dict(beam=dict(at=BL + T.unit(BT - BL) * (.42 * .82), to=BT, power=34000, cone=29, blend=.06, rad=.10, k=4200), pool=dict(at=V3(0, 8.6, 9.), to=V3(0, 6.75, 0), power=2600, cone=44, blend=.10, rad=.10, k=4300), front=dict(at=V3(-3.4, .4, 2.3), to=V3(.2, 7., 1.25), power=2600, cone=52, blend=.8, rad=.35, k=4300)); SETS.lit(T, L); T.area((0, 32.2, .35), (0, 33.8, 3.2), 9000, 46, .4, (1, .035, .02), vol=0)
round_ = lambda d: json.loads(json.dumps(d), parse_float=lambda v: round(float(v), 4)); tof = lambda v: [float(q) for q in v] if isinstance(v, np.ndarray) else v
meta('pav_crew', round_(dict(camera=dict(at=[0, 0, 1.15], lens=37, sensor=36, shift=[0, .045]), lights={k: {a: tof(v) for a, v in d.items()} for k, d in L.items()}, red=dict(at=[0, 32.2, .35], to=[0, 33.8, 3.2], power=9000, w=46, h=.4, color=[1, .035, .02]), holo=J, parts={n: dict(at=tof(p) if p is not None else [0, 0, 0]) for n, (o, p) in P.items()}, clap=dict(open=OPEN, axis=[float(v) for v in T.rz(math.pi + G[2][2]) @ V3(0, 1, 0)]), screen=quad, floor=dict(half='1.7+0.74*y', y=[2.6, 34.2]))))
cams = [(x, 0, z) for x in (-.8, 0, .8) for z in (1.15, 1.6)] + [(x, 1.0, 1.25) for x in (-2.5, 2.5)]; GAIN = dict(set=.55, curtain=1.3, beam=1.0, clap=1.3, clap_top=1.3, laptop=1.1)
parts = [Part(n, o, p, [tuple(BL + (V3(*c) - BL) * .6) for c in cams] if n == 'beam' else cams + ([(1.5, 1.5, 2.8)] if n == 'bucket' else []), gain=GAIN.get(n, 1.)) for n, (o, p) in P.items()]
for p in parts: say(p.name, sum(map(tris, p.objs)), 'треугольников', len(p.objs), 'предметов')
size = JOB.get('size', 3072); prepare(parts, size, 5, extra=[fl], step=2.6); plot(parts, 'crew'); view = camera(eye, (0, 7, 1.35)); gp = Part('floor', [fl])
if DRY: export(parts, 'pav_crew'); export([gp], 'pav_crew_floor'); raise SystemExit
fly = ('lamp', 'cine', 'clap', 'clap_top', 'laptop', 'roller', 'bucket'); mine = lambda n: ('clap', 'clap_top') if n.startswith('clap') else (n,); hidden = lambda n: [o for q in parts if q.name in fly and q.name not in mine(n) for o in q.objs + q.rest] if n not in ('case',) else []
only = JOB.get('only'); NM = 'pav_crew' + ('_t' if only else '')
c = bake([(p.objs, hidden(p.name)) for p in parts if p.objs and (not only or p.name in only)], size, JOB.get('spp', 64), view, 'light', OUT + '/' + NM); exr(c, OUT + '/' + NM + '.exr'); export(parts, NM)
if only: say('ГОТОВО проба'); raise SystemExit
# пол: зеркальная часть занавеса и предметов рисуется вживую, поэтому из отражений их убираем, блики ламп остаются
for o in bpy.data.objects:
    if o.type == 'MESH' and o is not fl: o.visible_glossy = False
fs = JOB.get('floor', 2048 if size > 1000 else 512); c = bake([([fl], [])], fs, JOB.get('spp', 64), view, 'light', OUT + '/pav_crew_floor'); exr(c, OUT + '/pav_crew_floor.exr'); export([gp], 'pav_crew_floor'); say('ГОТОВО группа')
