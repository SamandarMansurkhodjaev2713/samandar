# Площадка первого кадра: всё, что стоит и висит вокруг имени, со светом павильона. И площадка вида сверху (pav_rails).
# Подвижное отдельными частями со своим нулём. Blender -b -P pav_stage.py -- '{"set":"stage","dry":1}'
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pav_lib import *
import pav_sets as SETS
SET = JOB.get('set', 'stage'); T, s = take(); M = T.M; info = json.load(open(OUT + '/pav_letters.json')); T.ground(T.concrete(gloss=.095)); fl = [o for o in bpy.data.objects if o.type == 'MESH']; round_ = lambda d: json.loads(json.dumps(d), parse_float=lambda v: round(float(v), 4)); clean = lambda L: {k: {a: ([float(q) for q in v] if isinstance(v, np.ndarray) else v) for a, v in d.items()} for k, d in L.items()}
if SET == 'stage':
    P, L, J, K_ = SETS.stage(T, info['row']); names = SETS.name_row(T, info['row']); SETS.lit(T, L); eye = V3(*SETS.L1['cam'])
    cams = [(x, y, z) for x in (-1.5, 0, 1.5) for y, z in ((-.5, 2.3), (4, 1.7), (4, 4.5))] + [(-4, 5, 7), (4, 5, 7), (0, 3, 9)]
    TRI = dict(jacks=9000, grid=14000, bridge=16000); GAIN = dict(jacks=.35, grid=.55, bridge=.55, cables=.45, beam=1.0, camrig=1.1, ladder=.8, boom=.9, roller=.9)
    AT = dict(beam=[tuple(SETS.BEAM + (V3(*c) - SETS.BEAM) * .55) for c in cams], bridge=cams + [(-8, 12, 3), (2, 12, 4)])
    parts = [Part(n, o, p, AT.get(n, cams), gain=GAIN.get(n, 1.)) for n, (o, p) in P.items()]; view = camera(tuple(eye), (0, 16, 2.1)); extra = names + fl
    # части, которые уезжают или вертятся, не должны закрывать свет остальным
    fly = ['beam', 'camrig', 'dolly', 'boom', 'roller']; hidden = lambda n: [o for q in parts if q.name != n and q.name in fly and not (n == 'camrig' and q.name == 'dolly') and not (n == 'dolly' and q.name == 'camrig') for o in q.objs + q.rest]
    meta('pav_stage', round_(dict(camera=dict(at=[0, 0, 2.3], lens=30, sensor=36, shift=[0, -.036]), lights=clean(L), holo=J, parts={n: dict(at=[float(v) for v in p]) if p is not None else dict(at=[0, 0, 0]) for n, (o, p) in P.items()}, **K_)))
else:
    P, L, K_, marks = SETS.topset(T); SETS.lit(T, L); T.area((0, 8, 11.5), (0, 8, 0), 170, 6, 5, (.45, .66, 1.0), vol=0); names = []; TRI = {}; GAIN = dict(cord=.5, chair=1.1); cams = [(0, 5.55, 10.6), (3, 5, 9), (-3, 5, 9), (0, 4, 7), (1.1, 7.5, 10.4), (4., 10., 10.2), (-4., 4., 10.2)]; ride = cams + [(x, y, 10.4) for x in (-7., -4.6, 2.4, 4.6) for y in (3.5, 6.5)]; parts = [Part(n, o, p, ride if n in ('dolly', 'cord') else cams, gain=GAIN.get(n, 1.)) for n, (o, p) in P.items()]; view = camera((0, 5.55, 10.6), (0, 7.4, 0)); extra = fl; fly = ['dolly', 'cord']; hidden = lambda n: [o for q in parts if q.name != n and q.name in fly for o in q.objs + q.rest]
    meta('pav_rails', round_(dict(lights=clean(L), **K_)))
for p in parts:
    t = sum(map(tris, p.objs)); say(p.name, t, 'треугольников', len(p.objs), 'предметов')
NAME = 'pav_' + SET; size = JOB.get('size', 4096 if SET == 'stage' else 2048); prepare(parts, size, 5, extra=extra, step=2.6 if SET == 'stage' else 1.8); plot(parts, SET)
if JOB.get('geo') or DRY: export(parts, NAME); raise SystemExit
G = [(p.objs, hidden(p.name)) for p in parts if p.objs]; c = bake(G, size, JOB.get('spp', 64), view, 'light', OUT + '/' + NAME); exr(c, OUT + '/' + NAME + '.exr'); export(parts, NAME); contact(SET, [o for p in parts if not (SET == 'rails' and p.name in fly) for o in p.objs + p.rest]); say('ГОТОВО', SET)
