"""Упрощение сетки. blender -b -P decimate.py -- вход.npz выход.npz треугольников [сила]   Во входе p, q и w: 1 упрощать смело, 0 беречь."""
import bpy, sys, numpy as np
a, b, n, *k = sys.argv[sys.argv.index('--') + 1:]; n = int(n); k = float(k[0]) if k else 1.; d = np.load(a); p, q = d['p'], d['q']; bpy.ops.wm.read_factory_settings(use_empty=True)
m = bpy.data.meshes.new('m'); m.vertices.add(len(p)); m.vertices.foreach_set('co', p.ravel()); m.loops.add(q.size); m.loops.foreach_set('vertex_index', q.ravel()); m.polygons.add(len(q)); m.polygons.foreach_set('loop_start', np.arange(len(q), dtype=np.int32) * q.shape[1]); m.update(calc_edges=True); m.validate()
o = bpy.data.objects.new('m', m); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; g = o.vertex_groups.new(name='w'); w = np.round(d['w'] * 20) / 20
for v in np.unique(w): g.add(np.nonzero(w == v)[0].tolist(), float(v), 'REPLACE')
t = o.modifiers.new('t', 'TRIANGULATE'); s = o.modifiers.new('d', 'DECIMATE'); s.ratio = n / (len(q) * (q.shape[1] - 2)); s.vertex_group = 'w'; s.vertex_group_factor = k; s.use_collapse_triangulate = True
e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); P = np.zeros(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', P); F = np.zeros(len(e.loop_triangles) * 3, np.int32); e.loop_triangles.foreach_get('vertices', F); np.savez(b, p=P.reshape(-1, 3), f=F.reshape(-1, 3)); print('УПРОЩЕНО', len(P) // 3, len(F) // 3)
