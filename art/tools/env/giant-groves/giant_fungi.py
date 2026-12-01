"""Blender 4.x: blender -b -t 5 --python build.py -- [--no-render]."""
import bpy, math, os, random, sys
from mathutils import Vector
from pathlib import Path

base=Path(__file__).resolve().parent
LOD=0
V=[]; F=[]; C=[]; E=[]
TAU=math.tau
prng=random.Random(5)
def srgb(c):
 vals=[((c>>k)&255)/255 for k in (16,8,0)]
 return tuple(x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4 for x in vals)
def rgb(c): return c if isinstance(c,tuple) else srgb(c)
def shade(c,t): return tuple(min(1,max(0,a*t)) for a in rgb(c))
def shape(v,faces,col,emit=False):
 n=len(V);V.extend(v)
 for i,f in enumerate(faces):
  F.append(tuple(n+j for j in f))
  C.append(rgb(col[i%len(col)] if isinstance(col,list) else col))
  E.append(int(emit))

def ring_loft(rows,col,count=12,offset=0,phase=0,emit=False,jiggle=0,grain=False):
 v=[]
 for j,(x,y,z,rx,ry) in enumerate(rows):
  for i in range(count):
   a=i*TAU/count+offset
   d=1+jiggle*(.75*math.sin(i*4.9+phase)+.25*math.cos(j*.86+i*2.1))
   v.append((x+rx*d*math.cos(a),y+ry*d*math.sin(a),z))
 f=[tuple(range(count-1,-1,-1))]
 for j in range(len(rows)-1):
  for i in range(count):
   a=j*count+i;b=j*count+(i+1)%count
   f.append((a,b,b+count,a+count))
 f.append(tuple((len(rows)-1)*count+i for i in range(count)))
 if grain: col=[shade(col[0],.8)]+[shade(col[(i*3)%len(col)],1+.055*math.sin(j*.75+i*1.21)) for j in range(len(rows)-1) for i in range(count)]+[col[-1]]
 shape(v,f,col,emit)
def prism(points,y,th,c):
 """Extruded carved plaque. Points in (x,z), front along -Y."""
 n=len(points);v=[(x,y-depth,z) for depth in (0,th) for x,z in points]
 f=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
 for i in range(n): f.append((i,(i+1)%n,(i+1)%n+n,i+n))
 if isinstance(c,int): c=[shade(c,.75),c,shade(c,.58),shade(c,.79)]
 shape(v,f,c)
def layered(points,y,th,col,scale=.88,top=None):
 """Convex bevel around a raised carved face; fills with a central face."""
 n=len(points); cx=sum(p[0] for p in points)/n; cz=sum(p[1] for p in points)/n
 v=[(x,y,z) for x,z in points]+[(cx+(x-cx)*scale,y-th,cz+(z-cz)*scale) for x,z in points]
 f=[tuple(range(n-1,-1,-1))]
 for i in range(n):f.append((i,(i+1)%n,(i+1)%n+n,i+n))
 f.append(tuple(range(n,2*n)))
 cols=[shade(col,.58)]+[shade(col,.60+.36*(.5+.5*math.sin(i*2.7))) for i in range(n)]+[rgb(top if top is not None else col)]
 shape(v,f,cols)
def tube(path,rs,col,n=7,emit=False,transverse=None):
 v=[]
 for k,p in enumerate(map(Vector,path)):
  prev=Vector(path[max(0,k-1)]); nxt=Vector(path[min(len(path)-1,k+1)])
  a=(nxt-prev).normalized()
  ref=Vector(transverse or (0,0,1))
  if abs(a.dot(ref))>.93: ref=Vector((0,1,0))
  ac=a.cross(ref).normalized();bc=a.cross(ac).normalized()
  for i in range(n):
   t=i*TAU/n
   w=rs[k]
   if isinstance(w,(tuple,list)): w,h=w
   else: h=w
   v.append(tuple(p+ac*(math.cos(t)*w)+bc*(math.sin(t)*h)))
 f=[tuple(range(n-1,-1,-1))]
 for k in range(len(path)-1):
  for i in range(n):
   a=k*n+i;b=k*n+(i+1)%n;f.append((a,b,b+n,a+n))
 f.append(tuple((len(path)-1)*n+i for i in range(n)))
 shape(v,f,col,emit)
