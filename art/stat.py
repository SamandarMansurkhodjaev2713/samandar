# сколько граней и объектов в доме: Blender -b -P stat.py
import sys, collections; H='/'.join(__file__.split('/')[:-3])+'/src/house'
sys.argv=['x','--','layout=wide','sky=0','moon=0']; sys.path.insert(0,H); import os; os.chdir(H)
h={'__file__':H+'/house.py','__name__':'house_main'}; exec(compile(open(h['__file__']).read(),'house.py','exec'),h)
import bpy; c=collections.Counter(); n=collections.Counter(); lm=0
cells=[(nm,x-w/2,x+w/2,z-h['H']/2,z+h['H']/2) for nm,(x,z,w) in h['XR'].items()]
from mathutils import Vector
per=collections.Counter()
for o in bpy.data.objects:
    if o.type!='MESH': continue
    t=sum(len(p.vertices)-2 for p in o.data.polygons); k=o.name.split('.')[0]; mods=[m.type for m in o.modifiers]; c[k]+=t; n[k]+=1
    b=[o.matrix_world@Vector(q) for q in o.bound_box]; x=sum(q.x for q in b)/8; z=sum(q.z for q in b)/8; r=[nm for nm,a,d,e,f in cells if a<=x<=d and e<=z<=f]; per[r[0] if r else 'out']+=t
    if mods: print('MOD',o.name,mods)
print('ТРЕУГОЛЬНИКИ',sum(c.values())); print(c.most_common(30)); print('объекты',n.most_common(12)); print('ПО КОМНАТАМ',per); print('МАТЕРИАЛОВ',len(bpy.data.materials)); print('СВЕТ',collections.Counter(o.data.type for o in bpy.data.objects if o.type=='LIGHT'))
