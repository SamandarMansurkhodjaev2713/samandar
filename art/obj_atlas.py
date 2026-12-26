"""Собирает коробки в один файл: 16 клеток 4 x 4, клетка 32 пустая. Развёртка коробки = (своя + номер клетки) / 4. python obj_atlas.py [сторона]"""
import sys, os, json, struct, numpy as np, OpenImageIO as oi
O = os.path.dirname(os.path.abspath(__file__)) + '/out'; S = int(sys.argv[1]) if len(sys.argv) > 1 else 4096; C = S // 4; A = np.zeros((S, S, 3), np.float32)
nodes, meshes, acc, views, blob, meta = [], [], [], [], b'', {}; mats = [dict(name='b'), dict(name='film')]
def add(a, target, typ, comp, mm=False):
    global blob
    blob += b'\0' * (-len(blob) % 4); views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); blob += a.tobytes(); q = dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=typ)
    if mm: q.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    acc.append(q); return len(acc) - 1
for r in range(4):
    for c in range(4):
        k = '%d%d' % (r + 1, c + 1); f = O + '/obj_box_' + k
        if not os.path.exists(f + '.glb'): continue
        meta[k] = json.load(open(f + '.json')); b = open(f + '.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); D = b[28 + n:]
        def rd(i):
            a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']]; w = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)[a['type']]; q = np.frombuffer(D, t, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)); return q.reshape(-1, w).copy() if w > 1 else q.copy()
        for nd in J['nodes']:
            p = J['meshes'][nd['mesh']]['primitives'][0]; at = p['attributes']; uv = rd(at['TEXCOORD_0']); uv = np.clip(uv, .002, .998); uv = np.stack([(uv[:, 0] + c) / 4, (uv[:, 1] + r) / 4], 1).astype(np.float32)
            nm = {'box': 'box', 'lid': 'lid', 'film_box': 'film', 'film': 'film'}[nd['name']] + k; ix = rd(p['indices']).astype(np.uint32); pr = dict(attributes=dict(POSITION=add(rd(at['POSITION']), 34962, 'VEC3', 5126, True), NORMAL=add(rd(at['NORMAL']), 34962, 'VEC3', 5126), TEXCOORD_0=add(uv, 34962, 'VEC2', 5126)), indices=add(ix, 34963, 'SCALAR', 5125), material=int(nm.startswith('film'))); meshes.append(dict(name=nm, primitives=[pr])); q = dict(name=nm, mesh=len(meshes) - 1)
            if 'translation' in nd: q['translation'] = nd['translation']
            nodes.append(q)
        if os.path.exists(f + '.exr'): e = oi.ImageBuf(f + '.exr'); e = oi.ImageBufAlgo.resize(e, filtername='box', roi=oi.ROI(0, C, 0, C)); A[r * C:(r + 1) * C, c * C:(c + 1) * C] = e.get_pixels(oi.FLOAT)[..., :3]
J = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, materials=mats, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob) + (-len(blob) % 4))]), ensure_ascii=False).encode(); J += b' ' * (-len(J) % 4); blob += b'\0' * (-len(blob) % 4)
open(O + '/obj_boxes.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(J) + len(blob)) + struct.pack('<I4s', len(J), b'JSON') + J + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
sp = oi.ImageSpec(S, S, 3, 'half'); sp.attribute('compression', 'zip'); f = oi.ImageBuf(sp); f.set_pixels(oi.ROI(0, S, 0, S), A); f.write(O + '/obj_boxes.exr'); json.dump(meta, open(O + '/obj_boxes.json', 'w'), ensure_ascii=False); print('коробок', len(meta), 'узлов', len(nodes), 'треугольников', sum(acc[m['primitives'][0]['indices']]['count'] // 3 for m in meshes))
