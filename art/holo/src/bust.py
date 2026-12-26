"""Голограмма: бюст в наушниках из горизонтальных линий. Чистый numpy, единицы сантиметры живого человека.
loops(): список (точки Nx3, яркость N, толщина N). Лицо смотрит в -Y, вверх Z, ноль на подбородке."""
import numpy as np
L = lambda v: np.sqrt((v * v).sum(-1))
V = lambda *a: np.array(a, float)
def ell(p, c, r):
    q = (p - V(*c)) / V(*r); k = L(q); g = L(q / V(*r)); return k * (k - 1) / np.maximum(g, 1e-6)
def cap(p, a, b, r0, r1=None):
    a, b = V(*a), V(*b); ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); r = r0 if r1 is None else r0 + (r1 - r0) * t
    return L(p - a - t[..., None] * ab) - r
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def smax(a, b, k): return -smin(-a, -b, k)
def sym(p): q = p.copy(); q[..., 0] = np.abs(q[..., 0]); return q
def tilt(p, c, deg):
    a = np.radians(deg); q = p - V(*c); return np.stack([q[..., 0], q[..., 1] * np.cos(a) - q[..., 2] * np.sin(a), q[..., 1] * np.sin(a) + q[..., 2] * np.cos(a)], -1)

OPEN = False
def head(p):
    s = sym(p)
    d = ell(p, (0, 1.6, 13.6), (7.3, 9.2, 8.6))                     # череп
    d = smin(d, ell(p, (0, -3.0, 8.0), (5.7, 5.1, 8.0)), 2.8)       # лицо
    d = smin(d, ell(p, (0, -6.15, 1.75), (2.6, 2.75, 2.0)), 1.5)       # подбородок
    d = smin(d, cap(s, (5.2, .6, 4.6), (1.6, -5.8, 1.6), 1.6, 1.4), 1.8)  # челюсть
    d = smin(d, cap(s, (0, -7.45, 12.5), (3.7, -6.5, 12.7), 1.0), 1.4)    # надбровье
    d = smax(d, -ell(s, (2.9, -8.9, 10.7), (1.75, 1.7, 1.15)), .9)        # глазницы
    d = smin(d, cap(p, (0, -7.35, 12.1), (0, -9.22, 8.75), .74, .90), 1.25)   # нос
    q = s - V(3.0, -6.42, 10.62); eye = L(q) - 1.18; lid = np.maximum(L(q) - 1.32, -np.minimum(.56 - .12 * q[..., 0] ** 2 - q[..., 2], q[..., 2] + .48)) if OPEN else L(q) - 1.27 + .07 * np.exp(-((q[..., 2] + .34 - .10 * q[..., 0] ** 2) / .10) ** 2)      # веки: открыты у работающих фигур, закрыты у бюста
    d = smin(d, eye, .22); d = smin(d, lid, .12)                      # глазное яблоко и веки
    if OPEN: d = smin(d, cap(s, (.15, -8.02, 5.40), (2.05, -7.10, 5.16), .52, .30), .9); d = smin(d, cap(s, (0, -7.92, 4.42), (1.75, -7.10, 4.70), .56, .32), .9)      # фигура: губы ниже рельефом, шире
    else: d = smin(d, cap(s, (.20, -8.22, 5.42), (1.60, -7.45, 5.16), .72, .52), 1.15); d = smin(d, cap(s, (0, -8.06, 4.40), (1.35, -7.45, 4.66), .78, .52), 1.15)   # губы сомкнуты, уголки чуть вверх
    c = 4.86 + .045 * s[..., 0] ** 2; d = d + (.16 if OPEN else .06) * np.exp(-((p[..., 2] - c) / .16) ** 2) * np.clip(2.6 - s[..., 0] / .75, 0, 1) * (p[..., 1] < -5)   # линия рта: тонкая складка
    return d
