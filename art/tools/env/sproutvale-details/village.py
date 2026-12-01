"""Build proper Y-up GLB and optional contact frames: blender -b -t 4 -P build_sproutvale_details.py -- OUTPUT [preview]."""
import bpy, math, pathlib, sys
from mathutils import Vector
from math import pi, sin, cos
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
out=pathlib.Path(args[0] if args else 'raw').absolute();out.mkdir(parents=True,exist_ok=True)
preview='preview' in args
parts=[]
oak=0xa46230; wood=0x6d412a; gold=0xca8c38; pale=0xf3cb8b; iron=0x594238; red=0x934341
def lin(v):return ((v+.055)/1.055)**2.4 if v>.04045 else v/12.92
def finish(o,c,b=0):
 if b:
  m=o.modifiers.new('Worn edge','BEVEL');m.width=b;m.segments=1
 parts.append((o,c));return o
def box(x,y,z,w,d,h,c,b=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=bpy.context.object;o.scale=(w,d,h)
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return finish(o,c,b)
def rod(a,b,r,c,r2=None,n=8):
 a,b=Vector(a),Vector(b);v=b-a
 bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if r2 is None else r2,depth=v.length,location=(a+b)/2)
 o=bpy.context.object;o.rotation_euler=v.to_track_quat('Z','Y').to_euler()
 return finish(o,c)
def ball(x,y,z,a,b,d,c,n=12,k=6):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=n,ring_count=k,radius=1,location=(x,y,z))
 o=bpy.context.object;o.scale=(a,b,d);return finish(o,c)
def mesh(name,v,f,c,b=0):
 m=bpy.data.meshes.new(name);m.from_pydata(v,[],f);m.update()
 o=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(o);return finish(o,c,b)
def prism(pts,y1,y2,c,b=0):
 v=[(x,y,z) for y in (y1,y2) for x,z in pts];n=len(pts)
 return mesh('Profile',v,[tuple(range(n)),tuple(reversed(range(n,n*2)))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)],c,b)
def loft(rows,color,n=8,phase=pi/8):
 v=[(x+rx*cos(i*2*pi/n+phase),y+ry*sin(i*2*pi/n+phase),z) for z,rx,ry,x,y in rows for i in range(n)]
 f=[tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))]
 f +=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(rows)-1) for i in range(n)]
 return mesh('Loft',v,f,color)
def loop(cx,cy,cz,r,w,mat,n=12,k=5):
 v=[]
 for i in range(n):
  a=i*2*pi/n
  for j in range(k):
   b=j*2*pi/k
   v.append((cx+(r+w*cos(b))*cos(a),cy+w*sin(b),cz+(r+w*cos(b))*sin(a)))
 return mesh('Link',v,[(i*k+j,((i+1)%n)*k+j,((i+1)%n)*k+(j+1)%k,i*k+(j+1)%k) for i in range(n) for j in range(k)],mat)
def leaf(x,y,z,dx,dz,w,color,thickness=.021):
 L=math.hypot(dx,dz);px,pz=-dz/L*w,dx/L*w
 pp=[(x,z),(x+dx*.24+px*.78,z+dz*.24+pz*.78),(x+dx*.56+px,z+dz*.56+pz),(x+dx*.81+px*.73,z+dz*.81+pz*.73),(x+dx,z+dz),(x+dx*.71-px*.71,z+dz*.71-pz*.71),(x+dx*.49-px*.81,z+dz*.49-pz*.81),(x+dx*.19-px*.54,z+dz*.19-pz*.54)]
 c=(x+dx*.47,y-thickness,z+dz*.47)
 mesh('Leaf with raised midrib',[(a,y,b) for a,b in pp]+[c],[(8,i,(i+1)%8) for i in range(8)],color)
 return pp
def grain(x,y,z,w,h,dark,light,n):
 for i in range(n):
  k=(i+.9)/(n+1);X=x+(k-.5)*w;zz=z+h*((i*37%8)*.035);l=h*(.55+(i*13%7)*.047);b=.007+(i%2)*.004
  mesh('Painted wood grain',[(X,y,zz),(X+b,y,zz+l*.48),(X+(i%3-1)*.022,y,zz+l),(X-b,y,zz+l*.34)],[(0,1,2,3)],dark if i%3==0 else light)