def ellipsoid(p,s,col,n=10,lat=5,emit=False):
 v=[(p[0],p[1],p[2]-s[2])]
 for j in range(1,lat):
  q=-math.pi/2+j*math.pi/lat
  for i in range(n):
   a=i*TAU/n
   v.append((p[0]+s[0]*math.cos(q)*math.cos(a),p[1]+s[1]*math.cos(q)*math.sin(a),p[2]+s[2]*math.sin(q)))
 v.append((p[0],p[1],p[2]+s[2]))
 f=[(0,1+(i+1)%n,1+i) for i in range(n)]
 for j in range(lat-2):
  for i in range(n):
   a=1+j*n+i;b=1+j*n+(i+1)%n;f.append((a,b,b+n,a+n))
 f.extend((len(v)-1,len(v)-1-n+i,len(v)-1-n+(i+1)%n) for i in range(n))
 shape(v,f,col,emit)
def disk_front(x,z,center_y,r1,r2,depth,col,n=10):
 return layered([(x+r1*math.cos(i*TAU/n),z+r2*math.sin(i*TAU/n)) for i in range(n)],center_y,depth,col,.90)


TAN=[0xc38449,0xe6ad63,0xb27949,0xf2b46c,0xce8950,0xdaa05f]
RUSSET=[0x924f4d,0xa8504d,0xbe6651,0xd27460,0x7c4645]
PLUM=[0x41335e,0x594187,0x442f72,0x5d3b79,0x3a2c53,0x503971]
MOSS=[0x526537,0x778941,0x5c7140,0x6a7c36,0x7c8240]
STONE=[0x363441,0x444454,0x514c58,0x5b555a]
def stalk(points,rs,cols,n=10):
 tube(points if not LOD else points,
  rs,cols,n if not LOD else max(5,n-3))
def foot(cols,cave=False):
 if cave:ring_loft([(0,0,0,.99,.64),(.021,.021,.098,1.02,.72),(-.065,.021,.247,.85,.58),
  (-.01,.01,.342,.59,.44)],STONE,11 if not LOD else 7,.2,jiggle=.19)
 for j in range(7 if not LOD else 5):
  a=.24+j*TAU/(7 if not LOD else 5);R=.93+.13*math.cos(j*4.6)
  def P(f,h,rot=0):return (R*math.cos(a+rot)*f,R*math.sin(a+rot)*f,h)
  stalk([P(.32,.53),P(.52,.31,.07),P(.79,.16,.13),P(1.12,.042,.19)],[.18,.174,.134,.025],cols,7)
 for j in range(10 if not LOD else 4):
  a=j*TAU/(10 if not LOD else 4)+.30;r=.66+.13*math.sin(3.7*j)
  ellipsoid((r*math.cos(a),r*math.sin(a),.13+.04*math.cos(j*2)),(.20,.14,.086),MOSS,6,3)
def surface_profile(x,y,z,rx,ry,rows,pal,n,wave=.045,phase=0,flip=1,lean=(0,0),emit=0,gilled=False):
 v=[]
 for j,(r,h) in enumerate(rows):
  for i in range(n):
   a=TAU*i/n; b=1+wave*math.sin(5*a+phase)+wave*.65*math.sin(3*a+phase*.55)
   h1=h+(0.07*math.cos(4*a+phase)+lean[0]*math.cos(a)+lean[1]*math.sin(a))*min(1,r*r*1.25)
   if gilled and (j>len(rows)-4):h1+=.107*(i%2)*math.sin(math.pi*min(1,r))
   v.append((x+rx*r*b*math.cos(a),y+ry*r*b*math.sin(a),z+flip*h1))
 faces=[];cols=[];em=[]
 for j in range(len(rows)-1):
  for i in range(n):
   a=j*n+i;b=j*n+(i+1)%n;faces.append((a,b,b+n,a+n));cols.append(pal[j][i%len(pal[j])])
   em.append(emit if emit and j>=len(rows)-4 else 0)
 faces=[tuple(range(n-1,-1,-1))]+faces+[tuple((len(rows)-1)*n+i for i in range(n))]
 cols=[pal[0][0]]+cols+[pal[-1][0]]
 off=len(F);shape(v,faces,cols)
 E[off:]=[0]+em+[emit]
