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


def blade(a,b,width,c,tint,drop=.03,angle=(0,0,1),emit=False,rich=False):
 a,b,u=Vector(a),Vector(b),Vector(angle)
 d=(b-a)
 q=d.cross(u).normalized()
 p=a+d*.47
 c0=p+u*drop
 v=[a,p+q*width,b,p-q*width,c0]
 if rich:
  v.extend([a+d*.72+q*width*.70-u*drop*.58,a+d*.72-q*width*.70-u*drop*.58])
  shape([tuple(x) for x in v],[(0,1,4),(1,5,4),(5,2,4),(2,6,4),(6,3,4),(3,0,4)],
    [c,shade(c,1.12),c,tint,shade(tint,1.12),tint],emit)
 else:shape([tuple(x) for x in v],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],[c,tint,c,tint],emit)

def fern():
 for j in (range(7) if not LOD else [0,1,2,4,5]):
  a=j*TAU/7+.14;D=Vector((math.cos(a),math.sin(a),0));Q=Vector((-D.y,D.x,0))
  reach=[.94,.89,1.0,.76,.78,.58,.86][j]; high=[.56,.71,.56,.82,.69,.91,.92][j]
  def core(t):return D*reach*(t**1.35)+Vector((0,0,.085+high*math.sin(t*1.92)*(.8+.2*t)))+Q*(.075*math.sin(t*2.9)*t)
  points=[tuple(core(v)) for v in ([0,.21,.43,.65,.83,1] if not LOD else [0,.36,.70,1])]
  tube(points,[.037,.031,.025,.018,.012,.003] if not LOD else [.035,.026,.017,.005],[0x777339,0x879046,0x667738],5 if not LOD else 4)
  for i,t in enumerate([.28,.405,.52,.635,.745,.841,.925] if not LOD else [.30,.49,.66,.82,.925]):
   p=core(t);length=.25*(1-.80*t**2.5)
   for s in [-1,1]:
    tip=p+Q*s*length+D*(.06+(1-t)*.085)+Vector((0,0,.015-(.035+.055*t)*(1 if s==1 else .50)))
    green=(j+2*i+s)%5 not in (0,1) if j>2 else (s==1 or i>3)
    m1,m2=(0x357744,0x1b553e) if green else (0xc76d25,0x9b441c)
    blade(tuple(p),tuple(tip),(.116 if not LOD else .096)*(1-.75*t),m1,m2, .037*(1-t)+.011,rich=not LOD)
 # Olive moss mound, with bases sinking into ground, not a tall rock.
 ring_loft([(0,0,0,.24,.18),(0,0,.044,.25,.19),(-.01,0,.102,.185,.159),(-.02,.01,.143,.060,.068)],
  [0x455328,0x738447,0x5e6b3c,0x69543c],8 if not LOD else 6,.11,jiggle=.16)

def flower(top,size,color,phase,n=5):
 center=Vector(top)
 stamen=Vector((0,-.18,.985)).normalized()
 side=Vector((1,0,0));ac=stamen.cross(side).normalized()
 for i in range(n):
  a=phase+i*TAU/n;d=side*math.cos(a)+ac*math.sin(a);e=stamen.cross(d)
  vertices=[center+d*size*t+e*size*j+stamen*size*h for t,j,h in [(.15,0,0),(.51,.32,.12),(.87,.34,.20),(1.04,.07,.15),(.94,-.26,.20),(.54,-.35,.17),(.70,0,.14)]]
  if LOD:
   shape([tuple(vertices[j]) for j in (0,1,3,5,6)],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],
     [shade(color,t) for t in [.74,1.0,1.09,.85]])
  else:shape([tuple(p) for p in vertices],[(j,(j+1)%6,6) for j in range(6)],[shade(color,t) for t in [.74,1.0,1.09,.97,1.04,.84]])
 ellipsoid(tuple(center+stamen*.016),(size*.235,size*.235,size*.165),[0xfaaa35,0xffc657,0xec7e1d],7 if not LOD else 5,3)

