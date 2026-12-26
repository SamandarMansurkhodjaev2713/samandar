# Дом для запекания: собирает дом его собственным сценарием, отдаёт по комнате.
import bpy, sys, os, math
import numpy as np
SRC = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src')); H = SRC + '/house'
LAY = os.environ.get('LAY', 'wide'); ROOM = os.environ.get('ROOM', '')
sys.argv = ['x', '--', 'layout=' + LAY, 'sky=0', 'moon=0'] + (['room=' + ROOM] if ROOM else []) + (['only=' + os.environ['ONLY']] if os.environ.get('ONLY') else []); sys.path.insert(0, H); os.chdir(H)
import rooms                                                                 # щётки мойки: меньше щетинок, каждая толще
_br = rooms.brush
rooms.brush = lambda b, c, ax, L, R_, mt, n, s, core: _br(b, c, ax, L, R_, mt, int(n * .42), s, core)
h = {'__file__': H + '/house.py', '__name__': 'house_main'}; exec(compile(open(h['__file__']).read(), 'house.py', 'exec'), h)
XR, Hh, D, TW, TOP, SL = h['XR'], h['H'], h['D'], h['TW'], h['TOP'], h['SL']
for o in list(bpy.data.objects):                                            # вечернего неба и улицы в павильоне нет
    if o.name.split('.')[0] in ('bk', 'ground', 'gear') or (o.type == 'LIGHT' and o.data.energy == 0): bpy.data.objects.remove(o)
for o in list(bpy.data.objects):
    if o.type == 'LIGHT' and o.data.type == 'SPOT' and o.location.y < -.5: bpy.data.objects.remove(o)
bpy.context.view_layer.update()


def centre(o): b = np.array([o.matrix_world @ __import__('mathutils').Vector(c) for c in o.bound_box]); return b.mean(0)


def camera(x, y, z, look=None):
    c = bpy.data.cameras.new('bk'); o = bpy.data.objects.new('bk_cam', c); bpy.context.scene.collection.objects.link(o); o.location = (x, y, z); o.rotation_euler = (math.pi / 2, 0, 0); bpy.context.view_layer.update(); return o


HEAVY = {**getattr(next(iter(h['NEW'].values()), None), 'HEAVY', {}), 'teeth': 9000, 'gum': 7000, 't': 26000, 'car': 90000, 'foam': 60000, 'glyph_m': 16000}
box = lambda x0, x1, y0, y1, z0, z1: (lambda c: (c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 1] > y0) & (c[:, 1] < y1) & (c[:, 2] > z0) & (c[:, 2] < z1))


