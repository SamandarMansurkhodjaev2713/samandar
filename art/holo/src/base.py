"""Новый герой, шаг 1: формы частей из функций расстояния. Каждая вещь отдельно: у ткани, волос, кистей и обуви свои линии.
python3.13 base.py [часть ...]: cache/b_<часть>.npz (p, q). Метры, Z вверх, лицом вдоль +Y, правая рука в +X. Суставы те же, что в hi.npz."""
import sys, os, numpy as np, openvdb as vdb
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); CACHE = os.path.join(HERE, '..', 'cache')
import body as B, bust
A, U, sst = B.A, B.U, B.sst
J = np.load(os.path.join(CACHE, 'hi.npz')); N, P, HC, HR = J['N'], J['P'], J['HC'], J['HR']
SH = {s: N + A(.166 * s, 0, -.064) for s in (1, -1)}; EL = {1: J['RE'], -1: J['LE']}; WR = {1: J['RW'], -1: J['LW']}; AN = {1: J['RA'], -1: J['LA']}; HIP = {s: P + A(.094 * s, 0, -.015) for s in (1, -1)}
TOE = {s: U(A(.12 * s, 1, 0)) for s in (1, -1)}
def knee(s): h, a = HIP[s], AN[s]; L = np.linalg.norm(a - h); x = (.435 ** 2 - .43 ** 2 + L * L) / (2 * L); n = (a - h) / L; p = U(TOE[s] + A(0, 0, .15)); p = U(p - n * (p @ n)); return h + n * x + p * np.sqrt(max(.435 ** 2 - x * x, 0))
KN = {s: knee(s) for s in (1, -1)}
def field(lo, hi, v): B.V = v; B.Field.__init__.__defaults__ = (v,); return B.Field(lo, hi, v)
def mesh(F, name=None, iso=0.):
    v = F.v; g = vdb.FloatGrid(4 * v); g.copyFromArray(np.clip(F.d, -4 * v, 4 * v).astype(np.float32)); g.transform = vdb.createLinearTransform(v); p, q = g.convertToQuads(iso); p = p + F.lo
    if name: np.savez(os.path.join(CACHE, f'b_{name}.npz'), p=p.astype(np.float32), q=q.astype(np.int32)); print(name, len(p), len(q), np.round(p.min(0), 3), np.round(p.max(0), 3), flush=True)
    return p, q
def grid(F): return np.meshgrid(*[np.arange(n) * F.v + o for n, o in zip(F.n, F.lo)], indexing='ij', sparse=True)
def column(F, rows, off=0., pw=2.3):
    """туловище: сечения по высоте (z, полуширина, полуглубина, вынос вперёд), сверхэллипс"""
    r = np.array(rows, float); x, y, z = grid(F); a, b, c = (np.interp(z, r[:, 0], r[:, i]) for i in (1, 2, 3)); a, b = a + off, b + off; k = (np.abs(x / a) ** pw + np.abs((y - c) / b) ** pw) ** (1 / pw); d = (k - 1) * np.minimum(a, b); e = np.maximum(r[0, 0] - off - z, z - r[-1, 0] - off); return np.maximum(d, e).astype(np.float32)
COAT = [(.858, .168, .128, -.006), (.885, .180, .138, -.006), (.93, .181, .139, -.004), (1.02, .173, .131, .0), (1.12, .172, .129, .004), (1.21, .181, .133, .010), (1.29, .186, .132, .010), (1.36, .172, .118, .006), (1.42, .130, .096, .002), (1.465, .092, .082, .004), (1.50, .080, .076, .008)]
def coat(off=0., v=.004):
    F = field(A(-.62, -.24, .80), A(.62, .26, 1.56), v); F.d = column(F, COAT, off)
    for s in (1, -1):
        b = U(WR[s] - EL[s]); F.cone(SH[s] - A(.045 * s, 0, 0), SH[s] + U(EL[s] - SH[s]) * .02, .068 + off, .074 + off, .055); F.cone(SH[s], EL[s], .073 + off, .062 + off, .045); F.cone(EL[s], WR[s] - b * .085, .062 + off, .055 + off, .025); F.cone(WR[s] - b * .085, WR[s] - b * .052, .055 + off, .038 + off, .010)
    return F
def slacks(off=0., v=.004):
    F = field(A(-.30, -.24, .02), A(.30, .30, 1.02), v)
    for s in (1, -1):
        h, k, a = HIP[s], KN[s], AN[s]; d = U(a - k)
        F.cone(h, h * .45 + k * .55, .104 + off, .088 + off, .05); F.cone(h * .45 + k * .55, k, .088 + off, .077 + off, .035); F.cone(k, k * .5 + a * .5, .077 + off, .073 + off, .03); F.cone(k * .5 + a * .5, a + d * .012, .073 + off, .070 + off, .02)
    F.ell(P - A(0, .020, .008), np.eye(3), (.172 + off, .130 + off, .128 + off), .05); z = grid(F)[2]; F.d = np.maximum(F.d, z - .985).astype(np.float32); F.d = np.maximum(F.d, .078 - z).astype(np.float32); return F
if __name__ == '__main__':
    want = sys.argv[1:] or ['coat', 'slacks']
    if 'coat' in want: mesh(coat(v=.0062), 'coat'); mesh(coat(-.013, .008), 'coat_in')
    if 'slacks' in want: mesh(slacks(v=.0062), 'slacks'); mesh(slacks(-.013, .008), 'slacks_in')
