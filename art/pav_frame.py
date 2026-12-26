# Каркас дома без комнат: перекрытия с распилом, кирпичные торцы, шахта с кабиной, крыша с фермой под имя и фонариками.
# Порядок ячеек из SPEC.md. Код и материалы те же, что в src/house/house.py. Blender -b -P pav_frame.py -- '{"kind":"w","dry":1}'
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pav_lib import *
KIND = JOB.get('kind', 'w'); HY, Z0 = 26., .34; D, H, SL, WL, OUTW = 4.0, 2.95, .36, .20, .30; ST = H + SL
FL = dict(w=[[('shaft', 1.7), ('server', 3.7), ('photo', 4.2), ('wash', 6.9)], [('shaft', 1.7), ('smile', 5.0), ('empty', 5.2), ('button', 4.6)], [('shaft', 1.7), ('klawis', 4.0), ('softly', 3.9), ('vr', 2.9), ('meeting', 3.8)]],
          t=[[('wash', 6.9), ('hall', 2.7)], [('klawis', 4.0), ('photo', 4.2), ('board', 1.2)], [('softly', 3.9), ('shaft', 2.5), ('vr', 2.9)], [('empty', 5.2), ('meeting', 3.8), ('riser', .4)], [('smile', 5.0), ('button', 4.6)]])[KIND]
TW = dict(w=17.7, t=10.4)[KIND]; N = len(FL); TOP = N * ST; LH = dict(w=3.2, t=1.87)[KIND]; ROOMS = ('server', 'photo', 'wash', 'smile', 'empty', 'button', 'klawis', 'softly', 'vr', 'meeting')
TINT = dict(server=(.25, .75, .9), photo=(1, .06, .03), wash=(.75, .85, 1), smile=(.65, .95, .85), empty=(1, .74, .45), button=(1, .86, .72), klawis=(.95, .72, .42), softly=(.95, .35, .30), vr=(.35, .70, 1), meeting=(1, .66, .22), hall=(.9, .95, .8), board=(1, .7, .4), riser=(1, .6, .3), shaft=(1, .6, .3))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sys.path.insert(0, SRC + '/house'); cwd = os.getcwd(); os.chdir(SRC + '/house')
import rooms as Q
os.chdir(cwd); M = Q.M; Q.materials(); Q.emitters(); light_kit(Q.B); P, rx = Q.P, Q.rx; M['t_green'] = Q.tiles('t_green', Q.C('#24433a'), .10, .10, rough=.10, var=.30); M['glassb'] = Q.simple('glassb', (.006, .008, .012), .04, 0, .02, 8, 0, Coat_Weight=1.0); w = bpy.data.worlds.new('w'); sc.world = w
try: w.use_nodes = True
except Exception: pass
for n in w.node_tree.nodes:
    if n.type == 'BACKGROUND': n.inputs[1].default_value = 0
r = np.random.RandomState(1); XC, x = [], 0; cells = {}
for k, f in enumerate(FL):
    x = OUTW; row = []
    for nm, cw in f: row.append((nm, round(x, 3), cw)); cells[nm if nm != 'shaft' or KIND == 't' else 'shaft%d' % k] = dict(x=round(x + cw / 2 - TW / 2, 3), z=round(Z0 + k * ST, 3), w=cw, floor=k); x += cw + WL
    XC.append(row)
shafts = [(a, c) for a, c in ((XC[0][0][1], XC[0][0][2]),)] if KIND == 'w' else []


# ---------- перекрытия: распил спереди одной лентой со скошенными кромками
def strip(b, a, c, prof, m):
    """лента вдоль x по профилю (y, z)"""
    L = 0
    for (y0, z0), (y1, z1) in zip(prof[:-1], prof[1:]): o = b.verts([(a, y0, z0), (c, y0, z0), (c, y1, z1), (a, y1, z1)]); b.face([o, o + 1, o + 2, o + 3], [(a, L), (c, L), (c, L + 1), (a, L + 1)], M[m])


