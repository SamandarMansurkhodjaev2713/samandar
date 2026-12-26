"""Автомат: шкаф, щит с плиткой, пол вокруг. Сантиметры, лицо двери y = 0, пол z = 0, середина x = 0. Свет: свой внутренний и холодный прожектор павильона слева сверху."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from obj_lib import *
import obj_goods as og
from kit import *
import goods, machine, place
cam_ = sys.modules['obj_lib'].camera
from machine import Machine
J = JOBS[0]; G = J.get; start(); goods.PACK = {i: ((lambda n, item: og.pack(n)), None) for i in og.ORIG}
_h = machine.helix; machine.helix = lambda *a, **k: _h(*a, **k)
PRINTS = [(120, 712, 9, 15), (137, 722, 9, 4), (154, 717, 8.5, -8), (70, 1450, 9, -25), (170, 1130, 24, 30), (-340, 1175, 9, 10), (-400, 640, 22, 40)]
M = Machine(cells=og.CELLS, empty=(1, 2), prints=PRINTS, spill=130000., lampk=45., strip=7000., tidy=True, tagk=.30); s_ = bpy.context.scene
for o in bpy.data.objects:                                                                  # пружина будет размножена шестнадцать раз, лишние грани не нужны
    if o.type == 'CURVE' and o.name.startswith('пружина'): o.data.bevel_resolution = 1; sp = o.data.splines[0]; p = [tuple(q.co) for q in sp.points][::2]; o.data.splines.remove(sp); n = o.data.splines.new('POLY'); n.points.add(len(p) - 1); [setattr(q, 'co', v) for q, v in zip(n.points, p)]; n.use_smooth = True
# щит с плиткой за автоматом, спина не видна
SW, SH, SY = 340., 330., 86.
box('щит плитка', -SW * 5, SW * 5, 0, 6.5, 0, SH * 10, place.tiles('плитка щита', 'x'), .6, 2); ed = simple('торец щита', (.50, .35, .20), .7, 0, .3, 20); box('щит торец', -SW * 5 + 2, SW * 5 - 2, 6.4, 60, 2, SH * 10 - 2, ed, .6, 1)
for o in bpy.data.objects:
    if o.name.startswith('щит'): o.location.y = SY
# пол: тот же бетон, что в павильоне; его координаты в метрах от начала мира
for k in [k for k in sys.modules if k in ('kit', 'props')]: del sys.modules[k]
sys.path.insert(0, SRC + '/take'); import importlib; tk = importlib.import_module('kit'); sys.path.pop(0); fm = tk.concrete(gloss=.10)
WX, WY = 10.80, 25.45                                                                        # место автомата в мире
for n in list(fm.node_tree.nodes):
    if n.type == 'NEW_GEOMETRY': q = fm.node_tree.nodes.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = (.01,) * 3; q.inputs[2].default_value = (WX, WY, 0); ls = list(n.outputs['Position'].links); [fm.node_tree.links.new(q.outputs[0], l.to_socket) for l in ls]; fm.node_tree.links.new(n.outputs['Position'], q.inputs[0])
    if n.type == 'BUMP': n.inputs['Distance'].default_value *= 100
FW, F0, F1 = 440., -330., SY; gx = np.linspace(-FW / 2, FW / 2, 45); gy = np.linspace(F0, F1, 43); X_, Y_ = np.meshgrid(gx, gy, indexing='ij'); grid('пол', np.stack([X_, Y_, X_ * 0], -1) * 10, fm)
big = mesh('пол вокруг', [(-4000, -4000, -.05), (4000, -4000, -.05), (4000, 4000, -.05), (-4000, 4000, -.05)], [[0, 1, 2, 3]], fm, False)
# свет павильона, пересчитанный в сантиметры: ключ у входа, холодный рисующий, контровой
def lamp(loc, to, p, size, blend, rad, col): l = bpy.data.lights.new('прожектор', 'SPOT'); l.energy = p * 1e4; l.spot_size = math.radians(size); l.spot_blend = blend; l.shadow_soft_size = rad * 100; l.color = col; o = bpy.data.objects.new('прожектор', l); s_.collection.objects.link(o); q = lambda v: Vector(((v[0] - WX) * 100, (v[1] - WY) * 100, v[2] * 100)); o.location = q(loc); o.rotation_euler = (q(to) - q(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
HY, TOP = 26., 9.93; lamp((WX - 4.5, HY - 6.5, 5.5), (WX, HY, 1.2), 420 * G('key', 1.6), 50, .9, .3, (.70, .82, 1.)); lamp((-13, HY - 15, 9), (0, HY, TOP * .45), 5200, 62, .9, .5, (.55, .70, 1.)); lamp((WX + 6, HY - 5.5, 6.5), (WX, HY, 1.4), 420 * G('rim', .35), 50, .9, .3, (.55, .72, 1.))
world((.0010, .0013, .0018), (.0008, .0008, .001), 1.)
# пульт освещён как на крупном кадре клавиш: свои лампы, светят только на него
kx, kk, km = [q / 10 for q in M.ctl]; KJ = json.load(open(SRC + '/automat/keys.json')); LP = [area('к пульту', (x, y, z), (tx, ty, tz), sz, p * G('pult', 1.), (1., .93, .82), sz, sp) for x, y, z, sz, p, tx, ty, tz, sp in KJ['lamps']]
# монета перед щелью
cm, t = mat('монета крупно'); x, y, z = t.xyz(t.coord()); R = t.vm('LENGTH', t.vec(x, y, 0.)); th = t.m('ARCTAN2', y, x); ray = t.step(t.sin(th * 12), -.25, .25) * t.step(R, .34, .37) * t.step(R, .86, .83); sun = t.step(R, .27, .25); reed = t.sin(th * 130) * t.step(R, 1.125, 1.14); f = t.noise(t.coord(), 5., 5, .7); sc_ = t.step(t.noise(t.vec(x * 2 + y * 9, y * 2 - x * 9, 0.), 1.4, 3, .8), .60, .68)
t.out(t.bsdf(Base_Color=t.cmix((.78, .58, .27), (.30, .19, .08), t.clamp((f - .42) * 1.6 + (1 - ray) * .25 * t.step(R, .9, .86))), Metallic=1., Roughness=t.clamp(.20 + (f - .5) * .35 + sc_ * .12, .06, 1.), Normal=t.bump((ray + sun) * 1. + f * .12 - sc_ * .08 + reed * .8, .045, .8)))
kk_ = (M.cx1 - M.cx0) / 214.; CO = Vector((kx - 4.4 * kk_ - 3., -3.5, km + .6)); q = lathe('монета у щели', [(0.001, .55), (9.4, .55), (9.8, .95), (11.1, .95), (11.6, .6), (11.6, -.6), (11.1, -.95), (9.8, -.95), (9.4, -.55), (0.001, -.55)], cm, 96); CR = Vector((-.55, -.82, .15)).to_track_quat('Z', 'Y').to_matrix(); q.rotation_euler = CR.to_euler(); q.location = CO
bpy.context.view_layer.update()

# ------------------------------------------------------------------ кто есть кто
base = lambda o: o.name.split('.')[0]; idx = lambda o: int(o.name.split('.')[1]) if '.' in o.name else 0
KEYS = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9', 'kx', 'k0', 'kok']; keys = sorted([o for o in bpy.data.objects if base(o) == 'кнопка'], key=idx); assert len(keys) == 12
k8 = keys[7]; [setattr(v.co, 'y', v.co.y - .14) for v in k8.data.vertices if v.co.y < .2]                  # в сцене восьмёрка была утоплена
KP = {}
for n, o in zip(KEYS, keys): b = [v.co for v in o.data.vertices]; KP[n] = ((min(v.x for v in b) + max(v.x for v in b)) / 2, 0., (min(v.z for v in b) + max(v.z for v in b)) / 2); o['part'] = n
hx, hz, hw, hh = M.hop; FL = (hx / 10, .8, (hz + hh / 2 - 8) / 10); zt = M.wz1 - 118; TB = (kx, .9, (zt - 66) / 10, 15.6 * kk_, 5.0 * kk_)
for o in bpy.data.objects:
    n = base(o)
    if n in ('шторка', 'отгиб'): o['part'] = 'flap'
    elif n == 'шторка возврата': o['part'] = 'back'; bb = [o.matrix_world @ Vector(c) for c in o.bound_box]; RB = (sum(q.x for q in bb) / 8, .8, max(q.z for q in bb))
    elif n == 'монета у щели': o['part'] = 'coin'
    elif n in ('накладка монет', 'губа'): o['part'] = 'slot'
    elif n == 'лицо короба': o['part'] = 'sign'
    elif n == 'точёное' and o.name not in ('x',):
        c = o.matrix_world.translation
        if abs(c.z - (km + .4)) < .05 and abs(c.x - (kx + .4 * kk_)) < .2: o['part'] = 'slot'
SP = M.cell(0, 0); spr = sorted([o for o in bpy.data.objects if base(o) == 'пружина'], key=lambda o: (abs(o.location.x - SP[0] / 10), idx(o))); keep = spr[0]; keep['part'] = 'spiral'; SA = (SP[0] / 10, (M.TY + 9) / 10, (SP[1] + 61) / 10); empt = min([o for o in spr], key=lambda o: abs(np.mean([p.co.z for p in o.data.splines[0].points]) - (M.cell(1, 2)[1] + 61) / 10) + abs(o.location.x - M.cell(1, 2)[0] / 10))
PULT = {'пульт', 'фон пульта', 'поле клавиш', 'колодец', 'кнопка', 'накладка монет', 'губа', 'темнота', 'скважина', 'купюры', 'щель купюр', 'язык', 'чаша', 'шторка возврата', 'ручка замка', 'монета у щели', 'винт'}
xw = np.array([M.cx0 / 10 - .4, M.cx1 / 10 + .4]); zw = np.array([M.wz0 / 10 - 1, M.wz1 / 10 + 1]); leaf = {o.name for o in M.leaf}
SHELL = {'лицо', 'карта', 'бок', 'бок внутри', 'низ', 'зад', 'крышка', 'крышка язык', 'лицо внутри', 'перед внутри', 'вкладыш'}
def tag(o, par, c):
    n = base(o)
    if n in ('луч', 'табло', 'пол вокруг') or (n == 'пружина' and o not in (keep, empt)): return None
    if par is not None and par.name.startswith('p_'):
        l = par.matrix_world.translation; ci = min(range(4), key=lambda k: abs(M.cell(k, 0)[0] / 10 - l.x)); ri = min(range(4), key=lambda k: abs(M.cell(0, k)[1] / 10 + 1.9 - l.z)); first = l.y < 24.
        if not first and n not in SHELL: return None
        return dict(part='p%d%d' % (ri + 1, ci + 1) if first else 'main', px=2700 if first and n in ('лицо', 'карта') else 700 if n in SHELL or n in ('полка', 'задник внутри') else 700 if n in ('блистер', 'окно') else 2300 if first else 800, solid=first)
    if o.get('part'): p = o['part']; return dict(part=p, group='pult' if p[0] == 'k' or p in ('slot', 'coin', 'back') else 'all', px=dict(sign=1500, spiral=900, flap=1000).get(p, 2500))
    if n == 'пол': return dict(part='floor', group='floor', px=260)
    if n.startswith('щит'): return dict(part='wall', px=600 if 'плитка' in n else 200)
    pult = (n in PULT or n == 'точёное') and xw[0] < c.x < xw[1] and zw[0] < c.z < zw[1] and c.y < 5
    bev = any(m and m.name.startswith(('красная эмаль', 'эмаль короба')) for m in getattr(o.data, 'materials', []))
    if n == 'стекло': return dict(part='glass', px=700)
    d = 2300 if pult else 1900 if n == 'дверь' else 1100 if n in ('короб', 'окантовка', 'резинка', 'рамка короба', 'рамка лотка') else 500 if n in ('шкаф', 'облицовка', 'спина', 'спина короба') else 1900 if n == 'ценник' else 1300 if n in ('кромка лотка', 'рейка', 'паз', 'плафон', 'лампочка') else 900 if n in ('лоток', 'перегородка', 'направляющая', 'петля', 'жалюзи', 'подложка', 'пружина') else 700
    return dict(part='door' if o.name in leaf else 'main', group='pult' if pult else 'э ' + n if bev and n in ('дверь', 'шкаф', 'короб') else 'all', px=d)
HV = {'зуб': 160, 'десна': 1100, 'блистер': 700, 'ручка': 48, 'щель': 12, 'окно': 120, 'пена': 3600, 'кузов': 1500, 'салон': 700, 'крыша': 500, 'шлем': 2000, 'прокладка': 500, 'створка': 1100, 'сургуч': 800, 'карта': 0, 'лицо': 0, 'сетка': 1100, 'точёное': 420}
P = collect(tag, lambda o, p: HV.get(base(o), 260) if p is not None and p.name.startswith('p_') else 0 if base(o) in ('пол', 'дверь', 'шкаф', 'короб') else 1500)
piv = {**KP, 'flap': FL, 'back': RB, 'coin': tuple(CO), 'slot': (kx - 4.4 * kk_, 0., km), 'sign': (0., M.F / 10, (M.h0 + M.h1) / 20), 'spiral': SA, 'door': ((M.x0 - 5) / 10, 3.4, 0.), 'glass': ((M.x0 - 5) / 10, 3.4, 0.), 'wall': (0., SY, 0.), 'floor': (0., 0., 0.)}
CELL = {}
for r in range(4):
    for c in range(4): x, z = M.cell(c, r); CELL['%d%d' % (r + 1, c + 1)] = (x / 10, z / 10)
front = {}
for e in bpy.data.objects:
    if e.type == 'EMPTY' and e.name.startswith('p_') and e.location.y < 24: x, z = min(CELL.values(), key=lambda q: abs(q[0] - e.location.x) + abs(q[1] + 1.9 - e.location.z)); front['p' + next(k for k, v in CELL.items() if v == (x, z))] = tuple(e.matrix_world.translation)
piv.update(front)
# точки пролёта: общий вид, меню витрины, полки, пульт, лоток, красный бок
C_ = [(x, y, z) for x in (-190, -95, 0, 95, 190) for y in (-560, -300) for z in (70, 135, 190)] + [(x, -150, z) for x in (-45, -12, 20) for z in (78, 108, 136, 162)] + [(kx - 12, -70, kk - 5), (kx, -75, kk), (kx + 8, -80, km), (hx / 10, -130, 60), (hx / 10 - 30, -90, 30), (-160, -60, 110), (160, -60, 110), (-120, -10, 120), (120, -10, 120), (0, -260, 260)]
E = cam_((G('ex', -20), -430, 135)); disp = grid_plane(TB[3], TB[4], 1, 1); disp['V'] = disp['V'][..., [0, 2, 1]] * [1, 1, 1] + np.array([TB[0], TB[1] - .02, TB[2]]); disp['N'] = np.tile([0., -1., 0.], (2, 3, 1)); disp.update(mat='plain', piv=(TB[0], TB[1], TB[2]))
ex, ez = M.cell(1, 2); zt_ = (ez + M.ch - 24) / 10; z0_ = (ez + 2) / 10; a = np.linspace(0, 2 * np.pi, 49); H_, A_ = np.meshgrid(np.linspace(0, 1, 13), a, indexing='ij'); R_ = 1.5 + H_ * 8.8; Q = np.stack([ex / 10 + R_ * np.cos(A_), 21.5 + R_ * np.sin(A_) * .9, zt_ - H_ * (zt_ - z0_)], -1); UU = np.stack([A_ / 2 / np.pi, 1 - H_], -1); i, j = np.meshgrid(np.arange(12), np.arange(48), indexing='ij'); qs = [(i, j), (i + 1, j + 1), (i + 1, j), (i, j), (i, j + 1), (i + 1, j + 1)]; bv = np.stack([Q[a_, b_] for a_, b_ in qs], 2).reshape(-1, 3, 3)[:, ::-1]; bn = bv - np.array([ex / 10, 21.5, 0]); bn[..., 2] = 0; bn /= np.linalg.norm(bn, axis=-1, keepdims=True); beam = dict(V=bv, N=bn, U=np.stack([UU[a_, b_] for a_, b_ in qs], 2).reshape(-1, 3, 2)[:, ::-1], mat='beam', piv=(ex / 10, 21.5, zt_))
sm = lambda q: np.clip(q, 0, 1) ** 2 * (3 - 2 * np.clip(q, 0, 1))
edge = lambda V: sm((FW / 2 - np.abs(V[:, 0])) / 90) * sm((V[:, 1] - F0) / 130)
meta = dict(unit='м', world=[WX, WY, 0], size=[M.W / 1000, (M.h1) / 1000], cells={k: [v[0] / 100, v[1] / 100] for k, v in CELL.items()}, pitch=[M.cw / 1000, M.ch / 1000], tray_y=M.TY / 1000, tray_depth=(690 - M.TY) / 1000, step=.112, front={k[1:]: [q / 100 for q in v] for k, v in front.items()}, spiral=[q / 100 for q in SA], spiral_dz=.061, empty='32', pivots={k: [q / 100 for q in v] for k, v in piv.items()}, key_travel=.0022, display=dict(c=[TB[0] / 100, TB[1] / 100, TB[2] / 100], w=TB[3] / 100, h=TB[4] / 100), coin_normal=[-.55, -.82, .15], coin_r=.0116, slot=dict(w=.005, h=.036), flap_open=-62, hopper=[hx / 1000, hz / 1000, hw / 1000, hh / 1000], window=[M.wx0 / 1000, M.wx1 / 1000, M.wz0 / 1000, M.wz1 / 1000], lamp32=[ex / 1000, .215, zt_ / 100])
json.dump(meta, open(OUT + '/obj_machine.json', 'w'), ensure_ascii=False)
CI = np.array(CR); un = {'coin': (np.array(Matrix.Rotation(0, 3, 'X')) @ CI @ np.linalg.inv(np.array(Matrix.Rotation(math.pi / 2, 3, 'X'))), np.array(CO))}
# три печи: шкаф со стеной и полом, товар на полках, пульт. Каждая видит остальное как преграду и отражение
IS = lambda p: 'pult' if p.group == 'pult' or p.part in KEYS + ['slot', 'coin', 'back'] else 'shelf' if (p.part[0] == 'p' and p.part[1:].isdigit()) or p.name.split('.')[0] in ('ценник', 'кромка лотка', 'рейка', 'паз', 'плёнка ценника') else 'machine'
SET = {k: [p for p in P if IS(p) == k] for k in ('machine', 'shelf', 'pult')}; oth = lambda k: [p for q, L in SET.items() if q != k for p in L]; spp = J.get('spp', 64); dry = J.get('dry'); todo = G('do', 'machine shelf pult').split(); q_ = J.get('q', 1.)
for p in SET['shelf']: p.part = 'shelf' if p.part == 'main' else p.part
for p in SET['pult']: p.part = 'pult' if p.part in ('main', 'door') else p.part; p.px = p.px * (1.6 if p.part in KEYS + ['slot', 'coin'] else 1. if (M.zt - 118 - 60) / 10 > p.v[:, 2].mean() > 95 else .6) if hasattr(M, 'zt') else p.px * (1.6 if p.part in KEYS + ['slot', 'coin'] else 1.)
piv.update(pult=piv['door'], shelf=(0., 0., 0.)); V_ = {'pult': ((kx - 4, -84, kk - .5), (kx - 4, 0, kk - .5))}; K_ = dict(K=.01, pivots=piv, dry=dry, views=V_, link={'pult': LP}, film=.6, clamp=(24, 5), bounces=8, spp=spp, soft=('door',))
if 'machine' in todo: run('obj_machine', SET['machine'], C_, E, int(4096 * q_), extra=dict(beam=beam), vcol={'floor': edge}, dens=['wall', 'floor', 'door', 'main', 'flap', 'sign', 'spiral'], others=oth('machine'), **K_)
if 'shelf' in todo: run('obj_shelf', SET['shelf'], C_, E, int(3072 * q_), dens=['p11', 'p44', 'shelf'], others=oth('shelf'), **K_)
if 'pult' in todo: run('obj_pult', SET['pult'], C_, E, int(3072 * q_), extra=dict(display=disp), unposes=un, dens=['k5', 'slot', 'coin', 'pult', 'back'], others=oth('pult'), **K_)
