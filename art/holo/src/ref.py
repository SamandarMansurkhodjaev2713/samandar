"""Опорные точки для проверки файла в three: cache/ref.json"""
import json; from clips import *; from gltf import ax; from make_holo import body, UP
r = np.random.RandomState(2); o = dict(near=[], far=[]); C = {}
for tag in ('near', 'far'):
    b = body(tag, 4 if tag == 'near' else 1); used = np.unique(b['f']); W = np.zeros((len(b['p']), len(NAMES))); np.put_along_axis(W, b['joints'], b['weights'], 1); C[tag] = (b['p'] - UP, W, used)
for name, (f, T, _) in CLIPS.items():
    for t in np.r_[0, r.rand(6) * T, T * .9999]:
        S = solve(**f(t))
        for tag in ('near', 'far'): p, W, used = C[tag]; k = np.arange(0, len(used), 37); o[tag].append(dict(clip=name, t=float(t), k=k.tolist(), p=np.round(ax(skin(p[used[k]], W[used[k]], *S) + UP), 6).tolist()))
Q, X = solve(**type_(2.)); S = sockets(); w = lambda s: (lambda pr, at, R: ax(UP + X[IDX[pr]] + Q[IDX[pr]] @ (at - R0[IDX[pr]])).tolist())(*S[s]); o['lap'] = dict(clip='type', t=2., p=w('socket_lap')); Q, X = solve(**boom(3.)); m, d = boomline(3.); o['boom'] = dict(clip='boom', t=3., p=w('socket_boom'), far=ax(UP + m - d * BL / 2 + d * 2.).tolist()); o['cam'] = dict(clip='camera', t=2., p=ax(UP + PIV + E(*pan(2.)) @ (A(.215, .515, 1.135) - PIV)).tolist())
json.dump(o, open(os.path.join(CACHE, 'ref.json'), 'w'))