def parts(nm, x0, w, z0):
    """подвижные детали комнаты: что выбрать и вокруг какой точки двигать. Координаты комнаты: x вправо, y вглубь, z вверх"""
    if hasattr(h['NEW'].get(nm), 'parts'): return h['NEW'][nm].parts(x0, w, z0, Hh, D, box, centre)                # новая комната сама знает свои детали
    A = lambda *v: (x0 + v[0], v[1], z0 + v[2]); B = lambda a, b, c, d, e, f, mats=None: (lambda o, m, p: box(x0 + a, x0 + b, c, d, z0 + e, z0 + f)(p) & (np.isin(m, mats) if mats else True)); cx = w / 2
    lamp = lambda x, y, z, r: (B(x - r - .02, x + r + .02, y - r - .02, y + r + .02, z - .12, Hh - .04), A(x, y, Hh))
    if nm == 'smile': big = lambda o: o.name.split('.')[0] in ('t', 'gum') and abs(centre(o)[1] - 1.0) < .8 and centre(o)[2] - z0 < 2.1; return {'jaw': (lambda o, m, c: np.full(len(c), big(o)), A(w * .47, 1.2, 1.40))}
    if nm == 'wash': gx = max(.80, w * .565 - 2.70) + .52; return {'brushx': (B(gx - .62, gx + .62, .55, 2.95, 1.2, 2.39, ['blue', 'redm', 'card_b', 'rubber', 'steel', 'black']), A(gx, 1.75, 1.86)), 'brushz': (B(w - 1.24, w - .02, 2.1, 3.4, .14, 2.30, ['blue', 'redm', 'card_b', 'rubber', 'steel', 'black']), A(w - .62, 2.75, 1.2))}
    if nm == 'photo': c = w * .47; return {'cam': (B(c - .75, c + .75, .85, 1.8, 1.17, 2.12), A(c, 1.45, 1.17)), 'l1': lamp(w * .20, 1.9, Hh - .52, .15), 'l2': lamp(w * .80, 1.9, Hh - .52, .15)}
    if nm == 'button': return {'dome': (B(cx - 1, cx + 1, .3, 2.6, .1, 2.0, ['red']), A(cx, 1.75, .78)), 'l1': lamp(w * .26, 1.35, Hh - .72, .20), 'l2': lamp(w * .74, 1.35, Hh - .72, .20)}
    if nm == 'klawis': return {'sign': (lambda o, m, c: np.full(len(c), o.name.startswith('glyph')), A(w * .34, 1.75, 0)), 'l1': lamp(w * .74, 1.6, Hh - .62, .19)}
    if nm == 'softly': return {'c1': (B(cx - .41, cx + .41, D - .07, D - .0515, 1.9, 2.6, ['redm']), A(cx - .15, D - .05, 2.26)), 'c2': (B(cx - .41, cx + .41, D - .07, D - .0515, 1.9, 2.6, ['pinks']), A(cx + .15, D - .05, 2.26))}
    if nm == 'vr': return {'helm': (B(cx - 1.0, cx + 1.0, .5, 3.3, .925, 2.35, ['plastic_w', 'plastic_b', 'steel', 'chrome', 'cobalt', 'led_c', 'wool_d']), A(cx, 1.35, 1.44))}
    if nm == 'meeting': return {'mic': (B(cx - 1.1, cx + .55, .75, 1.75, .30, 2.2, ['black', 'chrome', 'mesh', 'redm', 'rubber']), A(cx - .1, 1.25, 1.06)), 'l1': lamp(cx - .8, 2.3, Hh - .78, .20), 'l2': lamp(cx + .8, 2.3, Hh - .78, .20)}
    if nm == 'empty': return {'bulb': (B(cx - .09, cx + .09, 1.66, 1.84, 1.7, Hh - .035), A(cx, 1.75, Hh))}
    return {}


def chunk(J):
    nm = J['chunk']; x, z, w = XR[nm]; x0, z0 = x - w / 2, z - Hh / 2
    objs = [o for o in bpy.data.objects if o.type == 'MESH' and not o.get('off') and o.name.split('.')[0] not in ('frame', 'cuts', 'name_m') and (lambda c: x0 - .1 <= c[0] <= x0 + w + .1 and z0 - .1 <= c[2] <= z0 + Hh + .1)(centre(o))]
    cams = [(x + a * w, -y, z + b * 3) for a in (-1.6, -.8, -.35, 0, .35, .8, 1.6) for y, b in ((3.2, 0), (6.5, .25), (6.5, -.25), (22, -1.2), (22, 1.2))] + [(x + a * w, .1, z + b) for a in (-.25, 0, .25) for b in (-.4, .4)]
    small = {o.name for o in objs if o.name.split('.')[0] in ('gum', 'teeth') and centre(o)[1] > 2.5}
    return dict(objs=objs, cams=cams, cam=camera(x, -7.0, z + .15), limit=lambda o: (900 if o.name in small else HEAVY.get(o.name.split('.')[0], 400000)), gain=lambda o: 1.25 if o.name.split('.')[0] in ('t', 'gum') and o.name not in small else 1., parts=parts(nm, x0, w, z0), join=lambda o: 'small' if o.name.split('_')[0].split('.')[0] in ('gum', 'teeth') and centre(o)[1] > 2.5 else None, origin=(x, 0, z0), meta=dict(room=nm, x=x, z=z0, w=w, h=Hh, d=D, tw=TW, top=TOP))