def stump():
 n=14 if not LOD else 8
 a0=-math.pi*.5
 # Hollow cut branches from the stump wall into a polygonal undercut cavity.
 v=[]
 for j,(r,h) in enumerate([(.46,.006),(.40,.126),(.345,.293),(.349,.455),(.26,.409),(.229,.232)]):
  for i in range(n):
   a=i*TAU/n+a0;u=(1+.12*math.sin(i*4.55)+.04*math.sin(j+i))
   curve=(.062*math.sin(i*2.72) + .037*math.sin(i*4.3))*(1 if j in (3,4) else .28)
   v.append((r*u*math.cos(a),.83*r*u*math.sin(a),h+curve))
 col=[0x7c392d,0xa75534,0x69312a,0x8c4934,0xac663e]
 f=[];colors=[]
 for j in range(5):
  for i in range(n):
   front=(i in [0,n-1])
   if front and j<2:continue
   a=j*n+i;b=j*n+(i+1)%n;f.append((a,b,b+n,a+n))
   colors.append((0x654030 if j==4 else 0xba7649 if j==3 else col[(i*3)%len(col)]))
 f.append(tuple((5*n+i) for i in range(n)));colors.append(0x3d2823)
 shape(v,f,colors)
 # Dark hollow interior set well behind the bite. Cover only the rear.
 rim=[(-.24,.004),(-.219,.152),(-.11,.261),(.109,.261),(.206,.154),(.23,.008)]
 prism(rim,-.164,.010,0x352321)
 for i,a in enumerate([-.35,-.91,-2.11,-2.72,1.05] if not LOD else [-.55,-2.6,1.05]):
  D=Vector((math.cos(a),math.sin(a),0))
  q=D*.27+Vector((0,0,.26));b=D*(.53 if i%2==0 else .59)+Vector((0,0,.051))
  tube([tuple(q),tuple(D*.397+Vector((0,0,.124))),tuple(b)],[.10,.081,.023],col,5 if not LOD else 4)
 for i in range(8 if not LOD else 2):
  a=.35-i*.23; x=.351*math.cos(a);y=.293*math.sin(a);z=.401+math.sin(i*1.9)*.033
  ellipsoid((x,y,z),(.053,.053,.046),[0x2e6550,0x3c8061,0x295942],5,3)
 petals=[(.006,.069,.878,.146,0xef6c54),(-.194,.054,.694,.115,0xff7456),(.213,.089,.732,.108,0xec5a47),
  (-.101,-.119,.570,.088,0xffb580),(.134,-.103,.579,.082,0xf9b487)]
 for i,(x,y,z,s,c) in enumerate(petals if not LOD else petals[:3]):
  tube([(.1*x,.1*y,.263),(.60*x,.53*y,(.263+z)/2),(x,y,z)],[.014,.016,.015],[0x687c3e,0x61723b],5 if not LOD else 4)
  for k in ([.40,.58] if not LOD else [.55]):
   p=(x*k,y*k,.263+(z-.263)*k);end=(p[0]+(.143 if (i+int(k*10))%2==0 else -.135),p[1]-.016,p[2]+.069)
   blade(p,end,.052,0x77954d,0x536c38,.017)
  flower((x,y,z),s,c,i*.73,5 if not LOD else 4)

