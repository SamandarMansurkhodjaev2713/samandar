# Погрузочный док сцены «Услуги»: стена с проёмом, направляющие, кожух двери, а внутри склад с деталями того же набора.
# Координаты как у движка: x вправо, y вглубь (это -z движка), z вверх. Дверь и пол живые, их здесь нет.
# Разбор: ./pav.sh Blender dock.py '{"dry":1}'   чистовая: '{"size":3072,"spp":64}'
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pav_lib import *
T, s = take(); M = T.M; T.R.seed(11); Mat = T.kit.Mat; X, Y = -15., 13.5; simple = T.kit.simple; W, H = 3.6, 3.4
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
_l = T.B.lathe; T.B.lathe = lambda s, c, a, prof, m, n=32, up=None: _l(s, c, a, [(r, h) for h, r in prof], m, n, up)      # здесь профиль записан как (вдоль оси, радиус)


# ---------- материалы
def siding():
    """профлист: краска, подтёки сверху вниз, ржавчина у саморезов и внизу"""
    m = Mat('siding'); x, y, z = m.pos(); p = m.vec(x, y, z); n = m.noise(p, 1.3, 6., .62); f = m.noise(p, 26., 4., .6); run = m.noise(m.vec(x * 9, y * 9, z * .35), 1., 4., .6).step(.55, .72); low = z.step(.9, .0); rust = (m.noise(p, 7., 6., .7) + low * .16).step(.62, .72)
    c = m.mix(n * .6, (.070, .080, .096), (.040, .046, .058)); c = m.mix(run * .45, c, (.022, .023, .026)); c = m.mix(low * f.step(.4, .7) * .7, c, (.050, .040, .030)); c = m.mix(rust * .8, c, (.115, .040, .014)); return m.done(m.bsdf(c, n * .2 + .34 + rust * .3, m.bump(f * .4 + rust * .8, .0012), rust * -.2 + .25))


def blocks():
    """стена из блоков: снизу краска в рост, выше побелка в пятнах"""
    m = Mat('blocks'); x, y, z = m.pos(); u = x + y; p = m.vec(x, y, z); v = z / .2; row = v.floor(); a = u / .4 + (row * .5).frac(); w = m.noise(p, 60., 3.) * .02; jx = ((a.frac() - .5).abs() + w).step(.480, .492); jz = ((v.frac() - .5).abs() + w).step(.462, .482); j = jx.mx(jz); k = m.white(m.vec(a.floor(), row, 2.)); n = m.noise(p, .9, 6., .65); f = m.noise(p, 38., 4., .65); chip = m.noise(p, 9., 6., .7).step(.64, .70)
    up = m.mix(n * .7 + k * .3, (.225, .205, .180), (.120, .110, .100)); dn = m.mix(n * .6 + k * .2, (.030, .050, .072), (.018, .030, .046)); c = m.mix((z + n * .02).lt(1.5), up, dn); c = m.mix((z - 1.5).abs().step(.030, .026), c, (.30, .11, .02)); c = m.mix(chip * .8, c, (.16, .15, .14)); c = m.mix(j * .55, c, (.045, .042, .040)); drip = m.noise(m.vec(x * 6, y * 6, z * .4), 1., 4.).step(.58, .74); c = m.mix(drip * .4, c, (.05, .045, .04))
    return m.done(m.bsdf(c, f * .2 + .62, m.bump(f * .35 - j * 1.6 - chip * .5, .003), Specular_IOR_Level=.3))


def carton(name, col):
    m = Mat(name); x, y, z = m.obj(); p = m.vec(x, y, z); n = m.noise(p, 3., 5., .6); f = m.noise(m.vec(x * 3, y * 3, z * 90), 1., 3.); return m.done(m.bsdf(m.mix(n * .5 + f * .2, col, tuple(q * .6 for q in col)), .8, m.bump(f, .0004), Specular_IOR_Level=.2))


