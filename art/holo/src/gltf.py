"""Запись GLB без Blender. Внутри расчёты в осях: x вправо от героя, y вперёд, z вверх, метры. В файле: Y вверх, герой смотрит в +Z."""
import json, struct, numpy as np
M = np.array([[-1., 0, 0], [0, 0, 1], [0, 1, 0]]); ax = lambda v: np.asarray(v, float) @ M.T; axR = lambda R: M @ R @ M.T
def quat(R):
    """матрицы (n, 3, 3) -> кватернионы (x, y, z, w) с непрерывным знаком"""
    R = np.asarray(R, float).reshape(-1, 3, 3); K = np.zeros((len(R), 4, 4)); a = R; K[:, 0, 0] = a[:, 0, 0] - a[:, 1, 1] - a[:, 2, 2]; K[:, 1, 1] = a[:, 1, 1] - a[:, 0, 0] - a[:, 2, 2]; K[:, 2, 2] = a[:, 2, 2] - a[:, 0, 0] - a[:, 1, 1]; K[:, 3, 3] = a[:, 0, 0] + a[:, 1, 1] + a[:, 2, 2]
    for i, j, v in ((0, 1, a[:, 0, 1] + a[:, 1, 0]), (0, 2, a[:, 0, 2] + a[:, 2, 0]), (1, 2, a[:, 1, 2] + a[:, 2, 1]), (0, 3, a[:, 2, 1] - a[:, 1, 2]), (1, 3, a[:, 0, 2] - a[:, 2, 0]), (2, 3, a[:, 1, 0] - a[:, 0, 1])): K[:, i, j] = K[:, j, i] = v
    q = np.linalg.eigh(K)[1][:, :, 3]; q *= np.where(q[:, 3:] < 0, -1, 1)
    for i in range(1, len(q)):
        if q[i] @ q[i - 1] < 0: q[i] = -q[i]
    return q
