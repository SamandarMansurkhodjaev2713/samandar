# Собирает из .npy сырые RGBA для KTX2 и картинки для глаз. python3.13 pav_tex.py <режим> <имя> <сторона или ШxВ> <выход.rgba> [png]
#  col   корень из цвета (движок возводит в квадрат), умноженный на затенение углов из .orm в степени k
#  orm   шероховатость, металличность, затенение углов как есть
#  look  свет в цвете показа (AgX Medium High Contrast), для несквадратных кусков; look+ то же с насыщенностью 1,15, как у кадров «Одного дубля»
#  ao    мягкие тени на полу: R первый кадр, G вид сверху, B дом для компьютера, A дом для телефона
#  floor корень из цвета в RGB, шероховатость в A
import sys, os, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + '/out/'


def fit(a, w, h):
    """уменьшение усреднением целыми клетками, иначе площадью"""
    H, W = a.shape[:2]
    if (W, H) == (w, h): return a
    if W % w == 0 and H % h == 0: k, q = W // w, H // h; return a.reshape(h, q, w, k, -1).mean((1, 3))
    import OpenImageIO as o; b = o.ImageBuf(np.ascontiguousarray(a.astype(np.float32))); return o.ImageBufAlgo.resize(b, 'lanczos3', 0, o.ROI(0, w, 0, h)).get_pixels(o.FLOAT)


def load(n): return np.load(OUT + n + '.npy').astype(np.float32)


def agx(c):
    import PyOpenColorIO as ocio
    f = ocio.Config.CreateFromFile(os.path.join(os.path.dirname(sys.executable), '../../datafiles/colormanagement/config.ocio')); t = ocio.LegacyViewingPipeline(); t.setDisplayViewTransform(ocio.DisplayViewTransform(src=ocio.ROLE_SCENE_LINEAR, display=f.getDefaultDisplay(), view='AgX')); t.setLooksOverrideEnabled(True); t.setLooksOverride('AgX - Medium High Contrast'); o = np.ascontiguousarray(np.maximum(c, 0).astype(np.float32)); t.getProcessor(f).getDefaultCPUProcessor().applyRGB(o); return np.clip(o, 0, 1)


def make(mode, name, w, h, k=.6):
    if mode == 'col': c = np.clip(load(name + '.col'), 0, 1); ao = np.clip(load(name + '.orm')[..., 2:3], .02, 1); ao = ao if ao.shape == c.shape[:2] + (1,) else fit(ao, c.shape[1], c.shape[0]); v = np.sqrt(np.clip(fit(c * ao ** k, w, h), 0, 1)); a = np.ones((h, w, 1), np.float32)
    elif mode in ('look', 'look+'): c = np.maximum(fit(load(name), w, h), 0); l = (c @ np.array([.2126, .7152, .0722], np.float32))[..., None]; v = agx(np.maximum(l + (c - l) * (1.15 if mode == 'look+' else 1.), 0)); a = np.ones((h, w, 1), np.float32)
    elif mode == 'ao': q = np.dstack([fit(load('pav_ao.' + n)[..., None], w, h).reshape(h, w) for n in ('stage', 'rails', 'w', 't')]); v, a = q[..., :3], q[..., 3:4]
    elif mode == 'orm': v = np.clip(fit(load(name + '.orm'), w, h), 0, 1); a = np.ones((h, w, 1), np.float32)
    elif mode == 'floor': c = load(name + '.col'); r = load(name + '.orm'); v = np.sqrt(np.clip(fit(c, w, h), 0, 1)); a = np.clip(fit(r[..., :1], w, h), 0, 1); a = a.reshape(h, w, 1)
    elif mode == 'raw': q = np.clip(fit(load(name), w, h), 0, 1); v = q[..., :3]; a = q[..., 3:4] if q.shape[2] > 3 else np.ones((h, w, 1), np.float32)
    x = np.concatenate([v, a], 2); x = x[::-1] if mode in ('col', 'orm', 'look', 'look+') else x      # у сетки glTF первая строка сверху, у пола снизу
    rng = np.random.RandomState(1); return np.uint8(np.clip(x * 255 + rng.uniform(0, 1, x.shape[:2] + (1,)) * .999, 0, 255))


if __name__ == '__main__':
    mode, name, size, path = sys.argv[1:5]; w, h = map(int, size.split('x')) if 'x' in size else (int(size),) * 2; x = make(mode, name, w, h); x.tofile(path)
    if len(sys.argv) > 5:
        import OpenImageIO as o
        for q, s in ((x[..., :3], ''), (np.repeat(x[..., 3:4], 3, 2), '_a')):
            if s and mode != 'floor': continue
            b = o.ImageBuf(np.ascontiguousarray(q if mode in ('col', 'orm', 'look', 'look+') else q[::-1])); b.write(sys.argv[5] + s + '.png')