SID, BLK = siding(), blocks(); KR = [carton('kr%d' % i, c) for i, c in enumerate([(.36, .22, .115), (.30, .18, .09), (.42, .28, .16)])]
TAPE = simple('tapeb', (.40, .27, .13), .28); LAB = simple('label', (.62, .60, .55), .6); UP = simple('upright', (.018, .060, .21), .42, 0, .2, 12, .0004); BM = simple('beamo', (.42, .10, .014), .42, 0, .2, 12, .0004)
COB, ENA, COR = simple('cob', (.008, .045, .22), .26), simple('ena', (.66, .64, .58), .34), simple('cor', (.72, .055, .026), .24); GAL = simple('gal', (.36, .37, .38), .42, 1., .2, 14, .0004); DARK = simple('dark', (.030, .033, .040), .42, 0, .2, 16, .0005); BIN = simple('bin', (.055, .060, .070), .5)
WOOD = M['pine']; YEL = simple('yel', (.72, .36, .02), .42, 0, .25, 10, .0005); BLACK = simple('blk', (.015, .015, .016), .5); RUB = M['rubber']
P = {'out': [], 'in': []}


# ---------- снаружи
def corr(x0, x1, z0, z1, y, m, name, pitch=.25, d=.045, face=-1):
    """трапециевидный профлист; face: куда смотрит, -1 к зрителю"""
    b = T.B(name); n = int(round((x1 - x0) / pitch)); L = []
    for i in range(n):
        a = x0 + i * pitch; L += [(a, 0), (a + pitch * .36, 0), (a + pitch * .5, 1), (a + pitch * .86, 1)]
    L.append((x0 + n * pitch, 0)); L = [(min(q, x1), k) for q, k in L]; nz = max(1, int((z1 - z0) / 1.6)); zs = np.linspace(z0, z1, nz + 1)
    for (a, i), (c, k) in zip(L, L[1:]):
        if c - a < 1e-4: continue
        for e, g in zip(zs, zs[1:]): o = b.verts([(a, y + face * d * i, e), (c, y + face * d * k, e), (c, y + face * d * k, g), (a, y + face * d * i, g)][::1 if face < 0 else -1]); b.face([o, o + 1, o + 2, o + 3], [(a, e), (c, e), (c, g), (a, g)], m)
    return [b.build()]


hw = W / 2; P['out'] += corr(X - 9, X - hw - .16, 0, 6.2, Y, SID, 's_l') + corr(X + hw + .16, X + 6.6, 0, 6.2, Y, SID, 's_r') + corr(X - hw - .16, X + hw + .16, H + .55, 6.2, Y, SID, 's_t')
b = T.B('frame')
for q in (-1, 1):
    x = X + q * (hw + .09); b.box((x, Y - .03, (H + .1) / 2), (.18, .16, H + .1), DARK, ch=.006); b.box((X + q * (hw + .012), Y + .08, H / 2), (.024, .20, H), GAL); b.box((X + q * (hw + .055), Y - .115, H / 2), (.06, .02, H), GAL)
    for z in np.arange(.2, H, .42): b.lathe((x + q * .035, Y - .112, z), (0, -1, 0), [(0, .016), (.008, .016), (.012, .010), (.013, 0)], M['screw'], 8)
    # резиновый отбойник и столбик в полоску
    b.box((X + q * (hw + .34), Y - .13, .52), (.20, .16, .62), RUB, ch=.02)
    for z in (.32, .72): b.lathe((X + q * (hw + .34), Y - .212, z), (0, -1, 0), [(0, .022), (.006, .022), (.010, .012), (.010, 0)], M['screw'], 8)
    c = (X + q * (hw + .52), Y - .62); b.lathe((c[0], c[1], 0), (0, 0, 1), [(0, .11), (.012, .11), (.012, .066), (1.0, .066), (1.045, .05), (1.06, 0)], YEL, 20)
    for z in (.18, .46, .74): b.lathe((c[0], c[1], z), (0, 0, 1), [(0, .0665), (0, .068), (.13, .068), (.13, .0665)], BLACK, 20)
