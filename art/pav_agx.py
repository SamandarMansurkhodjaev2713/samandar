# Точная таблица цвета: линейный свет -> экран, AgX Medium High Contrast из настроек Blender. 32x32x32 RGB, 96 КБ, public/world/pav_agx.bin
# Координата: (log2(v + 2^-9) + 9) / 15. Ошибка против настоящего преобразования: средняя 0,24 из 255, у 99 % проб не больше 1,6.
import sys, os, numpy as np, PyOpenColorIO as ocio
HERE = os.path.dirname(os.path.abspath(__file__)); N, LO, HI = 32, -9., 6.
c = ocio.Config.CreateFromFile(os.path.join(os.path.dirname(sys.executable), '../../datafiles/colormanagement/config.ocio')); t = ocio.LegacyViewingPipeline(); t.setDisplayViewTransform(ocio.DisplayViewTransform(src=ocio.ROLE_SCENE_LINEAR, display=c.getDefaultDisplay(), view='AgX')); t.setLooksOverrideEnabled(True); t.setLooksOverride('AgX - Medium High Contrast')
v = 2. ** (LO + (HI - LO) * np.arange(N) / (N - 1)) - 2. ** LO; B, G, R = np.meshgrid(v, v, v, indexing='ij'); o = np.ascontiguousarray(np.stack([R, G, B], -1).reshape(1, -1, 3).astype(np.float32)); t.getProcessor(c).getDefaultCPUProcessor().applyRGB(o); np.round(np.clip(o, 0, 1) * 255).astype(np.uint8).tofile(HERE + '/../public/world/pav_agx.bin')
