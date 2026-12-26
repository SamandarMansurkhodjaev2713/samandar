"""Зубцы линий: средний излом направления линий между соседними гранями рукавов и плеч, градусы; и объём сгибов"""
from clips import *; d = np.load(os.path.join(CACHE, 'near.npz')); p, f, n = d['p'].astype(float), d['f'], d['n'].astype(float); h = lineheight(p, f); W0 = weights(p); m = p[f].mean(1); arm = (np.abs(m[:, 0]) > .13) & (m[:, 2] > 1.02) & (np.abs(m[:, 0]) < .50); e = {}; pairs = []
for i, t in enumerate(f):
    for a, b in zip(t, np.roll(t, -1)):
        k = (min(a, b), max(a, b))
        if k in e: pairs.append((e[k], i))
        else: e[k] = i
pr = np.array([q for q in pairs if arm[q[0]] and arm[q[1]]])
def kink(v, h):
    a, b, c = (v[f[:, i]] for i in range(3)); N = np.cross(b - a, c - a); A2 = np.maximum((N * N).sum(1), 1e-16); g = (np.cross(N, c - b) * h[f[:, 0]][:, None] + np.cross(N, a - c) * h[f[:, 1]][:, None] + np.cross(N, b - a) * h[f[:, 2]][:, None]) / A2[:, None]; t = np.cross(N, g); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-12; w = np.sqrt(np.sqrt(A2[pr[:, 0]] * A2[pr[:, 1]])); c = np.clip((t[pr[:, 0]] * t[pr[:, 1]]).sum(1), -1, 1); return float((np.degrees(np.arccos(c)) * w).sum() / w.sum())
P = [('idle', 1.), ('boom', 1.), ('guide', 1.5), ('guide', 5.6), ('type', 1.), ('camera', 1.), ('wave', 1.)]; S = {q: solve(**CLIPS[q[0]][0](q[1])) for q in P}
for k in (2, 4, 7, 12, 20):
    i4, w4 = top4(smooth(W0, f, k)); W = np.zeros_like(W0); np.put_along_axis(W, i4, w4, 1); print('сглаживаний', k, {q[0] + str(q[1]): round(kink(skin(p, W, *S[q]), h), 1) for q in P}, 'покой', round(kink(p, h), 1))
