"""Клипы героя: 24 кадра в секунду, петли собраны из целых периодов, поэтому стык точный. Функция клипа: время в секундах -> аргументы solve()."""
from rig import *
FPS = 24; TAU = 2 * np.pi; sin, cos = np.sin, np.cos
def E(yaw=0., pitch=0., roll=0.): return rot((0, 0, 1), yaw) @ rot((1, 0, 0), -pitch) @ rot((0, 1, 0), roll)      # наклон вперёд и вправо положительные
def hrot(s, d, pal): d = U(d); pal = np.asarray(pal, float); pal = U(pal - d * (pal @ d)); return np.stack([d, pal, np.cross(d, pal)], 1) @ HF[s].T
def ease(x): x = np.clip(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10)
def bump(t, a, b, c, d): return ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)))
def keys(t, T, ks):
    """Периодическая монотонная кривая через ключи (время, значение)."""
    k = np.array([a for a, _ in ks]); v = np.array([np.asarray(b, float) for _, b in ks]).reshape(len(ks), -1); k = np.r_[k[-1] - T, k, k[0] + T, k[1] + T]; v = np.vstack([v[-1:], v, v[:1], v[1:2]]); s = np.diff(v, axis=0) / np.diff(k)[:, None]; m = np.zeros_like(v); a, b = s[:-1], s[1:]; same = a * b > 0; m[1:-1] = np.where(same, 2 * a * b / np.where(same, a + b, 1), 0); m[0] = m[-3]; m[-1] = m[2]; t = t % T; i = np.clip(np.searchsorted(k, t, 'right') - 1, 0, len(k) - 2); h = k[i + 1] - k[i]; x = (t - k[i]) / h; r = (2 * x ** 3 - 3 * x * x + 1) * v[i] + (x ** 3 - 2 * x * x + x) * h * m[i] + (3 * x * x - 2 * x ** 3) * v[i + 1] + (x ** 3 - x * x) * h * m[i + 1]; return r if r.size > 1 else float(r[0])
def rkeys(t, T, ks):
    """повороты через ключи, кратчайшей дугой"""
    t = t % T; k = [a for a, _ in ks]; i = max(j for j in range(len(k)) if k[j] <= t); a, Ra = ks[i]; b, Rb = ks[(i + 1) % len(ks)]; b = b if i + 1 < len(ks) else T + ks[0][0]; return slerp(Ra, Rb, ease((t - a) / (b - a)))
def shoulders(k):
    Q, X = solve(**{**k, 'hands': (REST['hand_R'], REST['hand_L'])}); return X[IDX['upperarm_R']], X[IDX['upperarm_L']], Q[IDX['spine3']]
GRIP = (.074, .030)                                                      # центр хвата от запястья: вдоль кисти и от ладони
def wrist(g, R, s): return np.asarray(g, float) - R @ (HAND[s] * GRIP[0] + PAL[s] * GRIP[1])
FEET = (A(.122, -.015, .09), A(-.138, .055, .09)); FT = ((.22, 1, 0), (-.30, 1, 0))
def idle(t, T=7.):
    a = TAU * t / T; w = sin(a); br = sin(2 * a - .5); P = P0 + A(.021 * w - .004, .004 * sin(a + .9), .0145 - .002 * cos(2 * a)); k = dict(P=P, pelvis=E(.05 * sin(a + .4), .02, -.045 * w), chest=E(.035 * sin(a - .5), .035 - .014 * br, .030 * sin(a - .25)), head=E(.17 * sin(a - .9) + .05 * sin(2 * a + 1), .055 + .030 * sin(a + 2) - .008 * br, -.02 * w), clav=((.03 + .020 * br, .0), (.03 + .020 * br, .0)), feet=FEET, ftoe=FT, curl=((.24 + .05 * sin(a), .30), (.30 + .04 * cos(a), .34)), thumb=(.05, .08))
    r, l, C = shoulders(k); lag = A(.012 * sin(a - .9), .014 * sin(a - .7), 0); k['hands'] = (r + A(.078, .052, -.528) + lag, l + A(-.070, .062, -.526) + lag); k['poles'] = ((.55, -1, -.1), (-.55, -1, -.1)); k['hrot'] = (hrot(1, (.02, .16, -1), (-1, -.30, 0)), hrot(-1, (-.02, .18, -1), (1, -.34, 0))); return k
