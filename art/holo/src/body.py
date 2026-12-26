"""Герой сайта: тело из функций расстояния, настоящие горизонтальные сечения, твёрдые наушники. Без Blender.
python3.13 body.py [позы ...]: cache/<поза>.npz и набросок probe/clay.png (силуэт чёрным, глина спереди, три четверти, сбоку).
Метры, ноги в нуле, человек смотрит вдоль +Y, справа от него +X."""
import sys, os, time, numpy as np, openvdb as vdb, OpenImageIO as oiio
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bust
V = .0055
A = lambda *p: np.array(p, float)
U = lambda v: np.asarray(v, float) / (np.linalg.norm(v) + 1e-9)
def rz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
def frame(up, fwd): z = U(up); x = U(np.cross(fwd, z)); return np.stack([x, np.cross(z, x), z], 1)   # столбцы: вправо, вперёд, вверх
def ik(a, t, l1, l2, pole):
    a, t = np.asarray(a, float), np.asarray(t, float); d = t - a; L = np.linalg.norm(d); m = (l1 + l2) * .998
    if L > m: t = a + d / L * m; d = t - a; L = m
    n = d / L; x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = np.sqrt(max(l1 * l1 - x * x, 0)); p = np.asarray(pole, float); p = U(p - n * np.dot(p, n)); return a + n * x + p * h, t
sst = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