# кожух вала: короб с торцами, привод сбоку, над ним светильник
b.box((X, Y + .02 - .19, H + .30), (W + .46, .36, .50), DARK, ch=.012); b.box((X, Y - .375, H + .075), (W + .46, .03, .05), GAL)
for q in np.linspace(-1.7, 1.7, 7): b.box((X + q, Y - .354, H + .30), (.03, .012, .46), DARK)
b.box((X + hw + .50, Y - .16, H + .26), (.36, .26, .30), GAL, ch=.01); b.lathe((X + hw + .50, Y - .29, H + .26), (0, -1, 0), [(0, .08), (.10, .08), (.12, .06), (.12, 0)], DARK, 20)
b.tube([(X + hw + .60, Y - .10, H + .10), (X + hw + .60, Y - .10, 1.62)], .012, GAL, 8); b.box((X + hw + .60, Y - .11, 1.46), (.12, .09, .24), YEL, ch=.008)
for z, m in ((1.53, simple('gbtn', (.02, .30, .09), .3)), (1.45, simple('rbtn', (.55, .02, .012), .3)), (1.38, BLACK)): b.lathe((X + hw + .60, Y - .156, z), (0, -1, 0), [(0, .020), (.012, .020), (.016, .014), (.016, 0)], m, 14)
LZ = 4.62; b.box((X, Y - .30, LZ + .07), (1.5, .16, .05), GAL, ch=.006)
for q in (-.6, .6): b.box((X + q, Y - .14, LZ + .10), (.03, .3, .03), GAL)
b.tube([(X - .72, Y - .30, LZ + .02), (X + .72, Y - .30, LZ + .02)], .018, T.kit.glow('tube_o', (1., .80, .55), 26), 10)
b.tube([(X - 2.9, Y - .05, 6.1), (X - 2.9, Y - .05, 3.1), (X - 2.6, Y - .05, 2.8), (X - 2.6, Y - .05, .2)], .035, GAL, 10); b.box((X - 2.6, Y - .08, 1.5), (.34, .14, .46), DARK, ch=.01); P['out'].append(b.build())
lb = T.B('num'); lb.box((X - hw - .72, Y - .062, 2.34), (.46, .012, .46), YEL); lb.box((X - hw - .72, Y - .070, 2.34), (.40, .008, .40), BLACK)
for z in (2.24, 2.34, 2.44): lb.box((X - hw - .72, Y - .076, z), (.24, .006, .035), YEL)
P['out'].append(lb.build())

# ---------- склад
D0, D1 = Y + .32, Y + 7.6; XL, XR = X - 4.3, X + 4.3


def wall(p, q, h, m, name, n=1):
    b = T.B(name); p, q = np.array(p, float), np.array(q, float)
    for i in range(n):
        a, c = p + (q - p) * i / n, p + (q - p) * (i + 1) / n; o = b.verts([(a[0], a[1], 0), (c[0], c[1], 0), (c[0], c[1], h), (a[0], a[1], h)]); b.face([o, o + 1, o + 2, o + 3], [(0, 0), (1, 0), (1, 1), (0, 1)], m)
    return b.build()


P['in'] += [wall((XL, D1), (XR, D1), 6.2, BLK, 'w_b', 4), wall((XL, D0), (XL, D1), 6.2, BLK, 'w_l', 3), wall((XR, D1), (XR, D0), 6.2, BLK, 'w_r', 3)]
b = T.B('ceil'); o = b.verts([(XL, D0, 6.2), (XL, D1, 6.2), (XR, D1, 6.2), (XR, D0, 6.2)]); b.face([o, o + 1, o + 2, o + 3], [(0, 0), (1, 0), (1, 1), (0, 1)], DARK)
for x in np.arange(XL + .7, XR, 1.45): b.box((x, (D0 + D1) / 2, 5.95), (.14, D1 - D0, .014), DARK); b.box((x, (D0 + D1) / 2, 6.09), (.012, D1 - D0, .28), DARK); b.box((x, (D0 + D1) / 2, 5.82), (.10, D1 - D0, .014), DARK)
b.tube([(XL + .3, D1 - .14, 4.55), (XR - .3, D1 - .14, 4.55)], .07, GAL, 14); b.tube([(XL + .3, D1 - .12, 4.25), (XR - .3, D1 - .12, 4.25)], .035, simple('redpipe', (.42, .03, .015), .4), 12); b.tube([(X + .9, D1 - .14, 4.55), (X + .9, D1 - .14, 0)], .07, GAL, 14)
for x in np.arange(XL + 1, XR, 1.7): b.box((x, D1 - .10, 4.55), (.03, .2, .20), DARK)
P['in'].append(b.build())


