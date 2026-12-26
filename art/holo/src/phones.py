"""Наушники: лёгкие версии. Оси бюста (см), потом кость head. Материалы: 0 корпус, 1 дорожки."""
import numpy as np
from rig import HC0, sst
def lathe(prof, seg, ez=1.12):
    p = np.array(prof, float); a = np.arange(seg) * 2 * np.pi / seg; v = np.stack([np.repeat(p[:, 1][:, None], seg, 1), p[:, 0][:, None] * np.cos(a), p[:, 0][:, None] * np.sin(a) * ez], -1).reshape(-1, 3); I = np.arange(len(p) - 1)[:, None]; J = np.arange(seg)[None]; q = np.stack([I * seg + J, I * seg + (J + 1) % seg, (I + 1) * seg + (J + 1) % seg, (I + 1) * seg + J], -1).reshape(-1, 4); f = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); row = np.r_[np.arange(len(q)) // seg, np.arange(len(q)) // seg]
    return v, f, row
def sweep(c, h, w, n):
    t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; y = np.repeat([[0., 1, 0]], len(c), 0); y = y - t * (t * y).sum(1)[:, None]; y /= np.linalg.norm(y, axis=1)[:, None]; u = np.cross(t, y); a = (np.arange(n) + .5) * 2 * np.pi / n; sg = lambda x, p: np.sign(x) * np.abs(x) ** p; v = c[:, None] + h * sg(np.sin(a), .8)[None, :, None] * u[:, None] + w * sg(np.cos(a), .55)[None, :, None] * y[:, None]; I = np.arange(len(c) - 1)[:, None]; J = np.arange(n)[None]; q = np.stack([I * n + J, I * n + (J + 1) % n, (I + 1) * n + (J + 1) % n, (I + 1) * n + J], -1).reshape(-1, 4); k = len(c); f = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]] + [[[0, j + 1, j]] for j in range(1, n - 1)] + [[[(k - 1) * n, (k - 1) * n + j, (k - 1) * n + j + 1]] for j in range(1, n - 1)]); return v.reshape(-1, 3), f
def build(seg=24, arc=18, n=8, cup=None, pad=None, groove=False, forks=True, two=True):
    cup = cup or [(0, 2.90), (1.7, 2.80), (3.3, 2.55), (4.1, 2.06), (4.5, 1.35), (4.58, .5), (4.42, -.15)]; pad = pad or [(4.30, -.12), (4.64, -.55), (4.56, -1.35), (4.0, -1.82), (3.0, -1.72)]; gr = set()
    if groove:
        cup = [(.001, 2.90)]
        for g in (.52, 1.14, 1.76, 2.38, 3.00): z = 2.90 - .035 * g ** 1.6; cup += [(g - .15, z), (g - .11, z - .26), (g + .11, z - .26), (g + .15, z)]; gr |= {len(cup) - 4, len(cup) - 3, len(cup) - 2}
        cup += [(3.34, 2.62), (3.54, 2.26), (3.80, 2.24), (4.42, 1.68), (4.58, .60), (4.42, -.15)]
    V, F, M, N = [], [], [], []; o = 0; a7 = np.radians(7)
    def add(v, f, m):
        nonlocal o; c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); nn = np.zeros_like(v); [np.add.at(nn, f[:, i], c) for i in range(3)]; N.append(nn / (np.linalg.norm(nn, axis=1)[:, None] + 1e-9)); V.append(v); F.append(f + o); M.append(np.full(len(f), m) if np.isscalar(m) else m); o += len(v)
    for sd in (-1, 1):
        for prof in (cup, pad):
            v, f, row = lathe(prof, seg); v = np.c_[sd * (v[:, 0] * np.cos(a7) + v[:, 2] * np.sin(a7) + 9.0), v[:, 1] + .7, -v[:, 0] * np.sin(a7) + v[:, 2] * np.cos(a7) + 9.4]; add(v, f if sd < 0 else f[:, ::-1], np.isin(row, list(gr)).astype(int) if prof is cup else 0)
        if forks:
            for y in (-1, 1): t = np.linspace(0, 1, 5); v, f = sweep(np.c_[sd * (11.35 - .35 * t), np.full(5, .7) + y * (3.9 - 3.1 * t ** 2.2), 10.2 + 5.2 * t], .26, .52, 6); add(v, f, 0)
    ph = np.linspace(-1.60, 1.60, arc)
    for rr, w, h in ((12.32, 1.42, .34), (11.78, 1.12, .30))[:2 if two else 1]: v, f = sweep(np.c_[np.sin(ph) * rr * .83, np.full(arc, .7), np.cos(ph) * rr + 13.6], h, w, n); add(v, f, 0)
    v, f, m, nn = (np.concatenate(q) for q in (V, F, M, N)); v = np.c_[-v[:, 0], .8 - v[:, 1], v[:, 2] - 11.8] / 100; nn = np.c_[-nn[:, 0], -nn[:, 1], nn[:, 2]]; c = v[f].mean(1) - A0; out = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); s = (out * nn[f].mean(1)).sum(1) < 0; f[s] = f[s][:, ::-1]; return v + HC0, f, nn, m
A0 = np.zeros(3)
NEAR = dict(); FAR = dict(seg=12, arc=11, n=5, cup=[(0, 2.85), (3.3, 2.5), (4.5, 1.35), (4.4, -.15)], pad=[(4.3, -.12), (4.6, -.8), (3.6, -1.8)], forks=False, two=False)
