"""bust.glb: бюст в профиль, снизу сечения расходятся кругами по пластинке. Ноль на шпинделе, зритель со стороны +Z."""
import sys, os, numpy as np, openvdb as vdb
import body as B, bust; from mesh import Sdf, untangle, simplify, vertnormals, facenormals, ao, sst, HERE, CACHE; from rig import smooth, top4, rot, U; import phones, look; from gltf import Glb
A = lambda *v: np.array(v, float); VOX = .0036; TOP = .165; TAU = 2 * np.pi
def field():
    B.V = VOX; B.Field.__init__.__defaults__ = (VOX,); B.NL[0], B.HD[0] = .217, .012; bust.OPEN = False
    if 'd75' not in B.RING: B.profile('d75', 75, 30, 85 / 130, .78, .240, .32)
    F, j, cords, F0, nk, hands = B.body(**B.POSES['d75']); np.savez(os.path.join(CACHE, 'bust.npz'), d=F.d.astype(np.float16), lo=F.lo, N=j['N'], HC=j['HC'], HR=j['HR'])
def skirt(D, lo, zc, rows=27, m=144, R1=(.250, .285), waves=.0008, rot=0., rho=.654, wide=.85, front=.235, far_=.33):
    """та же форма, что у колец hero-v3, но ровной сеткой rows x m. Возвращает точки в осях пластинки, непрерывную координату линий, долю круга и спад к краям"""
    M = int(.35 / VOX); x, y = [np.arange(-M, D.shape[i] + M) * VOX + lo[i] for i in (0, 1)]; X, Y = np.meshgrid(x, y, indexing='ij'); c = A(0, -.012); P_ = np.pad(np.minimum(D, .10), ((M, M), (M, M), (0, 0)), constant_values=.10); W = B.rz(rot)[:2, :2]; out = []
    for h in np.linspace(1, 0, rows) ** 1.12:
        z = zc + h * TOP; f = 1 - sst(h, .10, 1.); q = (max(z, zc + .02) - lo[2]) / VOX; k = int(q); G = P_[:, :, k] * (1 - q + k) + P_[:, :, k + 1] * (q - k); a, b = .238 + (R1[0] - .238) * (1 - h) ** 2 + (R1[1] - R1[0]) * (1 - h) ** 5, .138 + (R1[0] - .138) * (1 - h) ** 1.7 + (R1[1] - R1[0]) * (1 - h) ** 5; r = np.sqrt(((X - c[0]) / a) ** 2 + ((Y - c[1]) / b) ** 2); g2 = f ** .8; G = G * (1 - g2) + (r - 1) * min(a, b) * g2
        L = [l for l in B.contour(np.where(G == 0, 1e-6, G), x, y) if len(l) > 60]; p = max(L, key=lambda l: np.ptp(l[:, 0]) + np.ptp(l[:, 1])); p = bust.soft(bust.even(p, .004), 3)[:, :2]; th = np.arctan2(p[:, 1] - c[1], p[:, 0]); i = (z - .006) / .0047; wv = sum(np.sin(th * w + p_ + i * d) * g for w, p_, d, g in ((9, 0, .45, .5), (17, 1, -.3, .35))); zz = h * TOP * (1 - .45 * f) + waves * wv * f * np.clip(h / .12, 0, 1)
        u, v = ((p - c) @ W.T).T; sp = f ** 1.8; s = u * (1 + sp * (wide * rho / np.abs(u).max() - 1)); d = np.where(v < 0, v * (1 + sp * (front / np.abs(v.min()) - 1)), v * (1 + sp * (far_ / np.abs(v.max()) - 1))); ph = s / rho; pol = np.c_[(rho + d) * np.sin(ph), (rho + d) * np.cos(ph) - rho]; w2 = f ** 1.2; q2 = np.c_[s, d] * (1 - w2) + pol * w2; t = np.abs(s) / np.abs(s).max(); e = np.c_[q2, zz, t]
        if np.sum(s * np.roll(d, -1) - d * np.roll(s, -1)) < 0: e, s = e[::-1], s[::-1]
        o = np.argmax(s); e = np.roll(e, -o, 0); e = np.vstack([e, e[:1]]); s = np.r_[np.roll(s, -o), s.max()]; mid = int(np.argmin(s)); ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(e[:, :2], axis=0), axis=1))]; row = np.vstack([np.stack([np.interp(np.linspace(ln[a_], ln[b_], m // 2, endpoint=False), ln, e[:, i_]) for i_ in range(4)], 1) for a_, b_ in ((0, mid), (mid, len(e) - 1))]); out.append((row, z, f, L.__len__()))
    print('контуров на уровнях', [o[3] for o in out]); return np.array([o[0] for o in out]), np.array([o[1] for o in out]), np.array([o[2] for o in out])
def clip(p, f, z0, at):
    """обрезать сетку плоскостью z = z0; новые вершины на разрезе"""
    s = p[:, 2] - z0; s[np.abs(s) < 4e-4] = 0; p = p.copy(); p[s == 0, 2] = z0; P = list(p); E = {}; F = []
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in E: t = s[a] / (s[a] - s[b]); E[k] = len(P); P.append(p[a] + (p[b] - p[a]) * t)
        return E[k]
    for t in f:
        q = []
        for a, b in zip(t, np.roll(t, -1)):
            if s[a] >= 0: q.append(a)
            if s[a] * s[b] < 0: q.append(cut(a, b))
        if len(q) >= 3 and max(s[a] if a < len(s) else 0 for a in q) > 0: F += [[q[0], q[i], q[i + 1]] for i in range(1, len(q) - 1)]
    P = np.array(P); F = np.array(F); on = np.abs(P[:, 2] - z0) < 1e-9; P[on] = at(P[on]); return P, F
def loops(f):
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); S = set(map(tuple, e)); nx = {a: b for a, b in e if (b, a) not in S}; out = []
    while nx:
        a = next(iter(nx)); l = [a]; b = nx.pop(a)
        while b != a and b in nx: l.append(b); b = nx.pop(b)
        out.append(l)
    return sorted(out, key=len, reverse=True)
def zipper(P, a, b, c):
    """сшить кольцо a (верх) с кольцом b (низ): индексы, оба против часовой, начало в самой правой точке"""
    def par(l): q = P[l][:, :2]; i, k = 0, int(np.argmin(q[:, 0])); q = np.vstack([q, q[:1]]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; return np.interp(d, [0, d[k], d[-1]], [0, .5, 1])
    a = list(np.roll(a, -int(np.argmax(P[a][:, 0])))); b = list(np.roll(b, -int(np.argmax(P[b][:, 0])))); u, v = par(a), par(b); a.append(a[0]); b.append(b[0]); i = k = 0; F = []
    while i < len(a) - 1 or k < len(b) - 1:
        if k == len(b) - 1 or (i < len(a) - 1 and u[i + 1] <= v[k + 1]): F.append([a[i], b[k], a[i + 1]]); i += 1
        else: F.append([a[i], b[k], b[k + 1]]); k += 1
    return np.array(F)
def build(n=8500):
    d = np.load(os.path.join(CACHE, 'bust.npz')); lo, N, HC, HR = d['lo'], d['N'], d['HC'], d['HR']; D = d['d'].astype(np.float32); S = Sdf(D, lo, VOX); zc = HC[2] - .405; RG = B.RING['d75']; W = B.rz(RG['rot']); c = A(0, -.012, 0); K = np.floor((zc - .006) / .0188) * .0188 + .006; rho = RG['rho']
    to = lambda p: (p - c - A(0, 0, zc)) @ W.T; back = lambda q: q @ W + c + A(0, 0, zc)
    g = vdb.FloatGrid(4 * VOX); g.copyFromArray(np.clip(D, -4 * VOX, 4 * VOX)); g.transform = vdb.createLinearTransform(VOX); p, q = g.convertToQuads(0.); p = p + lo; q = q[(p[q][:, :, 2] > zc + TOP - .03).all(1)]; used = np.unique(q); k = np.full(len(p), -1); k[used] = np.arange(len(used)); p, q = p[used], k[q]
    l = (p - HC) @ HR; r = np.linalg.norm(l, axis=1); face = (r < .18) * sst(l[:, 1], .0, .05) * sst(.09 - l[:, 2], 0, .03); w = 1 - np.clip(np.maximum(face * .95, (r < .19) * .45), 0, 1); P, F = simplify(p, q, w, n, 'bust', 1.); P, F = untangle(S, S.seat(P), F)
    def onplane(q):
        for _ in range(5): g_ = S.grad(q, VOX)[:, :2]; m2 = (g_ * g_).sum(1); q = q.copy(); q[:, :2] -= np.where(m2 > .05, np.clip(S.at(q), -.004, .004) / np.maximum(m2, .2), 0)[:, None] * g_
        return q
    P, F = clip(P, F, zc + TOP, onplane); Nn = S.grad(P, .0042); Vn = vertnormals(P, F); ln = np.linalg.norm(Nn, axis=1); Nn = np.where((ln > .35)[:, None], Nn / (ln[:, None] + 1e-9), Vn); Nn = np.where(((Nn * Vn).sum(1) < .2)[:, None], Vn, Nn); AO = ao(S, P, Nn); lp = loops(F); print('край разреза', [len(x) for x in lp][:6], 'треугольников верха', len(F))
    G, Z, f = skirt(D, lo, zc, **{a: b for a, b in RG.items()}); G = G[1:]; Z, f = Z[1:], f[1:]; R_, M_ = G.shape[:2]; T = to(P); nU = len(T); V = np.vstack([T, G[:, :, :3].reshape(-1, 3)]); I = np.arange(R_ - 1)[:, None]; J = np.arange(M_)[None]; Q = np.stack([I * M_ + J, (I + 1) * M_ + J, (I + 1) * M_ + (J + 1) % M_, I * M_ + (J + 1) % M_], -1).reshape(-1, 4) + nU; diag = np.linalg.norm(V[Q[:, 0]] - V[Q[:, 2]], axis=1) < np.linalg.norm(V[Q[:, 1]] - V[Q[:, 3]], axis=1); SK = np.vstack([np.where(diag[:, None], Q[:, [0, 1, 2]], Q[:, [0, 1, 3]]), np.where(diag[:, None], Q[:, [0, 2, 3]], Q[:, [1, 2, 3]])])
    big = lp[0]; ar = lambda l: (lambda q: np.sum(q[:, 0] * np.roll(q[:, 1], -1) - q[:, 1] * np.roll(q[:, 0], -1)))(V[l]); big = big[::-1] if ar(big) < 0 else big; ZP = zipper(V, big, np.arange(M_) + nU, c); AL = np.vstack([F, ZP, SK]); vn = vertnormals(V, AL); NN = vn.copy(); NN[:nU] = Nn @ W.T; e = np.array(big); NN[e] = vn[e] * .5 + NN[e] * .5; NN[nU:][(NN[nU:, 2] < 0)] *= -1 if 0 else 1; NN /= np.linalg.norm(NN, axis=1)[:, None] + 1e-9
    u = T[F].mean(1); out = facenormals(V, AL); chk = lambda fs: float((np.einsum('ij,ij->i', facenormals(V, fs), NN[fs].mean(1)) > 0).mean()); print('ориентация верх, шов, низ', round(chk(F), 3), round(chk(ZP), 3), round(chk(SK), 3), 'шов треугольников', len(ZP), 'низ', len(SK), 'низ вверх лицом', round(float((facenormals(V, SK)[:, 2] > 0).mean()), 3))
    h = V[:, 2]; line = np.r_[T[:, 2] + zc - K, np.repeat(Z - K, M_)]; ring = np.r_[np.zeros(nU), np.repeat(f, M_)]; fade = np.r_[np.ones(nU), 1 - .85 * np.repeat(f, M_) * G[:, :, 3].ravel() ** 2.5]; aa = np.r_[AO, np.ones(R_ * M_)]
    q, tri, hn, hm = phones.build(seg=26, arc=20, groove=True); hq = to(HC + (q - phones.HC0) @ HR.T); hn = hn @ HR.T @ W.T; cup = [hq[(q[:, 0] - phones.HC0[0]) * s > .07].mean(0) for s in (1, -1)]; co = np.zeros(len(V))
    for k_ in cup: v = k_ - V; m = np.linalg.norm(v, axis=1); co = np.maximum(co, (1 - sst(m, .045, .135)) * np.clip((v * NN).sum(1) / m * 1.3 + .25, 0, 1))
    sh = A(0, rho, 0); fl = A(-1, -1, 1)                              # ноль на шпинделе, зритель спереди
    j0 = to(N + A(0, .002, .012)); j1 = to(HC + HR @ A(0, -.018, -.078)); ax = U(j1 - j0); tn = (V - j0) @ ax; rad = np.linalg.norm(V - j0 - tn[:, None] * ax, axis=1); Ln = np.linalg.norm(j1 - j0); inn = 1 - sst(rad, .066, .086); up = sst(tn, -.035, .055) * inn; hd = np.maximum(sst(tn, Ln - .075, Ln + .005) * np.maximum(inn, sst(tn, Ln - .045, Ln - .015)), sst(np.linalg.norm(V - to(HC), axis=1), .165, .135) * sst(tn, Ln - .075, Ln - .035)); up = np.maximum(up, hd); ch = sst(h, .09, .20); WW = np.c_[(1 - ch) * (1 - up), ch * (1 - up), up - hd, hd]; WW = smooth(WW, AL, 3); i4, w4 = np.tile(np.arange(4), (len(V), 1)), WW / WW.sum(1)[:, None]
    head_ax = [U(W @ HR @ e_ * fl) for e_ in np.eye(3)]; pt = lambda p_: (p_ + sh) * fl; dr = lambda n_: n_ * fl; J0 = np.array([pt(A(0, 0, 0.)), pt(A(0, 0, .10)), pt(j0), pt(j1)])
    return dict(p=pt(V), n=dr(NN), f=AL, h=h, line=line, ao=aa, u2=np.c_[ring, co], fade=fade, joints=i4, weights=w4), dict(p=pt(hq), n=dr(hn), f=tri, m=hm), J0, head_ax
def listen(t, T, hx):
    """кивает в такт: двенадцать долей за восемь секунд, медленно покачивается, дышит. Возвращает повороты груди, шеи, головы и подъём груди"""
    a = TAU * t / T; b = 12 * a; beat = np.exp(1.6 * (np.cos(b - .5) - 1)) - .42; amp = .78 + .22 * np.cos(2 * a); X, Y, Z = hx; R = lambda v, x: rot(v, x); br = np.sin(3 * a)
    chest = R(X, -.006 * beat * amp + .005 * br) @ R(Y, .010 * np.sin(2 * a)); neck = chest @ R(X, -.020 * beat * amp + .010 * np.sin(a)) @ R(Y, .016 * np.sin(2 * a - .4)); head = neck @ R(X, -.030 * beat * amp + .012 * np.sin(a + .6)) @ R(Y, .022 * np.sin(2 * a - .8)) @ R(Z, .030 * np.sin(a + 1.)); return chest, neck, head, .0016 * br
def main():
    if not os.path.exists(os.path.join(CACHE, 'bust.npz')) or 'field' in sys.argv: field()
    if 'd75' not in B.RING: B.profile('d75', 75, 30, 85 / 130, .78, .240, .32)
    b, h, J0, hx = build(); T, FPS = 8., 24; G = Glb(dict(up='Y', viewer='+Z', recordScale=.1235)); mb = G.material('holo', (.76, .86, 1.)); mp = G.material('phones', (.92, .062, .026), .35); mg = G.material('phones_groove', (.16, .010, .006), .6); root = G.node('bust'); names = ['bust_base', 'bust_chest', 'bust_neck', 'bust_head']; par = [root]; ids = []
    for i, n in enumerate(names): ids.append(G.node(n, root if i == 0 else ids[i - 1], J0[i] - (J0[i - 1] if i else 0)))
    sk = G.skin('bust', ids, J0); G.node('bust_body', root, mesh=G.mesh('bust_body', [dict(b, mat=mb)]), skin=sk); q = h['p'] - J0[3]; G.node('bust_phones', ids[3], mesh=G.mesh('bust_phones', [dict(p=q, n=h['n'], f=h['f'][h['m'] == k], h=h['p'][:, 2], line=h['p'][:, 2], mat=m) for k, m in ((0, mp), (1, mg))])); K = [listen(i / FPS, T, hx) for i in range(int(T * FPS) + 1)]; cc, nn, hh, up = (np.array(x) for x in zip(*K)); tr = lambda A_, B_: np.einsum('nji,njk->nik', A_, B_)
    G.anim('listen', FPS, [(ids[1], 'translation', J0[1] - J0[0] + np.c_[up * 0, up * 0, up]), (ids[1], 'rotation', cc), (ids[2], 'rotation', tr(cc, nn)), (ids[3], 'rotation', tr(nn, hh))]); print('бюст: вершин', len(b['p']), 'треугольников', len(b['f']), 'наушники', len(h['f']), 'габарит', np.round(np.ptp(b['p'], axis=0), 3), 'низ', b['p'][:, 2].min().round(4), 'файл КБ', round(G.write(os.path.join(HERE, '..', 'bust.glb')) / 1024)); np.savez(os.path.join(CACHE, 'bust-out.npz'), **{k: v for k, v in b.items()}, hp=h['p'], hn=h['n'], hf=h['f'], hm=h['m'], J0=J0, hx=np.array(hx))
if __name__ == '__main__': main()
