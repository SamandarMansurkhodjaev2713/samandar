"""Крупные проверки: руки на клавишах, хват удочки и ручки, лицо, дальняя сетка."""
import sys; from clips import *; import look, phones, props; from make_holo import body, UP
B = {k: body(k, 4 if k == 'near' else 1) for k in ('near', 'far')}; H = {k: phones.build(**(phones.NEAR if k == 'near' else phones.FAR)) for k in B}; red = (1., .16, .07); b_ = IDX['head']; SO = sockets(); lb, lk, ll, ls, hg = props.laptop(); bp, bg, bm, bf, tip = props.boom()
for k in B: W = np.zeros((len(B[k]['p']), len(NAMES))); np.put_along_axis(W, B[k]['joints'], B[k]['weights'], 1); B[k]['W'] = W; B[k]['p'] = B[k]['p'] - UP
def part(q, R, o, col): return (q['p'] @ R.T + o, q['f'], q['n'] @ R.T, None, col)
def shot(tag, name, t, c, sp, az, el, wd=300, ht=380, mode='clay'):
    Q, X = solve(**CLIPS[name][0](t)); b = B[tag]; v, m = skin(b['p'], b['W'], Q, X, b['n']); q, tri, hn, hm = H[tag]; P = [(v, b['f'], m, b['line'], None), ((q - R0[b_]) @ Q[b_].T + X[b_], tri, hn @ Q[b_].T, None, red)]
    for s, n in (('socket_lap', 'type'), ('socket_boom', 'boom')):
        if name == n:
            pr, at, R = SO[s]; i = IDX[pr]; o = X[i] + Q[i] @ (at - R0[i]); R = Q[i] @ R
            if n == 'type': RL = R @ rot((1, 0, 0), -props.OPEN); P += [part(lb, R, o, (.55, .62, .8)), part(lk, R, o, (.25, .27, .33)), part(ll, RL, o + R @ hg, (.45, .55, .8))]
            else: P += [part(bp, R, o, (.6, .65, .8)), part(bg, R, o, (.25, .27, .33)), part(bm, R, o + R @ tip, (.5, .6, .9)), part(bf, R, o + R @ tip, (.25, .27, .33))]
    if isinstance(c, str): c = X[IDX[c]] + Q[IDX[c]] @ (HAND[1 if c.endswith('R') else -1] * .06 if c.startswith('hand') else A(0, .03, .07))
    return look.shot(P, wd, ht, az, el, np.array(c), sp, mode)
if __name__ == '__main__':
    P = os.path.join(HERE, '..', 'probe', 'close.png')
    look.sheet([[shot('near', 'type', 1., LAP + A(0, -.02, .06), .42, a, e) for a, e in ((150, 35), (200, 50), (75, 12), (20, 25))] + [shot('near', 'type', 5.6, LAP + A(0, -.02, .06), .42, 200, 50)], [shot('near', 'boom', 1., 'hand_R', .30, 40, 10), shot('near', 'boom', 1., 'hand_L', .30, 30, 10), shot('near', 'boom', 1., 'hand_R', .30, 200, 10), shot('near', 'camera', 1., 'hand_R', .34, 60, 20), shot('near', 'camera', 1., 'hand_L', .34, 40, 20)]], P)
    look.sheet([[shot('near', n, t, 'head', .42, a, 4) for n, t, a in (('idle', 1., 0), ('type', 1., 30), ('type', 5.6, 20), ('guide', 1.4, 20), ('walk', .2, 60))], [shot('far', n, t, c, s, a, 6, mode=m) for n, t, c, s, a, m in (('idle', 1., (0, 0, .9), 2., 20, 'lines'), ('type', 1., (0, .1, .7), 1.7, 50, 'clay'), ('walk', .1, (0, 0, .9), 2., 80, 'clay'), ('camera', 2., (0, .1, .9), 2., 50, 'clay'), ('boom', 2., (-.6, 1.2, 1.1), 3.4, 60, 'clay'))]], P.replace('close', 'faces'))