LOD.ch = .0065; LOD.tube, LOD.lathe = .7, .5; b = P('frame')
for k in range(N + 1):
    z = k * ST - SL; parts_ = [(0, TW)] if not shafts or k in (0, N) else [(0, OUTW), (OUTW + 1.7, TW)]
    for a, c in parts_:
        if c - a < .4: continue
        e = .007; strip(b, a, c, [(.022, z - .0), (e, z), (0, z + e), (0, z + .27 - e), (e, z + .27), (.022, z + .27)], 'cut'); b.b6(a, c, .0221, D + .3, z, z + .27, 'board'); b.b6(a, c, .006, D, z + .27, z + SL - .019, 'screed')
        for x in np.arange(a + .12, c - .05, .20):
            for zz, q in ((z + .045, .009), (z + .225, .007)): x_, z_ = x + r.uniform(-.012, .012), zz + r.uniform(-.004, .004); o = b.verts([(x_ + q * math.cos(t), -.0012, z_ + q * math.sin(t)) for t in np.arange(6) * math.pi / 3]); b.face([o + i for i in range(6)], [(0, 0)] * 6, M['rust'])
        if a > 0: b.b6(a - .0, a + .012, .0, 2.4, z, z + SL - .019, 'cut')                             # торец перекрытия в шахту
for x0, x1 in ((0, OUTW), (TW - OUTW, TW)):
    for z0, z1 in ([(-.019, TOP - SL)] if KIND == 'w' and x0 == 0 else [(k * ST - .019, k * ST + H) for k in range(N)]): b.b6(x0, x1, 0, D + .3, z0, z1, 'brick')
b.b6(0, TW, D, D + .3, -SL, TOP, 'w_out')
for x in (-.020, TW): b.b6(x, x + .020, 0, D + .3, -SL, TOP + .5, 'w_out')
for k, row in enumerate(XC):
    for i, (nm, x, cw) in enumerate(row):
        z = k * ST; last = i == len(row) - 1
        if not last: side = 'shaft' in (nm, row[i + 1][0]); b.b6(x + cw + .001, x + cw + WL - .001, 0, D, z - .019, z + H, 'boardz' if side else 'brick')
        elif x + cw < TW - OUTW - .02: b.b6(x + cw + .001, TW - OUTW, 0, D, z, z + H, 'brick'); b.tb([(TW - OUTW - .05, -.045, z + .02), (TW - OUTW - .05, -.045, z + H)], .034, 'zinc', 14); [b.lt((TW - OUTW - .05, -.045, z + q), (0, 0, 1), [(.034, 0), (.042, .004), (.042, .05), (.034, .054)], 'zinc', 20) for q in (.3, 1.6, 2.7)]
# ---------- крыша: парапет, рельсы под буквы, ферма, фонарики
b.b6(-.05, TW + .05, D - .1, D + .35, TOP, TOP + .55, 'w_out'); LOD.ch = .004; b.b6(-.08, TW + .08, D - .14, D + .39, TOP + .55, TOP + .60, 'zinc', .006); b.b6(0, TW, .02, D, TOP, TOP + .03, 'asphalt'); b.b6(-.02, TW + .02, -.03, .02, TOP - .012, TOP + .06, 'zinc', .006); LOD.ch = .0065; LY = 1.08; LZ = TOP + .36
for y in (.52, .92): b.b6(.10, TW - .10, y - .035, y + .035, LZ - .05, LZ - .002, 'black')
for z in (LZ - .06, LZ + LH * .5, LZ + LH - .12): b.b6(.10, TW - .10, LY, LY + .06, z, z + .06, 'black')
step = 1.25 if KIND == 'w' else 1.10
for x in np.arange(.4, TW, step):
    b.b6(x - .03, x + .03, LY + .06, LY + .12, TOP, LZ + LH, 'black'); b.bm((x, LY + .09, LZ + LH * .82), (x, LY + min(1.34, LH * .5), TOP + .03), .05, .05, 'black'); b.bm((x, LY + .09, LZ + LH * .4), (x, LY + .74, TOP + .03), .04, .04, 'black'); b.b6(x - .12, x + .12, LY + min(1.24, LH * .5 - .1), LY + min(1.49, LH * .5 + .15), TOP + .03, TOP + .05, 'steel'); b.b6(x - .03, x + .03, .46, LY + .06, LZ - .11, LZ - .05, 'black'); [b.b6(x - .025, x + .025, y - .025, y + .025, TOP + .03, LZ - .11, 'black') for y in (.52, .92)]; [b.b6(x - .07, x + .07, y - .07, y + .07, TOP + .03, TOP + .042, 'steel') for y in (.52, .92)]
