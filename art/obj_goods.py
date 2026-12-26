"""Товар автомата как настоящая коробка: лицо из src/automat/goods.py, внутри цвет, сверху крышка на заднем ребре.
Открытки с блистером получают за картой неглубокую коробку: спереди всё как в утверждённом кадре. мм, лицо в -Y, низ в нуле."""
import sys, os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/automat')))
from kit import *
import goods
W, H = goods.W, goods.H; ORIG = dict(goods.PACK)
CELLS = ['smilemax', 'lofi', 'meeting', 'klawis', 'vamos', 'vr', 'chat', 'baburism', 'button', None, 'softly', 'sentinel', 'wedding', 'wash', 'carsuper', 'ttyl']
CODE = {n: '%d%d' % (i // 4 + 1, i % 4 + 1) for i, n in enumerate(CELLS) if n}
INNER = dict(smilemax='#93CFF0', lofi='#F9BE2A', meeting='#E8432B', klawis='#FA8CC0', vamos='#F9BE2A', vr='#F3E8D0', chat='#E8432B', baburism='#F9BE2A', button='#E8432B', softly='#E8432B', sentinel='#8AD3A2', wedding='#FA8CC0', wash='#F9BE2A', carsuper='#F9BE2A', ttyl='#2F45D8')
D1, BY, BD, BH = 76., 51.1, 46., 198.                                                       # картонная коробка: глубина; блистер: где начинается коробка, её глубина и высота
def dims(i): bl = ORIG[i][0] is goods.blister; return dict(blister=bl, y0=BY if bl else 0., y1=BY + BD if bl else D1, top=BH if bl else H)
def back_mat(i):
    m, t = mat('печать сзади ' + i); P = t.coord(); x, y, z = t.xyz(P); c = t.tex(img(goods.TEX + 'card_%s.png' % i), t.vec(t.clamp(.5 - x / 17., .004, .996), t.clamp(z / 21.5, .004, .996), 0.)); f = t.noise(P, 34, 5, .7); s = t.noise(P, .7, 4, .6)
    t.out(t.bsdf(Base_Color=t.cmix(c, (.5, .46, .40), t.step(f, .62, .80) * .10), Roughness=t.clamp(.40 + (s - .5) * .22), Coat_Weight=.18, Coat_Roughness=.22, Normal=t.bump(f * .3 + s * 1.4, .02, .35))); return m
def inner_mat(i):
    m, t = mat('внутри ' + i); f = t.noise(t.coord(), 9, 5, .65); c = C(INNER[i]); t.out(t.bsdf(Base_Color=t.cmix(c, tuple(q * .86 for q in c), f), Roughness=.62, Normal=t.bump(f, .012, .4))); return m
def pack(i):
    """корпус и крышка; крышка собрана закрытой, её ось: x вдоль, y = y1, z = top"""
    kind, item = ORIG[i]; q = dims(i); y0, y1, h = q['y0'], q['y1'], q['top']; m = goods.card_mat(i); bk = back_mat(i); ins = inner_mat(i); raw = simple('срез картона', (.80, .77, .70), .75, 0, .2, 60)
    if q['blister']: goods.blister(i, item)
    else:
        goods.frame(m); box('вкладыш', -W / 2 + 1, W / 2 - 1, y1 - 9, y1 - 8.3, 1, h - 6, m, 0); box('задник внутри', -W / 2 + 1, W / 2 - 1, y1 - 9.5, y1 - 9.05, goods.ZC + 64, h - 5.9, ins, 0); box('полка', -W / 2 + 1, W / 2 - 1, 2, y1 - 9, 9.2, 10, simple('картон внутри', (.80, .77, .70), .7, 0, .1, 40), .1, 1)
        p = np.stack(np.meshgrid(np.linspace(-70, 70, 26), np.linspace(goods.ZC - 62, goods.ZC + 62, 24), indexing='ij'), -1); y = 1.0 + .25 * np.sin(p[..., 0] * .06 + 1) * np.sin(p[..., 1] * .045); grid('окно', np.stack([p[..., 0], y, p[..., 1]], -1), goods.M['pet'], flip=True); item()
    a = y0 + (.4 if not q['blister'] else 0)
    for sx in (-1, 1): box('бок', sx * W / 2 - (.7 if sx > 0 else 0), sx * W / 2 + (.7 if sx < 0 else 0), a, y1, .3, h - .1, m, .15, 1); box('бок внутри', sx * (W / 2 - .95) - .2, sx * (W / 2 - .95) + .2, a + .8, y1 - .8, .8, h - .5, ins, 0)
    box('низ', -W / 2, W / 2, a, y1, 0, .7, m, .15, 1); box('низ внутри', -W / 2 + 1, W / 2 - 1, a + .8, y1 - .8, .8, 1.1, ins, 0); box('зад', -W / 2, W / 2, y1 - .7, y1, 0, h, bk, .15, 1); box('зад внутри', -W / 2 + 1, W / 2 - 1, y1 - 1.1, y1 - .75, 1, h - .5, ins, 0)
    if q['blister']: box('перед внутри', -W / 2 + 1, W / 2 - 1, y0 + .1, y0 + .5, 1, h - .5, ins, 0)
    else: plate('лицо внутри', rrect(W - 2, H - 1.6, 1, 2, 0, H / 2), [rrect(139, 123, 9, 6, 0, goods.ZC)[::-1]], .74, .3, ins, 0)
    # крышка: печать сверху, цвет снизу, язык заправлен за лицо
    b = y0 + (.0 if not q['blister'] else .3); box('крышка', -W / 2, W / 2, b, y1, h, h + .7, m, .15, 1); box('крышка цвет', -W / 2 + .6, W / 2 - .6, b + 1.2, y1 - .4, h - .3, h - .02, ins, 0)
    prism('крышка язык', [(b + 1.5, h - .1), (b + 1.3, h - 6), (b + 3.2, h - 15), (b + 3.8, h - 15), (b + 1.9, h - 6), (b + 2.1, h - .1)], -W / 2 + 5, W / 2 - 5, raw, .12, 'x', 1)
    return q
def packs(ids): goods.lib() if not goods.M else 0; return {i: group('p_' + i, pack, i) for i in ids}
