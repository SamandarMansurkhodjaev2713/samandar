# Собирает out/pav.json из частных json. Все точки уже в координатах three: (x, z, -y) от Blender. python3 pav_json.py
import json, os, math
O = os.path.dirname(os.path.abspath(__file__)) + '/out/'; L = lambda n: json.load(open(O + n + '.json')); P = lambda v: [round(v[0], 4), round(v[2] if len(v) > 2 else 0., 4), round(-v[1], 4)]


def rgb(t):
    """цвет лампы относительно 4300 К, как kit.K"""
    def bb(t): t /= 100; r = 255 if t <= 66 else 329.7 * (t - 60) ** -.1332; g = 99.47 * math.log(t) - 161.12 if t <= 66 else 288.12 * (t - 60) ** -.0755; b = 255 if t >= 66 else 0 if t <= 19 else 138.52 * math.log(t - 10) - 305.04; return [min(255, max(1, v)) / 255 for v in (r, g, b)]
    c = [a ** 2.2 / b ** 2.2 for a, b in zip(bb(t), bb(4300))]; m = max(c); return [round(v / m, 4) for v in c]


def lamp(d, col=None): return dict(at=P(d['at']), to=P(d['to']), watt=round(d['power'], 1), power=round(d['power'] / (4 * math.pi), 3), angle=round(math.radians(d['cone'] / 2), 4), soft=d['blend'], color=col or rgb(d['k']))
def hot(at, to, power, cone, blend, k=None, col=None): return lamp(dict(at=at, to=to, power=power, cone=cone, blend=blend, k=k), col)
def spin(d): return {k: dict(at=P(v['at']), rot=round(v['rot'], 4), **({'scale': v['scale']} if 'scale' in v else {})) for k, v in d.items()}


le, fl, st, ra, cr = (L(n) for n in ('pav_letters', 'pav_floor', 'pav_stage', 'pav_rails', 'pav_crew')); D, H = 16.5, 3.2; ry = lambda x: D - .88 * (x / 8) ** 2


def word(front, y, scale=1., stage=False):
    out = []
    for r in le['row']:
        x = r['x'] * scale; yaw = -x * .015 if stage else 0.; c, s = math.cos(yaw), math.sin(yaw); Y = ry(x) if stage else front; e = [[round(x + (a * c - b * s) * scale, 4), round(y + z * scale, 4), round(-(Y + (a * s + b * c) * scale), 4)] for a, b, z in le['letters'][r['ch']]['eyes']]
        out.append(dict(ch=r['ch'], at=[round(x, 4), y, round(-Y, 4)], rot=round(yaw, 4), scale=round(scale, 4), hooks=e))
    return out


def house(k):
    f = L('pav_frame_' + k); tw, top, F = f['tw'], f['top'], 26.; TOP = top - f['base']; n = 4 if k == 'w' else 2; zl = f['sign']['y'] + f['sign']['h'] * .5; sc = f['sign']['h'] / H; W = []
    for i in range(n):
        x = (i - (n - 1) / 2) * tw / n * 1.05; W.append(hot((x, F - 7, top + 4.3), (x * .97, F + .3, zl), 820 * (.8, 1, 1.1, 1.15)[i], 62, .9, 3900))
    c = f['cab']; q = f['flood']
    return dict(size=dict(w=tw, top=top, base=f['base'], front=-F, depth=f['depth'], storey=f['storey'], height=f['height']), cells={a: dict(x=round(v['x'], 4), y=v['z'], w=v['w'], floor=v['floor']) for a, v in f['cells'].items()},
        cab=dict(x=round(c['x'], 4), z=-c['y'], floor=c['floor'], stops=c['stops'], moves=not c['low'], cables=c['cables'], weight=dict(at=P(c['weight']['at']), cables=c['weight']['cables']), holo=spin(dict(a=c['holo']))['a']),
        word=word(f['sign']['front'], f['sign']['y'], sc), wash=W, front=hot((-13, F - 15, 9), (0, F, TOP * .45), 5200, 62, .9, col=[.55, .70, 1.]), rim=hot((tw / 2 + 7, F + 8.8, TOP + 5), (0, F + .5, TOP + 1), 2600, 60, .9, col=[.5, .7, 1.]),
        floods=dict(at=[P(v) for v in f['floods']], to=[q['to'][1], -q['to'][0]], watt=round(q['power'], 2), power=round(q['power'] / (4 * math.pi), 3), color=q['color']), beam=hot((-tw / 2 - 7.6, F - 2., TOP + 5.6), (-2.2, F - 13.2, 0), 17000, 19, .05, 4200))