def carton_box(b, c, z, w, d, h, a):
    m = KR[T.R.randrange(3)]; Rm = T.rz(a); q = lambda x, y, zz: V3(c[0], c[1], z) + Rm @ V3(x, y, zz); b.box(q(0, 0, h / 2), (w, d, h), m, rot=Rm, ch=.004); b.box(q(0, 0, h + .0006), (w * 1.001, .05, .0016), TAPE, rot=Rm, ch=0); b.box(q(0, -d / 2 - .0008, h - .04), (.05, .0016, .08), TAPE, rot=Rm, ch=0)
    if T.R.random() < .7: b.box(q(w * T.R.uniform(-.22, .22), -d / 2 - .001, h * .45), (min(.13, w * .3), .0016, min(.09, h * .35)), LAB, rot=Rm, ch=0)


def parts_bin(b, c, z, w, d, h, a):
    """лоток с деталями набора: те же кобальт, эмаль и коралл"""
    Rm = T.rz(a); q = lambda x, y, zz: V3(c[0], c[1], z) + Rm @ V3(x, y, zz); t = .012
    for p, k in (((0, 0, t / 2), (w, d, t)), ((0, d / 2, h / 2), (w, t, h)), ((0, -d / 2, h * .32), (w, t, h * .64)), ((-w / 2, 0, h / 2), (t, d, h)), ((w / 2, 0, h / 2), (t, d, h))): b.box(q(*p), k, BIN, rot=Rm, ch=.002)
    for i in range(int(w * d * 190)):
        e = T.R.uniform(.05, .11); m = (COB, COB, ENA, ENA, COR)[T.R.randrange(5)]; rr = T.rz(T.R.uniform(0, 3)) @ T.MR.rx(T.R.uniform(-.7, .7)); p = q(T.R.uniform(-.44, .44) * w, T.R.uniform(-.42, .42) * d, T.R.uniform(.3, .95) * h)
        if T.R.random() < .3: b.lathe(p, rr @ V3(0, 0, 1), [(0, 0), (0, e * .42), (.004, e * .45), (e * .7, e * .45), (e * .7, 0)], m, 14)
        else: b.box(p, (e, e, e * T.R.choice([.4, .8, 1.])), m, rot=rr, ch=.006)


def rack(x0, y, w, bays, levels, d=1.0, seed=1):
    b = T.B('rack%d' % seed); T.R.seed(seed)
    for i in range(bays + 1):
        x = x0 + i * w
        for yy in (y - d / 2, y + d / 2): b.box((x, yy, 2.1), (.09, .07, 4.2), UP, ch=.004); b.box((x, yy, .006), (.16, .14, .012), GAL)
        for k in range(5): z = .35 + k * .8; b.beam((x, y - d / 2, z), (x, y + d / 2, z + (.6 if k % 2 else -.0)), .035, .03, UP)
    for i in range(bays):
        xc = x0 + (i + .5) * w
        for z in levels:
            for yy in (y - d / 2 - .01, y + d / 2 + .01): b.box((xc, yy, z), (w - .10, .045, .12), BM, ch=.004)
            for k in range(6): b.box((x0 + i * w + (k + .5) * w / 6, y, z + .072), (w / 6 - .02, d * .98, .02), WOOD, ch=.002)
        for z in [0.] + list(levels):
            zz = z + (.082 if z else .012); room = 1.0; u = x0 + i * w + .10
            while u < x0 + (i + 1) * w - .30:
                k = T.R.uniform(.28, .56); k = min(k, x0 + (i + 1) * w - .08 - u)
                if T.R.random() < .42: parts_bin(b, (u + k / 2, y - d / 2 + .26 + T.R.uniform(0, .06)), zz, k - .03, .42, T.R.uniform(.20, .28), T.R.uniform(-.05, .05))
                else:
                    h = T.R.uniform(.22, .46); carton_box(b, (u + k / 2, y - .12 + T.R.uniform(-.1, .1)), zz, k - .02, T.R.uniform(.4, .6), h, T.R.uniform(-.09, .09))
                    if T.R.random() < .45 and h < .38: carton_box(b, (u + k / 2 + T.R.uniform(-.03, .03), y - .08), zz + h, k * .8, .4, T.R.uniform(.16, .30), T.R.uniform(-.2, .2))
                u += k + T.R.uniform(.02, .07)
    return b.build()


