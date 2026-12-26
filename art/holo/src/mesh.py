"""Две сетки героя: near и far. Вершины сажаем обратно на поле, нормали берём из него же, поэтому рельеф не теряется."""
import sys, os, subprocess, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); CACHE = os.path.join(HERE, '..', 'cache'); BL = os.path.expanduser('~/Applications/Blender.app/Contents/MacOS/Blender')
sst = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
class Sdf:
    def __init__(s, d, lo, v): s.d, s.lo, s.v = d, lo, v; s.n = np.array(d.shape)
    def at(s, p):
        q = np.clip((p - s.lo) / s.v, 0, s.n - 1.001); i = q.astype(int); f = q - i; o = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): o = o + s.d[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c] * (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
        return o
    def grad(s, p, e): return np.stack([s.at(p + e * np.eye(3)[i]) - s.at(p - e * np.eye(3)[i]) for i in range(3)], -1) / (2 * e)
    def seat(s, p, k=4):
        for _ in range(k): g = s.grad(p, s.v); n2 = (g * g).sum(1); m = n2 > .09; p = p - np.where(m, np.clip(s.at(p), -.006, .006) / np.maximum(n2, .3), 0)[:, None] * g
        return p
def facenormals(p, f): n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); return n
def vertnormals(p, f):
    n = facenormals(p, f); o = np.zeros_like(p); [np.add.at(o, f[:, i], n) for i in range(3)]; return o / (np.linalg.norm(o, axis=1)[:, None] + 1e-12)
def simplify(p, q, w, n, name, k):
    a, b = os.path.join(CACHE, f'~{name}-in.npz'), os.path.join(CACHE, f'~{name}-out.npz'); np.savez(a, p=p.astype(np.float32), q=q.astype(np.int32), w=w); r = subprocess.run([BL, '-b', '-P', os.path.join(HERE, 'decimate.py'), '--', a, b, str(n), str(k)], capture_output=True, text=True); print(name, [l for l in r.stdout.splitlines() if 'УПРОЩЕНО' in l or 'Error' in l] or r.stderr[-600:]); d = np.load(b); return d['p'].astype(float), d['f']
def untangle(S, p, f, lim=.35, rounds=40):
    """вывернутые грани: сначала переворот ребра, потом мягкое расправление вершин с посадкой на поле"""
    f = f.copy(); p = p.copy()
    def agree(t): q = p[t]; n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12; g = S.grad(S.seat(q.mean(1)), .004); return (n * g).sum(1) / (np.linalg.norm(g, axis=1) + 1e-9)
    def edges(): E = {}; [E.setdefault((min(a, b), max(a, b)), []).append(i) for i, t in enumerate(f) for a, b in zip(t, np.roll(t, -1))]; return E
    E = edges(); a = agree(f); n0 = int((a < lim).sum())
    for r in range(rounds):
        bad = np.nonzero(a < lim)[0]
        if not len(bad): break
        done = set()
        for i in bad[np.argsort(a[bad])]:
            best = None
            for u, v in zip(f[i], np.roll(f[i], -1)):
                o = [k for k in E.get((min(u, v), max(u, v)), []) if k != i]
                if len(o) != 1 or o[0] in done or i in done: continue
                w = [x for x in f[i] if x not in (u, v)][0]; z = [x for x in f[o[0]] if x not in (u, v)]
                if len(z) != 1 or (min(w, z[0]), max(w, z[0])) in E: continue
                T = np.array([[w, u, z[0]], [z[0], v, w]]); m = agree(T).min()
                if m > min(a[i], a[o[0]]) + .05 and (best is None or m > best[0]): best = (m, o[0], T)
            if best: f[i], f[best[1]] = best[2]; done |= {i, best[1]}; E = edges()
        a = agree(f); bad = np.nonzero(a < lim)[0]
        if len(bad):
            vs = np.unique(f[bad]); e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.vstack([e, e[:, ::-1]]); m = np.isin(e[:, 0], vs); c = np.bincount(e[m, 0], minlength=len(p)); q = np.stack([np.bincount(e[m, 0], p[e[m, 1], k], len(p)) for k in range(3)], 1); p[vs] = .4 * p[vs] + .6 * q[vs] / c[vs][:, None]; p[vs] = S.seat(p[vs]); a = agree(f)
    print('вывернутых граней', n0, '->', int((a < lim).sum()), 'за', r, 'проходов'); return p, f
def ao(S, p, n): return np.clip(sum(np.clip(S.at(p + n * d) / d, 0, 1) * w for d, w in ((.02, .25), (.05, .30), (.10, .25), (.17, .20))), 0, 1)
if __name__ == '__main__':
    H = np.load(os.path.join(CACHE, 'hi.npz')); S = Sdf(np.load(os.path.join(CACHE, 'sdf.npy')).astype(np.float32), H['lo'], float(H['v'])); p, q = H['p'].astype(float), H['q']; hc = H['HC']
    l = p - hc; r = np.linalg.norm(l, axis=1); face = (r < .18) * sst(l[:, 1], .0, .05) * sst(.09 - l[:, 2], 0, .03); head = r < .19; hand = np.minimum(np.linalg.norm(p - H['RW'], axis=1), np.linalg.norm(p - H['LW'], axis=1)); hand = 1 - sst(hand, .19, .23); hand[np.abs(p[:, 0]) < .45] = 0
    sleeve = sst(np.abs(p[:, 0]), .15, .20) * (p[:, 2] > .98) * (hand < .5) * .22
    for name, n, k in (('near', 16200, 1.), ('far', 4700, 1.)):
        w = 1 - np.clip(np.maximum.reduce([face * (.95 if name == 'near' else .6), head * .35, hand * (.55 if name == 'near' else .15), (p[:, 2] < .12) * .25, sleeve]), 0, 1); P, F = simplify(p, q, w, n, name, k); P, F = untangle(S, S.seat(P), F); N = S.grad(P, .0045 if name == 'near' else .007); ln = np.linalg.norm(N, axis=1); V = vertnormals(P, F); N = np.where((ln > .35)[:, None], N / (ln[:, None] + 1e-9), V); N = np.where(((N * V).sum(1) < .2)[:, None], V, N); N /= np.linalg.norm(N, axis=1)[:, None]
        np.savez(os.path.join(CACHE, f'{name}.npz'), p=P.astype(np.float32), f=F.astype(np.int32), n=N.astype(np.float32), ao=ao(S, P, N).astype(np.float32)); u = P[F]; hd = (np.linalg.norm(u.mean(1) - hc, axis=1) < .19).sum(); hn = (np.abs(u.mean(1)[:, 0]) > .52).sum(); print(name, 'вершин', len(P), 'треугольников', len(F), 'голова', hd, 'кисти', hn, 'ошибка мм', np.round(np.abs(S.at(P)).mean() * 1000, 2), 'центры граней мм', np.round(np.percentile(np.abs(S.at(u.mean(1))), [50, 95, 100]) * 1000, 2))