class Field:
    def __init__(s, lo, hi, v=V): s.v = v; s.lo = np.array(lo, float); s.n = np.ceil((np.array(hi) - s.lo) / v).astype(int); s.d = np.full(s.n, 1., np.float32)
    def like(s): q = Field.__new__(Field); q.lo, q.n, q.v = s.lo, s.n, s.v; q.d = np.full(s.n, 1., np.float32); return q
    def block(s, lo, hi, m=.07):
        i0 = np.clip(((np.asarray(lo) - m - s.lo) / s.v).astype(int), 0, s.n); i1 = np.clip(((np.asarray(hi) + m - s.lo) / s.v).astype(int) + 1, 0, s.n)
        return tuple(slice(a, b) for a, b in zip(i0, i1)), np.meshgrid(*[np.arange(a, b) * s.v + o for a, b, o in zip(i0, i1, s.lo)], indexing='ij', sparse=True)
    def mix(s, sl, d, k): o = s.d[sl]; h = np.clip(.5 + .5 * (o - d) / k, 0, 1); s.d[sl] = (o * (1 - h) + d * h - k * h * (1 - h)).astype(np.float32)
    def cone(s, a, b, ra, rb, k=.03, flat=None, sq=1.):
        a, b = np.asarray(a, float), np.asarray(b, float); r = max(ra, rb); sl, g = s.block(np.minimum(a, b) - r, np.maximum(a, b) + r); q = [g[i] - a[i] for i in range(3)]; e = b - a; t = np.clip((q[0] * e[0] + q[1] * e[1] + q[2] * e[2]) / (e @ e + 1e-12), 0, 1); w = [q[i] - t * e[i] for i in range(3)]; d2 = w[0] ** 2 + w[1] ** 2 + w[2] ** 2
        if flat is not None: f = U(flat); c = w[0] * f[0] + w[1] * f[1] + w[2] * f[2]; d2 = d2 + c * c * (1 / sq ** 2 - 1)
        s.mix(sl, np.sqrt(d2) - (ra + (rb - ra) * t), k)
    def loc(s, g, c, R): q = [g[i] - c[i] for i in range(3)]; return [q[0] * R[0, i] + q[1] * R[1, i] + q[2] * R[2, i] for i in range(3)]
    def ell(s, c, R, r, k=.03):
        c = np.asarray(c, float); r = np.asarray(r, float); m = r.max(); sl, g = s.block(c - m, c + m); l = s.loc(g, c, R); k0 = np.sqrt(sum((l[i] / r[i]) ** 2 for i in range(3))); k1 = np.sqrt(sum((l[i] / r[i] ** 2) ** 2 for i in range(3))) + 1e-9; s.mix(sl, k0 * (k0 - 1) / k1, k)
    def torus(s, c, R, rad, r, k=.01, zs=1., ex=1.):
        c = np.asarray(c, float); m = rad * max(1, ex) + r; sl, g = s.block(c - m, c + m); l = s.loc(g, c, R); s.mix(sl, np.sqrt((np.sqrt((l[0] / ex) ** 2 + l[1] ** 2) - rad) ** 2 + (l[2] / zs) ** 2) - r, k)
    def folds(s, c, ax, inner, size, lam, amp, seed):
        """складки: волна вдоль конечности, сильнее на стороне сгиба, гаснет от сустава"""
        c = np.asarray(c, float); ax = U(ax); inner = np.asarray(inner, float); inner = U(inner - ax * (inner @ ax)); sd = np.cross(ax, inner); sl, g = s.block(c - size * 1.7, c + size * 1.7, 0); q = [g[i] - c[i] for i in range(3)]; dt = lambda v: q[0] * v[0] + q[1] * v[1] + q[2] * v[2]; t, i_, w = dt(ax), dt(inner), dt(sd); an = np.arctan2(w, i_); rs = np.random.RandomState(seed); p = rs.uniform(0, 6.28, 3); r2 = (t * t + i_ * i_ * .6 + w * w * .6) / size ** 2
        s.d[sl] += (-amp * np.exp(-r2 * 1.3) * (.45 + .55 * np.cos(an)) * ((lambda w: 1.5 * (.45 - np.abs(np.sin(w / 2)) ** .8) * 1.5)(t * 6.283 / lam + 2.6 * np.sin(an + p[1]) + p[0] + 3.2 * t / size) + .75 * (.45 - np.abs(np.sin(t * 3.1416 / lam * 1.37 - 2.4 * np.sin(an + p[2]) + p[1])) ** .8))).astype(np.float32)
    def noise(s, scale, seed, amp):
        rs = np.random.RandomState(seed); out = 0; ax = [np.arange(n) * V + o for n, o in zip(s.n, s.lo)]
        for _ in range(7): w = rs.normal(size=3) * scale; c = [np.exp(1j * w[i] * ax[i]).astype(np.complex64) for i in range(3)]; out = out + ((c[0][:, None, None] * c[1][None, :, None]) * c[2][None, None, :] * np.exp(1j * rs.uniform(0, 6.28))).real
        s.d += (out / 3.6 * amp).astype(np.float32)
    def at(s, p):
        q = np.clip((p - s.lo) / s.v, 0, s.n - 1.001); i = q.astype(int); f = q - i; o = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): o = o + s.d[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
        return o

def hand(G, wr, d, th, pal, cu):
    """Кисть 19 см: ладонь с подушечками, пальцы разной длины веером, сгиб растёт к мизинцу, большой напротив."""
    G.cone(wr - d * .035, wr + d * .014, .0265, .0270, .010, flat=pal, sq=.76); G.cone(wr + d * .012, wr + d * .080, .0300, .0400, .012, flat=pal, sq=.34); G.cone(wr + d * .016 + th * .018 + pal * .007, wr + d * .058 + th * .026 + pal * .008, .0155, .0125, .010); G.cone(wr + d * .018 - th * .022 + pal * .006, wr + d * .066 - th * .027 + pal * .004, .0130, .0110, .010)
    for i, (off, base, ln, r) in enumerate(((.0285, .093, .90, .0090), (.0095, .098, 1.0, .0093), (-.0095, .094, .94, .0089), (-.0275, .085, .74, .0079))):   # указательный, средний, безымянный, мизинец
        o = wr + d * base + th * off; dd = U(d + th * off * 2.6 * (1 - .8 * min(1, cu))); a = cu * (.62 + .13 * i) + .05 * i; k = 0
        for L_, r0, r1, m in ((.044, 1.04, .96, 1.), (.027, .98, .90, 1.15), (.0215, .90, .74, .62)): k += a * m; e = o + (dd * np.cos(k) + pal * np.sin(k)) * L_ * ln; G.cone(o, e, r * r0, r * r1, .0035); o = e
        G.cone(wr + d * (base - .035) + th * off * .9, wr + d * base + th * off, .0100, r * 1.06, .008)
    o = wr + d * .026 + th * .024 + pal * .008; k1 = o + U(d * .72 + th * .62 + pal * (.30 + .5 * cu)) * .042; k2 = k1 + U(d * (1 - .25 * cu) + th * (.28 - .62 * cu) + pal * (.18 + .42 * cu)) * .031; G.cone(o, k1, .0150, .0112, .010); G.cone(k1, k2, .0112, .0102, .004); G.cone(k2, k2 + U(d * (1 - .1 * cu) + th * (.10 - .75 * cu) + pal * (.12 + .25 * cu)) * .023, .0102, .0078, .003)

NL, HD = [.205], [0.]
def body(P=(0, 0, .94), yaw=0, up1=(0, 0, 1), up2=(0, .04, 1), syaw=0, sroll=0, tilt=0., head=(0, 1, 0), hroll=0., neck=None, RH=(.25, .05, .85), LH=(-.25, .05, .85), Rp=(.5, -1, -.2), Lp=(-.5, -1, -.2), Rd=None, Ld=None, Rpal=None, Lpal=None, curl=(.6, .6),
         RF=(.12, 0, .09), LF=(-.12, 0, .09), Rt=(.18, 1, 0), Lt=(-.18, 1, 0), Rk=None, Lk=None, seed=1, pad=.35, **_):
    P = A(*P); Rm = rz(yaw); fw = Rm @ A(0, 1, 0); rt = Rm @ A(np.cos(tilt), 0, np.sin(tilt)); RHip, LHip = P + rt * .094 - A(0, 0, .015), P - rt * .094 - A(0, 0, .015); u1, u2 = U(up1), U(up2)
    C = P + u1 * .27; N = C + u2 * .27; sR = rz(yaw + syaw); sx = sR @ A(np.cos(sroll), 0, np.sin(sroll)); sf = U(np.cross(u2, sx)); sx = U(np.cross(sf, u2)); RS, LS = N + sx * .166 - u2 * .064, N - sx * .166 - u2 * .064
    hd = U(head); nk = U(neck) if neck is not None else U(u2 + hd * .28); HC = N + nk * NL[0]; HR = frame(U(nk + u2 * .5 - hd * (hd @ nk) * .9), hd); HR = frame(np.cross(np.cross(hd, HR[:, 2]), hd), hd)
    if hroll: HR = np.stack([HR[:, 0] * np.cos(hroll) + HR[:, 2] * np.sin(hroll), HR[:, 1], HR[:, 2] * np.cos(hroll) - HR[:, 0] * np.sin(hroll)], 1)
    RE, RW = ik(RS, RH, .295, .262, Rp); LE, LW = ik(LS, LH, .295, .262, Lp); kp = lambda t: U(t) + A(0, 0, .15); RK, RA = ik(RHip, RF, .435, .43, Rk if Rk is not None else kp(Rt)); LK, LA = ik(LHip, LF, .435, .43, Lk if Lk is not None else kp(Lt))
    pts = np.array([P, C, N, HC + hd * .1, HC + nk * .15, RS, LS, RE, LE, RW, LW, RK, LK, RA, LA]); F = Field(pts.min(0) - pad * .72, pts.max(0) + pad * .72)
    # ---- свободные брюки: прямая штанина, напуск на кроссовок
    for q, (hip, kn, an, t) in enumerate(((RHip, RK, RA, Rt), (LHip, LK, LA, Lt))):
        a1, a2 = U(kn - hip), U(an - kn); bend = 1 - a1 @ a2; back = U(a2 - a1 * (a1 @ a2)) if bend > .02 else -U(t)
        F.cone(hip, hip * .45 + kn * .55, .099, .081, .05); F.cone(hip * .45 + kn * .55, kn, .081, .069, .035); F.cone(kn, kn * .5 + an * .5, .069, .067, .03); F.cone(kn * .5 + an * .5, an + a2 * .010, .067, .074, .02)
        if bend > .35: F.cone(hip * .35 + kn * .65, kn, .078, .073, .05); F.cone(kn, kn * .62 + an * .38, .073, .071, .05)
        F.folds(kn + back * .035, a1 + a2, back + rt * (.6 if q else -.6), .12, .047, .0026 + .0044 * min(1, bend * 1.6), seed + q); F.folds(an - a2 * .045, a2, -U(t) + rt * (.9 if q else -.9), .075, .040, .0062, seed + 4 + q); F.folds(hip + a1 * .05 + fw * .05, a1 + rt * (.5 if q == 0 else -.5), fw, .11, .046, .0045, seed + 8 + q)
    F.ell(P - fw * .022 - u1 * .01, frame(u1, fw), (.172, .128, .125), .05); F.noise(17, seed, .0042)
    leg = F.d; S = F.like()
    # ---- кроссовки: толстая подошва, носок, задник, язычок
    for an, t in ((RA, Rt), (LA, Lt)):
        t = U(t); fR = frame(np.cross(np.cross(t, A(0, 0, 1)), t), t); up = fR[:, 2]; q = an - up * .030; sd = fR[:, 0]
        S.cone(q - t * .058 + up * .004, q + t * .045 + up * .006, .043, .044, .012); S.cone(q + t * .045 - up * .004, q + t * .150 - up * .020, .042, .033, .035); S.ell(q + t * .150 - up * .018, fR, (.046, .050, .036), .014); S.cone(q + t * .01 + up * .03, q + t * .055 + up * .028, .030, .026, .018); S.cone(q - t * .092 + up * .012, q - t * .088 - up * .02, .016, .020, .012)
        so = q - up * .046; T_ = S.like(); T_.cone(so - t * .072, so + t * .060, .048, .049, .004, flat=up, sq=.46); T_.cone(so + t * .060, so + t * .160 + up * .003, .049, .048, .012, flat=up, sq=.42); S.d = np.minimum(S.d, T_.d)
    # ---- худи: свободное тело, резинка внизу и на манжетах, карман, капюшон на спине
    J = F.like(); hem = P - u1 * .105
    J.cone(P - u1 * .025, P * .45 + C * .55, .157, .152, .05, flat=fw, sq=.76); J.cone(P * .45 + C * .55, C + u2 * .06, .152, .160, .05, flat=sf, sq=.76); J.cone(C + u2 * .06, N - u2 * .10, .160, .142, .07, flat=sf, sq=.78); J.cone(RS - sx * .05, LS + sx * .05, .066, .066, .07, flat=sf, sq=1.); J.cone(N - u2 * .055, N + nk * .02, .088, .066, .06); J.ell(C + u2 * .10 + sf * .032, frame(u2, sf), (.136, .080, .13), .06)
    J.cone(P - u1 * .16, P - u1 * .062, .146, .147, .008, flat=fw, sq=.80); J.noise(16, seed + 9, .0055)
    ax = np.meshgrid(*[np.arange(n) * V + o for n, o in zip(F.n, F.lo)], indexing='ij', sparse=True); dt = lambda v, c: (ax[0] - c[0]) * v[0] + (ax[1] - c[1]) * v[1] + (ax[2] - c[2]) * v[2]
    J.d = np.maximum(J.d, -dt(u1, hem)).astype(np.float32)               # низ срезаем до рукавов, чтобы не задеть опущенные руки
    for i, (s0, el, wr) in enumerate(((RS, RE, RW), (LS, LE, LW))):
        b1, b2 = U(el - s0), U(wr - el); bend = 1 - b1 @ b2; inn = U(b2 - b1 * (b1 @ b2)) if bend > .02 else sf
        J.cone(s0, el, .068, .056, .045); J.cone(el, wr - b2 * .060, .057, .049, .022); J.cone(wr - b2 * .050, wr - b2 * .010, .036, .034, .006)
        J.folds(el + inn * .015, b1 + b2, inn, .105, .036, .0052 + .0062 * min(1, bend * 1.3), seed + 20 + i); J.folds(wr - b2 * .085, b2, -inn, .075, .031, .0042, seed + 24 + i); J.folds(s0 + b1 * .06, b1 + sx * (.5 if i == 0 else -.5), sf, .10, .044, .0050, seed + 28 + i)
    for sg in (1, -1): J.folds(P + u1 * .02 + sx * .10 * sg + sf * .03, u1 + sx * .55 * sg, sf + sx * .8 * sg, .13, .046, .0050, seed + 33 + sg)
    J.noise(26, seed + 13, .0022)
    pk = P + u1 * .045; zx, zu, zf = dt(sx, pk), dt(u1, pk), dt(sf, pk); w = .142 - np.maximum(zu, 0) * .75; J.d -= (sst(w - np.abs(zx), 0, .006) * sst(.075 - np.abs(zu), 0, .006) * (zf > .05) * .0125).astype(np.float32)   # карман-кенгуру
    hb = N - sf * .088 - u2 * .045; hR = frame(U(u2 + sf * .25), sf); Hd = F.like(); Hd.ell(hb - u2 * .015, hR, (.122, .060, .118), .02); Hd.torus(N + nk * (.030 - HD[0]) - sf * .036, frame(U(nk - sf * .55), sf), .084, .034, .040, 1.25, 1.12)
    for sg in (1, -1):                                                  # края капюшона сходятся на груди углом
        a0, a1, a2 = N + sx * .092 * sg + sf * .000 + u2 * .012, N + sx * .058 * sg + sf * .070 - u2 * .040, N + sx * .016 * sg + sf * .108 - u2 * .118; Hd.cone(a0, a1, .034, .029, .015); Hd.cone(a1, a2, .029, .017, .012)
    Hd.folds(hb - u2 * .03 - sf * .03, u2, -sf, .12, .050, .0085, seed + 40); h = np.clip(.5 + .5 * (J.d - Hd.d) / .012, 0, 1); J.d = (J.d * (1 - h) + Hd.d * h - .012 * h * (1 - h)).astype(np.float32)
    nt = F.like(); nt.cone(N + sf * .080 + u2 * .060, N + sf * .128 - u2 * (.042 if bust.OPEN else .030), *((.052, .016, .004) if bust.OPEN else (.034, .010, .010))); J.d = np.maximum(J.d, -nt.d)      # вырез: внутри видна шея
    F.d = np.minimum(np.minimum(leg, S.d), J.d)
    # ---- шея и голова: рельеф из бюста «Альбома»
    nohead = F.like(); nohead.d = F.d.copy(); H = F.like(); H.cone(N - nk * .02, HC - HR[:, 2] * .055 - hd * .012, .060, .057, .012); sl, g = H.block(HC - .17, HC + .17, 0); l = H.loc(g, HC, HR); q = np.stack(np.broadcast_arrays(-l[0] * 100, -l[1] * 100 + .8, l[2] * 100 + 11.8), -1); hh = bust.smin(bust.head(q), bust.hair(q), .5) / 100; H.mix(sl, hh, .012); F.d = np.minimum(F.d, H.d)
    # ---- кисти: ладонь клином, четыре пальца по три фаланги, большой
    hands = []
    for wr, el, dr, pl, cu, side in ((RW, RE, Rd, Rpal, curl[0], 1), (LW, LE, Ld, Lpal, curl[1], -1)):
        d = U(dr) if dr is not None else U(wr - el)
        if pl is not None: pal = U(np.asarray(pl, float) - d * (np.asarray(pl, float) @ d)); n = np.cross(d, pal)
        else:
            n = np.cross(d, A(0, 0, 1)); n = U(n) if np.linalg.norm(n) > .2 else rt; pal = U(np.cross(n, d)); pal = -pal if pal[2] > 0 else pal
        th = n * (1 if side * (n @ rt) < 0 else -1); G = Field(wr + d * .07 - .135, wr + d * .07 + .135, .0022); hand(G, wr, d, th, pal, cu); hands.append(G); G = F.like(); hand(G, wr, d, th, pal, cu); F.d = np.minimum(F.d, G.d)
    cords = []                                                          # шнурки капюшона: лежат на груди, один длиннее
    for sg, L_ in ((1, .17), (-1, .145)):
        c = []
        for t in np.linspace(0, 1, 12):
            o = N + sf * .30 + sx * sg * (.020 + .016 * t) - u2 * (.098 + L_ * t); r = np.linspace(0, .30, 120); dd = F.at(o[None] - sf[None] * r[:, None]); k = np.argmax(dd < .004); c.append(o - sf * (r[k] if dd[k] < .004 else .2))
        cords.append(np.array(c))
    return F, dict(RW=RW, LW=LW, HC=HC, N=N, P=P, RE=RE, LE=LE, RA=RA, LA=LA, HR=HR, bent=np.array([q for h_, k_, a_ in ((RHip, RK, RA), (LHip, LK, LA)) if 1 - U(k_ - h_) @ U(a_ - k_) > .45 for q in (h_ * .5 + k_ * .5, k_, h_)]).reshape(-1, 3)), cords, nohead, (N - nk * .02, HC - HR[:, 2] * .055 - hd * .012), hands

# ------------------------------------------------------------------ сечения
def contour(F, x, y): return bust.contour(F, x, y)
def grad(F, p, e=.006): return np.stack([F.at(p + A(*(e * np.eye(3)[i]))) - F.at(p - A(*(e * np.eye(3)[i]))) for i in range(3)], -1)
def slices(F, pitch, step, seed, half=True, FA=None, e=.006, least=13):
    """Горизонтальные сечения. Чётные строки основные, между ними полустроки: они видны только на свету."""
    rs = np.random.RandomState(seed); x, y = [np.arange(F.n[i]) * F.v + F.lo[i] for i in (0, 1)]; dz = pitch / (2 if half else 1); out = []
    for i in range(max(0, int((F.lo[2] - .006) / dz)), int((F.lo[2] + F.n[2] * F.v - .006) / dz)):
        z = .006 + i * dz; q = (z - F.lo[2]) / F.v; k = int(q)
        if k < 0 or k + 1 >= F.n[2]: continue
        G = F.d[:, :, k] * (1 - q + k) + F.d[:, :, k + 1] * (q - k); G = np.where(G == 0, 1e-6, G)
        if (G < 0).sum() < 3: continue
        for c in contour(G, x, y):
            p = bust.even(c, step)
            if len(p) < least and len(c) < 9: continue
            p = np.c_[bust.soft(p, 2), np.full(len(p), z)]; g = grad(F, p, e); g /= np.linalg.norm(g, axis=1)[:, None] + 1e-9; ao = np.clip(sum(np.clip((FA or F).at(p + g * d) / d, 0, 1) * w for d, w in ((.02, .25), (.05, .30), (.10, .25), (.17, .20))), 0, 1)
            out.append((p, g, ao, i, bool(half and i % 2)))
    return out
def headlines(F, nk, HC, HR, pitch, step, i0, half=True, fine=1., thin=1.):
    """Голова и шея: сечения прямо из функции бюста на сетке 2 мм, чтобы уцелели пряди, нос и губы."""
    def f(p):
        l = (p - HC) @ HR; q = np.stack([-l[..., 0] * 100, -l[..., 1] * 100 + .8, l[..., 2] * 100 + 11.8], -1); h = bust.smin(bust.head(q), bust.hair(q), .5) / 100; a, b = nk; e = b - a; t = np.clip((p - a) @ e / (e @ e), 0, 1); return bust.smin(h, np.linalg.norm(p - a - t[..., None] * e, axis=-1) - (.060 - .003 * t), .012)
    x, y = [np.arange(-.155, .155, .002) + HC[i] for i in (0, 1)]; dz = pitch * fine / (2 if half else 1); out = []
    for i in range(int((HC[2] - .20) / dz), int((HC[2] + .19) / dz)):
        z = .006 + i * dz; g = np.stack(np.meshgrid(x, y, [z], indexing='ij'), -1)[:, :, 0]; G = f(g)
        if (G < 0).sum() < 8: continue
        for c in bust.contour(np.where(G == 0, 1e-6, G), x, y):
            p = bust.even(c, step * .7)
            if len(p) < 10: continue
            p = np.c_[bust.soft(p, 1), np.full(len(p), z)]; e = np.eye(3) * .0018; n = np.stack([f(p + e[k]) - f(p - e[k]) for k in range(3)], -1); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9; ao = np.clip(sum(np.clip(F.at(p + n * d) / d, 0, 1) * w for d, w in ((.02, .25), (.05, .30), (.10, .25), (.17, .20))), 0, 1); out.append((p, n, ao, i, False, thin))
    return out
def shade8(F, p, g, elev=36.):
    """Доля ключевого света в точке для восьми направлений вокруг тела; сцена потом выбирает нужное по камере."""
    D = F.d; out = np.ones((len(p), 8), np.float32); q0 = p + g * .012
    for k in range(8):
        a = k * np.pi / 4; e = np.radians(elev); w = A(np.cos(a) * np.cos(e), np.sin(a) * np.cos(e), np.sin(e)); t, m = .010, np.ones(len(p)); go = np.nonzero(g @ w > -.15)[0]; m[g @ w <= -.15] = 0
        for _ in range(26):
            i = np.rint((q0[go] + w * t - F.lo) / F.v).astype(np.int32); ok = ((i >= 0) & (i < F.n)).all(1); go, i = go[ok], i[ok]
            if not len(go): break
            m[go] = np.minimum(m[go], D[i[:, 0], i[:, 1], i[:, 2]] / t * 7 + .35); go = go[m[go] > 0]; t *= 1.17
        out[:, k] = np.clip(m, 0, 1)
    return out
def pack(L, j, F, soft=False):
    """Только осевые линии: точка, нормаль тела, затенение, номер строки, полустрока, свет лица. Трубки строит holo2.py."""
    p = np.concatenate([q[0] for q in L]); hs = np.array([q[5] if len(q) > 5 else 1. for q in L], np.float32); g = np.concatenate([q[1] for q in L]); at = np.concatenate([np.c_[q[2], np.full(len(q[0]), q[3]), np.full(len(q[0]), float(q[4])), np.zeros(len(q[0]))] for q in L])
    for c in (j['HC'], j['RW'], j['LW']): at[np.linalg.norm(p - c, axis=1) < .150, 2] = 0        # лицо и кисти рисуют все строки
    l = (p - j['HC']) @ j['HR']; m = g @ j['HR']; face = sst(l[:, 1], -.01, .05) * sst(-l[:, 2], -.075, -.045) * sst(l[:, 2], -.155, -.12) * (np.abs(l[:, 0]) < .10) * (np.linalg.norm(p - j['HC'], axis=1) < .17)
    lit = lambda x, y, z: np.clip(m[:, 0] * x + m[:, 1] * y + m[:, 2] * z, 0, 1); at[:, 3] = face * ((.30 + .20 * lit(.45, .62, .62)) if soft else (lit(.62, .52, .58) ** 1.6 * .9 + lit(-.80, .35, .30) ** 2. * .45 + .10)); at[:, 0] = np.maximum(at[:, 0], face * (.55 + .45 * at[:, 0]))   # свой свет лица: глазницы, нос и скулы не тонут
    x, y, z = np.abs(l[:, 0]) * 100, -l[:, 1] * 100 + .8, l[:, 2] * 100 + 11.8; fr = sst(-y, 3.2, 5.); blob = lambda cx, cz, rx, rz: np.exp(-(((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2) ** 2) * fr
    near = (np.linalg.norm(p - j['HC'], axis=1) < .17) * (np.abs(l[:, 0]) < .085); tone = 1 - near * np.clip(.45 * np.exp(-((z - 10.28 - .10 * (x - 3.0) ** 2) / .16) ** 2) * (np.abs(x - 3.0) < 1.15) * fr + .30 * np.exp(-((z - 4.86) / .14) ** 2) * sst(1.9 - x, 0, .6) * fr, 0, .6)       # брови, глаза с бликом, ноздри, линия губ
    at = np.c_[at, tone, shade8(F, p, g)]
    return dict(p=p.astype(np.float32), b=g.astype(np.float16), a=at.astype(np.float16), l=np.array([len(q[0]) for q in L], np.int32), h=hs)
# ------------------------------------------------------------------ наушники, см в осях бюста
def lathe(prof, seg=48, ez=1.12): p = np.array(prof, float); a = np.arange(seg) * 2 * np.pi / seg; v = np.stack([np.repeat(p[:, 1][:, None], seg, 1), p[:, 0][:, None] * np.cos(a), p[:, 0][:, None] * np.sin(a) * ez], -1).reshape(-1, 3); I = np.arange(len(p) - 1)[:, None]; J_ = np.arange(seg)[None]; return v, np.stack([I * seg + J_, I * seg + (J_ + 1) % seg, (I + 1) * seg + (J_ + 1) % seg, (I + 1) * seg + J_], -1).reshape(-1, 4)
CUP, GRV = [(.001, 2.90)], []                                       # диск чашки с пятью кольцевыми дорожками, дальше ступень и скруглённый борт
for g_ in (.52, 1.14, 1.76, 2.38, 3.00): z_ = 2.90 - .035 * g_ ** 1.6; CUP += [(g_ - .15, z_), (g_ - .11, z_ - .26), (g_ + .11, z_ - .26), (g_ + .15, z_)]; GRV += [len(CUP) - 4, len(CUP) - 3, len(CUP) - 2]
CUP += [(3.34, 2.62), (3.46, 2.50), (3.54, 2.26), (3.66, 2.22), (3.80, 2.24), (4.14, 2.04), (4.42, 1.68), (4.55, 1.20), (4.58, .60), (4.56, .10), (4.46, -.12), (4.28, -.16)]
PAD = [(4.25, -.10), (4.52, -.32), (4.66, -.85), (4.52, -1.42), (4.05, -1.80), (3.35, -1.86), (2.75, -1.60), (2.55, -1.10), (.001, -1.10)]
def phones():
    v, f, m = [], [], []; o = 0; a7 = np.radians(7)
    def add(q, g, mi): nonlocal o; v.append(q); f.append(g + o); m.append(np.full(len(g), mi) if np.isscalar(mi) else mi); o += len(q)
    for sd in (-1, 1):
        for prof, mi in ((CUP, 0), (PAD, 1)):
            q, g = lathe(prof); q = np.c_[sd * (q[:, 0] * np.cos(a7) + q[:, 2] * np.sin(a7) + 9.0), q[:, 1] + .7, -q[:, 0] * np.sin(a7) + q[:, 2] * np.cos(a7) + 9.4]; add(q, g if sd > 0 else g[:, ::-1], np.where(np.isin(np.arange(len(g)) // 48, GRV), 3, 0) if mi == 0 else mi)
        # вилка держит чашку, ползунок уходит в дугу
        for y in (-1, 1): t = np.linspace(0, 1, 10); c = np.c_[sd * (11.35 - .35 * t), np.full(10, .7) + y * (3.9 - 3.1 * t ** 2.2), 10.2 + 5.2 * t]; add(*sweep(c, .26, .52, sd), 2)
    ph = np.linspace(-1.60, 1.60, 90)
    for rr, w, h, mi in ((12.32, 1.42, .34, 0), (11.78, 1.12, .30, 1)): c = np.c_[np.sin(ph) * rr * .83, np.full(90, .7), np.cos(ph) * rr + 13.6]; add(*sweep(c, h, w, 1), mi)
    return np.concatenate(v), np.concatenate(f), np.concatenate(m)
def sweep(c, h, w, sd, n=14):
    """лента со скруглёнными краями вдоль кривой; h: полутолщина, w: полуширина по Y"""
    t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; y = np.repeat(A(0, 1, 0)[None], len(c), 0); y = y - t * (t * y).sum(1)[:, None]; y /= np.linalg.norm(y, axis=1)[:, None]; u = np.cross(t, y); a = np.arange(n) * 2 * np.pi / n; sg = lambda x, p: np.sign(x) * np.abs(x) ** p
    v = c[:, None] + h * sg(np.sin(a), .8)[None, :, None] * u[:, None] + w * sg(np.cos(a), .55)[None, :, None] * y[:, None]; I = np.arange(len(c) - 1)[:, None]; J_ = np.arange(n)[None]; f = np.stack([I * n + J_, I * n + (J_ + 1) % n, (I + 1) * n + (J_ + 1) % n, (I + 1) * n + J_], -1).reshape(-1, 4); k = len(c); ex = np.vstack([v[0].mean(0), v[-1].mean(0)]); b = k * n
    cap = [[b, (j + 1) % n, j, j] for j in range(n)] + [[b + 1, (k - 1) * n + j, (k - 1) * n + (j + 1) % n, (k - 1) * n + (j + 1) % n] for j in range(n)]; return np.vstack([v.reshape(-1, 3), ex]), np.vstack([f, cap])

from poses import POSES
RING = {}
def profile(tag, total, turn, rho, wide, front, far_):
    """total: поворот лица от камеры вправо; turn: поворот плеч; rho: расстояние до шпинделя в метрах героя"""
    a = np.radians(total - turn); POSES[tag] = dict(P=(0, 0, .945), up1=(0, .02, 1), up2=(0, .07, 1), head=(-np.sin(a), np.cos(a), .19), neck=(-.10 * np.sin(a), .13, 1), hroll=0., sroll=-.02, RH=(.27, .06, .85), LH=(-.27, .06, .85), Rp=(.8, -1, -.2), Lp=(-.8, -1, -.2), RF=(.11, 0, .09), LF=(-.11, 0, .09), seed=17); RING[tag] = dict(rot=np.pi + np.radians(turn), rho=rho, wide=wide, front=front, far_=far_)
for t_, y_ in ((90, 38), (75, 30)): profile(f'd{t_}', t_, y_, 85 / 130., .78, .240, .32); profile(f'm{t_}', t_, y_, 101 / 208., .70, .205, .19)
def rings(F, HC, zc, pitch, step, seed=5, top=.165, R1=(.250, .285), waves=.0010, rot=0., rho=.654, wide=.85, front=.235, far_=.33):
    """Низ бюста: сечения груди перетекают в овал, потом в круги и ложатся волнами, как канавки. Возвращает строки ниже zc + top."""
    M = 70; x, y = [np.arange(-M, F.n[i] + M) * V + F.lo[i] for i in (0, 1)]; X, Y = np.meshgrid(x, y, indexing='ij'); lo = np.array([x[0], y[0]]); D = np.pad(np.minimum(F.d, .10), ((M, M), (M, M), (0, 0)), constant_values=.10); c = np.array([0, -.012]); dz = pitch / 2; out = []; i0 = int(np.ceil((zc - .006) / dz)); i1 = int((zc + top - .006) / dz) + 1
    for i in range(i0, i1):
        z = .006 + i * dz; h = np.clip((z - zc) / top, 0, 1); f = 1 - sst(h, .10, 1.); q = (max(z, zc + .02) - F.lo[2]) / V; k = int(q); G = D[:, :, k] * (1 - q + k) + D[:, :, k + 1] * (q - k)
        a, b = .238 + (R1[0] - .238) * (1 - h) ** 2 + (R1[1] - R1[0]) * (1 - h) ** 5, .138 + (R1[0] - .138) * (1 - h) ** 1.7 + (R1[1] - R1[0]) * (1 - h) ** 5; r = np.sqrt(((X - c[0]) / a) ** 2 + ((Y - c[1]) / b) ** 2); E = (r - 1) * min(a, b); g2 = f ** .8; G = G * (1 - g2) + E * g2
        L = [q_ for q_ in contour(np.where(G == 0, 1e-6, G), x, y) if len(q_) > 60]
        for c_ in L:
            p = bust.soft(bust.even(c_, step), 3); th = np.arctan2(p[:, 1] - c[1], p[:, 0]); wv = sum(np.sin(th * w + p_ + i * d) * g for w, p_, d, g in ((9, 0, .45, .5), (17, 1, -.3, .35), (31, 2, .85, .22), (53, .5, 1.45, .13))); zz = zc + (z - zc) * (1 - .45 * f) + waves * wv * f * np.clip(h / .12, 0, 1)
            gx, gy = np.gradient(G, V); I = np.clip(((p - lo) / V).astype(int), 0, np.array(G.shape) - 1); n = np.c_[gx[I[:, 0], I[:, 1]], gy[I[:, 0], I[:, 1]], np.full(len(p), .25 + .55 * f)]; n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9; W = rz(rot)[:2, :2]; q2 = (p - c) @ W.T; u, v = q2[:, 0], q2[:, 1]; sp_ = f ** 1.8; um = np.abs(u).max(); s_ = u * (1 + sp_ * (wide * rho / um - 1)); d_ = np.where(v < 0, v * (1 + sp_ * (front / np.abs(v.min()) - 1)), v * (1 + sp_ * (far_ / np.abs(v.max()) - 1))); ph = s_ / rho; pol = np.c_[(rho + d_) * np.sin(ph), (rho + d_) * np.cos(ph) - rho]; w2 = f ** 1.2; q2 = np.c_[s_, d_] * (1 - w2) + pol * w2; p = bust.even(np.c_[q2 @ W, zz, n, np.abs(s_) / np.abs(s_).max()], step); n, tail, zz, p = p[:, 3:6], p[:, 6], p[:, 2], p[:, :2] + c
            n = n / (np.linalg.norm(n, axis=1)[:, None] + 1e-9); out.append((np.c_[p, zz], n, np.full(len(p), 1.), i, False, 1., f + 1e-4, (1 - .85 * f * tail ** 2.5) * ((1 - sst(f, .30, .62)) if i % 2 else (1 - sst(f, .66, .92)) if i % 4 == 2 else 1.)))
    return out
LEVELS = dict(c=(.0094, .0045))
def build(name):
    t0 = time.time(); NL[0], HD[0] = .217, .012; F, j, cords, F0, nk, hands = body(**POSES[name]); g = vdb.FloatGrid(4 * V); g.copyFromArray(np.clip(F.d, -4 * V, 4 * V)); g.transform = vdb.createLinearTransform(V); p, q = g.convertToQuads(-.0028); out = dict(sp=(p + F.lo).astype(np.float32), sq=q.astype(np.int32))
    zc = j['HC'][2] - .405
    for tag, (pt, st) in LEVELS.items():
        hf = tag != 'f'; L = slices(F0, pt, st, 5, hf, F) + headlines(F, nk, j['HC'], j['HR'], pt, st, 0, True, 1., .92)
        for G in hands: L += slices(G, pt, min(st * .5, .004), 5, hf, F, .0025, 7)
        if zc: L = [q for q in L if q[0][0, 2] > zc + .165] + rings(F, j['HC'], zc, pt, st, **RING[name])
        k_ = pack(L, j, F, tag in 'cn')
        k_['f'] = np.concatenate([np.full(len(q[0]), q[6] if len(q) > 6 else 0.) for q in L]).astype(np.float32); tl = np.concatenate([q[7] if len(q) > 7 else np.ones(len(q[0])) for q in L]); k_['a'][:, 4] = np.where(k_['f'] > 0, tl * (1 - .35 * k_['f']), k_['a'][:, 4]); k_['a'][:, 2] = 0; k_['a'][:, 4] *= np.where(k_['f'] > 0, 1, sst(F.at(k_['p'].astype(float)), -.0075, -.0035))      # строки под тканью и под шеей не видны
        out.update({tag + k: v for k, v in k_.items()})
    if zc:
        out['zc'] = np.array(zc); q = out['sq']; out['sq'] = q[(out['sp'][q][:, :, 2] > zc + .012).all(1)]; cords = [c[c[:, 2] > zc + .085] for c in cords]
    v, f, m = phones(); HR = j.pop('HR'); w = np.c_[-v[:, 0], .8 - v[:, 1], v[:, 2] - 11.8] / 100; w = j['HC'] + w @ HR.T; out.update(hp=w.astype(np.float32), hq=f[:, ::-1].astype(np.int32), hm=m.astype(np.int8), c0=cords[0].astype(np.float32), c1=cords[1].astype(np.float32), cc=np.array([j['HC'] + (np.array([-sg * 10.6, .1, -2.4]) / 100) @ HR.T for sg in (-1, 1)]), turn=np.array(RING[name]['rot'])); tmp = os.path.join(HERE, 'cache', '~' + name + '.npz'); np.savez(tmp, **out, **j); os.replace(tmp, tmp.replace('~', '')); print(name, F.n, 'оболочка', len(p), 'строки', len(out['cp']), round(time.time() - t0, 1), 'с', flush=True); return F, out

# ------------------------------------------------------------------ набросок: силуэт и глина
def view(F, turn, H=430, W=300, hp=None):
    c, s = np.cos(turn), np.sin(turn); mpp = 2.12 / H; cx = F.lo[:2] + F.n[:2] * V / 2; u = (np.arange(W) - W / 2) * mpp; z = np.arange(H) * mpp - .02; t = np.arange(-.75, .75, .008); dep = np.full((W, H), np.nan); K = ((z - F.lo[2]) / V).astype(int); ok = (K >= 0) & (K < F.n[2]); K = np.clip(K, 0, F.n[2] - 1)
    for a in t:                                                         # смотрим на человека спереди: луч идёт вдоль -Y тела
        x = cx[0] + c * -u - s * -a; y = cx[1] + s * -u + c * -a; i, j = ((x - F.lo[0]) / V).astype(int), ((y - F.lo[1]) / V).astype(int); g = (i >= 0) & (i < F.n[0]) & (j >= 0) & (j < F.n[1]); d = np.ones((W, H)); d[g] = F.d[i[g], j[g]][:, K]; hit = (d < 0) & ok[None] & np.isnan(dep); dep[hit] = a + d[hit]
    col = np.zeros((W, H))
    if hp is not None:
        q = np.vstack([hp, (hp + np.roll(hp, 1, 0)) / 2]) - np.r_[cx, 0]; uu = -(q[:, 0] * c + q[:, 1] * s); a = -(-q[:, 0] * s + q[:, 1] * c); i, k = (uu / mpp + W / 2).astype(int), ((q[:, 2] + .02) / mpp).astype(int); g = (i >= 0) & (i < W) & (k >= 0) & (k < H); i, k, a = i[g], k[g], a[g]; dd = np.where(np.isnan(dep[i, k]), 9, dep[i, k]); g = a < dd + .01; col[i[g], k[g]] = 1
    gx = np.gradient(dep, mpp, axis=0); gz = np.gradient(dep, mpp, axis=1); n = 1 / np.sqrt(1 + gx ** 2 + gz ** 2); sh = np.clip((-.55 * -gx * -1 + .60 * gz * 1 + .58) * n, 0, 1); sh = np.where(np.isnan(dep), np.nan, np.nan_to_num(sh) * .85 + .10); return sh.T[::-1], col.T[::-1]
def sheet(names, path):
    rows = []
    for n in names:
        F, o = build(n); T_ = []
        for k, a in enumerate((0, 0, .65, np.pi / 2, np.pi)):
            sh, col = view(F, a, hp=o['hp']); im = np.repeat(np.nan_to_num(sh, nan=.93)[..., None], 3, 2) if k else np.repeat(np.where(np.isnan(sh) & (col == 0), .93, .04)[..., None], 3, 2)
            if k: im = np.where(col[..., None] > 0, np.array([.95, .30, .16]), im)
            T_.append(im)
        rows.append(np.hstack(T_))
    while len(rows) % 2: rows.append(np.ones_like(rows[0]) * .93)
    im = np.vstack([np.hstack(rows[i:i + 2]) for i in range(0, len(rows), 2)]).astype(np.float32); w = oiio.ImageOutput.create(path); w.open(path, oiio.ImageSpec(im.shape[1], im.shape[0], 3, 'uint8')); w.write_image(im); w.close()
if __name__ == '__main__': sheet(sys.argv[1:] or list(POSES), os.path.join(HERE, 'probe', 'clay.png'))
