"""Подробная сетка героя в А-позе из функции расстояния. Результат: cache/hi.npz (сетка) и cache/sdf.npy (поле для нормалей и посадки вершин)."""
import sys, os, numpy as np, openvdb as vdb
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); CACHE = os.path.join(HERE, '..', 'cache')
import body as B, bust
VOX = .0036
A = B.A
def apose():
    a = np.radians(42); r = .5545; N = A(0, .0162, 1.4847); sh = lambda s: N + A(.166 * s, 0, -.064); h = lambda s: sh(s) + r * A(np.sin(a) * s, .05, -np.cos(a))
    return dict(P=(0, 0, .945), up1=(0, .02, 1), up2=(0, .04, 1), head=(0, 1, .02), neck=(0, .10, 1), RH=tuple(h(1)), LH=tuple(h(-1)), Rp=(.35, -1, -.1), Lp=(-.35, -1, -.1), RF=(.128, -.005, .09), LF=(-.128, -.005, .09), Rt=(.12, 1, 0), Lt=(-.12, 1, 0), curl=(.22, .22), seed=17)
if __name__ == '__main__':
    B.V = VOX; B.Field.__init__.__defaults__ = (VOX,); B.NL[0], B.HD[0] = .212, .008; bust.OPEN = True
    F, j, cords, F0, nk, hands = B.body(**apose()); g = vdb.FloatGrid(4 * VOX); g.copyFromArray(np.clip(F.d, -4 * VOX, 4 * VOX)); g.transform = vdb.createLinearTransform(VOX); p, q = g.convertToQuads(0.); p = p + F.lo
    np.savez(os.path.join(CACHE, 'hi.npz'), p=p.astype(np.float32), q=q.astype(np.int32), lo=F.lo, v=VOX, **{k: v for k, v in j.items() if k != 'bent'}); np.save(os.path.join(CACHE, 'sdf.npy'), F.d.astype(np.float16)); print('подробная сетка', F.n, len(p), len(q), {k: np.round(v, 3).tolist() for k, v in j.items() if np.ndim(v) == 1})
