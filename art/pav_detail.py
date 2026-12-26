# Бесшовная мелочь бетона 512 на 1,5 м: RG наклон поверхности (0,25 на край шкалы), B зерно вокруг середины. Высоты те же, что в kit.concrete.
import numpy as np, os
N, L = 512, 1.5; rng = np.random.RandomState(5); f = np.fft.fftfreq(N, 1 / N); KX, KY = np.meshgrid(f, f); HERE = os.path.dirname(os.path.abspath(__file__))


def noise(lo, hi, sx=1., sy=1., fall=1.0, seed=0):
    """шум из волн: lo..hi циклов на сторону, sx и sy вытягивают рисунок; края сходятся сами"""
    r = np.random.RandomState(seed); w = np.fft.fft2(r.randn(N, N)); k = np.hypot(KX * sx, KY * sy); a = np.where((k >= lo) & (k <= hi), 1 / np.maximum(k, 1e-6) ** (1 + fall), 0); v = np.real(np.fft.ifft2(w * a)); return (v - v.mean()) / v.std()


def cells(n, seed):
    """расстояние до ближайшего зерна щебня, с переходом через край"""
    r = np.random.RandomState(seed); P = r.rand(n, n, 2); g = (np.arange(N) + .5) / N * n; X, Y = np.meshgrid(g, g); ix, iy = X.astype(int), Y.astype(int); d = np.full((N, N), 9.)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1): q = P[(iy + b) % n, (ix + a) % n]; d = np.minimum(d, np.hypot(ix + a + q[..., 0] - X, iy + b + q[..., 1] - Y))
    return d


big = noise(2, 40, fall=.7, seed=1); mid = noise(24, 120, fall=.5, seed=2); sweep = noise(10, 70, sx=9., sy=1., fall=.5, seed=3); ag = cells(118, 4); pit = np.clip(noise(30, 160, fall=.2, seed=7) - 2.3, 0, 1)
h = .0022 * (.5 * big * .10 + .10 * mid * .16 + .05 * ag * .6 + .22 * sweep * .12) - .00035 * pit                        # метры
h *= .75; dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * L / N); dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * L / N); print('наклон, среднее квадратичное', dx.std().round(4), dy.std().round(4), 'предел', np.abs([dx, dy]).max().round(3))
# в мире three вторая ось текстуры это z = -y Blender: наклон по оси текстуры берём как есть, нормаль = (-dh/dx, 1, -dh/dz)
grain = np.clip(.5 + .05 * mid + .07 * noise(90, 250, fall=0, seed=9) - .5 * pit - .05 * np.abs(sweep), 0, 1); a = np.stack([np.clip(.5 - dx / .5, 0, 1), np.clip(.5 - dy / .5, 0, 1), grain], 2); np.save(HERE + '/out/pav_detail.npy', a.astype(np.float16)); print('края', float(np.abs(a[0] - a[-1]).mean()), float(np.abs(a[1] - a[0]).mean()))
