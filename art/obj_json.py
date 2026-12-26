"""Собирает out/obj.json из out/obj_*.json и камер утверждённых кадров. Запуск: python3 art/obj_json.py. Поля объяснены в OBJ.md.
Все камеры в метрах, в нуле своего предмета, оси Blender (x вправо, y вглубь, z вверх). В three: (x, z, -y)."""
import json, math, os
H = os.path.dirname(os.path.abspath(__file__)); O = H + '/out'; J = lambda n: json.load(open('%s/%s.json' % (O, n))) if os.path.exists('%s/%s.json' % (O, n)) else None
def cam(png, pos, to, lens, shift=(0, 0), fit='h', size=(1890, 1038), k=.01, dz=0., f=None, focus=None):
    """fit h: 36 мм это ширина кадра; v: высота. shift в долях той же стороны (как в Blender): сдвиг плёнки"""
    r = lambda p: [round(p[0] * k, 5), round(p[1] * k, 5), round(p[2] * k + dz, 5)]; asp = size[0] / size[1]; t = 18 / lens; fov = math.degrees(2 * math.atan(t if fit == 'v' else t / asp)); q = dict(image=png, size=list(size), pos=r(pos), to=r(to), lens=lens, fit=fit, fov_v=round(fov, 3), shift=list(shift))
    q['view_offset'] = [round(shift[0] * (1 if fit == 'h' else 1 / asp), 5), round(-shift[1] * (asp if fit == 'h' else 1), 5)]          # доли ширины и высоты кадра для camera.setViewOffset(w, h, x*w, y*h, w, h)
    if f: q['f'] = f
    if focus: q['focus'] = r(focus)
    return q
m = J('obj_machine'); out = {'unit': 'м', 'axes': 'Blender: x вправо, y вглубь, z вверх; three: (x, z, -y)'}
cx, cz = m['cells']['21'][0] * 100, m['cells']['21'][1] * 100
A = 'concepts/automat/'; PH = (780, 1688)
m['cameras'] = dict(
    hero=cam(A + 'hero.png', (-175, -545, 96), (-62, 0, 96), 37, (.01, -.02)), mobile=cam(A + 'mobile.png', (-70, -398, 104), (-4, 0, 104), 36.5, (0, -.171), 'v', PH), keys=cam(A + 'keys.png', (22, -84, 142.4), (22, 0, 142.4), 50, (.169, 0), f=1.2, focus=(40.5, -1, 137)),
    drop=cam(A + 'drop.png', (-54, -78, 94), (-36, 10, 100), 44), empty=cam(A + 'empty.png', (-19, -80, 97), (-11.6, 16, 97), 46, (0, -.075)), door=cam(A + 'door.png', (-86, -436, 110), (-22, 0, 110), 33, (-.075, -.035)))
m['pose_drop'] = dict(cell='21', offset=[.006, .054, -.15], deg=[-14, -11, 12]); m['files'] = ['obj_machine', 'obj_shelf', 'obj_pult']
out['machine'] = m
b = J('obj_boxes'); out['boxes'] = dict(items=b, atlas=4, camera=cam(A + 'box.png', (-15, -85, 13), (-15, 0, 13), 50, (0, .06)), note='камера кадра box.png задана от нуля коробки')
d = J('obj_deck'); E = math.radians(15); D = 56.; d['cameras'] = dict(hero=cam('concepts/album/hero-v3.png', (0, -D * math.cos(E), D * math.sin(E)), (0, 0, 2.45), 85, dz=.09, f=32, focus=(0, 6, 0))); E = math.radians(34); d['cameras']['mobile'] = cam('concepts/album/mobile-v3.png', (0, -D * math.cos(E), D * math.sin(E)), (0, 0, 3.), 128, size=PH, dz=.09, f=40, focus=(0, 7, 0)); out['deck'] = d
k = J('obj_dark'); E = math.radians(17); D = 60.; k['cameras'] = dict(faq=cam('concepts/union/faq.png', (-8, -D * math.cos(E), D * math.sin(E) + 4), (-4, 2, 8.5), 52, dz=.031, f=5.6)); out['dark'] = k
out['rooms'] = {n: J('obj_room_' + n) for n in ('vamos', 'wedding', 'baburism', 'carsuper', 'chat', 'ttyl', 'sentinel') if J('obj_room_' + n)}
json.dump(out, open(O + '/obj.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('obj.json', os.path.getsize(O + '/obj.json'), 'байт', {a: list(q) if isinstance(q, dict) else 1 for a, q in out.items() if a != 'axes'})
