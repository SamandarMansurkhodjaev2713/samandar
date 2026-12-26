"""Тёмная комната по кадру «Сколько стоит»: стол, три кюветы, бутылки с этикетками, бачок, фонарь, отпечатки на верёвке, холодная щель двери.
Сантиметры, вода z = 0, стол z = -3.1. Отдельно: water, tongs, print; бумага печётся пустой в двух позах, текст рисует страница."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from obj_lib import *
sys.path.insert(0, SRC + '/darkroom'); from lab import *
cam_ = sys.modules['obj_lib'].camera; J = JOBS[0]; G = J.get; start(); s_ = bpy.context.scene; BN = -3.1; rg = np.random.default_rng(12)
LAMP = (-40., 40., 46.); Wd, Ln = 20., 25.
F = lambda k, d: float(d)
src_ = open(SRC + '/darkroom/print.py').read(); a = src_.index('def shape(u, v):'); exec(compile(src_[a:src_.index('u, v = np.meshgrid', a)], 'print.py', 'exec'))
tm = plastic(); mark = lambda os_, n: [o.__setitem__('part', n) for o in os_]
mark(tray(tm), 'tray'); mark(tray(tm, (12, 47), .03), 'tray2'); mark(tray(tm, (66, 46), -.04), 'tray3')
u, v = np.meshgrid(np.linspace(0, 1, 170), np.linspace(0, 1, 210), indexing='ij'); X_, Y_, Z_ = shape(u, v); ta_, tb_ = int(168 * .87), 199; TIP = (X_[ta_, tb_], Y_[ta_, tb_], Z_[ta_, tb_]); tongs(TIP, -101, 30, bamboo(), simple('резина пинцета', (.030, .028, .026), .45, 0, .2, 30, .1), gap=.03, roll=90)
# ---------------------------------------------------------------- стол, стена, щель двери
XT = (-88., 104.); YT = (-46., 104.); room(140); b_ = bpy.data.objects['стол']; tb = b_.data.materials[0]; b_['part'] = 'far'; wl = bpy.data.objects['стена']; wm = wl.data.materials[0]; wl['part'] = 'far'
def patch(name, P0, m, part): o = grid(name, *P0, m); o['part'] = part; return o
X0, Y0 = np.meshgrid(np.linspace(*XT, 41), np.linspace(*YT, 33), indexing='ij'); patch('поверхность стола', (X0, Y0, X0 * 0 + BN + .002), tb, 'table')
X0, Z0 = np.meshgrid(np.linspace(-120, 130, 41), np.linspace(-20, 120, 25), indexing='ij'); patch('поверхность стены', (X0[:, ::-1], X0 * 0 + 139.98, Z0[:, ::-1]), wm, 'wall')
# ---------------------------------------------------------------- бутылки, этикетки, бачок, воронка, мензурка
brown = simple('коричневое стекло', (.16, .045, .010), .06, 0, Coat_Weight=.5); wh = simple('крышка', (.5, .48, .45), .45, 0, .1, 9); bl = simple('чёрная крышка', (.02, .02, .02), .4, 0, .1, 9); pap = simple('бумага этикетки', (.62, .58, .50), .7, 0, .3, 14, .1); inkm = simple('краска этикетки', (.03, .025, .02), .6)
FNT = bpy.data.fonts.load('/System/Library/Fonts/Supplemental/Arial Narrow Bold.ttf')
def label(x, y, r, z0, h, text, face, wrap=1.75):
    """бумажная этикетка на боку бутылки, лицо повёрнуто к камере"""
    a = np.linspace(-wrap / 2, wrap / 2, 25); z = np.linspace(0, 1, 3); A, Zz = np.meshgrid(a, z, indexing='ij'); R_ = r + .025; f = lambda A, Q, R_: (x + R_ * np.sin(A + face), y - R_ * np.cos(A + face), Q); o = grid('этикетка', *f(A, z0 + Zz * h, R_), pap)
    for i, (w, s) in enumerate(text):
        c = bpy.data.curves.new('т', 'FONT'); c.body = w; c.font = FNT; c.size = s; c.align_x = 'CENTER'; c.space_character = 1.04; c.resolution_u = 3; q = bpy.data.objects.new('т', c); s_.collection.objects.link(q); bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(q); b = bmesh.new(); b.from_mesh(me); bmesh.ops.triangulate(b, faces=b.faces)
        for _ in range(4):
            e = [q_ for q_ in b.edges if q_.calc_length() > .42]
            if not e: break
            bmesh.ops.subdivide_edges(b, edges=e, cuts=1); bmesh.ops.triangulate(b, faces=b.faces)
        b.to_mesh(me); b.free(); p = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', p); p = p.reshape(-1, 3); k = min(1, (wrap * r - .8) / max(np.ptp(p[:, 0]), .1)); X1, Y1, Z1 = f(p[:, 0] * k / r, z0 + h * (.60 - i * .34) + p[:, 1] * k, R_ + .012); me.vertices.foreach_set('co', np.stack([X1, Y1, Z1], -1).astype(np.float32).ravel()); me.update(); me.materials.clear(); me.materials.append(inkm); bpy.data.objects.remove(q); s_.collection.objects.link(bpy.data.objects.new('буквы', me))
def at(o, x, y, z=0.): o.location = (x, y, BN + z); return o
def bottle(x, y, r, h, m, cap):
    """та же бутыль кадра, но с плавным плечом и дном: здесь её увидят в резкости"""
    R_, H = r * 10, h * 10; sh = [(R_, H * .60)] + [(R_ * (.40 + .60 * math.cos(k * math.pi / 2) ** .9), H * (.62 + .24 * math.sin(k * math.pi / 2) ** 1.15 * .5 + .24 * .5 * k)) for k in np.linspace(0, .97, 12)]
    at(lathe('бутыль', [(0.001, 2.4), (R_ * .72, 2.4), (R_ * .80, .6), (R_ * .88, 0), (R_ * .95, .8), (R_ * .985, 2.6), (R_, 5)] + sh + [(R_ * .385, H * .885), (R_ * .385, H * .90), (R_ * .43, H * .903), (R_ * .43, H * .915), (R_ * .37, H * .918), (R_ * .37, H * .95)], m, 80, 50), x, y); kn = []
    a = np.linspace(0, 2 * np.pi, 145)[:-1]; rr = R_ * .43 * (1 + .012 * np.sign(np.sin(a * 36))); v = [(q * math.cos(p) / 10, q * math.sin(p) / 10, z / 10) for z, k in ((H * .925, 1.), (H * 1.018, 1.), (H * 1.03, .94)) for q, p in zip(rr * k, a)] + [(0, 0, H * .103)]; n = 144; f = [[i * n + j, i * n + (j + 1) % n, i * n + n + (j + 1) % n, i * n + n + j] for i in range(2) for j in range(n)] + [[2 * n + j, 2 * n + (j + 1) % n, 3 * n] for j in range(n)]; at(mesh('крышка', v, f, cap, True, 30), x, y)
for x, y, r, h, m, c, t1, fa in ((-50, 72, 5.2, 24, brown, bl, 'ПРОЯВИТЕЛЬ', .30), (-38, 80, 4.4, 20, brown, wh, 'СТОП', .16), (-64, 64, 6.0, 27, wh, bl, 'ФИКСАЖ', .45), (47, 74, 4.8, 22, brown, wh, 'ОТБЕЛИВАТЕЛЬ', -.35)):
    bottle(x, y, r, h, m, c); label(x, y, r, BN + h * .16, h * .38, [(t1, 2.6), ('1 + 9   20 °C', 1.3)], fa)
bk = simple('бачок', (.022, .021, .022), .30, 0, .15, 8, .1); lid = simple('крышка бачка', (.030, .028, .028), .42, 0, .2, 12, .1)      # бачок для плёнки: корпус, накатанная воронка, шток
at(lathe('бачок', [(0.001, 0), (43, 0), (44.5, 1.5), (45.5, 84), (46.6, 86), (46.6, 90)], bk, 96), -24, 57); kn = [(47.6, 86)]
for i in range(5): kn += [(48.8, 87.5 + i * 3), (48.8, 89.4 + i * 3), (48.0, 90 + i * 3)]
at(lathe('воронка бачка', kn + [(48.6, 103), (47.5, 105), (30, 106.5), (28, 108), (28, 114), (26.6, 115.4), (25.4, 114), (24, 104), (9, 96), (0.001, 96)], lid, 96), -24, 57); at(lathe('шток бачка', [(0.001, 121), (6, 121), (7, 120), (7, 96)], wh, 48), -24, 57)
gl = simple('мензурка', (.30, .29, .27), .10, 0, Coat_Weight=.5); at(lathe('мензурка', [(0.001, 0), (39, 0), (40, 1.5), (31, 6), (29.5, 10), (31.5, 150), (34, 156), (33, 157), (29.6, 152), (28, 14), (0.001, 10)], gl, 72), 36, 84)
for i in range(9): e = [(31.3 * math.sin(q) / 10, -31.3 * math.cos(q) / 10) for q in np.linspace(-.42, -.42 + (.55 if i % 2 else .85), 8)]; o = mesh('риска', [(x, y, z) for x, y in e for z in (3 + i * 1.32, 3.09 + i * 1.32)], [[2 * j, 2 * j + 2, 2 * j + 3, 2 * j + 1] for j in range(7)], inkm); at(o, 36, 84)
# ---------------------------------------------------------------- верёвка и отпечатки
rope = simple('верёвка', (.42, .38, .32), .8, 0, .5, 12); yl, zl = 78, 44; tube('верёвка', [(x * 10, yl * 10, (zl - 2 * (1 - (x / 80) ** 2)) * 10) for x in np.linspace(-120, 120, 15)], 1.6, rope, 4); wd, st = simple('дерево прищепки', (.46, .30, .16), .6, 0, .4, 12, .1), simple('пружина', (.5, .5, .5), .3, 1.); HG = {}
for i, (n, x) in enumerate((('q-smilemax', -40), ('q-button-erp', -20), ('q-softly', 24), ('q-klawis', 44))):
    o = hanging(TEX + n + '.png', x, yl, zl - 2.6, 16, 20, .04 * (-1) ** i, .6, i); o['part'] = 'hang%d' % (i + 1); HG['hang%d' % (i + 1)] = (x, yl, zl - 2.6)
    for dx in (-5.6, 5.6): peg(x + dx, yl, zl - 2.2, wd, st)
# ---------------------------------------------------------------- свет: фонарь настоящий, с кронштейном и проводом
old = set(bpy.data.objects); safelight(LAMP, (0, 0, 4), 7, 38000, 40); d_ = (Vector((0, 0, 4)) - Vector(LAMP)).normalized(); bck = Vector(LAMP) - d_ * 8; mt = simple('кронштейн', (.05, .05, .05), .4, .6, .1, 8, .1); tube('провод фонаря', [tuple(x * 10 for x in q) for q in (bck, bck + Vector((-2, 3, 5)), bck + Vector((-3, 8, 18)), bck + Vector((-4, 12, 60)), bck + Vector((-4, 12, 110)))], 3.2, mt, 5); mark([o for o in bpy.data.objects if o not in old and o.type != 'LIGHT'], 'lamp')
area('красный потолок', (14, -26, 70), (0, 4, 6), 46, 9000, RED); door(48, 138, -80, 200, 3., 14000, 26); bpy.data.objects['щель']['part'] = 'slit'; area('холод на кромке', (46, 30, 24), (0, 0, 8), 3, 7000, COLD, 40); world((.0012, .0004, .0004), (.0006, .0002, .0002)); bpy.context.view_layer.update()
# ---------------------------------------------------------------- вода и лист: чистые сетки
hx, hy, r = IN
def pool(U, V):
    x, y = (U - .5) * 2 * hx, (V - .5) * 2 * hy; qx, qy = np.abs(x) - hx + r, np.abs(y) - hy + r; o = (qx > 0) & (qy > 0); l = np.maximum(np.hypot(qx, qy), 1e-9); k = np.where(o & (l > r), r / l, 1.); return np.stack([np.sign(x) * (np.minimum(hx - r, np.abs(x)) + np.where(o, qx * k, np.maximum(qx, 0))), np.sign(y) * (np.minimum(hy - r, np.abs(y)) + np.where(o, qy * k, np.maximum(qy, 0))), x * 0], -1)
water_ = grid_plane(1, 1, 64, 48, f=pool); water_['U'] = np.stack([water_['V'][..., 0] / 2 / hx + .5, water_['V'][..., 1] / 2 / hy + .5], -1); water_['N'][:] = (0, 0, 1); keep_ = np.linalg.norm(np.cross(water_['V'][:, 1] - water_['V'][:, 0], water_['V'][:, 2] - water_['V'][:, 0]), axis=1) > 1e-6; water_ = {k: a[keep_] for k, a in water_.items()}; water_.update(mat='water', piv=(0, 0, 0))
print_ = grid_plane(Wd, Ln, 24, 32, 0.); print_.update(mat='print', piv=(0, 0, 0))
def floating(u, v):
    """лист лежит под самой водой, два угла чуть подняты"""
    a, b = u * 2 - 1, v * 2 - 1; z = -.95 + .16 * np.sin(a * 1.7 + 1) * np.cos(b * 1.3) + .60 * np.clip((a * .75 + b * .75 - .72) / .78, 0, 1) ** 1.6 + .25 * np.clip((-a * .8 - b * .7 - .8) / .7, 0, 1) ** 1.5 + .10 * a * a; q = math.radians(-3 - 90); x, y = a * Wd / 2, b * Ln / 2; return x * math.cos(q) - y * math.sin(q), x * math.sin(q) + y * math.cos(q) - .4, z
gu, gv = np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 33), indexing='ij'); pose = lambda f: np.round((np.stack(f(gu, gv), -1) - [0, 0, BN]) / 100, 5).reshape(-1, 3).tolist()
E0 = (-8, -60 * math.cos(math.radians(17)), 60 * math.sin(math.radians(17)) + 4); C_ = [E0, (0, -64, 28), (0, -30, 60), (0, -10, 90), (-40, -50, 24), (40, -50, 26), (70, -30, 30), (-70, -30, 30), (0, 10, 46), (-20, 0, 14), (24, 4, 16), (0, -80, 14)]
D_ = dict(tray=2500, tray2=1100, tray3=800, tongs=4600, table=420, wall=70, lamp=900, slit=60)
def tag(o, par, c):
    n = o.name.split('.')[0]; p = o.get('part')
    if n in ('бамбук', 'резина'): p = 'tongs'
    if p == 'far': return dict(part='far', px=1)
    d = D_.get(p) or (1300 if (p or '').startswith('hang') else 3000 if n == 'буквы' else 2200 if n in ('этикетка', 'риска') else 1500 if n in ('бутыль', 'крышка', 'бачок', 'воронка бачка', 'шток бачка', 'мензурка') else 700)
    return dict(part=p if p in ('tongs', 'table', 'wall', 'lamp', 'slit') or (p or '').startswith('hang') else 'dark', px=d)
LIM = {'ванночка': 5200, 'дно': 3200, 'бамбук': 1500, 'резина': 0, 'лист': 700, 'прищепка': 90, 'пружина': 60, 'верёвка': 400, 'провод фонаря': 300, 'бутыль': 0, 'крышка': 0, 'мензурка': 1400, 'воронка бачка': 2600, 'бачок': 1000, 'стекло фонаря': 500, 'кожух': 900, 'буквы': 0, 'этикетка': 0, 'поверхность стола': 0, 'поверхность стены': 0}
P = collect(tag, lambda o, p: LIM.get(o.name.split('.')[0], 1200)); FAR = [p for p in P if p.part == 'far']; P = [p for p in P if p.part != 'far']
piv = dict(tongs=tuple(TIP), lamp=LAMP, table=(0, 0, BN), wall=(0, 140, BN), slit=(48, 138, BN), dark=(0, 0, BN), **HG); sm = lambda q: np.clip(q, 0, 1) ** 2 * (3 - 2 * np.clip(q, 0, 1))
fade = lambda V: sm((V[:, 0] - XT[0]) / 34) * sm((XT[1] - V[:, 0]) / 34) * sm((V[:, 1] - YT[0]) / 24) * sm((YT[1] - V[:, 1]) / 26); fw = lambda V: sm((V[:, 0] + 120) / 60) * sm((130 - V[:, 0]) / 60) * sm((120 - V[:, 2]) / 50) * sm((V[:, 2] + 20) / 20)
TM = Matrix.Rotation(math.radians(-101), 4, 'Z') @ Matrix.Rotation(math.radians(30), 4, 'X') @ Matrix.Rotation(math.radians(90), 4, 'Y'); W3 = lambda q: [round(float(q[0]) / 100, 5), round(float(q[1]) / 100, 5), round((float(q[2]) - BN) / 100, 5)]
meta = dict(unit='м', world=[120, 0, 0], water_z=.031, water=dict(w=hx * 2 / 100, h=hy * 2 / 100, r=r / 100, floor=(BOT - BN) / 100), trays=[[0, 0, 0], [.12, .47, .03], [.66, .46, -.04]], tray_size=[(hx + 2.6) * 2 / 100, (hy + 2.6) * 2 / 100, .06], print=dict(w=Wd / 100, h=Ln / 100, grid=[24, 32], order='u*33+v', up=pose(shape), float=pose(floating), grip_uv=[.87 * 168 / 169, 199 / 209]), tongs=dict(grip=W3(TIP), axis=[round(x, 4) for x in (TM.to_3x3() @ Vector((0, 1, 0)))], length=.24), lamp=dict(pos=W3(LAMP), to=W3((0, 0, 4)), color=[1, .055, .018]), slit=dict(pos=W3((48, 138, 60)), w=.03, color=[.42, .66, 1.]), pivots={k: W3(q) for k, q in piv.items()})
json.dump(meta, open(OUT + '/obj_dark.json', 'w'), ensure_ascii=False); todo = G('do', 'dark paper')
if 'dark' in todo: run('obj_dark', P, C_, cam_(E0, (-4, 2, 8.5), 52), G('size', 3072), G('spp', 72), K=.01, origin=(0, 0, BN), pivots=piv, extra={'water': water_, 'print': print_}, others=FAR, dry=G('dry'), vcol={'table': fade, 'wall': fw}, dens=['dark', 'tongs', 'table', 'hang1', 'lamp', 'wall'], bounces=6, clamp=(30, 5), soft=())
if G('dry'): sys.exit()
if 'paper' in todo:                                                                         # пустая мокрая бумага в двух позах: свет, изгиб и блик лежат в картинке, текст поверх рисует страница
    for nm, f in (('up', shape), ('in', floating)):
        fresh(); q = [mesh_of('сцена', [p for p in P + FAR if not p.film and p.part != 'tongs'])[0]]; m, t = mat('пустая бумага'); uv = t.attr('uvw', 'Vector'); u, v, _ = t.xyz(uv); PP = t.coord(); f1 = t.noise(PP, 9, 5, .65); lo = t.noise(PP, .22, 4, .6); run_ = t.noise(t.vec(u * 26, v * 2.2, 0.), 1., 4., .55, '2D'); tone = .80 * (1 + (lo - .5) * .10 + (f1 - .5) * .04); t.out(t.bsdf(Base_Color=t.rgb(tone, tone * .985, tone * .95), Roughness=.30, Coat_Weight=1. if nm == 'up' else 0., Coat_Roughness=.035, Coat_IOR=1.36, Normal=t.bump(f1 * .3 + lo * 2, .012, .25), Coat_Normal=t.bump(run_, .05, .3)))
        a, b = np.meshgrid(np.linspace(0, 1, 90), np.linspace(0, 1, 110), indexing='ij'); o = grid('бумага', *f(a, b), m, (a, b)); L = o.data.uv_layers.new(name='bake'); vi = np.empty(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', vi); L.data.foreach_set('uv', np.stack([a.ravel()[vi], b.ravel()[vi]], -1).astype(np.float32).ravel()); E = cam_(E0, (-4, 2, 8.5), 52); B['gpu'](s_, 160); c = s_.cycles; c.sample_clamp_direct, c.sample_clamp_indirect = 20, 4; z = one([(o, E, False)], 1024, 160, 'COMBINED'); save(z[..., :3], OUT + '/obj_paper_%s.exr' % nm); say('бумага', nm, 'средний свет', z[..., :3].mean((0, 1)).round(3).tolist())
