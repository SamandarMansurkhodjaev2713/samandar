"""EXR в цвет показа. Предметы проявлены по-разному, как их утверждённые кадры: автомат и коробки «нейтральным» видом, остальное AgX.
python obj_look.py вход.exr выход(.png|.rgba) вид(neutral|agx) экспозиция сторона [высота]"""
import sys, os, numpy as np, OpenImageIO as oi, PyOpenColorIO as oc
_, src, dst, view, ex, side = sys.argv[:6]; b = oi.ImageBuf(src); a = np.nan_to_num(b.get_pixels(oi.FLOAT)[..., :3], nan=0, posinf=50); a = np.ascontiguousarray((np.maximum(a, 0) * 2 ** float(ex)).astype(np.float32))
c = oc.Config.CreateFromFile(os.path.join(os.path.dirname(sys.executable), '../../datafiles/colormanagement/config.ocio')); t = oc.LegacyViewingPipeline(); t.setDisplayViewTransform(oc.DisplayViewTransform(src=oc.ROLE_SCENE_LINEAR, display=c.getDefaultDisplay(), view='AgX' if view == 'agx' else 'Khronos PBR Neutral'))
if view == 'agx': t.setLooksOverrideEnabled(True); t.setLooksOverride('AgX - Medium High Contrast')
t.getProcessor(c).getDefaultCPUProcessor().applyRGB(a); h, w, _ = a.shape; side = int(side); n = oi.ImageBuf(oi.ImageSpec(w, h, 3, 'float')); n.set_pixels(oi.ROI(0, w, 0, h), np.ascontiguousarray(np.clip(a, 0, 1)))
hh = int(sys.argv[6]) if len(sys.argv) > 6 else side * h // w
if (side, hh) != (w, h): n = oi.ImageBufAlgo.resize(n, roi=oi.ROI(0, side, 0, hh))
if dst.endswith('.rgba'):
    q = np.clip(n.get_pixels(oi.FLOAT), 0, 1).reshape(hh, side, -1)[..., :3]; q = (q * 255 + np.random.default_rng(1).random(q.shape)).astype(np.uint8); open(dst, 'wb').write(np.dstack([q, np.full(q.shape[:2], 255, np.uint8)]).tobytes())
else: n.write(dst, 'uint8')