def sunset():
 foot(TAN)
 stalk([(0,0,.16),(.071,.015,.58),(.16,.042,1.12),(-.05,.075,1.88),(-.37,.085,2.72),(-.34,.086,3.53),(-.24,.06,4.53)],
  [.50,.50,.465,.361,.280,.256,.31],TAN,13)
 stalk([(0,.015,1.54),(.36,-.025,2.03),(.75,-.095,2.53),(1.01,-.14,3.34)],
 [.258,.247,.185,.22],TAN,10)
 for k,(x,y,z,rx,ry,H) in enumerate([(-.25,.06,4.45,2.49,1.87,1.14),(.98,-.14,3.06,1.34,1.03,.69)]):
  top=[[0xba2e33,0xce3832,0xe24d2b,0xb13032,0xd14427],[0xee7859,0xed8a58,0xd7604e,0xf1955f]][k]
  edge=[[0xfdb044,0xffb82b],[0xffc284,0xffc881]][k]
  gill=[0xd49852,0xf4c987,0xc08c53,0xf6cb8a]
  a=[(.036,1),(.27,.91),(.62,.65),(.9,.29),(1,.105),(1,.025),(.74,-.065),(.30,-.07),(.053,-.309)]
  if LOD:a=[a[j] for j in (0,2,3,4,5,7,8)]
  pal=[top]*(len(a)-5)+[top,edge,gill,gill]
  surface_profile(x,y,z,rx,ry,[(r,h*H) for r,h in a],pal,36 if not LOD else 16,.052,k+.4,
    lean=(-.09,.07),gilled=True)
  if not k:
   for j in range(12 if not LOD else 4):
    a=j*2.399; rr=.3+.57*((j*137)%97)/97
    ss=.06+.09*((j*11)%13)/13
    hh=(1-rr**1.82)*H-.047+.05*math.cos(a*4)
    ellipsoid((x+rx*rr*math.cos(a),y+ry*rr*math.sin(a),z+hh),(ss,ss*1.24,ss*.39),
    [0xd98d58,0xedb16f,0xffc687],7 if not LOD else 5,3)
def trumpet():
 foot(RUSSET)
 stalk([(0,0,.23),(.13,.032,.67),(.26,.077,1.09),(-.04,.059,1.69),(-.39,.034,2.26),(-.54,.03,3.02)],
 [.49,.44,.383,.352,.30,.39], RUSSET,13)
 stalk([(.11,.004,.69),(.32,-.06,1.08),(.665,-.11,1.51),(1.035,-.205,2.21)],
 [.24,.30,.264,.29],RUSSET,11)
 for k,(x,y,z,rx,ry) in enumerate([(-.54,.032,2.98,1.95,1.49),(1.035,-.205,2.17,1.02,.89)]):
  t=[[0xe98a71,0xd36560,0xf8957f,0xd8786d,0xc4555f], [0xe7896d,0xd96461,0xe67b7d,0xdb6664]][k]
  rim=[0xffcc69,0xeeb65a,0xffd488];inside=[0xcb4773,0xb6396a,0xce567c,0xa83160]
  dark=[0x622850,0x883356,0x713050,0x91365f]
  a=[(.18,-.115),(.27,.08),(.42,.32),(.66,.55),(.92,.73),(1,.83),(.95,.83),(.79,.65),(.56,.43),(.38,.20),(.098,.024)]
  pal=[RUSSET,RUSSET,t,t,t,rim,t,inside,inside,dark]
  if LOD:a=[a[j] for j in (0,2,4,5,6,8,10)];pal=[RUSSET,t,t,rim,inside,dark]
  surf=.87 if not k else .81
  surface_profile(x,y,z,rx,ry,[(r,h*surf) for r,h in a],pal,31 if not LOD else 15,.16,.88+k,
      lean=(-.23,.52 if not k else .31))
