"""Сборка holo.glb и props.glb."""
import sys, time; from clips import *; import phones, props; from gltf import Glb; from mesh import Sdf
OUT = os.path.join(HERE, '..'); t0 = time.time()
UP = A(0, 0, -float(np.load(os.path.join(CACHE, 'near.npz'))['p'][:, 2].min()))      # ноль файла на подошвах
BLUE, RED, DARK = (.42, .62, 1.), (.92, .062, .026), (.10, .12, .16)
def body(name, k):
    d = np.load(os.path.join(CACHE, name + '.npz')); p, f, n = d['p'].astype(float), d['f'], d['n'].astype(float); W = smooth(weights(p), f, k); i4, w4 = top4(W); hc = REST['head']; l = p - HC0; r = np.linalg.norm(l, axis=1); face = sst(l[:, 1], .035, .070) * (1 - sst(r, .125, .150)) * (1 - sst(l[:, 2], .045, .075)) * sst(l[:, 2], -.115, -.085)
    q = phones.build(**(phones.NEAR if name == 'near' else phones.FAR))[0]; cup = [q[(q[:, 0] - HC0[0]) * s > .07].mean(0) for s in (1, -1)]; g = np.zeros(len(p))
    for c in cup: v = c - p; m = np.linalg.norm(v, axis=1); g = np.maximum(g, (1 - sst(m, .045, .125)) * np.clip((v * n).sum(1) / m * 1.3 + .25, 0, 1))
    return dict(p=p + UP, n=n, f=f, h=p[:, 2] + UP[2], line=lineheight(p, f, it=24 if name == 'near' else 8) + UP[2], ao=d['ao'], u2=np.c_[face, g], joints=i4, weights=w4)
def main(only=None):
    G = Glb(dict(height=round(float(HC0[2] + .143 + UP[2]), 2), up='Y', forward='+Z', fps=FPS, walkSpeed=round(WV, 3))); mb = G.material('holo', BLUE); mp = G.material('phones', RED, .35); root = G.node('hero'); nid = {}
    for i, n in enumerate(NAMES): nid[n] = G.node(n, root if PAR[i] < 0 else nid[NAMES[PAR[i]]], OFF[n] if PAR[i] >= 0 else R0[i] + UP)
    J = [nid[n] for n in NAMES]; sk = G.skin('hero', J, R0 + UP); tri = {}
    for tag, k in (('near', 4), ('far', 1)):
        b = body(tag, k); G.node('hero_' + tag, root, mesh=G.mesh('hero_' + tag, [dict(b, mat=mb)]), skin=sk); q, f, n, m = phones.build(**(phones.NEAR if tag == 'near' else phones.FAR)); G.node('phones_' + tag, nid['head'], mesh=G.mesh('phones_' + tag, [dict(p=q - R0[IDX['head']], n=n, f=f, h=q[:, 2] + UP[2], line=q[:, 2] + UP[2], mat=mp)])); tri[tag] = (len(b['f']), len(f))
    for s, (pr, at, R) in sockets().items(): G.node(s, nid[pr], at - R0[IDX[pr]], R)
    cp = G.node('cam_pan', root, PIV + UP); G.node('cam_grip_R', cp, A(.215, .515, 1.135) - PIV); G.node('cam_grip_L', cp, A(-.120, .640, 1.215) - PIV)
    for name in only or CLIPS:
        F, loop = frames(name); Q = np.array([a for a, _ in F]); X = np.array([a for _, a in F]); L = np.stack([Q[:, i] if PAR[i] < 0 else np.einsum('nji,njk->nik', Q[:, PAR[i]], Q[:, i]) for i in range(len(NAMES))], 1); tr = [(J[0], 'translation', X[:, 0] + UP)] + [(J[i], 'rotation', L[:, i]) for i in range(len(NAMES))]
        if name == 'camera': tr.append((cp, 'rotation', np.array([E(*pan(i / FPS)) for i in range(len(F))])))
        print(name, 'ключей', *G.anim(name, FPS, tr), 'из', len(F) * len(NAMES))
    print('треугольники (тело, наушники)', tri, 'holo.glb', round(G.write(os.path.join(OUT, 'holo.glb')) / 1024), 'КБ', round(time.time() - t0, 1), 'с')
    G = Glb(dict(up='Y', forward='+Z')); ma, mk, ms, mf = G.material('props', BLUE, .5), G.material('props_dark', DARK, .6), G.material('screen', (.02, .03, .05), .2, emit=(.30, .45, .85)), G.material('fur', (.30, .42, .70)); b, k, lid, scr, hinge = props.laptop(); L = G.node('laptop'); G.node('laptop_base', L, mesh=G.mesh('laptop_base', [dict(b, mat=ma), dict(k, mat=mk)])); H = G.node('laptop_lid', L, hinge, rot((1, 0, 0), -props.OPEN), mesh=G.mesh('laptop_lid', [dict(lid, mat=ma)])); G.node('laptop_screen', H, mesh=G.mesh('laptop_screen', [dict(scr, mat=ms)]))
    p, g, m, fk, tip = props.boom(); L = G.node('boom'); G.node('boom_pole', L, mesh=G.mesh('boom_pole', [dict(p, mat=ma), dict(g, mat=mk)])); G.node('boom_mic', L, tip, mesh=G.mesh('boom_mic', [dict(m, mat=mf), dict(fk, mat=mk)])); n = {x['name']: sum(G.J['accessors'][q['indices']]['count'] // 3 for q in x['primitives']) for x in G.J['meshes']}; print('props.glb', n, round(G.write(os.path.join(OUT, 'props.glb')) / 1024), 'КБ')
if __name__ == '__main__': main(sys.argv[1:] or None)