def waystone(low):
 if low:
  loft([(0,.405,.383,0,0),(.07,.434,.410,0,0),(.26,.322,.301,0,0)],0xbb8b56,6)
  rod((0,0,.244),(0,0,.478),.267,0xcd9b63,.171,6)
  rod((0,0,.478),(0,0,.586),.163,gold,.151,5)
  box(0,0,1.32,.235,.223,1.53,oak)
  rod((0,0,2.056),(0,0,2.222),.157,oak,.085,6)
  rod((0,0,2.221),(0,0,2.344),.059,0x8b9238,.042,5)
  leaf(0,-.032,2.34,-.14,.121,.047,0x849323)
  leaf(0,-.032,2.34,.16,.166,.054,0x9fa929)
  for s,z,c in [(-1,1.86,0x4b9687),(1,1.46,0xd1733b)]:
   prism([(s*.020,z-.14),(s*.468,z-.14),(s*.656,z),(s*.468,z+.14),(s*.020,z+.14)],-.133,-.018,c)
   leaf(s*.265,-.134,z-.065,s*.133,.144,.041,0xeac98b,.001)
  x=-.350
  rod((x,-.036,1.717),(x,-.036,1.572),.014,wood,None,5)
  rod((x,-.036,1.428),(x,-.036,1.478),.084,gold,.084,6)
  rod((x,-.036,1.478),(x,-.036,1.577),.064,0xffce57,.064,6)
  rod((x,-.036,1.573),(x,-.036,1.618),.101,gold,.061,6)
  return
 loft([(0,.402,.386,0,0),(.06,.437,.414,0,0),(.23,.382,.36,.007,0),(.27,.319,.302,.0,0)],0xbb8b56)
 loft([(.22,.284,.26,.014,0),(.30,.297,.258,.006,0),(.44,.24,.216,-.008,0),(.49,.202,.18,0,0)],0xcd9b63)
 loft([(.47,.167,.15,0,0),(.53,.18,.16,0,0),(.62,.152,.14,0,0)],gold)
 box(0,0,1.32,.237,.226,1.54,oak,.026 if not low else 0)
 loft([(2.04,.138,.139,0,0),(2.077,.173,.153,0,0),(2.165,.163,.147,0,0),(2.22,.106,.100,0,0)],0xaa652f)
 loft([(2.21,.093,.097,0,0),(2.28,.077,.073,0,0)],gold)
 rod((0,0,2.28),(0,-.008,2.37),.025,0x777b28,.020,6)
 for dx,dz,c in [(-.14,.118,0x849323),(.16,.16,0x9fa929)]:
  leaf(0,-.031,2.36,dx,dz,.051,c)
  if not low: rod((0,-.054,2.36),(dx*.78,-.055,2.36+dz*.78),.006,0x666f26,.003,5)
 for s,z,c in [(-1,1.86,0x4b9687),(1,1.46,0xd1733b)]:
  pp=[(s*.035,z-.127),(s*.465,z-.142),(s*.656,z),(s*.465,z+.142),(s*.035,z+.121)]
  prism(pp,-.131,-.018,oak,.018 if not low else 0)
  pp=[(s*(.08+(abs(x)-.035)*.91),z+(zz-z)*.79) for x,zz in pp]
  prism(pp,-.139,-.130,c,.004 if not low else 0)
  leaf(s*.265,-.141,z-.065,s*.133,.144,.041,0xeac98b,.002)
  if not low:
   rod((s*.25,-.144,z-.081),(s*.316,-.144,z-.006),.008,0xeac98b,.006,5)
   box(s*.025,-.133,z,.125,.058,.30,wood,0)
   for zz in [z-.079,z+.079]:rod((s*.027,-.158,zz),(s*.027,-.181,zz),.026,gold,.018,6)
 if not low:
  grain(0,-.114,.63,.166,1.29,0x86512c,0xbc7842,8)
  for x in [-.097,0,.098]:rod((x,-.137,.56),(x,-.157,.56),.020,0xeab550,.013,5)
 y=-.035;x=-.350
 if low:rod((x,y,1.71),(x,y,1.577),.018,wood,None,5)
 else:
  loop(x,y,1.686,.041,.012,wood,6,3);loop(x-.012,y-.007,1.625,.043,.012,gold,6,3)
 for zb,zt,rb,rt,c in [(1.429,1.458,.071,.089,wood),(1.455,1.478,.093,.093,gold),(1.473,1.58,.069,.069,0xffce57),(1.576,1.615,.108,.062,gold)]:
  rod((x,y,zb),(x,y,zt),rb,c,rt,8 if not low else 6)
 for k in range(5 if not low else 3):
  a=k*2*pi/(5 if not low else 3);X=x+cos(a)*.072;Y=y+sin(a)*.072;box(X,Y,1.522,.016,.016,.108,wood)