def hair(p):
    d = ell(p, (0, 2.0, 14.9), (8.3, 9.9, 8.7)); d = smin(d, ell(p, (1.2, -4.4, 21.9), (6.6, 5.6, 3.7)), 2.4); d = smin(d, ell(p, (-1.0, 1.8, 22.8), (6.6, 7.2, 3.0)), 2.4)
    cut = (p[..., 1] + 6.0) * -.80 + (14.9 - p[..., 2]) * .60       # линия волос: лоб открыт
    d = smax(smax(d, cut, .9), 7.0 - p[..., 2] + .25 * (p[..., 1] - 4), 1.2)
    a = np.arctan2(p[..., 1] - 1.5, p[..., 0]); z = p[..., 2]; w = np.sin(a * 23 + z * .9) * .5 + np.sin(a * 41 - z * 1.7 + 1) * .32 + np.sin(a * 11 + z * .6 + 2) * .5
    d = d - .19 * w * np.clip((z - 9) / 7, 0, 1); e = np.sqrt((p[..., 0] / .83) ** 2 + (z - 13.6) ** 2) - 11.35
    return smax(d, -np.maximum(np.maximum(-e, np.abs(p[..., 1] - .7) - 1.75), 12. - z), .5)                  # пряди: линия идёт волной, как звук
def torso(p):
    s = sym(p)
    d = cap(p, (0, 1.6, 4), (0, 2.8, -8), 5.1, 5.9)                  # шея
    d = smin(d, cap(s, (2.5, 3.6, -6.5), (16.3, 3.0, -12.8), 3.6, 5.0), 3.6)  # трапеция
    d = smin(d, ell(s, (17.6, 2.4, -17.0), (6.4, 6.6, 8.0)), 3.4)   # плечо
    d = smin(d, ell(p, (0, 1.4, -31), (21.0, 11.6, 21)), 4.5)
    return d
def collar(p):                                                      # капюшон на плечах и ворот
    q = tilt(p, (0, 2.2, -7.0), -17); r = np.sqrt((q[..., 0] / 1.16) ** 2 + q[..., 1] ** 2); d = np.sqrt((r - 7.9) ** 2 + (q[..., 2] / 1.25) ** 2) - 2.0
    return smin(d, ell(p, (0, 11.2, -9.5), (9.4, 4.6, 5.6)), 3.0)
def phones(p):
    s = sym(p); q = s - V(9.0, .7, 9.4); a = np.radians(7); q = np.stack([q[..., 0] * np.cos(a) - q[..., 2] * np.sin(a), q[..., 1], q[..., 0] * np.sin(a) + q[..., 2] * np.cos(a)], -1)
    r = np.sqrt(q[..., 1] ** 2 + (q[..., 2] / 1.12) ** 2); w = np.stack([r - 3.6, np.abs(q[..., 0]) - 1.25], -1); d = np.minimum(w.max(-1), 0) + L(np.maximum(w, 0)) - .95   # чашка
    w = np.stack([r - 2.5, np.abs(q[..., 0] - 2.0) - .5], -1); d = np.minimum(d, np.minimum(w.max(-1), 0) + L(np.maximum(w, 0)) - .35)
    c = p - V(0, .7, 13.6); rr = np.sqrt((c[..., 0] / .83) ** 2 + c[..., 2] ** 2); up = -c[..., 2] - 1.5
    b = np.stack([np.abs(rr - 12.1) - .40, np.abs(c[..., 1]) - 1.35], -1); band = np.minimum(b.max(-1), 0) + L(np.maximum(b, 0)) - .35
    return np.minimum(d, np.maximum(band, up))
POSE = dict(yaw=34., pitch=10., roll=-5.)                             # голова живёт отдельно от плеч: повёрнута и чуть склонена к звуку
def neck(p):
    y, x, r = (np.radians(POSE[k]) for k in ('yaw', 'pitch', 'roll')); c = V(0, 2.2, -1.)
    Rz = np.array([[np.cos(y), -np.sin(y), 0], [np.sin(y), np.cos(y), 0], [0, 0, 1]]); Rx = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]]); Ry = np.array([[np.cos(r), 0, np.sin(r)], [0, 1, 0], [-np.sin(r), 0, np.cos(r)]])
    return (p - c) @ (Rz @ Rx @ Ry) + c
def flesh(p):
    q = p - V(0, 0, 1.6); h = neck(p); return np.minimum(smin(smin(head(h), hair(h), .5), torso(q), 1.2), collar(q))
