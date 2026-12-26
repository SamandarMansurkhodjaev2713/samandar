# текстура из EXR в цвет показа: python look.py вход.exr выход.png [экспозиция] [сторона]
import sys, os, numpy as np, OpenImageIO as oiio, PyOpenColorIO as ocio
b = oiio.ImageBuf(sys.argv[1]); s = b.spec(); im = b.get_pixels(oiio.FLOAT).reshape(s.height, s.width, s.nchannels)[..., :3]; im = np.nan_to_num(im, nan=0, posinf=50); ex = float(sys.argv[3]) if len(sys.argv) > 3 else 0
im = np.maximum(im, 0) * 2 ** ex
c = ocio.Config.CreateFromFile(os.path.join(os.path.dirname(sys.executable), '../../datafiles/colormanagement/config.ocio')); t = ocio.LegacyViewingPipeline(); t.setDisplayViewTransform(ocio.DisplayViewTransform(src=ocio.ROLE_SCENE_LINEAR, display=c.getDefaultDisplay(), view='AgX')); t.setLooksOverrideEnabled(True); t.setLooksOverride('AgX - Medium High Contrast'); o = np.ascontiguousarray(im.astype(np.float32)); t.getProcessor(c).getDefaultCPUProcessor().applyRGB(o)
h, w, _ = o.shape; n = oiio.ImageBuf(oiio.ImageSpec(w, h, 3, 'uint8')); n.set_pixels(oiio.ROI(0, w, 0, h), np.ascontiguousarray(np.clip(o, 0, 1)))
if len(sys.argv) > 4: q = int(sys.argv[4]); n = oiio.ImageBufAlgo.resize(n, roi=oiio.ROI(0, q, 0, q))
if sys.argv[2].endswith('.rgba'):
    a = n.get_pixels(oiio.UINT8).reshape(n.spec().height, n.spec().width, -1)[..., :3]; open(sys.argv[2], 'wb').write(np.dstack([a, np.full(a.shape[:2], 255, np.uint8)]).tobytes()); sys.exit()
n.write(sys.argv[2], 'uint8'); print(sys.argv[2], w, h, 'средняя', round(float(o.mean()), 3))