def press(low):
 # Wide low footing, darker uprights, and green yoke cheek plates frame
 # the working cylinder instead of reading as a generic rectangular crate.
 for x in [-.585,.585]:
  box(x,0,.126,.207,.96,.252,wood,0 if low else .019)
  box(x,0,.281,.232,.989,.14,oak,0 if low else .019)
  box(x,.055,.968,.201,.266,1.349,wood,0 if low else .021)
  box(x,.055,.443,.252,.302,.303,oak,0 if low else .018)
  if not low: grain(x,-.080,.59,.144,.96,0x754a32,0x925938,6)
 box(0,.023,.16,1.21,.71,.207,wood,.018 if not low else 0)
 box(0,-.286,.257,.78,.22,.232,oak,.014 if not low else 0)
 box(0,-.405,.27,.71,.031,.177,0x915230,.009 if not low else 0)
 for x in [-.367,.367]:box(x,-.413,.27,.092,.055,.243,wood,.014 if not low else 0)
 box(0,-.414,.393,.79,.054,.072,wood,.014 if not low else 0)
 box(0,-.463,.255,.116,.173,.106,0xd09544,.012 if not low else 0)
 box(0,-.553,.247,.077,.008,.053,iron)
 top=[(-.705,1.59),(-.701,1.817),(-.628,1.901),(-.391,1.982),(-.254,2.028),(-.159,2.088),(.152,2.088),(.252,2.028),(.393,1.981),(.635,1.903),(.705,1.814),(.705,1.59),(.613,1.59),(.487,1.675),(.324,1.769),(.153,1.813),(0,1.834),(-.154,1.813),(-.324,1.769),(-.49,1.675),(-.617,1.59)]
 prism(top,-.104,.239,0x6a8052,0 if low else .025)
 for x in [-.545,.545]:
  box(x,-.119,1.785,.14,.084,.366,red,.018 if not low else 0)
  if not low:
   for z in [1.68,1.88]:ball(x,-.162,z,.034,.020,.035,0xa6514d,8,4)
 n=10 if low else 16
 for i in range(n):
  a=i*2*pi/n
  o=box(.326*cos(a),.325*sin(a),.765,.076 if low else .070,(.308 if low else .292)*2*pi/n,.758,[0xe5b56f,0xdba55d,0xf0c482,0xdba866][i%4],.010 if not low else 0)
  o.rotation_euler.z=a
 rod((0,0,.384),(0,0,.456),.354,oak,.353,n)
 rod((0,0,.482),(0,0,.935),.286,0x9e6f42,.284,n)
 for z in [.606,1.009]:
  loft([(z-.049,.366,.366,0,0),(z-.040,.372,.372,0,0),(z+.045,.372,.372,0,0),(z+.054,.360,.360,0,0)],red,n,0)
  if not low:
   for i in range(7):
    a=i*2*pi/7;ball(.371*cos(a),.371*sin(a),z,.020,.020,.020,0xad5951,7,4)
 rod((0,0,1.052),(0,0,1.192),.198,red,.177,n)
 rod((0,0,1.176),(0,0,1.568),.054,iron,.052,n)
 if not low:
  nseg=72
  pts=[]
  for i in range(nseg+1):
   a=2*pi*6*i/nseg;z=1.18+.375*i/nseg
   for rr,zz in [(.053,-.011),(.067,0),(.056,.010)]:pts.append((rr*cos(a),rr*sin(a),z+zz))
  mesh('Iron Acme thread',pts,[(i*3+j,i*3+j+1,(i+1)*3+j+1,(i+1)*3+j) for i in range(nseg) for j in range(2)],0x6f5550)
 rod((0,0,1.55),(0,0,1.69),.075,red,.077,n)
 rod((-.319,0,1.624),(.319,0,1.624),.044,oak,.044,10 if not low else 6)
 for x,y,z,r in [(-.455,-.269,.460,.095),(-.275,-.350,.433,.074)]:
  ball(x,y,z,r,r,r*.91,0xc83532,10 if not low else 7,6 if not low else 4)
  rod((x,y,z+r*.81),(x+.022,y+.015,z+r*1.22),.014,wood,.010,6)
  if not low:leaf(x,-.02+y,z+r,.078,.051,.023,0x879834)