def body(p): return np.minimum(flesh(p), phones(neck(p)))
def unneck(h):
    y, x, r = (np.radians(POSE[k]) for k in ('yaw', 'pitch', 'roll')); c = V(0, 2.2, -1.)
    Rz = np.array([[np.cos(y), -np.sin(y), 0], [np.sin(y), np.cos(y), 0], [0, 0, 1]]); Rx = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]]); Ry = np.array([[np.cos(r), 0, np.sin(r)], [0, 1, 0], [-np.sin(r), 0, np.cos(r)]])
    return (h - c) @ np.linalg.inv(Rz @ Rx @ Ry) + c
def phone_lines(step=.18):
    """Наушники своими линиями: кольца на чашках, дуги вдоль оголовья. Так они узнаются сразу."""
    out = []; a7 = np.radians(7)
    for sd in (-1,):                                                 # дальняя чашка выглядывала из-за лица пятном у глаза
        for x, r in ((2.86, .55), (2.86, 1.15), (2.86, 1.75), (2.84, 2.35), (2.60, 2.84), (2.22, 3.35), (2.14, 3.95), (1.75, 4.36), (1.20, 4.55), (.62, 4.56), (.04, 4.56), (-.54, 4.56), (-1.12, 4.55)):
            t = np.linspace(0, 2 * np.pi, max(24, int(2 * np.pi * r / step)), endpoint=False); q0, q1, q2 = np.full_like(t, x), np.cos(t) * r, np.sin(t) * r * 1.12
            X_ = q0 * np.cos(a7) + q2 * np.sin(a7); Z_ = -q0 * np.sin(a7) + q2 * np.cos(a7); out.append(np.c_[sd * (X_ + 9.0), q1 + .7, Z_ + 9.4])
    f = np.linspace(-1.68, 1.68, 200); rr = 12.86
    for w in (.25, .85, 1.45):                                       # туда по передней кромке, обратно по задней
        g = np.r_[f, f[::-1]]; y = np.r_[np.full(200, -w), np.full(200, w)]; out.append(np.c_[np.sin(g) * rr * .83, y + .7, np.cos(g) * rr + 13.6])
    return [unneck(q) for q in out]

def grad(f, p, e=.05): return np.stack([f(p + V(e, 0, 0)) - f(p - V(e, 0, 0)), f(p + V(0, e, 0)) - f(p - V(0, e, 0)), f(p + V(0, 0, e)) - f(p - V(0, 0, e))], -1) / (2 * e)

def contour(F, x, y):
    """Замкнутые линии нулевого уровня на сетке F[i, j] = f(x[i], y[j])."""
    I = F < 0; nx, ny = F.shape; pts = {}
    def pt(i, j, h):  # точка на ребре: h=0 вдоль x, 1 вдоль y
        a, b = F[i, j], (F[i + 1, j] if h == 0 else F[i, j + 1]); t = a / (a - b); return (x[i] + (x[i + 1] - x[i]) * t, y[j]) if h == 0 else (x[i], y[j] + (y[j + 1] - y[j]) * t)
    c = I[:-1, :-1] * 1 + I[1:, :-1] * 2 + I[1:, 1:] * 4 + I[:-1, 1:] * 8; nxt = {}
    E = {1: [(3, 0)], 2: [(0, 1)], 3: [(3, 1)], 4: [(1, 2)], 5: [(3, 2), (1, 0)], 6: [(0, 2)], 7: [(3, 2)], 8: [(2, 3)], 9: [(2, 0)], 10: [(0, 3), (2, 1)], 11: [(2, 1)], 12: [(1, 3)], 13: [(1, 0)], 14: [(0, 3)]}
    for i, j in zip(*np.nonzero((c > 0) & (c < 15))):
        e = ((i, j, 0), (i + 1, j, 1), (i, j + 1, 0), (i, j, 1))
        for u, v in E[int(c[i, j])]: nxt[e[u]] = e[v]
    out = []
    while nxt:
        k0, k = nxt.popitem(); l = [k0]
        while k != k0 and k in nxt: l.append(k); k = nxt.pop(k)
        if len(l) > 7: out.append(np.array([pt(*q) for q in l]))
    return out
