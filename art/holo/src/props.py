"""Реквизит к клипам: ноутбук и удочка. Оси как у героя: x вправо, y вперёд, z вверх, метры. Начало координат в точке хвата."""
import numpy as np
from rig import U, A
from mesh import vertnormals
class Part:
    def __init__(s): s.v, s.n, s.f, s.l, s.uv, s.k = [], [], [], [], [], 0
    def add(s, v, f, n, line, uv=None): v = np.asarray(v, float); f = np.asarray(f, int); s.v.append(v); s.n.append(n); s.f.append(f + s.k); s.l.append(np.broadcast_to(line, len(v)).astype(float)); s.uv.append(np.zeros((len(v), 2)) if uv is None else uv); s.k += len(v); return s
    def out(s): v, n, f, l, uv = (np.concatenate(q) for q in (s.v, s.n, s.f, s.l, s.uv)); return dict(p=v, n=n, f=f, h=v[:, 2], line=l, uv=uv)
def rrect(w, h, r, k=4): a = np.linspace(0, np.pi / 2, k + 1); return np.concatenate([np.c_[sx * (w / 2 - r) + r * np.cos(a + o), sy * (h / 2 - r) + r * np.sin(a + o)] for sx, sy, o in ((1, 1, 0), (-1, 1, np.pi / 2), (-1, -1, np.pi), (1, -1, 1.5 * np.pi))])
def grid(rows, n): i = np.arange(rows - 1)[:, None]; j = np.arange(n)[None]; q = np.stack([i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j], -1).reshape(-1, 4); return np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
def slab(P, w, h, z0, z1, r, c, line, to=lambda v: v, dn=None, bottom=True):
    """плита со скруглёнными углами и фаской; to переносит точки в оси детали"""
    dn = dn or (lambda n: n); rows = [np.c_[rrect(w - 2 * i, h - 2 * i, max(r - i, .0004)), np.full(20, z)] for i, z in ((c, z0), (0, z0 + c), (0, z1 - c), (c, z1))]; v = np.vstack(rows); f = grid(4, 20); n = vertnormals(v, f); P.add(to(v), f, dn(n), line(v)); fan = np.array([[0, i, i + 1] for i in range(1, 19)])
    P.add(to(rows[3]), fan, dn(np.tile([0., 0, 1], (20, 1))), line(rows[3])); P.add(to(rows[0]), fan[:, ::-1], dn(np.tile([0., 0, -1], (20, 1))), line(rows[0])) if bottom else None
def tube(P, C, R, k, line, cap=(True, True)):
    """труба по точкам C с радиусами R"""
    C = np.asarray(C, float); t = np.gradient(C, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; x = np.cross(t, (0, 0, 1.)); x = np.where(np.linalg.norm(x, axis=1)[:, None] < 1e-3, [1., 0, 0], x); x /= np.linalg.norm(x, axis=1)[:, None]; y = np.cross(x, t); a = np.arange(k) * 2 * np.pi / k; o = np.cos(a)[None, :, None] * x[:, None] + np.sin(a)[None, :, None] * y[:, None]; v = (C[:, None] + o * np.asarray(R, float)[:, None, None]).reshape(-1, 3); f = grid(len(C), k); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); f = f[:, ::-1] if (fn * o.reshape(-1, 3)[f[:, 0]]).sum() < 0 else f; P.add(v, f, vertnormals(v, f), np.repeat(line, k))
    for e, i, s in ((cap[0], 0, -1), (cap[1], len(C) - 1, 1)):
        if e: w = v[i * k:(i + 1) * k]; g = np.array([[0, j, j + 1] for j in range(1, k - 1)]); nn = np.cross(w[1] - w[0], w[2] - w[0]) @ t[i] * s; P.add(w, g if nn > 0 else g[:, ::-1], np.tile(t[i] * s, (k, 1)), np.full(k, line[i]))
