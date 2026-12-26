"""Пятнадцать коробок. Каждая печётся отдельно в квадрат 2048 (для крупного плана) и ложится в свою клетку общего атласа 4 x 4.
Крышка печётся открытой, чтобы внутрь попал свет, а выгружается закрытой. Свет мягкий и нейтральный: два солнца и небо."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from obj_lib import *
import obj_goods as og
from kit import *
import goods
cam_ = sys.modules['obj_lib'].camera; J = JOBS[0]; G = J.get; ids = [n for n in og.CELLS if n and (not G('only') or og.CODE[n] in G('only').split(','))]; LID = 118.
start()
def light():
    def sun(d, e, ang, col): l = bpy.data.lights.new('солнце', 'SUN'); l.energy = e; l.angle = math.radians(ang); l.color = col; o = bpy.data.objects.new('солнце', l); bpy.context.scene.collection.objects.link(o); o.rotation_euler = (-Vector(d)).to_track_quat('-Z', 'Y').to_euler()
    sun((-.45, -1., .85), G('key', 3.2), 50, (1., .965, .92)); sun((.9, -.5, .35), G('fill', 1.0), 70, (.90, .95, 1.)); sun((-.3, 1., .5), G('back', 1.3), 70, (.94, .97, 1.)); world((.62, .64, .68), (.40, .39, .38), G('sky', 1.))
base = lambda o: o.name.split('.')[0]; META = {}; ALL = {}
for n in ids:
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sys.modules['obj_lib'].GEO.clear(); code = og.CODE[n]; goods.lib() if not goods.M else 0; CUR[0] = None; q = og.pack(n); light(); bpy.context.view_layer.update(); ax = (0., q['y1'] / 10, q['top'] / 10); cy = (0., (q['y0'] + q['y1']) / 20, 0.)
    if q['blister']: cy = (0., (4. + q['y1']) / 20, 0.)
    # товар внутри упрощаем по одному куску, печать и коробку не трогаем
    keep = {'лицо', 'карта', 'бок', 'зад', 'низ', 'окно', 'вкладыш', 'полка', 'крышка'}
    lim = lambda o, p: {'кольцо': 3600, 'купол': 900, 'датчик': 900, 'линза': 700, 'зуб': 260, 'десна': 2600, 'блистер': 2600, 'пена': 9000, 'кузов': 2600, 'салон': 1200, 'крыша': 700, 'шлем': 3400, 'прокладка': 800, 'створка': 2600, 'сургуч': 1900, 'окно': 500, 'ручка': 150, 'антенна': 200, 'точёное': 700, 'провод': 200, 'шнур': 260, 'петля': 260, 'хвост': 200, 'цилиндр': 200, 'шток': 200, 'сетка': 1800, 'дуга': 300}.get(base(o), 0 if base(o).split(' ')[0] in keep else G('lim', 420))
    P = collect(lambda o, par, c: dict(part='lid' if base(o).startswith('крышка') else 'box', solid=True, px=3300 if base(o) in ('лицо', 'карта') else 1500 if base(o) in ('зад', 'бок') else 1300 if base(o) in ('крышка', 'вкладыш') else 500 if base(o) in ('низ', 'крышка язык', 'полка') or 'внутри' in base(o) or 'цвет' in base(o) else 1100 if base(o) in ('блистер', 'окно') else 2600), lim)
    R = np.array(Matrix.Rotation(math.radians(-LID), 3, 'X'))                                    # крышка откинута назад вокруг заднего ребра
    A_ = np.array(ax)
    for p in P:
        if p.part == 'lid': p.v = ((p.v - A_) @ R.T + A_).astype(np.float32); p.n = p.n @ R.T
    C_ = [(x, y, z) for x in (-45, 0, 45) for y in (-55,) for z in (4, 24)] + [(-60, 4, 20), (60, 4, 20), (0, 65, 14), (-35, 50, 25), (35, 50, 25), (0, 5, -60), (0, -8, 62), (0, 30, 55), (-6, 8, 34), (6, 6, 34), (0, -40, 50)]
    size = G('size', 2048); rep = run('obj_box_' + code, P, C_, cam_((G('ex', -6), -62, 20), (0, 3, 10)), size, J.get('spp', 64), K=.01, origin=cy, pivots={'box': cy, 'lid': ax}, dry=J.get('dry'), unposes={'lid': (R, A_)}, margin=8, bounces=8, film=.5, dens=['box', 'lid'])
    META[code] = dict(id=n, blister=bool(q['blister']), w=.170, h=.215, d=(q['y1'] - (4 if q['blister'] else 0)) / 1000, top=q['top'] / 1000, front=(cy[1] - (0 if not q['blister'] else .4)) / 100, lid=[0, (ax[1] - cy[1]) / 100, ax[2] / 100], inner=og.INNER[n], lid_open=-LID, tris=rep)
    f = OUT + '/obj_box_%s.json' % code; json.dump(META[code], open(f, 'w'), ensure_ascii=False)