WT = 26 / 24; WV = .66 / (.60 * WT)                                      # скорость, при которой опорная стопа стоит на месте
def gait(p):
    """фаза шага -> щиколотка (y, z), наклон стопы (носок вверх плюс), сгиб носка"""
    yl = lambda q: .315 - .66 * q / .60; heel, ball = A(-.075, -.088), A(.098, -.058)
    def st(q):
        th = .30 * (1 - ease(q / .11)) - .92 * ease((q - .33) / .30) * .92; pv = heel if th > 0 else ball; c, s = cos(th), sin(th); R = lambda v: A(v[0] * c - v[1] * s, v[0] * s + v[1] * c); return A(yl(q), .09) + pv - R(pv), th
    p = p % 1
    if p < .60: a, th = st(p); return a, th, max(0., -th)
    e = 1e-3; a0, t0 = st(.60 - 1e-6); a1, t1 = st(0.); v0 = (a0 - st(.60 - e)[0]) / e; v1 = (st(e)[0] - a1) / e; x = (p - .60) / .40; h = .40; b = (2 * x ** 3 - 3 * x * x + 1) * a0 + (x ** 3 - 2 * x * x + x) * h * v0 + (3 * x * x - 2 * x ** 3) * a1 + (x ** 3 - x * x) * h * v1; b[1] += .028 * sin(np.pi * x) ** 2; th = t0 + (t1 - t0) * ease(min(1, x * 1.10)); return b, th, max(0., -th) * (1 - ease(x * 1.8))
def walk(t, T=WT):
    p = t / T; a = TAU * p; (r, tr, or_), (l, tl, ol) = gait(p), gait(p + .5); bob = cos(2 * (a - TAU * .30)); sw = cos(a - TAU * .30); P = P0 + A(.020 * sw, .0, -.0125 + .0215 * bob); yaw = .11 * cos(a - TAU * .02); tilt = lambda th: (cos(th), sin(th))
    k = dict(P=P, pelvis=E(yaw, .05, -.040 * cos(a - TAU * .24)), chest=E(-yaw * 1.15, .075 + .012 * bob, .018 * sw), head=E(-.03 * cos(a), .03 - .010 * bob, 0), clav=((.03 - .02 * cos(a), .06 * -cos(a)), (.03 + .02 * cos(a), .06 * cos(a))), feet=(A(.088, *r), A(-.088, *l)), ftoe=((.09, *tilt(tr)), (-.09, *tilt(tl))), toe=(or_, ol), curl=((.34, .42), (.34, .42)), thumb=(.12, .12))
    sR, sL, C = shoulders(k); g = lambda s, c: A(.076 * s - .018 * s * max(c, 0), .040 + .195 * c, -.522 + .062 * max(c, 0) ** 2 + .018 * max(-c, 0) ** 2); cr, cl = -cos(a - .12), cos(a - .12); k['hands'] = (sR + g(1, cr), sL + g(-1, cl)); k['poles'] = ((.42, -1, -.2), (-.42, -1, -.2)); hd = lambda s, c: hrot(s, (-.05 * s, .22 + .42 * c, -1 + .12 * max(c, 0)), (-s, -.25, .05)); k['hrot'] = (hd(1, cr), hd(-1, cl)); return k
SIT = A(0, 0, .635); LAP = A(0, .335, .688); LAPR = E(0, .05, 0)         # середина основания ноутбука на бёдрах
def type_(t, T=8.):
    a = TAU * t / T; up = bump(t, 4.35, 5.15, 6.30, 7.15); br = sin(3 * a); P = SIT + A(.004 * sin(a), 0, .002 * br)
    k = dict(P=P, pelvis=E(0, -.06, .0), chest=E(.03 * sin(a) + .10 * up, .40 - .15 * up - .012 * br, .015 * sin(a + 1)), head=E(.05 * sin(2 * a) * (1 - up) + .34 * up, .62 - .60 * up + .025 * sin(4 * a) * (1 - up), .03 * sin(a) + .05 * up), clav=((.05 + .015 * br, .16), (.05 + .015 * br, .16)), feet=(A(.150, .405, .09), A(-.165, .455, .09)), ftoe=((.20, 1, 0), (-.20, 1, 0)), kpole=((.12, .5, 1), (-.16, .5, 1)), spine=(.24, .60))
    on = 1 - bump(t, 4.15, 4.55, 6.75, 7.25); fr = t * FPS; hx = [.010 * sin(3 * a + 1) + .006 * sin(7 * a), .010 * sin(4 * a) + .005 * sin(5 * a + 2)]; f, hands, hr = [], [], []
    for i, s in enumerate((1, -1)):
        tap = lambda q, w=1.: max(0., sin(TAU * (q * t / T) + i * 1.7 + w)) ** 3; g = ((-.10 + .30 * on * tap(22, .0), .02 + .20 * on * tap(22, .0)), (-.10 + .34 * on * tap(17, 1.9), .02 + .20 * on * tap(17, 1.9))); f.append(g); c = LAP + LAPR @ A(.080 * s + hx[i] * on, -.082 - .010 * (1 - on), .062 + .004 * on * tap(11)); hands.append(c); hr.append(LAPR @ hrot(s, (-.20 * s, 1, -.10), (-.10 * s, 0, -1)))
    k.update(hands=hands, hrot=hr, fing=f, curl=((.42, .40), (.42, .40)), thumb=(.22, .22), poles=((1, -.55, -.45), (-1, -.55, -.45))); return k
