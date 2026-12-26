"""Скелет героя. В покое у всех костей нулевой поворот, поэтому кость это точка и поворот в осях мира.
Метры, Z вверх, лицом вдоль +Y, правая рука в +X. В GLB оси переводятся в Y вверх, лицом к +Z."""
import os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); CACHE = os.path.join(HERE, '..', 'cache')
A = lambda *p: np.array(p, float)
U = lambda v: np.asarray(v, float) / (np.linalg.norm(v) + 1e-12)
sst = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def frame(up, fwd): z = U(up); x = U(np.cross(fwd, z)); return np.stack([x, np.cross(z, x), z], 1)      # вправо, вперёд, вверх
def rot(ax, a): x, y, z = U(ax); c, s = np.cos(a), np.sin(a); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * K + (1 - c) * K @ K
def quat(R):
    t = np.trace(R)
    if t > 0: s = np.sqrt(t + 1) * 2; q = A((R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s, s / 4)
    else:
        i = int(np.argmax(np.diag(R))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(max(R[i, i] - R[j, j] - R[k, k] + 1, 1e-12)) * 2; q = np.zeros(4); q[i] = s / 4; q[3] = (R[k, j] - R[j, k]) / s; q[j] = (R[j, i] + R[i, j]) / s; q[k] = (R[k, i] + R[i, k]) / s
    return q / np.linalg.norm(q)
def mat(q): x, y, z, w = U(q); return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def slerp(Ra, Rb, t):
    q = quat(Ra.T @ Rb); q = -q if q[3] < 0 else q; a = 2 * np.arccos(np.clip(q[3], -1, 1)); n = np.linalg.norm(q[:3]); return Ra if n < 1e-9 else Ra @ rot(q[:3], a * t)
def twist(R, ax):
    """угол кручения вокруг оси ax"""
    q = quat(R); q = -q if q[3] < 0 else q; return 2 * np.arctan2(q[:3] @ U(ax), q[3])
J = np.load(os.path.join(CACHE, 'hi.npz')); L1, L2 = .295, .262
P0, N0, HC0 = J['P'], J['N'], J['HC']; HAND = {1: U(J['RW'] - J['RE']), -1: U(J['LW'] - J['LE'])}
BONES, REST = [], {}                                                     # имя, родитель; точка в покое
def bone(n, p, at): BONES.append((n, p)); REST[n] = np.asarray(at, float)
bone('pelvis', None, P0); bone('spine1', 'pelvis', P0 + A(0, .0, .085)); bone('spine2', 'spine1', P0 + A(0, .004, .205)); bone('spine3', 'spine2', P0 + A(0, .008, .335)); bone('neck', 'spine3', N0 + A(0, .002, .012)); bone('head', 'neck', HC0 + A(0, -.018, -.078))
HF, PAL, TH = {}, {}, {}
for s, S in ((1, '_R'), (-1, '_L')):
    sh = N0 + A(.166 * s, 0, -.064); el, wr = J['RE' if s > 0 else 'LE'], J['RW' if s > 0 else 'LW']; d = HAND[s]; n = U(np.cross(d, A(0, 0, 1))); pal = U(np.cross(n, d)); pal = -pal if pal[2] > 0 else pal; th = n * (1 if s * n[0] < 0 else -1); HF[s] = np.stack([d, pal, np.cross(d, pal)], 1); PAL[s], TH[s] = pal, th
    bone('clavicle' + S, 'spine3', N0 + A(.030 * s, .012, -.050)); bone('shoulder' + S, 'clavicle' + S, sh); bone('upperarm' + S, 'clavicle' + S, sh); bone('elbow' + S, 'upperarm' + S, el); bone('forearm' + S, 'upperarm' + S, el); bone('forearm_twist' + S, 'forearm' + S, el * .45 + wr * .55); bone('hand' + S, 'forearm' + S, wr)
    for g, (off, b) in (('index', (.019, .0955)), ('ring', (-.0185, .0895))): bone(g + '1' + S, 'hand' + S, wr + d * b + th * off); bone(g + '2' + S, g + '1' + S, wr + d * (b + (.042 if g == 'index' else .037)) + th * off * 1.25 + pal * .008)
    bone('thumb' + S, 'hand' + S, wr + d * .026 + th * .024 + pal * .008)
    hip = P0 + A(.094 * s, 0, -.015); an = J['RA' if s > 0 else 'LA']; t = U(A(.12 * s, 1, 0)); L = np.linalg.norm(an - hip); x = (.435 ** 2 - .43 ** 2 + L * L) / (2 * L); n = (an - hip) / L; pp = U(t + A(0, 0, .15)); pp = U(pp - n * (pp @ n)); kn = hip + n * x + pp * np.sqrt(max(.435 ** 2 - x * x, 0))
    bone('hip' + S, 'pelvis', hip); bone('thigh' + S, 'pelvis', hip); bone('knee' + S, 'thigh' + S, kn); bone('shin' + S, 'thigh' + S, kn); bone('foot' + S, 'shin' + S, an); bone('toe' + S, 'foot' + S, an + t * .098 - A(0, 0, .058))
NAMES = [b[0] for b in BONES]; PAR = [NAMES.index(b[1]) if b[1] else -1 for b in BONES]; IDX = {n: i for i, n in enumerate(NAMES)}; R0 = np.array([REST[n] for n in NAMES]); OFF = {n: REST[n] - (REST[p] if p else 0) for n, p in BONES}
dist = lambda a, b: float(np.linalg.norm(REST[a] - REST[b]))
def limb(a, t, l1, l2, pole):
    """Двухзвенная цепь: сустав посередине, достижимая цель, оси звеньев и ось шарнира."""
    d = t - a; L = np.linalg.norm(d); m = (l1 + l2) * .9985; n = d / (L + 1e-12); L = min(max(L, abs(l1 - l2) + .02), m); t = a + n * L; x = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = np.sqrt(max(l1 * l1 - x * x, 0)); p = np.asarray(pole, float); p = U(p - n * (p @ n)); k = a + n * x + p * h; return k, t, U(k - a), U(t - k), U(np.cross(n, p))
fr2 = lambda ax, hinge: np.stack([ax, U(hinge - ax * (hinge @ ax)), np.cross(ax, U(hinge - ax * (hinge @ ax)))], 1)
RARM, RLEG = {}, {}
for s, S in ((1, '_R'), (-1, '_L')):
    pole = A(.35 * s, -1, -.1); k, t, b1, b2, h = limb(REST['upperarm' + S], REST['hand' + S], dist('upperarm' + S, 'forearm' + S), dist('forearm' + S, 'hand' + S), pole); RARM[s] = (fr2(U(REST['forearm' + S] - REST['upperarm' + S]), h), fr2(U(REST['hand' + S] - REST['forearm' + S]), h))
    k, t, b1, b2, h = limb(REST['thigh' + S], REST['foot' + S], dist('thigh' + S, 'shin' + S), dist('shin' + S, 'foot' + S), U(A(.12 * s, 1, 0)) + A(0, 0, .15)); RLEG[s] = (fr2(U(REST['shin' + S] - REST['thigh' + S]), h), fr2(U(REST['foot' + S] - REST['shin' + S]), h))
FT0 = {s: frame(A(0, 0, 1), U(A(.12 * s, 1, 0))) for s in (1, -1)}
def solve(P, pelvis=np.eye(3), chest=np.eye(3), head=np.eye(3), neck=None, clav=((0, 0), (0, 0)), hands=None, poles=((.35, -1, -.1), (-.35, -1, -.1)), hrot=(None, None), feet=None, ftoe=((.12, 1, 0), (-.12, 1, 0)), kpole=(None, None), toe=(0, 0), curl=((0, 0), (0, 0)), fing=None, thumb=(0, 0), spine=(.30, .66)):
    """Все повороты в осях мира относительно покоя. hands, feet: цели запястий и щиколоток в мире; clav: подъём и вынос ключицы; curl: сгиб пальцев (первая фаланга, вторая); fing: добавка по группам (указательный, безымянный)."""
    Q, X = {}, {}; Q['pelvis'], X['pelvis'] = pelvis, np.asarray(P, float); at = lambda n, p: X[p] + Q[p] @ (REST[n] - REST[p])
    for n, p, k in (('spine1', 'pelvis', spine[0]), ('spine2', 'spine1', spine[1]), ('spine3', 'spine2', 1.)): X[n] = at(n, p); Q[n] = slerp(pelvis, chest, k)
    X['neck'] = at('neck', 'spine3'); Q['neck'] = slerp(chest, head, .5) if neck is None else neck; X['head'] = at('head', 'neck'); Q['head'] = head
    for i, (s, S) in enumerate(((1, '_R'), (-1, '_L'))):
        c, u, e, f, tw, hd = ('clavicle' + S, 'upperarm' + S, 'elbow' + S, 'forearm' + S, 'forearm_twist' + S, 'hand' + S); X[c] = at(c, 'spine3'); Q[c] = chest @ rot((0, 1, 0), -clav[i][0] * s) @ rot((0, 0, 1), clav[i][1] * s); X[u] = X['shoulder' + S] = at(u, c)
        k, t, b1, b2, h = limb(X[u], np.asarray(hands[i], float), dist(u, f), dist(f, hd), poles[i]); X[f] = X[e] = k; X[hd] = t; Q[u] = fr2(b1, h) @ RARM[s][0].T; Q[f] = fr2(b2, h) @ RARM[s][1].T; Q['shoulder' + S] = slerp(Q[c], Q[u], .5); Q[e] = slerp(Q[u], Q[f], .5)
        Q[hd] = Q[f] if hrot[i] is None else hrot[i]; a0 = RARM[s][1][:, 0]; tq = twist(Q[f].T @ Q[hd], a0); Q[tw] = Q[f] @ rot(a0, tq * .62); X[tw] = at(tw, f)
        for q, g in enumerate(('index', 'ring')): a, b = curl[i] if fing is None else (curl[i][0] + fing[i][q][0], curl[i][1] + fing[i][q][1]); ax = np.cross(HAND[s], PAL[s]); X[g + '1' + S] = at(g + '1' + S, hd); Q[g + '1' + S] = Q[hd] @ rot(ax, a); X[g + '2' + S] = at(g + '2' + S, g + '1' + S); Q[g + '2' + S] = Q[hd] @ rot(ax, a + b)
        X['thumb' + S] = at('thumb' + S, hd); Q['thumb' + S] = Q[hd] @ rot(HAND[s] * .55 * (1 if np.dot(np.cross(HAND[s], TH[s]), PAL[s]) > 0 else -1) + np.cross(HAND[s], PAL[s]) * .75, thumb[i])
        a, b, c_, d_, e_, g_ = ('hip' + S, 'thigh' + S, 'knee' + S, 'shin' + S, 'foot' + S, 'toe' + S); X[b] = X[a] = at(b, 'pelvis'); tt = U(ftoe[i]); kp = np.asarray(kpole[i], float) if kpole[i] is not None else tt + A(0, 0, .15); k, t, b1, b2, h = limb(X[b], np.asarray(feet[i], float), dist(b, d_), dist(d_, e_), kp); X[d_] = X[c_] = k; X[e_] = t
        Q[b] = fr2(b1, h) @ RLEG[s][0].T; Q[d_] = fr2(b2, h) @ RLEG[s][1].T; Q[a] = slerp(pelvis, Q[b], .5); Q[c_] = slerp(Q[b], Q[d_], .5); f1 = frame(np.cross(np.cross(tt, A(0, 0, 1)), tt), tt); Q[e_] = f1 @ FT0[s].T; X[g_] = at(g_, e_); Q[g_] = Q[e_] @ rot(FT0[s][:, 0], toe[i])
    return np.array([Q[n] for n in NAMES]), np.array([X[n] for n in NAMES])
def skin(p, W, Q, X, n=None):
    M = np.einsum('vb,bij->vij', W, Q); T = W @ (X - np.einsum('bij,bj->bi', Q, R0)); v = np.einsum('vij,vj->vi', M, p) + T
    if n is None: return v
    m = np.einsum('vij,vj->vi', M, n); return v, m / (np.linalg.norm(m, axis=1)[:, None] + 1e-9)
# ------------------------------------------------------------------ веса
def capsule(p, a, b, ra, rb): e = b - a; t = np.clip(((p - a) @ e) / (e @ e), 0, 1); return np.linalg.norm(p - a - t[:, None] * e, axis=1) - (ra + (rb - ra) * t)
def hat(u, e1, e2): c = sst(u, 0, e2); a = 1 - sst(u, -e1, 0); return a, 1 - a - c, c      # до сустава, полукость, после сустава
def weights(p):
    W = np.zeros((len(p), len(NAMES))); w = lambda n, v: W.__setitem__((slice(None), IDX[n]), W[:, IDX[n]] + v); z = p[:, 2]; R = lambda n: REST[n]
    # туловище по высоте
    lv = [('pelvis', None), ('spine1', R('spine1')[2] + .02), ('spine2', R('spine2')[2] + .02), ('spine3', R('spine3')[2] + .01)]; k = [sst(z, h - .075, h + .075) if h else np.ones(len(p)) for _, h in lv] + [np.zeros(len(p))]; T = {n: k[i] - k[i + 1] if i < 3 else k[i] for i, (n, _) in enumerate(lv)}
    # голова и шея: граница идёт под челюстью, капюшон остаётся на груди
    hc = R('head'); l = p - hc; ax = U(R('head') - R('neck')); tn = (p - R('neck')) @ ax; rad = np.linalg.norm((p - R('neck')) - tn[:, None] * ax, axis=1); L = dist('head', 'neck'); inn = 1 - sst(rad - .012 * (l[:, 1] > .03), .066, .086); up = sst(tn, -.035, .055) * inn; hd = np.maximum(sst(tn, L - .075, L + .005) * np.maximum(inn, sst(tn, L - .045, L - .015)), sst(np.linalg.norm(p - HC0 - A(0, .02, .01), axis=1), .165, .135) * sst(tn, L - .075, L - .035)); up = np.maximum(up, hd); trunk = 1 - up
    arm_all, leg_all = np.zeros(len(p)), np.zeros(len(p)); parts = []
    for s, S in ((1, '_R'), (-1, '_L')):
        sh, el, wr = R('upperarm' + S), R('forearm' + S), R('hand' + S); b1 = U(el - sh); b2 = U(wr - el); t = (p - sh) @ b1; dA = np.minimum(capsule(p, sh, el, .066, .057), capsule(p, el, wr + b2 * .2, .055, .05)); q = p.copy(); q[:, 1] /= .78; dT = np.minimum(capsule(q, A(0, 0, .80), A(0, 0, 1.27), .152, .150), capsule(q, A(0, 0, 1.27), A(0, 0, 1.40), .150, .125)); side = sst(p[:, 0] * s, .06, .11); near = sst(dT - dA, -.030, .035)
        m = side * near; a = m * sst(t, -.085, .075); cl = side * sst((p - R('clavicle' + S)) @ U(sh - R('clavicle' + S)), .02, .125) * sst(z, sh[2] - .13, sh[2] - .02) * (1 - a) * .85 * trunk; half = a * (1 - sst(t, .0, .125)); full = a - half
        u = (p - el) @ U(b1 + b2); e0, eh, e1 = hat(u, .058, .058); w('shoulder' + S, half); w('upperarm' + S, full * e0); w('elbow' + S, full * eh); fo = full * e1; L2_ = np.linalg.norm(wr - el); v = (p - el) @ b2; tw = sst(v, L2_ * .30, L2_ * .74); hn = sst(v, L2_ - .030, L2_ + .012); w('forearm' + S, fo * (1 - tw)); w('forearm_twist' + S, fo * (tw - tw * hn)); hh = fo * tw * hn
        d, pal, th = HAND[s], PAL[s], TH[s]; h_ = (p - wr) @ d; g_ = (p - wr) @ th; tb = (p - R('thumb' + S)); td = U(d * .74 + th * .60 + pal * .3); tt = tb @ td; tm = sst(tt, .002, .030) * sst(g_ - h_ * .30, .010, .022) * (1 - sst(h_, .082, .10)); f1 = sst(h_, .084, .102) * (1 - tm); f2 = sst(h_, .124, .144) * (1 - tm); ix = sst(g_, -.0035, .0035)
        w('hand' + S, hh * (1 - tm - f1)); w('thumb' + S, hh * tm); w('index1' + S, hh * (f1 - f2) * ix); w('ring1' + S, hh * (f1 - f2) * (1 - ix)); w('index2' + S, hh * f2 * ix); w('ring2' + S, hh * f2 * (1 - ix)); w('clavicle' + S, cl); arm_all += a + cl
        # нога: граница по паховой складке, низ худи держится за таз
        hp, kn, an = R('thigh' + S), R('shin' + S), R('foot' + S); c1, c2 = U(kn - hp), U(an - kn); t = (p - hp) @ c1; sd = sst(p[:, 0] * s, -.012, .012); coat = sst(z, .838, .846); lg = sd * sst(t, -.045, .13) * (1 - coat * .72) * (1 - sst(p[:, 0] * s, .27, .32)); hf = lg * (1 - sst(t, .03, .17)); fu = lg - hf; u = (p - kn) @ U(c1 + c2); e0, eh, e1 = hat(u, .070, .070); w('hip' + S, hf); w('thigh' + S, fu * e0); w('knee' + S, fu * eh); sn = fu * e1
        ft = np.maximum(sst(-(z - .118), -.018, .018), sst(-(z - .16), -.02, .02) * sst(np.linalg.norm((p - an)[:, :2], axis=1), .075, .10)); t0 = U(A(.12 * s, 1, 0)); to = ft * sst((p - R('toe' + S)) @ t0, -.022, .022); w('shin' + S, sn * (1 - ft)); w('foot' + S, sn * (ft - to)); w('toe' + S, sn * to); leg_all += lg
    rest = np.clip(1 - arm_all - leg_all, 0, 1); w('head', hd * rest); w('neck', (up - hd) * rest); body = trunk * rest
    for n in T: w(n, T[n] * body)
    return W / W.sum(1)[:, None]
def smooth(W, f, k, lam=.5):
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.vstack([e, e[:, ::-1]]); e = np.unique(e, axis=0); c = np.bincount(e[:, 0], minlength=len(W))[:, None]
    for _ in range(k): S = np.zeros_like(W); np.add.at(S, e[:, 0], W[e[:, 1]]); W = W * (1 - lam) + S / np.maximum(c, 1) * lam
    return W
def top4(W): i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w[w < .012] = 0; return i, w / w.sum(1)[:, None]
def lineheight(p, f, a=.17, b=.40, it=24):
    """Высота для строк: на теле это высота в покое, на руках она плавно переходит в длину вдоль руки, поэтому кольца идут поперёк рукава. У подмышки значение слегка сглажено по сетке."""
    h = p[:, 2].copy(); near = np.zeros(len(p), bool)
    for s, S in ((1, '_R'), (-1, '_L')):
        sh, wr = REST['upperarm' + S], REST['hand' + S]; ax = U(wr - sh); t = (p - sh) @ ax; q = p.copy(); q[:, 1] /= .78; dT = capsule(q, A(0, 0, .80), A(0, 0, 1.33), .152, .14); dA = capsule(p, sh, wr + ax * .2, .064, .05); arm = (p[:, 0] * s > .08) & (dT - dA > -.01); w = np.where(arm, sst(t, a, b), 0); h += w * (sh[2] - t - h); near |= (p[:, 0] * s > .09) & (t > .05) & (t < .34)
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.unique(np.vstack([e, e[:, ::-1]]), axis=0); w = 1 / np.maximum(np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1), .002); g = near[e[:, 0]]; e, w = e[g], w[g]; c = np.bincount(e[:, 0], w, len(p))
    for _ in range(it): h[near] = .5 * h[near] + .5 * np.bincount(e[:, 0], w * h[e[:, 1]], len(p))[near] / c[near]
    return h