floods = []
for x in np.arange(1.0, TW, 2.05):
    b.bm((x, .30, TOP + .03), (x, .10, TOP + .16), .03, .03, 'black'); b.bx((x, .08, TOP + .18), (.30, .10, .12), 'black', rot=rx(-.6), ch=.01); b.bx((x, .115, TOP + .235), (.26, .015, .08), 'lampglow', rot=rx(-.9), ch=.002); Q.area((x, .06, TOP + .27), (x, .55, LZ + LH * .8), 9 * LH, .5, .1, (1, .80, .55)); floods.append([round(float(x) - TW / 2, 3), HY + .06, round(Z0 + TOP + .27, 3)])
wire = [(TW - .5, .34, TOP + .04)] + [(x, .34 + .03 * math.sin(x * 3), TOP + .04) for x in np.arange(TW - 1.0, .6, -.9)]; Q.wire(b, wire, 'rubber', .009, 3)
# ---------- трубы и кабели, срезанные вместе с домом
r2 = np.random.RandomState(6)
for k in range(N):
    for x in np.arange(2.9 if KIND == 'w' else 1.0, TW - .6, 2.35):
        x += r2.uniform(-.5, .5); z = k * ST - .075; q = (.030, .022, .040)[r2.randint(3)]; m = ('copper', 'plastic_w', 'orange', 'zinc')[r2.randint(4)]; b.lt((x, -.006, z), (0, 1, 0), [(q * .78, .05), (q * .78, 0), (q, 0), (q, .05)], m, 24); b.lt((x, .02, z), (0, -1, 0), [(q * .8, 0), (0, 0)], 'plastic_b', 20)
        if r2.rand() < .6: b.lt((x + q * 2.4, -.006, z), (0, 1, 0), [(q * .55, .05), (q * .55, 0), (q * .75, 0), (q * .75, .05)], 'copper', 20); b.lt((x + q * 2.4, .02, z), (0, -1, 0), [(q * .6, 0), (0, 0)], 'plastic_b', 16)


# ---------- шахта: стены, направляющие, скобы, лампа в клетке; кабина, тросы и противовес отдельными частями
def cage(b, p, n, m='bulb'):
    """рабочая лампа на стене: плафон в решётке"""
    b.lt(p, n, [(.062, 0), (.062, .018), (.050, .024)], 'black', 24); b.lt(np.asarray(p) + np.asarray(n) * .024, n, [(.040, 0), (.046, .03), (.038, .075), (0, .10)], m, 24); u = np.cross(n, (0, 0, 1)); u = u / np.linalg.norm(u)
    for t in (0, math.pi / 2): d = u * math.cos(t) + V3(0, 0, 1) * math.sin(t); b.tb([np.asarray(p) + d * .056 + np.asarray(n) * .02, np.asarray(p) + d * .056 + np.asarray(n) * .09, np.asarray(p) + np.asarray(n) * .125, np.asarray(p) - d * .056 + np.asarray(n) * .09, np.asarray(p) - d * .056 + np.asarray(n) * .02], .0035, 'black', 6)