def chandelier():
 foot(PLUM,True)
 stalk([(0,0,.17),(-.38,.101,.94),(-.74,.089,1.63),(-.81,.072,2.45),(-.52,.022,3.19),(.02,-.020,3.89),
  (.66,-.03,4.21),(1.22,-.02,4.28),(1.67,.03,4.18),(2.18,.072,4.14),(2.48,.03,4.28),(2.65,0,4.42)],
 [.50,.45,.42,.366,.324,.285,.246,.218,.178,.121,.067,.021],PLUM,11)
 stems=[
 ([(.633,-.03,4.18),(.58,-.26,3.99),(.40,-.526,3.75),(.31,-.58,3.46)],.81,.70,.63),
 ([(1.21,-.02,4.29),(1.44,.06,4.02),(1.49,.02,3.68),(1.45,-.12,3.47)],1.13,.84,.73),
 ([(2.01,.058,4.12),(2.30,.033,4),(2.45,-.039,3.76),(2.41,-.19,3.61)],.71,.65,.60)
 ]
 for i,(p,rx,ry,H) in enumerate(stems):
  stalk(p,[.156,.129,.109,.109],PLUM,8)
  x,y,z=p[-1]
  outer=[0x4a4aad,0x5a49a4,0x7260d3,0x42488f,0x605cc5]
  glow=[0x65e5c3,0x328f8f,0x80f5d3,0x58c8ae]
  a=[(.07,.06),(.25,-.04),(.40,-.24),(.59,-.54),(.90,-.84),(1,-.94),(.91,-.93),(.59,-.74),(.34,-.57),(.08,-.45)]
  if LOD:a=[a[j] for j in (0,2,4,5,7,9)]
  pal=[outer]*(len(a)-4)+[[0x586ab3,0x83dec8],glow,glow]
  surface_profile(x,y,z,rx,ry,[(r,h*H) for r,h in a],pal,26 if not LOD else 12,.087,.77+i,
    lean=(-.06,-.43),emit=1,gilled=True)
  if i==1:
   ring_loft([(x,y,z+.02,.22,.19),(x,y,z+.12,.31,.24),(x,y,z+.17,.30,.23)],
     [0xee9669,0xffb877,0xd67974],12 if not LOD else 7,.2,emit=2)
 for i,(x,y,z) in enumerate([(-.45,-.30,.75),(-.78,-.201,1.59),(-.92,-.244,2.34),(-.45,-.219,3.18),(.427,-.223,4.06)]):
  ellipsoid((x,y,z),(.12,.052,.061),[0x6ee9b1,0x32867f,0x57bfa4],7,3,True)
def bubbles():
 foot(PLUM,True)
 stalk([(0,0,.14),(-.03,.065,.71),(.15,.095,1.31),(.49,.029,1.94),(.66,.056,2.53),(.68,.046,3.25),(.32,.018,3.79),
  (-.26,-.051,4.06),(-.83,-.11,4.01),(-1.14,-.178,3.82)], [.52,.46,.37,.35,.30,.25,.18,.142,.101,.05],PLUM,12)
 stems=[
  ([(-.58,-.097,3.94),(-.89,-.25,3.83),(-1.01,-.43,3.66)],(-1.045,-.49,2.98),(.93,.73,.82),False),
  ([(.51,.067,1.86),(.86,-.048,2.29),(1.37,-.17,2.61),(1.65,-.33,2.54)],(1.66,-.36,1.91),(.79,.65,.72),False),
  ([(-.04,.029,.84),(-.34,-.303,1.27),(-.61,-.42,1.62)],(-.63,-.48,1.27),(.31,.273,.39),True),
  ([(.031,-.036,.65),(.34,-.31,.91),(.73,-.495,.98)],(.74,-.48,.73),(.236,.20,.273),True)
 ]
 for j,(p,base,size,amber) in enumerate(stems):
  stalk(p,[.21 if not amber else .124]*(len(p)-1)+[.085],PLUM,9)
  x,y,z=base;sx,sy,sz=size
  col=[0x4bcd9a,0x7aedc0,0x6bc9bc,0x40ba95,0x77ddbb] if not amber else [0xe9983d,0xffc169,0xf3a247]
  ellipsoid(base,size,col,15 if not LOD else 9,8 if not LOD else 5,2 if amber else 1)
  n=(6 if not amber else 5) if not LOD else 4
  for k in range(n):
   a=(k+.21)*TAU/n+.28*j
   points=[]
   for u in ([.04,.22,.39,.58,.77,.94,1.04] if not LOD else [.06,.33,.57,.82,1.04]):
    beta=TAU*u*.483
    flex=.19*math.sin(u*2.1)
    rr=(math.sin(beta)+.05)*(1.065+.054*math.sin(u*3.4))
    points.append((x+sx*rr*math.cos(a+flex),y+sy*rr*math.sin(a+flex),z+sz*math.cos(beta)))
   r0=.083 if not amber else .033
   stalk(points,[r0*(.52+.60*math.sin(j0/(len(points)-1)*math.pi)) for j0 in range(len(points))],PLUM,5)