P['in'] += [rack(XL + .25, D1 - .75, 1.95, 2, (1.35, 2.55, 3.65), seed=3), rack(X + 1.35, D1 - .75, 1.40, 2, (1.35, 2.55, 3.65), seed=8)]
# слева у стены паллета с коробками под плёнкой, справа поддоны стопкой и гидравлическая тележка
def pallet(b, c, z, a):
    Rm = T.rz(a); q = lambda x, y, zz: V3(c[0], c[1], z) + Rm @ V3(x, y, zz)
    for x in np.linspace(-.55, .55, 7): b.box(q(x, 0, .133), (.125, .8, .02), WOOD, rot=Rm, ch=.002)
    for y in (-.35, 0, .35):
        b.box(q(0, y, .111), (1.2, .1, .02), WOOD, rot=Rm, ch=.002); b.box(q(0, y, .010), (1.2, .1, .02), WOOD, rot=Rm, ch=.002)
        for x in (-.53, 0, .53): b.box(q(x, y, .061), (.13, .1, .078), WOOD, rot=Rm, ch=.002)


b = T.B('left'); T.R.seed(21); pallet(b, (XL + .95, Y + 3.2), 0, .06)
for z, hh in ((.144, .42), (.566, .42), (.988, .36)):
    for i in range(2):
        for j in range(2): carton_box(b, (XL + .95 + (i - .5) * .56, Y + 3.2 + (j - .5) * .39), z, .54, .37, hh - .004, .06 + T.R.uniform(-.03, .03))
b.box((XL + .06, Y + 1.7, 1.55), (.12, .5, .7), DARK, ch=.01); b.tube([(XL + .06, Y + 1.7, 1.9), (XL + .06, Y + 1.7, 6.)], .025, GAL, 8); P['in'].append(b.build())
b = T.B('right'); T.R.seed(5)
for i in range(6): pallet(b, (XR - .85 + T.R.uniform(-.03, .03), Y + 3.3 + T.R.uniform(-.03, .03)), i * .146, 1.57 + T.R.uniform(-.05, .05))
carton_box(b, (XR - .85, Y + 3.2), .876, .6, .44, .4, 1.4); hx, hy = XR - 1.75, Y + 5.0
for q in (-.19, .19): b.box((hx + q, hy + .35, .10), (.16, 1.1, .055), COR, ch=.012)
b.box((hx, hy - .26, .22), (.46, .22, .28), COR, ch=.02); b.tube([(hx, hy - .34, .34), (hx + .02, hy - .62, 1.16)], .022, COR, 10); b.tube([(hx - .17, hy - .62, 1.18), (hx + .02, hy - .64, 1.12), (hx + .21, hy - .62, 1.18)], .016, BLACK, 10)
for q in (-.09, .09): b.lathe((hx + q - .03, hy - .30, .09), (1, 0, 0), [(0, 0), (0, .085), (.06, .085), (.06, 0)], RUB, 18)
P['in'].append(b.build())
# подвесные лампы
LAMPS = [(X - 2.55, D1 - 2.1, 3.75), (X + 2.35, D1 - 2.1, 3.75)]; SHADE = simple('shade', (.020, .055, .050), .35); INNER = simple('inner', (.75, .72, .66), .5)
for i, c in enumerate(LAMPS):
    b = T.B('lamp%d' % i); b.lathe(c, (0, 0, -1), [(-.20, .03), (-.12, .05), (-.08, .12), (.0, .20), (.06, .235), (.064, .238)], SHADE, 26); b.lathe((c[0], c[1], c[2]), (0, 0, -1), [(.064, .234), (.056, .230), (-.004, .194), (-.075, .115), (-.10, .0)], INNER, 26); b.lathe((c[0], c[1], c[2] - .01), (0, 0, -1), [(-.05, .03), (.0, .05), (.03, .035), (.045, 0)], T.kit.glow('bulb%d' % i, (1., .70, .38), 90), 14); b.tube([(c[0], c[1], c[2] + .19), (c[0], c[1], 5.85)], .006, BLACK, 6); P['in'].append(b.build())