def build(name,fn,low):
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False);parts.clear();fn(low)
 dg=bpy.context.evaluated_depsgraph_get();faces=[];verts=[];shades=[]
 for o,col in parts:
  ob=o.evaluated_get(dg);m=ob.to_mesh();off=len(verts)
  verts.extend(o.matrix_world@v.co for v in m.vertices)
  color=[lin(((col>>k)&255)/255) for k in (16,8,0)]
  for f in m.polygons:
   # Broad consistent top-light and gentle variation across believable chip faces.
   shade=(.90+.13*max(0,f.normal.z))*(1 if low or name=='sproutvale_waystone' else (.975+.049*(f.index%5)/4))
   faces.append([off+v for v in f.vertices]);shades.append((*[min(1,x*shade) for x in color],1))
  ob.to_mesh_clear()
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 m=bpy.data.meshes.new(name);m.from_pydata(verts,[],faces);m.update()
 attr=m.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='CORNER')
 attr.data.foreach_set('color',[v for f,c in zip(m.polygons,shades) for _ in f.loop_indices for v in c])
 o=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(o)
 mat=bpy.data.materials.new('Hand-painted timber and stone');mat.use_nodes=True
 nt=mat.node_tree;bs=nt.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.82
 cv=nt.nodes.new('ShaderNodeVertexColor');cv.layer_name='Tint';nt.links.new(cv.outputs['Color'],bs.inputs['Base Color']);m.materials.append(mat)
 bpy.context.view_layer.objects.active=o;o.select_set(True)
 m.calc_loop_triangles()
 target=out/(name+('' if not low else '-lod1')+'.glb')
 bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,export_materials='EXPORT',export_yup=True)
 print(name,low,len(m.loop_triangles),flush=True)
 if preview and not low:
  scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=18;scene.cycles.use_denoising=False
  scene.render.resolution_x=600;scene.render.resolution_y=625;scene.render.resolution_percentage=100
  scene.world=bpy.data.worlds.new('Studio');scene.world.use_nodes=True
  bg=scene.world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.67,.60,.53,1);bg.inputs['Strength'].default_value=.7
  light=bpy.data.lights.new('Key','AREA');light.energy=190;light.shape='DISK';light.size=4
  L=bpy.data.objects.new('Key',light);scene.collection.objects.link(L);L.location=(-2.8,-3.7,4.1);L.rotation_euler=(Vector((0,0,1))-L.location).to_track_quat('-Z','Y').to_euler()
  camera=bpy.data.cameras.new('Studio camera');cam=bpy.data.objects.new('Studio camera',camera);scene.collection.objects.link(cam);scene.camera=cam;camera.type='ORTHO';camera.ortho_scale=2.97
  for suffix,pos in [('hero',(2.3,-6,3.01)),('game',(3.3,-5.1,4.5)),('back',(-3.0,4.3,2.9))]:
   cam.location=pos;cam.rotation_euler=(Vector((0,0,1.164))-cam.location).to_track_quat('-Z','Y').to_euler()
   scene.render.filepath=str(out/(name+'-'+suffix+'.png'));bpy.ops.render.render(write_still=True)
for n,fn in [('sproutvale_waystone',waystone),('orchard_cider_press',press)]:
 build(n,fn,False);build(n,fn,True)