OPEN = .35                                                               # отклонение экрана от вертикали: раскрыт на 110 градусов
def laptop():
    """части: основание, клавиши, крышка и экран в осях петли"""
    b, k, lid, scr = Part(), Part(), Part(), Part(); w, d, t = .312, .221, .0155; up = lambda v: v[:, 2]; slab(b, w, d, 0, t, .012, .0022, up)
    slab(k, .104, .066, t - .0002, t + .0004, .004, .0003, up, to=lambda v: v + A(0, -.062, 0), bottom=False); tube(b, [(-.120, .1065, t + .0012), (-.1195, .1065, t + .0012), (.1195, .1065, t + .0012), (.120, .1065, t + .0012)], [.0030, .0042, .0042, .0030], 10, np.full(4, t))
    rows = [[1.] * 14, [1.5] + [1.] * 11 + [1.5], [1.8] + [1.] * 10 + [2.2], [2.3] + [1.] * 9 + [2.7], [1., 1., 1., 1.25, 5.5, 1.25, 1., 1., 1.]]
    for i, r in enumerate(rows):
        u = .268 / sum(r); x = -.134; y = .078 - i * .0195
        for q in r:
            a, c = x + .0013, x + q * u - .0013; x += q * u; y0, y1 = y - .0166, y; z = t + .0012; v = np.array([[a, y0, z], [c, y0, z], [c, y1, z], [a, y1, z], [a - .0006, y0 - .0006, t], [c + .0006, y0 - .0006, t], [c + .0006, y1 + .0006, t], [a - .0006, y1 + .0006, t]]); f = [[0, 1, 2], [0, 2, 3]] + [g for m in range(4) for g in ([4 + m, 4 + (m + 1) % 4, (m + 1) % 4], [4 + m, (m + 1) % 4, m])]; n = vertnormals(v, np.array(f)); n[:4] = U(A(0, 0, 1.)); k.add(v, f, n, v[:, 2])
    H = .213; to = lambda v: np.c_[-v[:, 0], v[:, 2], v[:, 1] + H / 2 + .0015]; slab(lid, w, H, 0, .0052, .010, .0016, lambda v: v[:, 1] + H / 2 + t, to=to, dn=lambda n: np.c_[-n[:, 0], n[:, 2], n[:, 1]])
    a, c = w / 2 - .0065, .0075; v = np.array([[-a, -.0003, c], [a, -.0003, c], [a, -.0003, H - .006], [-a, -.0003, H - .006]]); scr.add(v, [[0, 1, 2], [0, 2, 3]], np.tile([0., -1, 0], (4, 1)), v[:, 2] + t, np.array([[0., 1], [1, 1], [1, 0], [0, 0]])); return b.out(), k.out(), lid.out(), scr.out(), A(0, .1065, t + .0012)
SAG, FWD, BACK = .10, 2.60, .55; pole = lambda y: A(0, y, -SAG * max(0, y / FWD) ** 2)
def boom():
    """труба удочки вперёд по y, в начале правая рука; микрофон в меху отдельной деталью"""
    p, g, m, fk = Part(), Part(), Part(), Part(); Y = [-BACK, -BACK + .004, -.30, 0, .32, .64]; R = [.0150, .0165, .0165, .0163, .0161, .0160]; tube(p, [pole(y) for y in Y], R, 12, np.array(Y), cap=(True, False))
    for y0, y1, r in ((.62, 1.30, .0133), (1.28, 1.98, .0108), (1.96, FWD, .0086)): y = np.linspace(y0, y1, 5); tube(p, [pole(q) for q in y], np.full(5, r), 10, y, cap=(False, y1 == FWD))
    for y, r in ((.62, .0195), (1.28, .0165), (1.96, .0138)): q = np.array([-.026, -.022, .014, .022]) + y; tube(g, [pole(s) for s in q], [r - .003, r, r, r - .004], 12, q)
    q = np.array([-.50, -.496, -.36, -.354]); tube(g, [pole(s) for s in q], [.0185, .0205, .0205, .0185], 12, q); tip = pole(FWD); q = np.array([-.012, .0, .030, .034]); tube(g, [tip + A(0, s, 0) for s in q], [.0100, .0118, .0118, .0090], 10, q + FWD)
    ang = np.radians(38); d = A(0, np.cos(ang), -np.sin(ang)); u = A(0, np.sin(ang), np.cos(ang)); c = d * .045 - u * .052                                            # ось микрофона: вниз и вперёд
    for s in (-.055, .075): tube(fk, [A(0, .018, 0) + d * (s * .25), c + d * s + u * .036], [.0042, .0042], 6, np.array([0., .05]))
    x = np.linspace(-1, 1, 13); L, r0 = .172, .046; rs = np.random.RandomState(3); k = 16; R = r0 * (1 - np.abs(x) ** 4.6) ** .5; R[0] = R[-1] = .004; tube(m, [c + d * (L * s) for s in x], R, k, .02 + (x + 1) * L); v = m.v[0]; o = v - np.repeat([c + d * (L * s) for s in x], k, 0); m.v[0] = v + o * (rs.rand(len(v)) * .22 - .08)[:, None]; m.n[0] = vertnormals(m.v[0], m.f[0]); return p.out(), g.out(), m.out(), fk.out(), tip
