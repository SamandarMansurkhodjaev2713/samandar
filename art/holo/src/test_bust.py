"""Бюст: ракурс кадра hero-v3, глина, клип listen"""
import make_bust as K; from make_bust import *
d = np.load(os.path.join(CACHE, 'bust-out.npz')); p, f, n, W, line, ring, fade = d['p'], d['f'], d['n'], d['weights'], d['line'], d['u2'][:, 0], d['fade']; J0, hx = d['J0'], d['hx']; r = lambda f_, a, b: (lambda x: x * x * (3 - 2 * x))(np.clip((f_ - a) / (b - a), 0, 1))
def pose(t):
    c, nk, h, up = listen(t, 8., hx); X = [J0[0], J0[1] + A(0, 0, up)]; X.append(X[1] + c @ (J0[2] - J0[1])); X.append(X[2] + nk @ (J0[3] - J0[2])); Q = [np.eye(3), c, nk, h]; g = lambda v, w: sum(w[:, i:i + 1] * ((v - J0[i]) @ Q[i].T + X[i]) for i in range(4)); m = lambda v, w: sum(w[:, i:i + 1] * (v @ Q[i].T) for i in range(4)); o = np.zeros((len(d['hp']), 4)); o[:, 3] = 1; return g(p, W), m(n, W), g(d['hp'], o), m(d['hn'], o)
def pic(t, az, el, c, sp, w, h, mode='lines', P=62):
    v, m, hq, hn = pose(t); hm = d['hm']; return look.shot([(v, f, m, line, None), (hq, d['hf'][hm == 0], hn, None, (1., .16, .07)), (hq, d['hf'][hm == 1], hn, None, (.22, .03, .02))], w, h, az, el, np.array(c), sp, mode)
if __name__ == '__main__':
    P = os.path.join(HERE, '..', 'probe', 'bust.png'); c = (0, -.62, .22)
    look.sheet([[pic(0, 0, 15, c, .92, 700, 420), pic(0, 0, 15, c, .92, 700, 420, 'clay')], [pic(t, 0, 12, (-.02, -.6, .34), .62, 280, 340, 'clay') for t in (0, .2, .45, 2.2, 5.0)], [pic(0, a, e, c, 1.15, 350, 340, m) for a, e, m in ((90, 15, 'clay'), (180, 20, 'clay'), (-50, 25, 'lines'), (0, 89, 'lines'))]], P)