def shaft(b, x0, sw, z0, z1, cz):
    cx = x0 + sw / 2; cy = 1.35; b.b6(x0, x0 + sw, D - .5, D, z0, z1, 'boardz'); LOD.ch = .0065
    if sw > 2:                                                                    # широкая шахта: лестница обходчика слева, лоток с кабелем справа
        for y in (1.7, 2.1): b.b6(x0 + .10, x0 + .13, y - .02, y + .02, z0, z1, 'yellow')
        for z in np.arange(z0 + .2, z1, .30): b.tb([(x0 + .115, 1.7, z), (x0 + .115, 2.1, z)], .012, 'yellow', 8)
        for x in (x0 + sw - .26, x0 + sw - .02): b.b6(x - .012, x + .012, D - .56, D - .50, z0, z1, 'steel')
        for i in range(6): b.tb([(x0 + sw - .23 + i * .036, D - .54, z0), (x0 + sw - .23 + i * .036, D - .54 + .008 * (i % 2), z1)], .012, ('plastic_b', 'blue', 'plastic_b', 'orange', 'plastic_b', 'yellow')[i], 8)
    for s in (-1, 1): b.b6(cx + s * .80 - .012, cx + s * .80 + .012, cy - .05, cy + .05, z0, z1 - .02, 'steel'); [(b.b6(cx + s * .83 - .03, cx + s * .83 + .03, cy - .08, cy + .08, z, z + .10, 'black'), sw > 2 and b.b6(min(cx + s * .83, cx + s * sw / 2), max(cx + s * .83, cx + s * sw / 2), cy - .03, cy + .03, z + .02, z + .08, 'black')) for z in np.arange(z0 + .4, z1, 1.1)]
    zt = z1 - .32; low = z1 - z0 < 5
    if low: b.b6(cx - .24, cx + .24, cy - .16, cy + .30, z1 - .022, z1 - .012, 'black'); [b.b6(cx + a, cx + a + .03, cy - .19, cy + .33, z1 - .03, z1 - .012, 'steel') for a in (-.27, .24)]; zt = z1 + .20     # проём, куда уходят тросы
    else: b.lt((cx - .10, cy + .22, zt), (1, 0, 0), [(0, 0), (.24, 0), (.26, .01), (.26, .03), (.235, .035), (.235, .165), (.26, .17), (.26, .19), (.24, .20), (0, .20)], 'black', 40); b.b6(x0, x0 + sw, cy + .10, cy + .22, z1 - .66, z1 - .58, 'yellow')
    L = [z0 + .95, z1 - 1.35] if z1 - z0 > 5 else [z0 + 1.0]
    for z in L: cage(b, (x0 + .001, .75, z), (1, 0, 0)); Q.point((x0 + .22, .72, z), 12, .06, (1, .60, .28))
    # кабина
    g = P('cab'); cw = .70
    for a in ((cz - .09, cz), (cz + 2.32, cz + 2.42)): g.b6(cx - cw - .03, cx + cw + .03, .306, 2.3, a[0] + .003, a[1] - .003, 'steel', .008)
    g.b6(cx - cw, cx + cw, 2.26, 2.30, cz, cz + 2.32, 'walnut', .003); [g.b6(cx + s * cw - .02, cx + s * cw + .02, .32, 2.3, cz, cz + 2.32, 'walnut', .003) for s in (-1, 1)]; [g.b6(cx + s * cw - .035, cx + s * cw + .035, .30, .36, cz - .09, cz + 2.42, 'brass', .006) for s in (-1, 1)]; g.tb([(cx - cw, 2.16, cz + .95), (cx + cw, 2.16, cz + .95)], .017, 'brass', 12); [g.b6(cx + s * cw - .02 - s * .035, cx + s * cw + .02 - s * .035, .40, 2.2, cz + 1.0, cz + 1.025, 'brass', .004) for s in (-1, 1)]
    g.b6(cx - .45, cx + .45, .9, 1.7, cz + 2.30, cz + 2.318, 'tube_w', .002); g.b6(cx + cw - .035, cx + cw - .018, 1.0, 1.16, cz + 1.12, cz + 1.52, 'steel', .003); [g.lt((cx + cw - .036, 1.08, cz + 1.20 + .062 * i), (-1, 0, 0), [(.017, 0), (.017, .005), (0, .006)], 'bulb' if i == 1 else 'brass', 14) for i in range(5)]; g.b6(cx - .16, cx + .16, 1.0, 1.7, cz + 2.42, cz + 2.50, 'black', .006); Q.pad(g, (cx, cy, cz)); lamp = Q.area((cx, 1.3, cz + 2.28), (cx, 1.3, cz), 16, .9, .9, (1, .82, .58)); g = g.build((0, 0, 0), smooth_angle=.6)
    c = P('cables'); [c.tb([(cx + dx, cy, cz + 2.50), (cx + dx, cy, zt - .22)], .008, 'steel', 6, False) for dx in (-.09, -.03, .03, .09)]; c = c.build(); e = P('weight'); wz = max(z0 + .1, 2.6 * 0 + z0 + .55); e.b6(cx + .30, cx + .62, 2.6, 2.8, wz, wz + 1.4, 'iron', .01); [e.b6(cx + .29, cx + .63, 2.59, 2.81, wz + q, wz + q + .03, 'yellow' if q < .1 else 'black') for q in (.02, .45, .88, 1.32)]; e = e.build(); v = P('wcables'); [v.tb([(cx + .46 + d, 2.7, wz + 1.4), (cx + .46 + d, 2.7, z1 - .4)], .007, 'steel', 6, False) for d in (-.03, .03)]; v = v.build(); q = P('glow'); return g, c, e, v, lamp, dict(x=cx - TW / 2, y=HY + cy, floor=Z0 + cz, top=Z0 + zt - .22, low=low, cables=[Z0 + cz + 2.5, Z0 + zt - .22], weight=dict(at=[cx + .46 - TW / 2, HY + 2.7, Z0 + wz], cables=[Z0 + wz + 1.4, Z0 + z1 - .4]), stops=[round(Z0 + i * ST + .02, 3) for i in range(N)] if KIND == 'w' else [round(Z0 + z0 + .02, 3)], holo=dict(at=[cx - TW / 2, HY + cy, Z0 + cz + .13], rot=math.pi - .12, scale=1.08))