PIV = A(0, .70, 1.20)                                                    # ось панорамной головки
def pan(t, T=8.): a = TAU * t / T; return .21 * sin(a) + .03 * sin(2 * a), .035 * sin(a + 1.1)
def camera(t, T=8.):
    a = TAU * t / T; y, tl = pan(t, T); R = E(y, tl, 0); half = E(y * .62); go = lambda p, r=R: PIV + r @ (A(*p) - PIV); br = sin(2 * a); b0 = go((.0, -.115, .895), half)
    k = dict(P=A(b0[0], b0[1], .895 - .010 * abs(sin(a)) ** 2), pelvis=E(y * .45, .20, -.05 * sin(a)), chest=E(y * .85, .47 - .010 * br, .03 * sin(a)), head=E(y + .02 * sin(2 * a), .13 + tl, -.10), clav=((.10 + .010 * br, .14), (.12 + .010 * br, .16)), feet=(A(.185, -.36, .09), A(-.155, .16, .09)), ftoe=((.50, 1, 0), (-.12, 1, 0)), curl=((1.10, 1.15), (.72, .60)), thumb=(.50, .35), spine=(.36, .70))
    hr = (R @ hrot(1, (-.42, .82, -.10), (-.55, -.25, -.80)), R @ hrot(-1, (.30, .86, .42), (.90, -.12, -.40))); k['hrot'] = hr; k['hands'] = (wrist(go((.215, .515, 1.135)), hr[0], 1), wrist(go((-.120, .640, 1.215)), hr[1], -1)); k['poles'] = ((1, -.35, -.75), (-1, -.30, -.85)); return k
B0, B1 = A(.325, -.055, 1.835), A(-.225, .335, 1.900); BL = float(np.linalg.norm(B1 - B0))
def boomline(t, T=7.): a = TAU * t / T; d = U(B1 - B0); m = (B0 + B1) / 2 + A(.018 * sin(a - .5), .010 * sin(a), .012 * sin(2 * a)); d = E(.085 * sin(a), 0, 0) @ rot(np.cross(d, (0, 0, 1)), .050 * sin(a + 1.2) + .012 * sin(3 * a)) @ d; return m, d
def boom(t, T=7.):
    a = TAU * t / T; m, d = boomline(t, T); n = U(np.cross(d, (0, 0, 1))); u = U(np.cross(n, d)); br = sin(2 * a); hr = []
    for s in (1, -1): q = n * s; hr.append(hrot(s, u * .80 - q * .10 * 0 + q * .60, u * .60 - q * .80))
    k = dict(P=P0 + A(.012 * sin(a), .004 * cos(a), -.004), pelvis=E(-.10 + .03 * sin(a), -.03, -.035 * sin(a)), chest=E(-.30 + .06 * sin(a), -.055 - .010 * br, .025 * sin(a + .4)), head=E(.12 + .09 * sin(a - .3), -.14 + .03 * sin(a + 1), .03 * sin(a)), clav=((.52 + .012 * br, .02), (.50 + .012 * br, .10)), feet=(A(.175, -.15, .09), A(-.160, .17, .09)), ftoe=((.45, 1, 0), (-.10, 1, 0)), curl=((1.18, 1.20), (1.18, 1.20)), thumb=(.75, .75), hrot=hr, poles=((1, -.10, -.30), (-1, .25, -.35)))
    k['hands'] = (wrist(m - d * BL / 2, hr[0], 1), wrist(m + d * BL / 2, hr[1], -1)); return k