def shelves():
 rock=[0x3f3944,0x514753,0x625254,0x383745,0x58515e]
 ring_loft([(-.20,.040,0,.45,.33),(-.20,.052,.081,.45,.32),(-.26,.069,.235,.328,.26),
  (-.31,.101,.498,.178,.164),(-.28,.112,.684,.123,.087),(-.35,.124,.825,.042,.031)],rock,10 if not LOD else 6,.23,jiggle=.22)
 # Radial, scalloped bracket surfaces with a pale rim and dark pleated underside.
 for k,(x,y,z,reach,span) in enumerate([(-.09,-.111,.179,.44,.21),(-.112,-.076,.277,.51,.24),(-.150,-.030,.389,.57,.32),
   (-.193,.064,.525,.70,.36),(-.246,.097,.664,.87,.43),(-.291,.106,.761,.91,.46)]):
  if LOD and k in [1,3]:continue
  v=[];f=[];m=[];n=9 if not LOD else 6
  for j,t in enumerate([.035,.39,.74,.91,1,1,.53,.035] if not LOD else [.035,.55,.91,1,1,.56,.035]):
   top=j<(5 if not LOD else 4)
   for i in range(n+1):
    a=-1.38+i*2.76/n
    ripple=(1+.046*math.cos(a*11.2+k*.66))
    p=x+math.cos(a)*reach*t*ripple
    q=y+math.sin(a)*span*t*ripple
    h=z+(.111*math.sin(math.pi*t)*math.cos(a)+.023*t+.023*math.sin(i*2.6+k)*t*t if top else .055*t-.048*(1-t)-.009*math.cos(i*math.pi))
    v.append((p,q,h))
  for j in range(len(v)//(n+1)-1):
   for i in range(n):
    a=j*(n+1)+i;b=a+1
    f.append((a,b,b+n+1,a+n+1))
    m.append(([0x21349c,0x2c58cc,0x3049bd][(i+k)%3] if j<(3 if not LOD else 2) else
     [0x57c3e9,0x8cdfea,0x49a5d7][(i+k)%3] if j<(5 if not LOD else 4) else [0x253063,0x384278][i%2]))
  shape(v,f,m)
 if not LOD:
  for i in range(5):
   x=-.45+(i%4)*.165;y=-.242+math.sin(i*2.51)*.054;h=.07+(i%3)*.021
   tube([(x,y,.055),(x+.014,y-.009,h+.08)],[.008,.011],0x77518e,4)
   ellipsoid((x+.014,y-.009,h+.08),(.018,.016,.023),0xa65baf,5,3)

def pods():
 bark=[0x572750,0x663761,0x795084,0x492b51,0x8b4b82,0x713961]
 ring_loft([(0,0,0,.42,.27),(0,0,.062,.438,.29),(-.014,-.034,.145,.324,.236),(-.005,.012,.174,.235,.155)], [0x584653,0x46404b,0x59515d,0x504552],8 if not LOD else 6,.23,jiggle=.18)
 stems=[
  ([(.00,.034,.132),(.118,.042,.281),(.163,.047,.514),(.131,.048,.730),(.244,.070,.941),(.413,.013,1.053),(.498,-.103,.958)],.053,.215,2),
  ([(.022,.013,.131),(-.085,.054,.244),(-.169,.070,.402),(-.221,.057,.593),(-.291,.004,.689),(-.373,-.121,.564)],.043,.154,1),
  ([(.032,.019,.131),(-.005,-.033,.211),(-.110,-.278,.321),(-.224,-.339,.313),(-.291,-.369,.234)],.027,.087,0)]
 for i,(p,r,size,opened) in enumerate(stems):
  if LOD:p=p[::2]+([p[-1]] if p[-1]!=p[::2][-1] else [])
  tube(p,[r*(1-j/len(p)*.5) for j in range(len(p))],bark,6 if not LOD else 4)
  h=Vector(p[-1]);d=.163+size*.27
  if opened:
   ellipsoid(tuple(h-Vector((0,0,d*.67))),(.076*(opened**.6),.076*(opened**.6),.095*(opened**.6)),
    [0xffb735,0xffcf59,0xf99424,0xffda83],8 if not LOD else 5,4 if not LOD else 3,True)
  if opened==2:angles=[-.19,1.21,2.61,-2.83] if not LOD else [-.19,1.40,-2.83]
  elif opened==1:angles=[-.53,.91,2.38,-2.68] if not LOD else [-.53,1.44,-2.68]
  else:angles=[.37+k*TAU/(4 if not LOD else 3) for k in range(4 if not LOD else 3)]
  for a in angles:
   a1=Vector((math.cos(a),math.sin(a),0));q=Vector((-a1.y,a1.x,0))
   if not opened:belly=[(.11,.02),(.91,.40),(.88,.74),(.12,1.04)]
   elif opened==1:belly=[(.11,.02),(.89,.33),(1,.65),(.72,1.13)]
   else:belly=[(.09,.02),(.68,.30),(1,.61),(1.28,.95)]
   v=[]
   for j,(out,down) in enumerate(belly):
    for k1 in [-1.,0.,1.]:
     x=h+a1*(size*(out+.13*(1-abs(k1))))+q*(size*k1*[.12,.51,.48,.04][j])-Vector((0,0,down*d))
     v.append(tuple(x))
   fs=[];cs=[]
   for j in range(3):
    for k1 in range(2):
     a0=j*3+k1;b=a0+1
     fs.append((a0,b,b+3,a0+3))
     cs.append((0x6ac8a0 if j==2 else 0xb74f91 if k1==0 else 0x8c387d))
   shape(v,fs,cs)
  if not LOD:
   for j in range(3):
    t=TAU*j/3+.12
    tip=(h.x+math.cos(t)*size*.63,h.y+math.sin(t)*size*.63,h.z-.056)
    blade(h,tip,size*.24,0x7b4781,0x75ba8c,.024)
 for i,a in enumerate([.20,1.73,3.01,4.87,5.57] if not LOD else [.20,3.01,4.87]):
  v=Vector((math.cos(a),math.sin(a),0))
  points=[v*.19+Vector((0,0,.18)),v*.32+Vector((0,0,.115)),v*.44+Vector((0,0,.069)),v*.49+Vector((0,0,.108)),v*.458+Vector((0,0,.156))]
  tube([tuple(x) for x in points],[.059,.055,.043,.027,.005],bark,5 if not LOD else 4)
  blade(tuple(points[0]),tuple(points[0]+v*.26+Vector((0,0,.12))),.067,0x914482,0x79c09b,.042)

def material(label,emit=False):
 m=bpy.data.materials.new(label);m.use_nodes=True
 n=m.node_tree.nodes;bs=n.get('Principled BSDF')
 paint=n.new('ShaderNodeVertexColor');paint.layer_name='Paint'
 m.node_tree.links.new(paint.outputs['Color'],bs.inputs['Base Color'])
 bs.inputs['Roughness'].default_value=.83 if not emit else .61
 if emit:
  bs.inputs['Emission Color'].default_value=(*srgb(0xec9836),1)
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
 if max(E):mesh.materials.append(material('Spore lantern soft emission',True))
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
 area((-2.1,-3.2,4.1),240,4,(1,.89,.78));area((3.3,-.5,2.8),125,3,(.80,.91,1));area((1.2,2.9,4),140,3.2,(.90,.94,1))
 b=bpy.data.cameras.new('Camera');cam=bpy.data.objects.new('Camera',b);bpy.context.collection.objects.link(cam)
 scene.camera=cam;b.type='ORTHO';b.ortho_scale=max(o.dimensions)*1.53
 poses=[('hero',(2.1,-4.5,2.75)),('reverse',(-2.6,4.2,2.55))]
 if name.startswith('rootdeep'):poses += [('cave',(2.1,-4.5,1.88))]
 for view,pos in poses:
  if view=='cave':
   for l in scene.objects:
    if l.type=='LIGHT':l.data.energy*=.12
   world.node_tree.nodes.get('Background').inputs[1].default_value=.049
   floor.data.materials[0]=simple('Cave',0x454859)
  cam.location=pos;target(cam,center)
  scene.render.filepath=str(base/'renders'/f'{name}-{view}.png');bpy.ops.render.render(write_still=True)
assets=[('thornwood_copper_fern',fern),('thornwood_stump_bloom',stump),('rootdeep_cobalt_shelves',shelves),('rootdeep_lantern_pods',pods)]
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
