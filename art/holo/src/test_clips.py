"""Контактные листы и измерения клипов. test_clips.py [клип ...]"""
import sys; from clips import *; import look, phones, mesh
d = np.load(os.path.join(CACHE, 'near.npz')); p, f, n = d['p'].astype(float), d['f'], d['n'].astype(float); W = np.load(os.path.join(CACHE, 'w.npz'))['W']; h = lineheight(p, f); q, tri, hn, hm = phones.build(); red = (1., .16, .07); b = IDX['head']; soles = {s: np.nonzero((p[:, 2] < .012) & (p[:, 0] * s > 0))[0] for s in (1, -1)}; SO = sockets(); FLOOR = p[:, 2].min()
VIEW = dict(idle=((25, 8), (0, 0, .90), 1.95), walk=((90, 8), (0, 0, .90), 1.95), type=((52, 10), (0, .15, .72), 1.62), camera=((60, 10), (0, .15, .85), 1.8), boom=((-20, 6), (0, .1, 1.08), 2.3), guide=((28, 8), (0, .05, .95), 2.05), wave=((15, 8), (0, 0, .92), 2.0))
def tube(a, c, r=.014, k=8): d_ = U(c - a); x = U(np.cross(d_, (0, 0, 1.))); y = np.cross(d_, x); g = np.arange(k) * TAU / k; o = np.cos(g)[:, None] * x + np.sin(g)[:, None] * y; v = np.vstack([a + o * r, c + o * r]); j = np.arange(k); return v, np.vstack([np.c_[j, (j + 1) % k, k + j], np.c_[(j + 1) % k, k + (j + 1) % k, k + j]]), np.vstack([o, o])
def box(c, R, s): v = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float) * np.array(s) / 2; g = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]]); v = v[g].reshape(-1, 3); nn = np.repeat(np.cross(v[1::3] - v[::3], v[2::3] - v[::3]), 3, 0); return c + v @ R.T, np.arange(36).reshape(-1, 3), (nn / np.linalg.norm(nn, axis=1)[:, None]) @ R.T
def props(name, Q, X, t):
    if name == 'type': pr, at, R = SO['socket_lap']; i = IDX[pr]; c, R = X[i] + Q[i] @ (at - R0[i]), Q[i] @ R; o = R @ rot((1, 0, 0), .35); return [(*box(c + R @ A(0, 0, .008), R, (.31, .22, .016)), None, (.5, .5, .55)), (*box(c + R @ A(0, .11, .014) + o @ A(0, 0, .105), o, (.31, .006, .21)), None, (.4, .6, .8))]
    if name == 'boom': pr, at, R = SO['socket_boom']; i = IDX[pr]; c, R = X[i] + Q[i] @ (at - R0[i]), Q[i] @ R; return [(*tube(c - R[:, 1] * .55, c + R[:, 1] * 2.6), None, (.6, .6, .6))]
    if name == 'camera': y, tl = pan(t); R = E(y, tl); return [(*box(PIV + R @ A(0, 0, .10), R, (.16, .34, .18)), None, (.5, .5, .55)), (*tube(PIV, PIV + R @ (A(.26, .47, 1.13) - PIV)), None, (.6, .6, .6))]
    return []
def pic(name, Q, X, t, wd, ht, mode='lines', view=None): v, m = skin(p, W, Q, X, n); (az, el), c, sp = view or VIEW[name]; return look.shot([(v, f, m, h, None), ((q - R0[b]) @ Q[b].T + X[b], tri, hn @ Q[b].T, None, red), *props(name, Q, X, t)], wd, ht, az, el, np.array(c), sp, mode)
if __name__ == '__main__':
    for name in sys.argv[1:] or CLIPS:
        F, loop = frames(name); N = len(F) - 1; seam = max(np.abs(F[0][0] - F[-1][0]).max(), np.abs(F[0][1] - F[-1][1]).max()); QQ = np.array([a for a, _ in F]); XX = np.array([a for _, a in F]); ang = lambda A_, B_: np.degrees(np.arccos(np.clip((np.einsum('...ij,...ij->...', A_, B_) - 1) / 2, -1, 1)))
        w = ang(QQ[1:], QQ[:-1]); j = np.unravel_index(w.argmax(), w.shape); a2 = np.abs(np.diff(w, axis=0)).max(0); clip = max(np.linalg.norm(np.asarray(CLIPS[name][0](i / FPS)['hands'][s]) - XX[i][IDX['hand' + S]]) for i in range(0, N, 3) for s, S in ((0, '_R'), (1, '_L'))); cf = max(np.linalg.norm(np.asarray(CLIPS[name][0](i / FPS)['feet'][s]) - XX[i][IDX['foot' + S]]) for i in range(N) for s, S in ((0, '_R'), (1, '_L'))); lo, sl = [], []
        for i in range(N + 1):
            for s in (1, -1): v = skin(p[soles[s]], W[soles[s]], *F[i]); lo.append(v[:, 2].min() - FLOOR)
        if name == 'walk':
            for s, o in ((1, 0.), (-1, .5)):
                g = [i for i in range(N + 1) if .11 <= (i / N + o) % 1 <= .33]; v = np.array([skin(p[soles[s]], W[soles[s]], *F[i])[:, 1].mean() + WV * i / FPS for i in g]); g2 = np.split(v, np.nonzero(np.diff(g) > 1)[0] + 1); sl.append(max(np.ptp(x) for x in g2))
        else:
            for s in (1, -1): v = np.array([skin(p[soles[s]], W[soles[s]], *F[i]).mean(0) for i in range(0, N + 1, 4)]); sl.append(np.ptp(v, axis=0).max())
        print(f'{name}: кадров {N}, стык {seam:.1e}, быстрее всех {NAMES[j[1]]} {w.max():.1f} град/кадр на {j[0]}, рывок {a2.max():.1f} у {NAMES[a2.argmax()]}, недотянул мм: кисть {clip * 1000:.1f}, стопа {cf * 1000:.1f}, подошва низ мм {min(lo) * 1000:.1f}..{max(lo) * 1000:.1f}, скольжение мм {max(sl) * 1000:.1f}')
        M = 8; idx = [int(round(i * N / (M if loop else M - 1))) for i in range(M)]; ht = 330; wd = 236 if name != 'boom' else 260; look.sheet([[pic(name, *F[i], i / FPS, wd, ht) for i in idx], [pic(name, *F[i], i / FPS, wd, ht, 'clay', ((VIEW[name][0][0] - 75, 10), *VIEW[name][1:])) for i in idx]], os.path.join(HERE, '..', 'probe', name + '.png'))