def guide(t, T=8.):
    a = TAU * t / T; br = sin(2 * a); K = lambda *v: keys(t, T, v)
    g = lambda dt: keys(t - dt, T, [(0., (.235, .340, 1.150)), (.85, (.315, .255, 1.700)), (1.32, (.300, .330, 1.500)), (1.80, (.325, .240, 1.735)), (2.25, (.322, .245, 1.715)), (3.05, (.300, .390, 1.060)), (3.50, (.295, .400, 1.220)), (3.98, (.305, .380, 1.015)), (4.35, (.303, .383, 1.030)), (5.05, (.205, .500, 1.475)), (6.45, (.205, .490, 1.470)), (7.40, (.240, .350, 1.160))]); L = g(.07)
    H_ = lambda s: (lambda up, dn, md, st, n, w: [(0., n), (.85, up), (2.20, up), (2.62, md), (3.05, dn), (4.35, dn), (5.00, st), (6.45, st), (7.40, n)])(*(hrot(s, A(s, 1, 1) * d_, A(s, 1, 1) * p_) for d_, p_ in ((A(.05, .12, 1), A(-.30, -1, .10)), (A(-.05, 1, -.18), A(-.12, -.2, -1)), (A(-.05, .80, .45), A(-1, -.05, 0)), (A(-.06, .08, 1), A(-.10, 1, -.06)), (A(-.12, .86, .34), A(-.72, -.24, -.62)), (A(0, 1, 0), A(0, 0, -1)))))
    d = lambda dt, s: rkeys(t - dt, T, H_(s))
    up = K((0., 0.), (.85, 1.), (2.25, 1.), (3.05, -.75), (4.35, -.75), (5.05, 0.), (6.45, 0.)); st = K((0., 0.), (4.35, 0.), (5.05, 1.), (6.45, 1.), (7.4, 0.)); H = g(0.); lift = lambda z: .06 + .42 * sst(z, 1.25, 1.75); c = (.10 + .28 * (1 - st) * (1 - abs(up)), .12 + .26 * (1 - st))
    k = dict(P=P0 + A(.010 * sin(a), -.006 * up + .012 * st, .006 - .012 * (up < 0) * up * up), pelvis=E(.03 * sin(a), .02 + .02 * st, -.02 * sin(a)), chest=E(.04 * sin(a), .035 - .070 * up - .008 * br + .03 * st, 0), head=E(.05 * sin(a), .02 - .24 * max(up, 0) + .22 * max(-up, 0) - .02 * st, .0), clav=((lift(H[2]), .08 + .06 * st), (lift(L[2]), .08 + .06 * st)), feet=FEET, ftoe=FT, hrot=(d(0., 1), d(.07, -1)), hands=(H, L * A(-1, 1, 1) + A(-.012, .010, -.012)), curl=(c, c), thumb=(-.05, -.05), poles=((.85, -.55, -.75), (-.85, -.55, -.75))); return k
def wavearm(t, T=2.5):
    k = idle(0.); u = bump(t, .0, .70, 1.62, 2.5); w = sin(TAU * (t - .56) / .48) * bump(t, .46, .74, 1.42, 1.80); h0 = k['hands'][0]; h1 = A(.400 + .060 * w, .205, 1.570 - .010 * abs(w)); mid = A(.050, .060, 0) * sin(np.pi * u); k['hands'] = (h0 * (1 - u) + h1 * u + mid, k['hands'][1])
    k['poles'] = (tuple(A(.55, -1, -.1) * (1 - u) + A(.62, -.55, -1.1) * u), k['poles'][1]); k['clav'] = ((k['clav'][0][0] + .24 * u, .05 * u), k['clav'][1]); k['curl'] = ((k['curl'][0][0] * (1 - u) + .02 * u, k['curl'][0][1] * (1 - u) + .08 * u), k['curl'][1]); k['head'] = k['head'] @ E(-.12 * u, -.06 * u, .055 * u); k['chest'] = k['chest'] @ E(-.05 * u, -.02 * u, -.035 * u); return k, u, w
def fore(k): return solve(**k)[0][IDX['forearm_R']]
def wave(t, T=2.5):
    """кисть живёт в осях предплечья: от спокойной к раскрытой ладони, без лишних оборотов"""
    k, u, w = wavearm(t); R0_ = k['hrot'][0]
    if not hasattr(wave, 'L'): k1 = wavearm(1.16)[0]; k1['hands'] = (A(.400, .205, 1.570), k1['hands'][1]); wave.L = fore(wavearm(0.)[0]).T @ R0_, fore(k1).T @ hrot(1, (.12, .10, 1.), (-.14, 1., -.05))
    k['hrot'] = (rot((0, 1, 0), .34 * w) @ fore(k) @ slerp(*wave.L, u), k['hrot'][1]); return k
CLIPS = {'idle': (idle, 7., True), 'walk': (walk, WT, True), 'type': (type_, 8., True), 'camera': (camera, 8., True), 'boom': (boom, 7., True), 'guide': (guide, 8., True), 'wave': (wave, 2.5, False)}
# точки крепления: имя -> (родитель, место в покое, поворот в покое). Реквизит вешается с нулевым сдвигом
def sockets():
    S = {}; Q, X = solve(**type_(0.)); i = IDX['pelvis']; S['socket_lap'] = ('pelvis', Q[i].T @ (LAP - X[i]) + R0[i], Q[i].T @ LAPR)
    m, d = boomline(0.); Q, X = solve(**boom(0.)); i = IDX['hand_R']; n = U(np.cross(d, (0, 0, 1))); S['socket_boom'] = ('hand_R', Q[i].T @ (m - d * BL / 2 - X[i]) + R0[i], Q[i].T @ np.stack([n, d, np.cross(n, d)], 1)); return S
def frames(name): f, T, loop = CLIPS[name]; n = int(round(T * FPS)); return [solve(**f(i / FPS)) for i in range(n + 1)], loop
