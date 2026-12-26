"""Проигрыватель крупно: корпус, блин, тонарм по кадру hero-v3, плюс то, чего в кадре не видно: основание тонарма, противовес, стойка, кнопки, питч, ножки.
Сантиметры, середина пластинки x = y = 0, верх стола z = -9. Пластинка и этикетка чистой геометрией со своими развёртками."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from obj_lib import *
sys.path.insert(0, SRC + '/album'); from vinyl import *
cam_ = sys.modules['obj_lib'].camera; J = JOBS[0]; G = J.get; start(); s_ = bpy.context.scene; TX = SRC + '/album/tex/'
def put(o, x, y, z=0., r=None): o.location = (x / 10, y / 10, z / 10); o.rotation_euler = r or (0, 0, 0); return o
def named(n, os_):
    for o in os_: o['part'] = n
    return os_
def new(f): a = set(bpy.data.objects); f(); return [o for o in bpy.data.objects if o not in a]
# ---------------------------------------------------------------- материалы кадра и недостающие
rub = simple('резина', (.012, .012, .012), .75, 0, .5, 60, .1); alu = simple('опорный диск', (.70, .69, .67), .22, 1, .05, 90, .10); sat = simple('сатин корпуса', (.60, .595, .58), .30, 1., .10, 220, .08); blk = simple('чёрный анод корпуса', (.020, .020, .021), .34, 0, .10, 300, .10, IOR=1.6); steel = simple('сталь корпуса', (.62, .62, .62), .20, 1., .02, 60, .06); red = simple('красная кнопка', C('#E4431B'), .30, 0, .04, 300, .08, Coat_Weight=.4); dark = simple('щель', (.003, .003, .003), .8)
pm, t = mat('корпус'); P = t.coord(); gr = t.noise(P, .6, 5, .6); fine = t.noise(P, 46, 3, .6); t.out(t.bsdf(Base_Color=(.0125, .0118, .0118), Roughness=t.clamp(.23 + (gr - .5) * .06), IOR=1.5, Coat_Weight=.35, Coat_Roughness=.10, Normal=t.bump(t.noise(P, .35, 2, .5) + fine * .012, .02, .25)))
ink = simple('краска меток', (.72, .70, .66), .55); lamp_m, t = mat('огонёк'); e = t.node('ShaderNodeEmission'); e.inputs[0].default_value = (1., .16, .05, 1); e.inputs[1].default_value = G('strobe', 9.); t.out(X(t, e.outputs[0]))
tb = simple('стол', (.012, .011, .011), .20, 0, .05, 2, .08)
# ---------------------------------------------------------------- корпус: верхняя плита, теневой шов, нижняя ванна, ножки
CX, CY = 40, 10; prism('корпус верх', rrect(470, 370, 14, 10, CX, CY), -47, -26, pm, 2.4, 'z', 4); prism('корпус шов', rrect(464, 364, 11, 8, CX, CY), -50, -46, dark, 0, 'z'); prism('корпус низ', rrect(470, 370, 14, 10, CX, CY), -72, -49.2, pm, 1.4, 'z', 3)
for x in (CX - 195, CX + 195):
    for y in (CY - 145, CY + 145): put(lathe('ножка', [(24, 20), (24, 14), (25.6, 13), (25.6, 5), (24.6, 4), (21, 4), (21, 1.6), (20, 0), (0.001, 0)], alu, 96), x, y, -90); put(lathe('ножка резина', [(23.6, 6.6), (23.7, 3.8), (21.5, 0), (0.001, 0)], rub, 64), x, y, -90)
prism('утопленное кольцо', [(160 * math.cos(a), 160 * math.sin(a)) for a in np.linspace(0, 2 * np.pi, 180, endpoint=False)], -26.05, -25.7, blk, .12, 'z', 2)
# блин: резиновый коврик с кольцами, край с четырьмя рядами точек
matp = [(3.7, -1.2)]
for r in np.arange(56, 146, 9.4): matp += [(r, -1.2), (r + .5, -1.75), (r + 1.0, -1.75), (r + 1.5, -1.2)]
plat = named('platter', new(lambda: (lathe('коврик', matp + [(147, -1.2), (148.2, -1.7), (148.2, -4), (3.7, -4)], rub, 128), lathe('опорный диск', [(3.7, -4), (145.5, -4), (150.2, -4), (151.6, -4.4), (152.6, -5.4), (153, -7), (153, -19), (152, -21), (149, -21.5), (149, -24.5)], alu, 256, 24), lathe('шпиндель', [(3.54, -4), (3.54, 2.9), (3.42, 3.9), (3.0, 4.9), (2.2, 5.7), (1.1, 6.15), (0.001, 6.3)], simple('шпиндель', (.74, .73, .71), .13, 1, .02, 200, .08), 64, 50))))
dv, df = [], []; rng = np.random.default_rng(2)                                               # точки стробоскопа: выпуклые, полированные
for row, (z, n, w) in enumerate(((-7.9, 180, 1.45), (-10.8, 186, 1.45), (-13.7, 192, 1.45), (-16.6, 198, 1.45))):
    for i in range(n):
        a = 2 * math.pi * i / n; k = len(dv); ring = [(153.02 + h, a + dx * w / 153, z + dz * w) for h, q in ((0, 1.), (.30, .72)) for dx, dz in [(math.cos(b) * q, math.sin(b) * q) for b in np.linspace(0, 2 * np.pi, 6, endpoint=False)]]; dv += [(r * math.cos(b) / 10, r * math.sin(b) / 10, zz / 10) for r, b, zz in ring]; df += [[k + j, k + (j + 1) % 6, k + 6 + (j + 1) % 6, k + 6 + j] for j in range(6)] + [[k + 6 + j for j in range(6)]]
named('platter', [mesh('точки', dv, df, steel)])
# ---------------------------------------------------------------- тонарм кадра
tipR, ta = 101., math.radians(-45.5); tip = (tipR * math.cos(ta), tipR * math.sin(ta), .62); PV = (165., 140.); PZ = .62 + 19.6 + 4.
arm = named('arm', new(lambda: tonearm(tip, PV))); D = np.array(PV) - np.array(tip[:2])
next(n for n in bpy.data.materials['алмаз'].node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Transmission Weight'].default_value = 0.
b_ = next(o for o in arm if o.name.startswith('трубка')); q = [np.array(p.co[:3]) for p in b_.data.splines[0].points]; dr = q[-1] - q[-3]; dr[2] = 0; dr /= np.linalg.norm(dr); AN = math.atan2(dr[1], dr[0])     # куда смотрит труба у оси
def arm_tail():
    f = lambda nm, prof, m, y0, seg=96, sharp=28: put(lathe(nm, prof, m, seg, sharp), PV[0] + math.cos(AN) * y0, PV[1] + math.sin(AN) * y0, PZ, (0, math.pi / 2, AN))      # вдоль трубы за осью
    f('узел подвеса', [(0.001, -15), (8.2, -15), (9.2, -14), (9.2, 11), (8.4, 12), (0.001, 12)], blk, 0); f('кольцо подвеса', [(9.25, -12), (9.5, -11.8), (9.5, -10.2), (9.25, -10)], sat, 0)
    f('хвост', [(5.2, 10), (5.2, 56), (4.6, 57), (0.001, 57)], sat, 0, 48); kn = [(5.4, 20), (15.4, 20), (16.4, 21)]
    for i in range(6): kn += [(16.4, 22 + i * 1.3), (16.4, 22.65 + i * 1.3), (15.95, 22.8 + i * 1.3), (15.95, 23.15 + i * 1.3)]
    f('шкала силы', [(5.3, 15), (13.4, 15), (13.8, 15.4), (13.8, 19.6), (5.3, 19.8)], blk, 0); f('противовес', kn + [(16.4, 30.2), (16.8, 30.6), (16.8, 47.5), (15.8, 48.6), (9, 48.6), (8.6, 47.9), (5.4, 47.9)], sat, 0, 128, 24)
    for i in range(24): a = i * math.pi / 12; h = 1.6 if i % 4 else 2.6; o = prism('деление', [(-.12, -h / 2), (.12, -h / 2), (.12, h / 2), (-.12, h / 2)], 0, .05, ink, 0, 'z'); R3 = Matrix.Rotation(AN, 4, 'Z') @ Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((1.72 + 0, 0, 1.385)) ; o.matrix_world = Matrix.Translation((PV[0] / 10, PV[1] / 10, PZ / 10)) @ R3
    for s in (-1, 1): put(lathe('ось подвеса', [(0.001, 13.4), (2.2, 13.4), (2.6, 13.0), (2.6, 9)], steel, 32), PV[0], PV[1], PZ, (0, math.pi / 2 * s, AN + math.pi / 2))
named('arm', new(arm_tail))
# основание: плита, кольцо высоты с накаткой, колонна, вилка подвеса
put(lathe('плита тонарма', [(47, 0), (47, 3.2), (46, 4.4), (33, 4.4), (32.4, 3.8), (31.8, 4.4), (31.8, 5)], blk, 160), *PV, -26); kn = [(30.4, 4), (30.4, 5)]
for i in range(120): pass
put(lathe('кольцо высоты', [(31.6, 4.2), (31.6, 10.4), (30.8, 11.2), (24, 11.2), (24, 9)], sat, 160), *PV, -26); gv, gf = [], []
for i in range(120): a = 2 * math.pi * i / 120; k = len(gv); gv += [(r * math.cos(a + d) / 10, r * math.sin(a + d) / 10, z / 10) for z in (4.9, 9.7) for r, d in ((31.5, -.018), (32.3, 0), (31.5, .018))]; gf += [[k, k + 1, k + 4, k + 3], [k + 1, k + 2, k + 5, k + 4], [k + 3, k + 4, k + 5], [k, k + 2, k + 1]]
put(mesh('накатка', gv, gf, sat, False), *PV, -26)
for i in range(31): a = math.radians(-150 + i * 4); r0, r1 = 36, (41 if i % 5 == 0 else 38.6); put(prism('деление', [(r0, -.18), (r1, -.18), (r1, .18), (r0, .18)], 4.42, 4.47, ink, 0, 'z'), *PV, -26, (0, 0, a))
put(lathe('колонна', [(23.6, 4), (23.6, 14), (22, 15.6), (17, 15.6), (17, 30), (16, 31.2), (0.001, 31.2)], blk, 128), *PV, -26)
def yoke():
    for s in (-1, 1): x, y = PV[0] - math.sin(AN) * s * 14.6, PV[1] + math.cos(AN) * s * 14.6; put(prism('вилка', rrect(15, 5, 1.6, 5), 30, 60.6, sat, .8, 'z', 3), x, y, -26, (0, 0, AN)); put(lathe('винт вилки', [(0.001, 2.0), (2.6, 2.0), (3.1, 1.5), (3.1, 0)], steel, 32), PV[0] - math.sin(AN) * s * 17.1, PV[1] + math.cos(AN) * s * 17.1, PZ, (0, math.pi / 2, AN + math.pi / 2 * s))
yoke()
# микролифт: рычаг и дуга под трубкой; регулятор бокового усилия; стойка с клипсой
LX = np.array(PV) + np.array([math.cos(AN + math.pi), math.sin(AN + math.pi)]) * 38; put(lathe('шток лифта', [(3.4, 0), (3.4, 26), (3, 26.6), (0.001, 26.6)], steel, 32), *LX, -24); nrm = np.array([-math.sin(AN), math.cos(AN)]); tube('дуга лифта', [(*(LX + nrm * k + np.array([math.cos(AN), math.sin(AN)]) * (abs(k) / 26) ** 2 * 5), 3.6 + 9.6 + (abs(k) / 26) ** 2 * 1.0) for k in (-26, -14, 0, 14, 26)], 1.5, blk, 6)
hx, hy = PV[0] + 40, PV[1] - 30; put(lathe('ось рычага', [(7, 0), (7, 11), (6.2, 12), (0.001, 12)], blk, 64), hx, hy, -26); tube('рычаг лифта', [(hx, hy, -17), (hx + 4, hy - 8, -14), (hx + 10, hy - 24, -9), (hx + 13, hy - 33, -8)], 1.5, sat, 6, radii=[1.3, 1.1, 1., 1.]); put(lathe('головка рычага', [(0.001, 7), (2.3, 6.6), (3.1, 4.6), (3.1, 0), (2.4, -1), (0.001, -1)], blk, 40), hx + 13, hy - 33, -8, (math.radians(82), 0, math.radians(20)))
ax_, ay_ = PV[0] + 45, PV[1] + 22; put(lathe('ручка скатывания', [(9.4, 0), (9.4, 8), (8.6, 9), (0.001, 9)], sat, 96), ax_, ay_, -26); put(prism('риска', [(2, -.3), (8, -.3), (8, .3), (2, .3)], 9.0, 9.06, dark, 0, 'z'), ax_, ay_, -26, (0, 0, math.radians(200)))
L = float(np.hypot(*D)); d0 = float(np.hypot(*PV)); REST_TIP = (172., 140 - math.sqrt(L * L - 49)); rest_ang = math.atan2(REST_TIP[1] - PV[1], REST_TIP[0] - PV[0]) - math.atan2(tip[1] - PV[1], tip[0] - PV[0])
# где труба окажется на стойке: повернуть точку трубы на угол покоя
c0, s0 = math.cos(rest_ang), math.sin(rest_ang); best = None
for k in np.linspace(0, 1, 60):
    p3 = q[5] * (1 - k) + q[-1] * k; v_ = p3[:2] * 10 - np.array(PV); w_ = np.array([v_[0] * c0 - v_[1] * s0, v_[0] * s0 + v_[1] * c0]) + PV
    if np.hypot(*w_) > 168 and np.hypot(*(w_ - PV)) > 62: best = (w_, p3[2] * 10); break
RP, rz = best; ra = AN + rest_ang; say('стойка', RP.round(), 'радиус', round(float(np.hypot(*RP))))
put(lathe('стойка', [(8, 0), (8, 2.4), (7.2, 3.2), (4, 3.4), (4, rz + 26 - 7.4), (0.001, rz + 26 - 7.4)], blk, 64), *RP, -26)
cl = [(5.4 * math.cos(a), 5.4 * math.sin(a)) for a in np.linspace(math.radians(-212), math.radians(32), 22)] + [(7.4 * math.cos(a), 7.4 * math.sin(a)) for a in np.linspace(math.radians(32), math.radians(-212), 22)]; put(prism('клипса', cl, -3.5, 3.5, blk, .3, 'x', 2), *RP, rz, (0, 0, ra))
# ---------------------------------------------------------------- управление: старт, скорости, питч, стробоскоп
SX, SY = CX - 235 + 30, CY - 185 + 34; prism('рамка старта', rrect(34, 34, 4, 6, SX, SY), -26.1, -25.2, blk, .35, 'z', 2); named('start', [prism('старт', rrect(29.4, 29.4, 3, 6, SX, SY), -26, -22.6, sat, .8, 'z', 3)]); put(lathe('огонь старта', [(0.001, .5), (1.2, .35), (1.5, 0)], lamp_m, 24), SX + 10, SY + 10, -22.62).__setitem__('part', 'start')
for i in range(2): x = SX + 38 + i * 21; prism('рамка скорости', rrect(17.6, 11.6, 2.2, 5, x, SY - 11), -26.1, -25.4, blk, .3, 'z', 2); prism('скорость', rrect(15, 9, 1.6, 5, x, SY - 11), -26, -23.8 + i * .5, sat, .6, 'z', 3); put(lathe('огонь', [(0.001, .35), (.8, .25), (1.0, 0)], lamp_m if i == 0 else dark, 20), x, SY - 2.4, -26)
FX, F0, F1 = CX + 235 - 34, CY - 185 + 30, CY - 185 + 150; FM = (F0 + F1) / 2; prism('поле питча', rrect(34, 134, 3, 5, FX, FM), -26.1, -25.5, blk, .3, 'z', 2); prism('паз питча', rrect(3, 112, 1.4, 5, FX, FM), -25.6, -25.45, dark, 0, 'z')
for i in range(-8, 9): h = 8 if i % 4 == 0 else 5; [prism('деление', [(FX + s * 5.6, FM + i * 6.4 - .16), (FX + s * (5.6 + h), FM + i * 6.4 - .16), (FX + s * (5.6 + h), FM + i * 6.4 + .16), (FX + s * 5.6, FM + i * 6.4 + .16)][::s], -25.48, -25.43, ink, 0, 'z') for s in (-1, 1)]
named('pitch', [prism('ползунок', [(-7, 0), (-6, 5.4), (-1.2, 6.2), (0, 5.2), (1.2, 6.2), (6, 5.4), (7, 0)], -9, 9, sat, .5, 'x', 3), prism('риска ползунка', [(-.3, 5.24), (-.3, 5.5), (.3, 5.5), (.3, 5.24)], -8.4, 8.4, ink, 0, 'x')]); [setattr(o, 'location', (FX / 10, FM / 10, -2.545)) for o in bpy.data.objects if o.get('part') == 'pitch']
TX_, TY_ = -118., -122.; put(lathe('стробоскоп', [(11, 0), (11, 13), (10, 14.4), (0.001, 14.4)], blk, 96), TX_, TY_, -26); a = math.atan2(-TY_, -TX_); put(prism('окно стробоскопа', [(-4, 0), (4, 0), (4, 5.6), (-4, 5.6)], 10.2, 11.15, lamp_m, .2, 'x', 2), TX_, TY_, -20, (0, 0, a))
font = bpy.data.fonts.load('/System/Library/Fonts/Supplemental/Arial Bold.ttf')
def word(s, x, y, z, h, r=0.): c = bpy.data.curves.new('надпись', 'FONT'); c.body = s; c.font = font; c.size = h / 7.2; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.space_character = 1.08; c.materials.append(ink); c.resolution_u = 3; return put(bpy.data.objects.new('надпись', c), x, y, z, (0, 0, r))
for w_, x_, y_, z_, h_ in (('START', SX, SY - 20.6, -25.96, 2.6), ('33', SX + 38, SY - 20.6, -25.96, 2.6), ('45', SX + 59, SY - 20.6, -25.96, 2.6), ('PITCH', FX, F0 - 14, -25.96, 2.6), ('+8', FX + 11, F0 + 1.5, -25.42, 2.4), ('0', FX - 13.2 - 1.6, FM, -25.42, 2.4), ('-8', FX + 11, F1 - 1.5, -25.42, 2.4)): bpy.context.collection.objects.link(word(w_, x_, y_, z_, h_))
big = mesh('стол', [(-400, -200, -9), (400, -200, -9), (400, 500, -9), (-400, 500, -9)], [[0, 1, 2, 3]], tb); big['part'] = 'far'
n_ = 24; gx = np.linspace(-70, 78, n_ + 1); gy = np.linspace(-62, 64, n_ + 1); X_, Y_ = np.meshgrid(gx, gy, indexing='ij'); i, j = np.meshgrid(np.arange(n_), np.arange(n_), indexing='ij'); kk = lambda a, b: (a * (n_ + 1) + b).ravel(); table = mesh('поверхность', np.stack([X_, Y_, X_ * 0 - 8.998], -1).reshape(-1, 3), np.stack([kk(i, j), kk(i + 1, j), kk(i + 1, j + 1), kk(i, j + 1)], -1), tb); table['part'] = 'table'
rec = record(simple('винил серый', (.010, .010, .011), .16, 0), simple('яблоко серое', C('#D8462A'), .5), seg=360); named('rec', rec)
# ---------------------------------------------------------------- свет кадра
LAMP, COOL = (-46, 50, 40), (62, 46, 30); area('лампа', LAMP, (0, 0, 0), 7, 52000, (1., .74, .47)); area('окно', COOL, (0, 0, 0), 4, 5200, (.56, .72, 1.), 26); area('потолок', (0, -8, 95), (0, 0, 0), 60, G('top', 700) * 1., (.80, .88, 1.), 26); area('яблоко', (-22, -30, 46), (0, -2.4, 0), 9, 1500, (1., .93, .84), spread=36.)
wall, t = mat('стена'); P = t.coord(); x, y, z = t.xyz(P); g = t.vm('LENGTH', t.vec((x + 60) / 120, (z - 30) / 60, 0.)); e = t.node('ShaderNodeEmission'); t.put(t.cmix((1., .40, .13), (.05, .07, .12), t.step(g, .0, 1.5)), e.inputs[0]); t.put((1 - t.step(g, 0., 1.6)) ** 1.6 * .17 + .006, e.inputs[1]); t.out(X(t, e.outputs[0])); mesh('стена', [(-600, 260, -9), (600, 260, -9), (600, 260, 300), (-600, 260, 300)], [[0, 1, 2, 3]], wall)['part'] = 'far'; world(); bpy.context.view_layer.update()
# ---------------------------------------------------------------- пластинка и этикетка: чистая геометрия
def ring(prof, seg, uv):
    p = np.array(prof, float) / 10; a = np.linspace(0, 2 * np.pi, seg + 1); V = np.stack([p[:, 0][:, None] * np.cos(a), p[:, 0][:, None] * np.sin(a), np.repeat(p[:, 1][:, None], seg + 1, 1)], -1); dp = np.gradient(p, axis=0); nz = np.stack([-dp[:, 1], dp[:, 0]], -1); nz /= np.linalg.norm(nz, axis=1, keepdims=True); N = np.stack([nz[:, 0][:, None] * np.cos(a), nz[:, 0][:, None] * np.sin(a), np.repeat(nz[:, 1][:, None], seg + 1, 1)], -1); U = uv(p, a); i, j = np.meshgrid(np.arange(len(p) - 1), np.arange(seg), indexing='ij'); q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j), (i + 1, j + 1), (i, j + 1)]; f = lambda A, w: np.stack([A[k] for k in q], 2).reshape(-1, 3, w); return f(V, 3), f(N, 3), f(U, 2)
radial = lambda p, a: np.stack([np.repeat((a / 2 / np.pi)[None], len(p), 0), np.repeat(p[:, 0][:, None] / 15., len(a), 1)], -1)
top = [(3.62, .70), (3.80, .93), (4.1, .98), (49.95, .98), (50.3, .95), (50.9, .72), (52, .66)] + [(r, .66) for r in (61.5, 70.5, 72.6, 92, 94.2, 109.5, 111.6, 134, 136.2, 145.9)] + [(146.9, .76), (147.9, .97), (148.7, 1.0), (149.35, .90), (149.8, .62), (150, .22), (150, -.22), (149.6, -.75)]
V, N, U = ring(top, 192, radial); disc = dict(V=V, N=N, U=U, mat='disc', piv=(0, 0, 0)); V, N, U = ring([(3.66, 1.0), (49.75, 1.0), (49.9, .985)], 96, lambda p, a: np.stack([p[:, 0][:, None] * np.cos(a) / 10 + .5, p[:, 0][:, None] * np.sin(a) / 10 + .5], -1)); label = dict(V=V, N=np.tile([0., 0., 1.], (len(V), 3, 1)), U=U, mat='label', piv=(0, 0, 0))
def tag(o, par, c):
    p = o.get('part'); n = o.name.split('.')[0]
    if p in ('far',): return dict(part='far', px=1)
    if p == 'rec': return dict(part='rec', px=1)
    head = p == 'arm' and n not in ('трубка',) and np.hypot(c.x * 10 - tip[0], c.y * 10 - tip[1]) < 75
    d = 9500 if head else 5200 if p == 'arm' else 1500 if n in ('коврик',) else 2600 if n == 'опорный диск' else 5200 if n in ('шпиндель', 'точки', 'огонь', 'огонь старта') else 170 if p == 'table' else 1700 if n in ('корпус верх',) else 1300 if n in ('корпус низ', 'ножка', 'ножка резина', 'корпус шов') else 3600
    if n == 'надпись': d = 6000
    return dict(part=p or 'deck', px=d, solid=p != 'table')
LIM = {'трубка': 2600, 'дужка': 700, 'дуга лифта': 500, 'рычаг лифта': 500, 'провод': 260, 'клемма': 120, 'кантилевер': 160, 'противовес': 5200, 'втулка': 5200, 'винт': 400, 'гайка': 100, 'острие': 120, 'ножка': 900, 'ножка резина': 300}
P = collect(tag, lambda o, p: 0 if o.name.split('.')[0] in ('точки', 'коврик', 'опорный диск', 'шпиндель', 'накатка', 'плита тонарма', 'кольцо высоты', 'колонна') else LIM.get(o.name.split('.')[0], 1600)); FAR = [p for p in P if p.part in ('far', 'rec')]; P = [p for p in P if p.part not in ('far', 'rec')]
E1 = (0, -56 * math.cos(math.radians(15)), 56 * math.sin(math.radians(15))); C_ = [E1, (0, -46, 31), (0, -8, 80), (0, -30, 60), (-50, -40, 30), (50, -45, 30), (62, 0, 24), (-60, 10, 26), (0, 62, 40), (45, 40, 40), (-30, -60, 4), (30, -60, 4), (12, -26, 5), (22, -20, 12), (0, -70, -4), (60, -50, -2), (-60, -40, -2)]
piv = dict(arm=(PV[0] / 10, PV[1] / 10, PZ / 10), platter=(0, 0, 0), start=(SX / 10, SY / 10, -2.6), pitch=(FX / 10, FM / 10, -2.545), deck=(0, 0, 0), table=(0, 0, -9))
sm = lambda q: np.clip(q, 0, 1) ** 2 * (3 - 2 * np.clip(q, 0, 1)); fade = lambda V: 1 - sm((np.hypot((V[:, 0] - 4) / 72, (V[:, 1] - 1) / 62) - .52) / .46)
r_of = lambda r: math.degrees(math.acos((L * L + d0 * d0 - r * r) / (2 * L * d0))); base_r = r_of(tipR)
meta = dict(unit='м', world=[90, 0, 0], record_z=.09066, label_z=.0910, r=dict(hole=.0036, label=.04975, runout=[.052, .0615], grooves=[.0615, .1458], edge=.150), tracks=[[a / 1000, b / 1000] for a, b, *_ in TRACKS], gaps=[[b[0] / 1000, a[1] / 1000][::-1] for a, b in zip(TRACKS, TRACKS[1:])], groove_pitch=[x[2] / 1000 for x in TRACKS], arm=dict(pivot=[PV[0] / 1000, PV[1] / 1000, PZ / 1000 + .09], length=L / 1000, pivot_dist=d0 / 1000, baked_r=tipR / 1000, rest_deg=math.degrees(rest_ang), lift_deg=2.2, angle_deg={str(r): r_of(r) - base_r for r in (61.5, 70.5, 72.6, 92, 94.2, 109.5, 111.6, 134, 136.2, 145.8)}, axis=[math.cos(AN), math.sin(AN), 0]), start_travel=.0014, pitch_travel=[-.0512, .0512], pivots={k: [v[0] / 100, v[1] / 100, v[2] / 100 + .09] for k, v in piv.items()}, size=[.470, .370, .064], center=[CX / 1000, CY / 1000])
json.dump(meta, open(OUT + '/obj_deck.json', 'w'), ensure_ascii=False); say('угол стойки', round(math.degrees(rest_ang), 1), 'игла на стойке', [round(v) for v in REST_TIP], 'знак углов', {k: round(v, 1) for k, v in meta['arm']['angle_deg'].items()})
if 'deck' in G('do', 'deck label light'): run('obj_deck', P, C_, cam_(E1, (0, 0, 2.45), 85), G('size', 3072), G('spp', 64), K=.01, origin=(0, 0, -9), pivots=piv, extra=dict(disc=disc, label=label), others=FAR, dry=G('dry'), vcol={'table': fade}, dens=['arm', 'deck', 'platter', 'table', 'start'], bounces=6)
if G('dry'): sys.exit()
def plane(name, w, z, m, k):
    d = grid_plane(w, w, 8, 8, z); me = bpy.data.meshes.new(name); me.from_pydata(d['V'].reshape(-1, 3).tolist(), [], np.arange(8 * 8 * 6).reshape(-1, 3).tolist()); u = me.uv_layers.new(name='bake'); u.data.foreach_set('uv', d['U'].astype(np.float32).ravel()); me.materials.append(m); o = bpy.data.objects.new(name, me); s_.collection.objects.link(o); return o
E = cam_((0, 0, 60), (0, 0.001, 0), 50)
if 'light' in G('do', 'deck label light'):                                                    # сколько света падает на пластинку: белая матовая плоскость под лампами, тонарм в тени не участвует
    fresh(); m = simple('белое', (.8, .8, .8), 1.); o = plane('свет на пластинке', 32., .1, m, 1); B['gpu'](s_, 128); a = one([(o, E, False)], 512, 128, 'DIFFUSE', {'DIRECT', 'INDIRECT'})[..., :3]; k = float(np.percentile(a, 99.5)); meta['light'] = dict(size=.32, peak=k); save(a / k, OUT + '/obj_decklight.exr'); json.dump(meta, open(OUT + '/obj_deck.json', 'w'), ensure_ascii=False); say('свет на пластинке, пик', k)
if 'label' in G('do', 'deck label light'):
    fresh(); [bpy.data.objects.remove(o) for o in list(s_.objects) if o.type == 'LIGHT']; o = plane('этикетка', 10., 0., label_mat(TX + 'label-a.png'), 1); w = bpy.data.worlds.new('ровно'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75; s_.world = w
    l = bpy.data.lights.new('косой', 'SUN'); l.energy = .9; l.angle = .5; q = bpy.data.objects.new('косой', l); s_.collection.objects.link(q); q.rotation_euler = (math.radians(62), 0, math.radians(-40)); B['gpu'](s_, 48); a = one([(o, E, False)], 2048, 48, 'COMBINED'); save(a[..., :3], OUT + '/obj_label.exr'); say('этикетка готова')
