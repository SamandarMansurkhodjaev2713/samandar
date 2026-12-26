# Задник с ночным городом: полотно 37 на 15 м в складках, края тонут в темноте. Видеокарта не нужна.
# nice ./pav.sh Blender pav_city.py  ->  out/pav_city.glb, out/pav_city.exr (1024x424, цвет уже с силой .5 и затуханием)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pav_lib import *
W_, Z0, Y, N = 37., .5, 35.5, 64; H_ = W_ * 1100 / 3000 * 1.12; tw, th = 1024, 424
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
im = bpy.data.images.load(SRC + '/house/tex/city_b.png'); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)[..., :3]; a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
C = np.cumsum(np.pad(a, ((1, 0), (0, 0), (0, 0))), 0, dtype=np.float64); e = np.linspace(0, h, th + 1); i = np.minimum(e.astype(int), h - 1); q = C[i] + (e - i)[:, None, None] * a[i]; a = np.diff(q, axis=0) / np.diff(e)[:, None, None]
C = np.cumsum(np.pad(a, ((0, 0), (1, 0), (0, 0))), 1, dtype=np.float64); e = np.linspace(0, w, tw + 1); i = np.minimum(e.astype(int), w - 1); q = C[:, i] + (e - i)[None, :, None] * a[:, i]; a = np.diff(q, axis=1) / np.diff(e)[None, :, None]
u, v = (np.arange(tw) + .5) / tw, (np.arange(th) + .5) / th; ss = lambda x, a0, a1: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a0) / (a1 - a0), 0, 1)); f = ss(u, .02, .30)[None] * ss(u, .99, .80)[None] * ss(v, .99, .62)[:, None]
t = np.arange(N + 1) / N; fold = .10 * np.sin(t * 60) + .06 * np.sin(t * 23); sh = np.interp(u, t, 1 + .16 * np.gradient(fold, t) / 7.4)      # складки чуть видны на краске
c = (a * f[..., None] * .5 * sh[None, :, None]).astype(np.float32); exr(c, OUT + '/pav_city.exr'); np.save(OUT + '/pav_city.npy', c.astype(np.float16)); say('цвет', c.shape, 'средний', float(c.mean()), 'предел', float(c.max()))
me = bpy.data.meshes.new('city'); vs = [(-W_ / 2 + W_ * k, Y + b, Z0 + z * H_) for k, b in zip(t, fold) for z in (0, 1)]; me.from_pydata(vs, [], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(N)]); l = me.uv_layers.new(name='bake'); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); l.data.foreach_set('uv', np.array([(k, z) for k in t for z in (0, 1)], np.float32)[vi].ravel()); me.materials.append(bpy.data.materials.new('c')); o = bpy.data.objects.new('city', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update()
export([Part('city', [o])], 'pav_city'); meta('pav_city', dict(at=[0, Y, Z0], w=W_, h=round(H_, 3), texture=[tw, th]))
