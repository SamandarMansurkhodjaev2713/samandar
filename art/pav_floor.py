# Пол павильона без ламп: цвет и шероховатость (лужи и глянец), плюс разметка скотчем отдельными тонкими сетками.
# Плоскость x -22..22, y -4..32. Строка 0 текстуры это y=-4. Blender -b -P pav_floor.py -- '{"dry":1}'
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pav_lib import *
import pav_sets as SETS
T, s = take(); T.R.seed(11); X0, X1, Y0, Y1 = -22., 22., -4., 32.; W_, H_ = JOB.get('size', [4096, 3352])
me = bpy.data.meshes.new('floor'); me.from_pydata([(X0, Y0, 0), (X1, Y0, 0), (X1, Y1, 0), (X0, Y1, 0)], [], [(0, 1, 2, 3)]); me.uv_layers.new(name='bake').data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); me.materials.append(T.concrete(gloss=.095)); fl = bpy.data.objects.new('floor', me); s.collection.objects.link(fl)
tapes = dict(t_white=(.72, .70, .66), t_yel=(.68, .43, .02), t_pink=(.80, .05, .16), t_blue=(.03, .16, .60))


def tag(p, a, l, kind, m, w):
    o, _ = made(T.mark, p, a, l, kind, m, w); o = o[0]; me = o.data; v = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', v); v[2::3] = v[2::3] * .6 + .0009; me.vertices.foreach_set('co', v)
    n = len(v) // 3; k = np.arange(n) // 32                                          # в полоске 8 на 4 точки; вторая лежит на первой, а не пересекается с ней
    v[2::3] += k * .0011; me.vertices.foreach_set('co', v); return o


parts = [Part('set1', [tag(*k) for k in SETS.floor_marks()], None, [(0, 0, 2.3), (0, 4, 6)])]; *_, top = SETS.topset(T) if JOB.get('top', 1) else (0, [])
for i, k in enumerate(top): o = tag(*k); parts.append(Part('m%d' % (i + 1), [o], (*k[0], 0), [(0, 5.55, 10.6)], gain=1.6))
for p in parts:                                                                    # изнанка полосок не нужна
    for o in p.objs:
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < .2], context='FACES'); bm.to_mesh(o.data); bm.free()
size = JOB.get('marks', 1024); prepare(parts, size, 5); plot(parts, 'marks'); fl.hide_render = False
meta('pav_floor', dict(plane=[X0, X1, Y0, Y1], detail=1.5, slope=.5, joints=dict(note='швы плит: abs(fract(x/6+dx)-.5) > .4992, то же по y', step=6.0, dx=.23, dy=.31, width=.010), marks=[dict(at=list(map(float, k[0])), rot=float(k[1])) for k in top]))
if DRY: export(parts, 'pav_marks'); raise SystemExit
o0 = [o for o in bpy.data.objects if o.type == 'MESH' and o not in [q for p in parts for q in p.objs] and o is not fl]; [setattr(o, 'hide_render', True) for o in o0]; q = [o for p in parts for o in p.objs]; spp = JOB.get('spp', 24)
if not JOB.get('only'): bake([([fl], q)], (W_, H_), spp, None, 'col', OUT + '/pav_floor.col', fill=False); bake([([fl], q)], (W_, H_), spp, None, 'orm', OUT + '/pav_floor.orm', fill=False)
g = [(p.objs, []) for p in parts]; bake(g, size, spp, None, 'col', OUT + '/pav_marks.col'); bake(g, size, spp, None, 'orm', OUT + '/pav_marks.orm', ao=.05); export(parts, 'pav_marks'); say('ГОТОВО пол')