cab = None
for k, row in enumerate(XC):
    for nm, x, cw in row:
        if nm == 'shaft' and (KIND == 't' or k == 0): cab = shaft(b, x, cw, k * ST if KIND == 't' else 0, k * ST + H if KIND == 't' else TOP - SL, ST * (1 if KIND == 'w' else 2) + .02)
        z, a, e = k * ST, x, x + cw
        if nm == 'hall':                                                          # вход: зелёная плитка, коврик, два шара и лампа. Место автомата посередине
            d = 1.75; b.b6(a, e, d, d + .1, z, z + H, 't_green'); b.b6(a, a + .018, .004, d, z, z + H, 't_green'); b.b6(e - .018, e, .004, d, z, z + H, 't_green'); b.b6(a, e, .004, d, z - .018, z, 'grayt'); b.b6(a, e, .004, d, z + H - .014, z + H, 'w_white'); b.b6(a, e, d - .03, d, z, z + .11, 'black'); LOD.ch = .002; b.b6(a + .55, e - .55, .16, .74, z, z + .014, 'rubber', .003); LOD.ch = .0065
            for i in range(9): b.b6(a + .60, e - .60, .20 + i * .056, .225 + i * .056, z + .012, z + .019, 'rubber')
            for s in (a + .34, e - .34): b.lt((s, d, z + 1.95), (0, -1, 0), [(.05, 0), (.05, .02), (.02, .03), (.02, .09)], 'brass', 24); b.lt((s, d - .16, z + 1.95), (0, 0, 1), [(0, -.075), (.040, -.063), (.068, -.030), (.075, 0), (.068, .030), (.040, .063), (0, .075)], 'tube_w', 28); Q.point((s, d - .28, z + 1.95), 9, .06, (1, .84, .62))
            b.b6(a + .55, e - .55, .75, .87, z + H - .09, z + H - .014, 'black'); b.b6(a + .58, e - .58, .77, .85, z + H - .10, z + H - .085, 'tube_w'); Q.area(((a + e) / 2, .81, z + H - .12), ((a + e) / 2, .81, z), 20, cw - 1.2, .1, (.92, 1.0, .92))
        if nm == 'board':                                                         # щитовая: щит с автоматами, трубы, огнетушитель
            d = 1.1; cx = (a + e) / 2; b.b6(a, e, d, d + .1, z, z + H, 'raw'); b.b6(a, a + .018, .004, d, z, z + H, 'raw'); b.b6(e - .018, e, .004, d, z, z + H, 'raw'); b.b6(a, e, .004, d, z - .018, z, 'screed'); b.b6(a, e, .004, d, z + H - .014, z + H, 'board'); LOD.ch = .003
            b.b6(cx - .33, cx + .33, d - .16, d, z + 1.05, z + 1.95, 'plastic_w', .006); b.b6(cx - .28, cx + .28, d - .168, d - .16, z + 1.10, z + 1.90, 'black', .003)
            for j in range(4):
                for i in range(11): m = ('plastic_w', 'plastic_w', 'plastic_w', 'redm', 'plastic_w', 'blue')[r2.randint(6)]; b.b6(cx - .255 + i * .0465, cx - .213 + i * .0465, d - .20, d - .168, z + 1.17 + j * .185, z + 1.28 + j * .185, 'cream', .003); b.b6(cx - .243 + i * .0465, cx - .225 + i * .0465, d - .218, d - .20, z + 1.215 + j * .185 + .014 * (r2.rand() < .8), z + 1.240 + j * .185, m, .002)
            for i, x_ in enumerate((-.24, -.12, .0, .12, .24)): b.tb([(cx + x_, d - .05, z + 1.95), (cx + x_, d - .05, z + H)], .016, ('zinc', 'orange', 'zinc', 'plastic_w', 'zinc')[i], 10); b.lt((cx + x_, d - .05, z + 2.35), (0, 0, 1), [(.016, 0), (.026, 0), (.026, .03), (.016, .03)], 'black', 16)
            b.tb([(e - .17, d - .06, 0 + z), (e - .17, d - .06, z + 1.05), (cx + .20, d - .06, z + 1.05)], .014, 'zinc', 10); fx = a + .20; b.lt((fx, .72, z), (0, 0, 1), [(0, .02), (.070, .02), (.078, .03), (.078, .40), (.060, .46), (.024, .49), (.024, .53), (0, .53)], 'redm', 32); b.b6(fx - .02, fx + .07, .70, .74, z + .53, z + .56, 'black', .004); b.tb([(fx + .02, .72, z + .52), (fx + .10, .70, z + .50), (fx + .105, .69, z + .25)], .010, 'rubber', 8); b.b6(fx - .045, fx + .045, .641, .643, z + .17, z + .30, 'card_w'); cage(b, (cx, .42, z + H - .014), (0, .02, -1)); Q.point((cx, .40, z + H - .20), 26, .06, (1, .74, .46)); LOD.ch = .0065
        if nm == 'riser':                                                         # стояк: трубы и кабельная лестница
            d = 1.0; b.b6(a, e, d, d + .1, z, z + H, 'raw'); b.b6(a, a + .018, .004, d, z, z + H, 'raw'); b.b6(e - .018, e, .004, d, z, z + H, 'raw'); b.b6(a, e, .004, d, z - .018, z, 'screed')
            for x_, y_, q, m in ((.10, .32, .045, 'zinc'), (.22, .40, .030, 'copper'), (.31, .30, .024, 'redm')):
                b.tb([(a + x_, y_, z), (a + x_, y_, z + H)], q, m, 18); [b.lt((a + x_, y_, z + h_), (0, 0, 1), [(q, 0), (q + .010, .003), (q + .010, .04), (q, .043)], m if m != 'redm' else 'black', 20) for h_ in (.35, 1.45, 2.5)]
            b.tb([(a + .22, .37, z + 1.05), (a + .22, .30, z + 1.05)], .010, 'brass', 10); b.lt((a + .22, .295, z + 1.05), (0, -1, 0), [(0, 0), (.045, 0), (.045, .012), (0, .012)], 'redm', 20); cage(b, (a + .03, .60, z + 2.1), (1, 0, 0)); Q.point((a + .18, .50, z + 2.1), 7, .05, (1, .62, .32))