def even(p, step):
    q = np.vstack([p, p[:1]]); s = np.r_[0, np.cumsum(L(np.diff(q, axis=0)))]; n = max(12, int(s[-1] / step)); t = np.linspace(0, s[-1], n, endpoint=False); return np.stack([np.interp(t, s, q[:, k]) for k in range(q.shape[1])], -1)
def soft(p, k=2):
    for _ in range(k): p = (np.roll(p, 1, 0) + 2 * p + np.roll(p, -1, 0)) / 4
    return p
def seen(q, W, body, n=46):
    """Доля видимости точки из камеры: идём лучом наружу и смотрим, задели ли тело."""
    t = np.full(len(q), .5); m = np.full(len(q), 9.)
    for _ in range(n): d = body(q + W * t[:, None]); m = np.minimum(m, d); t += np.clip(d, .12, 3)
    return np.clip(m / .10 + .6, 0, 1)

def loops(n=84, z0=-23., z1=26.4, turn=8., elev=15., key=(-.66, .10, .74), step=.22):
    """turn: поворот фигуры; elev: высота камеры. Кольца снизу вверх: точки, яркость."""
    t = np.radians(turn); R = np.array([[np.cos(t), -np.sin(t), 0], [np.sin(t), np.cos(t), 0], [0, 0, 1]]); e = np.radians(elev); W = V(0, -np.cos(e), np.sin(e)); K = V(*key); K /= L(K); Wo, Ko = W @ R, K @ R
    x = np.arange(-27, 27.01, .24); y = np.arange(-16, 19.01, .24); X, Y = np.meshgrid(x, y, indexing='ij'); out = []
    for i, z in enumerate(np.linspace(z0, z1, n)):
        for c in contour(flesh(np.stack([X, Y, np.full_like(X, z)], -1)), x, y):
            q = soft(even(np.c_[c, np.full(len(c), z)], step), 2); N = grad(flesh, q); N /= np.maximum(L(N), 1e-6)[:, None]
            f = N @ Wo; rim = (1 - np.clip(np.abs(f), 0, 1)) ** 2.4; k = np.clip(N @ Ko, 0, 1); sh = seen(q + N * .15, Ko, body, 30); b = .10 + 1.15 * k ** 1.1 * (.12 + .88 * sh) + .60 * rim; v = seen(q, Wo, body); b = b * (.045 + .955 * v * np.clip((f + .12) / .16, 0, 1))
            out.append([q @ R.T, b, (z - z0) / (z1 - z0), i, 0.])
    for i, q in enumerate(phone_lines()):
        N = grad(body, q); N /= np.maximum(L(N), 1e-6)[:, None]; v = seen(q + N * .12, Wo, body); f = N @ Wo; k = np.clip(N @ Ko, 0, 1)
        out.append([q @ R.T, (.55 + .75 * k) * (.03 + .97 * v), .62, 200 + i, 1.])
    return out

if __name__ == '__main__':  # быстрый просмотр без Blender: bust.py файл.png [повороты]
    import sys, OpenImageIO as o
    S = 1000; ims = []; KEY = (.62, -.35, .62)
    for turn in map(float, sys.argv[2:] or ['8', '-52']):
        im = np.zeros((S, S)); e = np.radians(15)
        for q, b, h, i, ac in loops(turn=turn, n=78, key=KEY):
            for s in np.linspace(0, 1, 8, endpoint=False):
                A = q * (1 - s) + np.roll(q, -1, 0) * s; x = A[:, 0] * 18 + S / 2; y = S * .54 - (A[:, 2] * np.cos(e) + A[:, 1] * np.sin(e)) * 18
                for dy in (0, 1): np.maximum.at(im, (np.clip(y + dy, 0, S - 1).astype(int), np.clip(x, 0, S - 1).astype(int)), b)
        ims.append(im)
    im = np.clip(np.hstack(ims), 0, 1.3) / 1.3; im = (im ** .7 * 255).astype(np.uint8)[..., None].repeat(3, 2); w = o.ImageOutput.create(sys.argv[1]); w.open(sys.argv[1], o.ImageSpec(im.shape[1], im.shape[0], 3, 'uint8')); w.write_image(im); w.close()
