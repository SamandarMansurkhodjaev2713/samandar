"""Просмотр без видеокарты: треугольники, буфер глубины и строки по высоте, как в шейдере сайта."""
import numpy as np, OpenImageIO as o
def shot(parts, W, H, az, el, ctr, span, mode='lines', per=62., bg=.045):
    """parts: [(вершины, грани, нормали, высота строк или None, цвет)]; az: поворот камеры вокруг фигуры, 0 смотрит в лицо."""
    a, e = np.radians(az), np.radians(el); F = -np.array([np.sin(a) * np.cos(e), np.cos(a) * np.cos(e), np.sin(e)]); R = np.cross(F, [0, 0, 1.]); R /= np.linalg.norm(R); V = np.cross(R, F); K = -F * .55 + R * -.62 + V * .55; K /= np.linalg.norm(K); px = H / span; im = np.full((H, W, 3), bg); D = np.full(H * W, 1e9); rs = np.random.RandomState(1); I, Z, C = [], [], []
    for p, f, n, h, col in parts:
        x = (p - ctr) @ R * px + W / 2; y = H / 2 - (p - ctr) @ V * px; z = (p - ctr) @ F; t = np.abs((x[f[:, 1]] - x[f[:, 0]]) * (y[f[:, 2]] - y[f[:, 0]]) - (x[f[:, 2]] - x[f[:, 0]]) * (y[f[:, 1]] - y[f[:, 0]])) / 2; k = np.ceil(t * 6 + 1).astype(int); i = np.repeat(np.arange(len(f)), k); r = np.sqrt(rs.rand(len(i))); s = rs.rand(len(i)); b = np.stack([1 - r, r * (1 - s), r * s], 1); g = f[i]; mix = lambda v: (v[g] * (b if v.ndim == 1 else b[..., None])).sum(1); X, Y, z = mix(x), mix(y), mix(z); q = mix(n); q /= np.linalg.norm(q, axis=1)[:, None] + 1e-9; fv = -(q @ F); li = np.clip(q @ K, 0, 1); ok = (X >= 0) & (X < W) & (Y >= 0) & (Y < H); L = .16 + .84 * li ** 1.2
        if h is not None and mode == 'lines': hh = mix(h); u = (hh * per) % 1; ln = np.clip(1.6 - np.abs(u - .5) * 5.2, 0, 1); c = np.stack([L * ln * m + .03 for m in (.80, .92, 1.05)], 1) + (np.clip(1 - np.abs(fv), 0, 1) ** 4 * .30)[:, None] * np.array([.15, .5, 1.])
        elif mode == 'weights' and col is not None and np.ndim(col) == 2: c = mix(col) * (.35 + .65 * L)[:, None]
        else: c = L[:, None] * np.array(col if np.ndim(col) == 1 else (.8, .8, .82))[None]
        I.append((Y[ok].astype(int) * W + X[ok].astype(int))); Z.append(z[ok]); C.append(c[ok])
    I, Z, C = np.concatenate(I), np.concatenate(Z), np.concatenate(C); s = np.argsort(-Z, kind='stable'); im = im.reshape(-1, 3); im[I[s]] = C[s]; return np.clip(im.reshape(H, W, 3), 0, 1)
def sheet(rows, path):
    im = np.vstack([np.hstack(r) for r in rows]); im = np.ascontiguousarray((np.clip(im, 0, 1) ** (1 / 2.2)).astype(np.float32)); w = o.ImageOutput.create(path); w.open(path, o.ImageSpec(im.shape[1], im.shape[0], 3, 'uint8')); w.write_image(im); w.close()