# ---------- свет: тот же, что в dock.rig, плюс лампы склада и трубка над дверью
K = T.K; k = JOB.get('k', 1.)
T.spot((-15.4, 20.2, 5.4), (-15.1, 10.5, 0), 9500, 39, .25, .10, K(3900), vol=0); T.spot((-18.2, 8.6, 3.6), (-15.3, 14.6, 1.1), 420, 48, .9, .3, (1, .93, .84), vol=0); T.spot((-12.2, 11.4, 2.6), (-15.2, 14.7, 1.1), 760, 64, .9, .3, (.22, .5, 1), vol=0)
for c in LAMPS: T.spot((c[0], c[1], c[2] - .06), (c[0], c[1] + .25, 0), 340 * k, 128, .5, .05, K(3000), vol=0)
T.area((X, Y - .30, LZ), (X, Y - .22, 0), 60, 1.45, .05, (1., .80, .55), vol=0); T.area((X, Y + 3.6, 6.1), (X, Y + 3.6, 0), 60 * k, 5, 4, (.45, .62, 1.), vol=0)
w = bpy.context.scene.world or bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True
for n in w.node_tree.nodes:
    if n.type == 'BACKGROUND': n.inputs[0].default_value = (.010, .015, .028, 1); n.inputs[1].default_value = .6
# пол живой, но его отсвет на стенах нужен
g = bpy.data.meshes.new('fl'); g.from_pydata([(-26, 4, 0), (-6, 4, 0), (-6, 22, 0), (-26, 22, 0)], [], [(0, 1, 2, 3)]); g.materials.append(T.concrete(gloss=.05)); fl = bpy.data.objects.new('fl', g); bpy.context.scene.collection.objects.link(fl)

cams = [(x, y, z) for x in (-15.7, -15., -14.3) for y in (2.2, 6.6) for z in (1.3, 1.95)]
parts = [Part('out', P['out'], None, cams, gain=.8), Part('in', P['in'], None, cams, gain=.9)]
for p in parts: say(p.name, sum(map(tris, p.objs)), 'треугольников', len(p.objs), 'предметов')
size = JOB.get('size', 3072); prepare(parts, size, 5, extra=[fl], step=2.6); plot(parts, 'dock'); view = camera((X, 6.6, 1.5), (X, Y + 1, 1.5))
if JOB.get('look'):   # быстрый кадр глазами камеры сайта, без запекания
    sc = bpy.context.scene; sc.camera = view; view.data.lens = 36; sc.render.resolution_x, sc.render.resolution_y = 900, 600; sc.render.engine = 'CYCLES'; BK['gpu'](sc, JOB.get('spp', 48)); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.filepath = JOB['look']; sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True); say('ГОТОВО кадр'); raise SystemExit
if DRY: export(parts, 'dock'); raise SystemExit
c = bake([(p.objs, []) for p in parts], size, JOB.get('spp', 64), view, 'light', OUT + '/dock'); exr(c, OUT + '/dock.exr'); export(parts, 'dock'); say('ГОТОВО док')