def qslerp(a, b, t): d = np.clip((a * b).sum(-1), -1, 1); s = np.where(d < 0, -1., 1.); th = np.arccos(np.clip(np.abs(d), 0, 1)); k = th < 1e-5; sn = np.where(k, 1, np.sin(th)); return np.where(k, 1 - t, np.sin((1 - t) * th) / sn)[..., None] * a + (np.where(k, t, np.sin(t * th) / sn) * s)[..., None] * b
def thin(v, rot, tol):
    """самый редкий равномерный шаг ключей, при котором ошибка меньше tol (градусы или метры)"""
    n = len(v) - 1; err = (lambda a, b: np.degrees(2 * np.arccos(np.clip(np.abs((a * b).sum(-1)), 0, 1)))) if rot else (lambda a, b: np.linalg.norm(a - b, axis=-1))
    if err(v, np.broadcast_to(v[:1], v.shape)).max() < tol * .25: return None
    for s in (12, 8, 6, 4, 3, 2):
        if n % s: continue
        i = np.arange(n + 1); k = np.minimum(i // s, n // s - 1) * s; t = (i - k) / s; r = qslerp(v[k], v[k + s], t) if rot else v[k] + (v[k + s] - v[k]) * t[:, None]
        if err(v, r).max() < tol: return s
    return 1
class Glb:
    def __init__(s, extras=None): s.b = bytearray(); s.J = dict(asset=dict(version='2.0', generator='holo'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], animations=[], skins=[]); s.T = {}; s.J['asset'].update(extras=extras) if extras else None
    def acc(s, a, typ, target=None, norm=False, mm=False, stride=None):
        a = np.ascontiguousarray(a); s.b += b'\0' * (-len(s.b) % 4); v = dict(buffer=0, byteOffset=len(s.b), byteLength=a.nbytes); v.update(target=target) if target else None; s.b += a.tobytes(); s.J['bufferViews'].append(v); c = {'float32': 5126, 'uint16': 5123, 'uint8': 5121, 'int16': 5122, 'uint32': 5125}[a.dtype.name]; d = dict(bufferView=len(s.J['bufferViews']) - 1, componentType=c, count=a.size if typ == 'SCALAR' else len(a), type=typ)
        if norm: d['normalized'] = True
        if mm: r = a.reshape(d['count'], -1); d.update(min=r.min(0).tolist(), max=r.max(0).tolist())
        s.J['accessors'].append(d); return len(s.J['accessors']) - 1
    def material(s, name, color, rough=1., metal=0., emit=None, double=False): m = dict(name=name, pbrMetallicRoughness=dict(baseColorFactor=[*color, 1.], roughnessFactor=rough, metallicFactor=metal)); m.update(emissiveFactor=list(emit)) if emit else None; m.update(doubleSided=True) if double else None; s.J['materials'].append(m); return len(s.J['materials']) - 1
    def mesh(s, name, prims):
        """prims: словари p, n, f, h, line, ao, u2 (два числа 0..1), uv, joints, weights, mat"""
        P = []
        for q in prims:
            used = np.unique(q['f']); k = np.full(len(q['p']), -1); k[used] = np.arange(len(used)); g = lambda a: np.asarray(a)[used]; f = k[q['f']]; n = len(used); one = np.ones(n); n8 = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
            A = dict(POSITION=s.acc(ax(g(q['p'])).astype(np.float32), 'VEC3', 34962, mm=True), NORMAL=s.acc((lambda v: v / np.linalg.norm(v, axis=1)[:, None])(ax(g(q['n']))).astype(np.float32), 'VEC3', 34962)); uv = g(q['uv']) if q.get('uv') is not None else np.zeros((n, 2)); A['TEXCOORD_0'] = s.acc(uv.astype(np.float32), 'VEC2', 34962) if q.get('uv') is not None else None
            A['TEXCOORD_1'] = s.acc(np.c_[g(q['h']), g(q['line'])].astype(np.float32), 'VEC2', 34962); u2 = g(q['u2']) if q.get('u2') is not None else np.zeros((n, 2)); A['TEXCOORD_2'] = s.acc(np.clip(np.round(u2 * 65535), 0, 65535).astype(np.uint16), 'VEC2', 34962, True); ao = g(q['ao']) if q.get('ao') is not None else one; A['COLOR_0'] = s.acc(np.c_[n8(ao), n8(ao), n8(ao), n8(g(q['fade']) if q.get('fade') is not None else one)], 'VEC4', 34962, True)
            if q.get('uv') is None: A['TEXCOORD_0'] = s.acc(np.zeros((n, 2), np.uint16), 'VEC2', 34962, True)
            if 'joints' in q:
                w = g(q['weights']); w8 = np.floor(w * 255).astype(int); r = 255 - w8.sum(1); o = np.argsort(-(w * 255 - w8), 1)
                for c in range(4): w8[np.arange(n), o[:, c]] += (r > c)
                j = g(q['joints']).copy(); j[w8 == 0] = 0; A['JOINTS_0'] = s.acc(j.astype(np.uint8), 'VEC4', 34962); A['WEIGHTS_0'] = s.acc(w8.astype(np.uint8), 'VEC4', 34962, True)
            f = f.ravel(); P.append(dict(attributes=A, indices=s.acc(f.astype(np.uint16 if n < 65535 else np.uint32), 'SCALAR', 34963), material=q['mat']))
        s.J['meshes'].append(dict(name=name, primitives=P)); return len(s.J['meshes']) - 1
    def node(s, name, parent=None, t=None, R=None, extras=None, **k):
        d = dict(name=name, **k); d.update(extras=extras) if extras else None
        if t is not None and np.abs(t).max() > 0: d['translation'] = [round(float(x), 6) for x in ax(t)]
        if R is not None: d['rotation'] = quat(axR(R))[0].tolist()
        s.J['nodes'].append(d); i = len(s.J['nodes']) - 1; (s.J['scenes'][0]['nodes'] if parent is None else s.J['nodes'][parent].setdefault('children', [])).append(i); return i
    def skin(s, name, joints, R0): m = np.tile(np.eye(4), (len(R0), 1, 1)); m[:, 3, :3] = -ax(R0); s.J['skins'].append(dict(name=name, joints=joints, skeleton=joints[0], inverseBindMatrices=s.acc(m.astype(np.float32).reshape(len(R0), 16), 'MAT4'))); return len(s.J['skins']) - 1
    def anim(s, name, fps, tracks):
        """tracks: (узел, 'rotation' | 'translation', массив по кадрам: матрицы или точки)"""
        A = dict(name=name, channels=[], samplers=[]); T = {}; stat = [0, 0]
        for node, path, v in tracks:
            ro = path == 'rotation'; v = quat(np.array([axR(R) for R in v])) if ro else ax(v); st = thin(v, ro, .10 if ro else .0002); n = len(v) - 1; k = v[::st] if st else v[:1]; key = st or 0
            if key not in T: T[key] = s.acc((np.arange(0, n + 1, st) / fps if st else np.zeros(1)).astype(np.float32), 'SCALAR', mm=True)
            out = s.acc(np.round(k * 32767).astype(np.int16), 'VEC4', norm=True) if ro else s.acc(k.astype(np.float32), 'VEC3'); A['samplers'].append(dict(input=T[key], output=out, interpolation='LINEAR')); A['channels'].append(dict(sampler=len(A['samplers']) - 1, target=dict(node=node, path=path))); stat[0] += len(k); stat[1] += 1
        s.J['animations'].append(A); return stat
    def write(s, path):
        J = {k: v for k, v in s.J.items() if v not in ([], None)}; J['buffers'] = [dict(byteLength=len(s.b) + (-len(s.b) % 4))]; s.b += b'\0' * (-len(s.b) % 4); j = json.dumps(J, separators=(',', ':'), ensure_ascii=False).encode(); j += b' ' * (-len(j) % 4); open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(s.b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(s.b), 0x004E4942) + bytes(s.b)); return 28 + len(j) + len(s.b)