cam = lambda c: dict(at=P(c['at']), pitch=c.get('pitch', 0), fov=round(2 * math.degrees(math.atan(18 / c['lens'] * 1038 / 1890)), 2), shift=c.get('shift', [0, 0]))
J = dict(
    note='координаты three, метры, повороты вокруг вертикали в радианах; power уже поделён на 4 пи, watt это ватты Blender; angle это половина угла конуса; поля описаны в art/PAV.md',
    letters=dict(height=H, depth=le['depth'], front=.018, width=le['width'], gap=le['track'], hook=dict(top=le['hook']['top'], seat=le['hook']['seat']), eyes={k: [[a, z, -b] for a, b, z in v['eyes']] for k, v in le['letters'].items()}, mass={k: v['mass'] for k, v in le['letters'].items()}),
    floor=dict(x=fl['plane'][:2], z=[-fl['plane'][3], -fl['plane'][2]], detail=fl['detail'], slope=fl['slope'], joints=fl['joints']),
    stage=dict(camera=cam(st['camera']), word=word(0, 0., 1., True), lights={k: lamp(v) for k, v in st['lights'].items()}, holo=spin(st['holo']), parts={k: P(v['at']) for k, v in st['parts'].items()}, screen=[P(v) for v in st['screen']], rails=[P([*v, 0]) for v in st['rails']], dolly=dict(at=P(st['dolly']['at']), rot=st['dolly']['rot'])),
    rails=dict(camera=cam(ra['camera']), lights=dict({k: lamp(v) for k, v in ra['lights'].items()}, fill=dict(at=[0, 11.5, -8], size=[6, 5], watt=170, color=[.45, .66, 1.])), path=[P([*v, 0]) for v in ra['rails']], step=ra['step'], dir=[ra['dir'][0], 0, -ra['dir'][1]], stop=[P([ra['dolly']['at'][0] + ra['dir'][0] * ra['step'] * i, ra['dolly']['at'][1] + ra['dir'][1] * ra['step'] * i, 0]) for i in range(-1, 4)], marks=[dict(at=P([*m['at'], 0]), rot=m['rot'], kind=m['kind']) for m in ra['marks']], dolly=dict(at=P(ra['dolly']['at']), rot=ra['dolly']['rot']), holo=dict(operator=spin(dict(a=ra['operator']))['a']), chair=spin(dict(a=ra['chair']))['a']),
    wide=house('w'), tall=house('t'),
    crew=dict(offset=[60, 0, 0], camera=cam(cr['camera']), lights={k: lamp(v) for k, v in cr['lights'].items()}, red=dict(at=P(cr['red']['at']), to=P(cr['red']['to']), watt=9000, size=[46, .4], color=cr['red']['color']), holo=spin(cr['holo']), parts={k: P(v['at']) for k, v in cr['parts'].items()}, clap=dict(open=cr['clap']['open'], axis=P(cr['clap']['axis'])), screen=[P(v) for v in cr['screen']]),
    city=dict(at=[0, .5, -35.5], w=37., h=L('pav_city')['h']))
json.dump(J, open(O + 'pav.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('pav.json', os.path.getsize(O + 'pav.json'), 'байт', {k: len(json.dumps(v)) for k, v in J.items()})