LOD.ch = 0.; LOD.tube = LOD.lathe = 1.; frame = b.build((0, 0, 0), smooth_angle=.6); cab_, cables, weight, wcables, lamp, cabinfo = cab


def chop(o, step=4.2):
    """длинные грани режем на куски, чтобы они влезли в развёртку"""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for ax in (0, 2):
        for t in np.arange(step, TW if ax == 0 else TOP + 5, step):
            G = [f for f in bm.faces if max(v.co[ax] for v in f.verts) - min(v.co[ax] for v in f.verts) > step + .4 and min(v.co[ax] for v in f.verts) < t - .05 and max(v.co[ax] for v in f.verts) > t + .05]
            if not G: continue
            ed = {e for f in G for e in f.edges}; vs = {v for f in G for v in f.verts}; n = [0, 0, 0]; n[ax] = 1; q = bmesh.ops.bisect_plane(bm, geom=list(vs) + list(ed) + G, plane_co=[t if i == ax else 0 for i in range(3)], plane_no=n); cut = [e for e in q['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]; bmesh.ops.split_edges(bm, edges=cut)
    bm.to_mesh(o.data); bm.free()


chop(frame); hr = bpy.data.objects.new('HOUSE', None); sc.collection.objects.link(hr); hr.location = (-TW / 2, HY, Z0)
for o in list(bpy.data.objects):
    if o.parent is None and o is not hr: o.parent = hr
bpy.context.view_layer.update()
# ---------- помехи свету: коробки вместо комнат, буквы на крыше
dark = bpy.data.materials.new('dark'); red = bpy.data.materials.new('red')
for m, c in ((dark, (.02, .02, .02)), (red, (.60, .02, .015))):
    try: m.use_nodes = True
    except Exception: pass
    n = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); n.inputs['Base Color'].default_value = (*c, 1); n.inputs['Roughness'].default_value = .4 if m is red else 1
block = []; warm = []
for k, row in enumerate(XC):
    for nm, x, cw in row:
        if nm in ROOMS:
            me = bpy.data.meshes.new('box'); x0, x1, z0_, z1_ = x - TW / 2 + .002, x + cw - TW / 2 - .002, Z0 + k * ST - .015, Z0 + k * ST + H - .002; y0, y1 = HY + .024, HY + D - .02; v = [(X, Y, Z) for X in (x0, x1) for Y in (y0, y1) for Z in (z0_, z1_)]; me.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); me.materials.append(dark); o = bpy.data.objects.new('box', me); sc.collection.objects.link(o); block.append(o)
            q = Q.area(((x0 + x1) / 2, HY - .30, (z0_ + z1_) / 2), ((x0 + x1) / 2, HY + 1, (z0_ + z1_) / 2), JOB.get('spill', 1.1) * cw, cw - .1, 2.7, TINT[nm]); warm.append(q)
