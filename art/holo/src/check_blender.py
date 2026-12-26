"""Контактные листы готового holo.glb. blender -b -P check_blender.py -- [dry]"""
import bpy, sys, os, math, numpy as np
from mathutils import Matrix
H = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); dry = 'dry' in sys.argv; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.fps = 24
bpy.ops.import_scene.gltf(filepath=os.path.join(H, 'holo.glb')); arm = next(o for o in S.objects if o.type == 'ARMATURE'); print('ИМПОРТ', [o.name for o in S.objects][:12], 'клипы', [(a.name, len(a.slots)) for a in bpy.data.actions]); bpy.ops.import_scene.gltf(filepath=os.path.join(H, 'props.glb'))
def lines(name, col, on):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; n.clear(); N = lambda k, **v: (lambda x: ([setattr(x, a, b) for a, b in v.items()], x)[1])(n.new(k)); L = t.links.new; o = N('ShaderNodeOutputMaterial'); e = N('ShaderNodeEmission'); L(e.outputs[0], o.inputs[0]); g = N('ShaderNodeNewGeometry'); d = N('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(g.outputs['Normal'], d.inputs[0]); L(g.outputs['Incoming'], d.inputs[1]); f = N('ShaderNodeMath', operation='POWER'); s = N('ShaderNodeMath', operation='SUBTRACT'); s.inputs[0].default_value = 1; L(d.outputs['Value'], s.inputs[1]); L(s.outputs[0], f.inputs[0]); f.inputs[1].default_value = 2.5
    l = N('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(g.outputs['Normal'], l.inputs[0]); l.inputs[1].default_value = (-.45, -.55, .70); k = N('ShaderNodeMath', operation='MULTIPLY_ADD', use_clamp=True); L(l.outputs['Value'], k.inputs[0]); k.inputs[1].default_value = .75; k.inputs[2].default_value = .22
    if on:
        u = N('ShaderNodeUVMap', uv_map='UVMap.001'); x = N('ShaderNodeSeparateXYZ'); L(u.outputs[0], x.inputs[0]); q = N('ShaderNodeMath', operation='MULTIPLY'); L(x.outputs[1], q.inputs[0]); q.inputs[1].default_value = 62; w = N('ShaderNodeMath', operation='PINGPONG'); L(q.outputs[0], w.inputs[0]); w.inputs[1].default_value = .5; r = N('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); L(w.outputs[0], r.inputs[0]); r.inputs[1].default_value = .16; r.inputs[2].default_value = .30; r.inputs[3].default_value = 1; r.inputs[4].default_value = .10; a = N('ShaderNodeMath', operation='MULTIPLY'); L(r.outputs[0], a.inputs[0]); L(k.outputs[0], a.inputs[1]); b = N('ShaderNodeMath', operation='MULTIPLY_ADD'); L(f.outputs[0], b.inputs[0]); b.inputs[1].default_value = .35; L(a.outputs[0], b.inputs[2]); L(b.outputs[0], e.inputs[1])
    else: L(k.outputs[0], e.inputs[1])
    e.inputs[0].default_value = (*col, 1); return m
MT = {'holo': lines('L', (.55, .78, 1.), True), 'phones': lines('R', (1., .10, .035), False), 'props': lines('P', (.25, .45, .9), False), 'props_dark': lines('D', (.08, .14, .3), False), 'screen': lines('S', (.7, .85, 1.), False), 'fur': lines('F', (.35, .5, .9), False)}
for o in S.objects:
    if o.type == 'MESH':
        for s in o.material_slots: s.material = MT[s.material.name.split('.')[0]]
src = {n: S.objects[n] for n in ('hero_near', 'phones_near', 'laptop_base', 'laptop_lid', 'laptop_screen', 'boom_pole', 'boom_mic')}; made = []
def copy(o, M): m = bpy.data.meshes.new_from_object(o.evaluated_get(D()), depsgraph=D()); q = bpy.data.objects.new('c', m); q.matrix_world = M; S.collection.objects.link(q); made.append(q)
D = lambda: bpy.context.evaluated_depsgraph_get()
def pose(clip, t, x, yaw):
    a = next(a for a in bpy.data.actions if a.name.split('_')[0] == clip); A = arm.animation_data_create(); [setattr(k, 'mute', True) for k in A.nla_tracks]; A.action = a; A.action_slot = A.action_suitable_slots[0] if A.action_suitable_slots else None; f = t * 24; S.frame_set(int(f), subframe=f % 1); W = Matrix.Translation((x, 0, 0)) @ Matrix.Rotation(yaw, 4, 'Z'); copy(src['hero_near'], W @ src['hero_near'].evaluated_get(D()).matrix_world); copy(src['phones_near'], W @ src['phones_near'].evaluated_get(D()).matrix_world)
    for s, names in (('socket_lap', ('laptop_base', 'laptop_lid', 'laptop_screen')), ('socket_boom', ('boom_pole', 'boom_mic'))):
        if clip == {'socket_lap': 'type', 'socket_boom': 'boom'}[s]: K = S.objects[s].evaluated_get(D()).matrix_world; [copy(src[n], W @ K @ S.objects[n.split('_')[0]].matrix_world.inverted() @ src[n].matrix_world) for n in names]
R = math.radians; SH = [[('idle', 0, -1.05, 25), ('idle', 3.5, -.35, 60), ('walk', .1, .35, 70), ('walk', .5, 1.05, 40)], [('type', 1.2, -1.05, 50), ('type', 5.6, -.30, 25), ('camera', 1.8, .45, 60), ('camera', 6., 1.15, 35)], [('boom', 1.5, -.55, 65), ('boom', 5., 1.0, 20)], [('guide', 1.5, -1.05, 25), ('guide', 3.8, -.35, 45), ('guide', 5.6, .35, 30), ('wave', 1.05, 1.05, 15)]]
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cam = bpy.data.objects.new('c', cd); S.collection.objects.link(cam); S.camera = cam; cam.location = (0, -8, 1.45); cam.rotation_euler = (R(86), 0, 0); w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.004, .006, .012, 1); S.render.engine = 'BLENDER_EEVEE'; S.eevee.taa_render_samples = 24; S.view_settings.view_transform = 'Standard'; S.render.resolution_x, S.render.resolution_y = 640, 460
for i, row in enumerate(SH):
    cd.ortho_scale = 3.0; cam.location.z = 1.52; [pose(c, t, x, R(y)) for c, t, x, y in row]; [setattr(o, 'hide_render', o not in made) for o in S.objects if o.type == 'MESH']; z = [np.array([o.matrix_world @ v.co for v in list(o.data.vertices)[::40]])[:, 2].min() for o in made[:1]]; print('ЛИСТ', i, [c for c, *_ in row], 'низ', np.round(z, 3)); S.render.filepath = os.path.join(H, 'probe', f'blender-{i}.png')
    if not dry: bpy.ops.render.render(write_still=True)
    for o in made: bpy.data.objects.remove(o)
    made.clear()