def material(label,emit=False):
 m=bpy.data.materials.new(label);m.use_nodes=True
 n=m.node_tree.nodes;bs=n.get('Principled BSDF')
 paint=n.new('ShaderNodeVertexColor');paint.layer_name='Paint'
 m.node_tree.links.new(paint.outputs['Color'],bs.inputs['Base Color'])
 bs.inputs['Roughness'].default_value=.83 if not emit else .61
 if emit:
  bs.inputs['Emission Color'].default_value=(*srgb(0xec9836 if emit==2 else 0x59cab5),1)
  bs.inputs['Emission Strength'].default_value=.30
 return m

def make(name,fn):
 V.clear();F.clear();C.clear();E.clear();fn()
 bottom=min(x[2] for x in V)
 if bottom<-1e-6 or bottom>1e-6:V[:]=[(x,y,z-bottom) for x,y,z in V]
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(V,[],F);mesh.update()
 o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
 mesh.materials.append(material('Matte vertex foliage'))
 if max(E):mesh.materials.append(material('Cave mint gill emission',1))
 if max(E)>1:mesh.materials.append(material('Soft amber inset emission',2))
 data=mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='CORNER');mesh.color_attributes.active_color=data
 for fp,col,em in zip(mesh.polygons,C,E):
  fp.material_index=em
  for li in fp.loop_indices:data.data[li].color=(*col,1)
 return o
def simple(label,color):
 m=bpy.data.materials.new(label);m.diffuse_color=(*srgb(color),1);return m
def target(o,p):o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
def render(o,name):
 scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=16;scene.cycles.use_denoising=False
 scene.render.resolution_x=670;scene.render.resolution_y=540;scene.render.resolution_percentage=100
 scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='Standard'
 world=bpy.data.worlds.new('Studio');scene.world=world;world.use_nodes=True
 world.node_tree.nodes.get('Background').inputs[0].default_value=(.64,.70,.72,1)
 world.node_tree.nodes.get('Background').inputs[1].default_value=.36
 bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.006))
 floor=bpy.context.object;floor.data.materials.append(simple('Floor',0xd8dce2))
 center=tuple(sum(q[i] for q in o.bound_box)/8 for i in range(3))
 def area(pos,energy,size,color):
  b=bpy.data.lights.new('Soft','AREA');b.energy=energy;b.shape='DISK';b.size=size;b.color=color
  l=bpy.data.objects.new('Soft',b);bpy.context.collection.objects.link(l);l.location=pos;target(l,center)
 area((-4.2,-7.2,9.1),1500,8,(1,.89,.78));area((6.3,-.5,5.8),710,7,(.80,.91,1));area((2.2,5.9,9),860,7,(.90,.94,1))
 b=bpy.data.cameras.new('Camera');cam=bpy.data.objects.new('Camera',b);bpy.context.collection.objects.link(cam)
 scene.camera=cam;b.type='PERSP';b.lens=42
 poses=[('hero',(5.1,-10.0,8.1 if 'trumpet' in name else 1.65 if 'parasols' in name or 'chandelier' in name else 4.75)),('reverse',(-5.2,9.2,6.75))]
 if name.startswith('rootdeep'):poses += [('cave',(5.2,-10,1.66))]
 for view,pos in poses:
  if view=='cave':
   for l in scene.objects:
    if l.type=='LIGHT':l.data.energy*=.12
   world.node_tree.nodes.get('Background').inputs[1].default_value=.049
   floor.data.materials[0]=simple('Cave',0x454859)
  cam.location=pos;target(cam,center)
  scene.render.filepath=str(base/'renders'/f'{name}-{view}.png');bpy.ops.render.render(write_still=True)
assets=[('thornwood_sunset_parasols',sunset),('thornwood_split_trumpets',trumpet),('rootdeep_chandelier_fungus',chandelier),('rootdeep_bubble_gills',bubbles)]
for name,fn in assets:
 for LOD in (0,1):
  bpy.ops.wm.read_factory_settings(use_empty=True);o=make(name,fn)
  o.data.calc_loop_triangles()
  print('ART QA',name,LOD,len(o.data.vertices),len(o.data.loop_triangles),list(o.dimensions))
  dst=base/'raw'/f'{name}{"-lod1" if LOD else ""}.glb'
  bpy.ops.export_scene.gltf(filepath=str(dst),export_format='GLB',export_yup=True,
   export_animations=False,export_normals=True,export_texcoords=False,export_tangents=False,
   export_cameras=False,export_lights=False,export_materials='EXPORT')
  if LOD==0 and '--no-render' not in sys.argv:render(o,name)