if os.path.exists(OUT + '/pav_letters.glb') and os.path.exists(OUT + '/pav_letters.json'):
    was = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=OUT + '/pav_letters.glb'); new = [o for o in bpy.data.objects if o not in was]; info = json.load(open(OUT + '/pav_letters.json')); f = LH / 3.2
    for L in info['row']:
        for o in new:
            if o.type == 'MESH' and (o.name.split('.')[0] == L['ch'] or (o.parent and o.parent.name.split('.')[0] == L['ch'])): q = o.copy(); q.parent = None; sc.collection.objects.link(q); q.matrix_world = o.matrix_world.copy(); q.location = (L['x'] * f, HY + .45, Z0 + LZ); q.scale = (f,) * 3; q.data = o.data.copy(); q.data.materials.clear(); q.data.materials.append(red); q.name = 'letter'; block.append(q)
    for o in new: bpy.data.objects.remove(o)
say('букв на крыше', sum(o.name.startswith('letter') for o in block))
# ---------- свет павильона, как в union.base и union.lamp
zl = Z0 + TOP + .36 + LH / 2; gz = Z0 + TOP + 5.2; n = 4 if KIND == 'w' else 2
for i in range(n): x = (i - (n - 1) / 2) * TW / n * 1.05; f = V3(x, HY - 7, gz - .9); t = V3(x * .97, HY + .3, zl); Q.spot(f + Q.unit(t - f) * .3, tuple(t), 820 * (.8, 1, 1.1, 1.15)[i], 62, .9, .10, Q.K(3900), vol=0)
Q.spot((-13, HY - 15, 9), (0, HY, TOP * .45), 5200, 62, .9, .5, (.55, .70, 1.0), vol=0); Q.spot((TW / 2 + 7, HY + 8.8, TOP + 5), (0, HY + .5, TOP + 1), 2600, 60, .9, .3, (.50, .70, 1.0), vol=0)
g = bpy.data.meshes.new('ground'); g.from_pydata([(-40, -10, 0), (40, -10, 0), (40, 45, 0), (-40, 45, 0)], [], [(0, 1, 2, 3)]); fm = bpy.data.materials.new('fl')
try: fm.use_nodes = True
except Exception: pass
q = next(q for q in fm.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); q.inputs['Base Color'].default_value = (.075, .072, .07, 1); q.inputs['Roughness'].default_value = .3; g.materials.append(fm); g = bpy.data.objects.new('ground', g); sc.collection.objects.link(g); block.append(g)
bpy.context.view_layer.update()
# ---------- части и вес граней
cams = [(x, HY - 12, z) for x in ((-15, -8, 0, 8, 15) if KIND == 'w' else (-9, -4, 0, 4, 9)) for z in ((1, 5, 9, 13) if KIND == 'w' else (1, 5, 9, 13, 18))] + [(-20, HY - 9, 5), (20, HY - 9, 5), (0, HY - 13, TOP + 8)]
ci = cabinfo; near = [(ci['x'] + a, HY - 5, ci['floor'] + z) for a in (-1.5, 0, 1.5) for z in (.6, 1.5, 2.2)]
parts = [Part('frame', [frame], None, cams + near[3:6]), Part('cab', [cab_], (ci['x'], ci['y'], ci['floor']), near, block=[cab_], gain=.62), Part('cables', [cables], (ci['x'], ci['y'], ci['cables'][1]), near, block=[cables], gain=.3), Part('weight', [weight], tuple(ci['weight']['at']), near, block=[weight], gain=.4), Part('wcables', [wcables], (*ci['weight']['at'][:2], ci['weight']['cables'][1]), near, block=[wcables], gain=.25)]
q0 = BK['cull']


def cull(objs, blockers, cams, keep=()):
    w = q0(objs, blockers + (block if objs == [frame] else []), cams, keep); o = objs[0]
    if objs == [frame]:                                                           # распил и кирпич крупнее, бока и асфальт мельче
        me = o.data; mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi); nr = np.empty(len(mi) * 3); me.polygons.foreach_get('normal', nr); nr = nr.reshape(-1, 3); nm = np.array([m.name.split('.')[0] for m in me.materials])[mi]; c = np.empty(len(mi) * 3); me.polygons.foreach_get('center', c); c = c.reshape(-1, 3); v = w[o.name]; front = nr[:, 1] < -.6; k = np.ones(len(v)); k[front & np.isin(nm, ['cut', 'brick'])] = 1.35; k[nm == 'w_out'] = .28; k[(nm == 'w_out') & front] = .6; k[nm == 'asphalt'] = .22; k[(nm == 'boardz') & ~front] = .55; k[(nm == 'boardz') & front] = .75; k[nm == 'zinc'] = .8; k[np.isin(nm, ['board', 'screed'])] *= .5; v = np.where(v > 0, np.maximum(v, .035), 0) * k; w[o.name] = v
    return w


BK['cull'] = cull; NAME = 'pav_frame_' + KIND; size = JOB.get('size', 4096 if KIND == 'w' else 3072); prepare(parts, size, 6, extra=block); plot(parts, 'frame_' + KIND)
hole = {n: c for n, c in cells.items()}; meta(NAME, dict(tw=TW, top=round(Z0 + TOP, 3), base=Z0, front=HY, depth=D, storey=ST, height=H, cells=hole, cab=cabinfo, floods=floods, flood=dict(power=9 * LH, color=[1, .80, .55], to=[HY + .55, round(Z0 + LZ + LH * .8, 3)]), sign=dict(h=LH, y=round(Z0 + LZ, 3), front=HY + .45)))
if JOB.get('geo') or DRY: export(parts, NAME); raise SystemExit
def vend(x, y, z):
    """автомат сам приезжает от художника предметов; здесь только его объём и свет витрины, чтобы ниша и пол под ним были правдой"""
    def slab(n, a, b, m): me = bpy.data.meshes.new(n); me.from_pydata([(X, Y, Z) for X in (a[0], b[0]) for Y in (a[1], b[1]) for Z in (a[2], b[2])], [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); me.materials.append(m); o = bpy.data.objects.new(n, me); sc.collection.objects.link(o); return o
    def glow(n, c, p): m = bpy.data.materials.new(n); t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*c, 1); e.inputs[1].default_value = p; t.links.new(e.outputs[0], t.nodes.new('ShaderNodeOutputMaterial').inputs[0]); return m
    return [slab('vend', (x - .54, y, z + .06), (x + .54, y + .83, z + 2.07), dark), slab('vend_w', (x - .40, y - .004, z + .52), (x + .14, y, z + 1.72), glow('vend_w', (1, .86, .66), 1.3)), slab('vend_s', (x - .42, y - .02, z + 1.95), (x + .42, y - .016, z + 2.05), glow('vend_s', (1, .93, .84), 2.2))]


vm = vend(3.55, 26.62, Z0) if KIND == 't' else vend(10.8, 25.45, 0.)
view = camera((0, 5.0 if KIND == 'w' else -4.0, 4.5), (0, HY, 5.5 if KIND == 'w' else 8.5)); moving = [cab_, cables, weight, wcables]; spill = [lamp]
fr = [p for p in parts if p.name == 'frame'][0]; rest = lambda p: p.objs + p.rest
allm = [o for p in parts if p.name != 'frame' for o in rest(p)] + [o for o in bpy.data.objects if o.name.startswith('Pad')]
G = [(fr.objs, allm + spill)] + [(p.objs, [o for q in parts if q is not p and q is not fr for o in rest(q)]) for p in parts[1:]]
c = bake(G, size, JOB.get('spp', 64), view, 'light', OUT + '/' + NAME); exr(c, OUT + '/' + NAME + '.exr'); export(parts, NAME); contact(KIND, [o for p in parts for o in rest(p)] + [o for o in block if o.type == 'MESH'] + vm); say('ГОТОВО каркас', KIND)
