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

def owl():
 slate=[0x3b3942,0x555259,0x414047,0x696369,0x4d4a51]
 ring_loft([(0,0,0,.569,.459),(0,.003,.046,.653,.502),(0,.006,.206,.598,.486),(0,.01,.249,.551,.438)],slate,12 if LOD==0 else 8,.15,0,jiggle=.065)
 ring_loft([(.006,.012,.218,.469,.389),(.026,.013,.279,.527,.418),(.026,.012,.413,.477,.397),(.02,.009,.460,.415,.361)],slate,12 if LOD==0 else 8,.31,1,jiggle=.085)
 bark=[0x653b34,0x76463d,0x4e302d,0x6b4038,0x8c5344,0x53312d,0x7b4941]
 ring_loft([(0,.006,.38,.280,.248),(-.035,.014,.62,.285,.249),(-.032,.025,.95,.266,.231),
  (-.016,.031,1.205,.287,.246),(.006,.032,1.459,.334,.283),(.000,.019,1.697,.371,.284),
  (.007,.034,1.980,.349,.267),(.007,.056,2.111,.275,.205),(.010,.053,2.167,.14,.132)],bark,12 if LOD==0 else 8,.23,.55,jiggle=.11,grain=True)
 for s in (-1,1):
  layered([(s*.16,2.058),(s*.329,2.290),(s*.402,2.184),(s*.400,2.013),(s*.292,1.937)],-.020,.146,0x864d42,.84,0x744137)
  layered([(s*.008,1.938),(s*.185,2.078),(s*.350,1.989),(s*.409,1.836),(s*.361,1.704),
    (s*.245,1.602),(s*.101,1.565),(s*.003,1.611)],-.209,.087,0xc79656,.94,0xc99858)
  disk_front(s*.190,1.822,-.290,.146,.137,.039,0x93643c,12 if not LOD else 8)
  disk_front(s*.191,1.823,-.333,.116,.108,.020,0x30262b,12 if not LOD else 8)
  ellipsoid((s*.190,-.358,1.819),(.051,.039,.053),[0x92723b,0xc8a163,0x957744,0xb48f49],10 if not LOD else 8,5)
  layered([(s*.002,1.885),(s*.070,1.944),(s*.165,2.012),(s*.405,2.090),(s*.377,1.990),
    (s*.249,1.958),(s*.126,1.905),(s*.049,1.853)],-.318,.074,0xd4a660,.87,0xe3b778)
  # Side plate pins the overlapping relief into a continuous folded wing.
  wing=[(.205,1.580),(.304,1.638),(.396,1.567),(.455,1.384),(.451,1.192),
        (.364,1.020),(.325,1.092),(.257,1.237),(.207,1.432)]
  layered([(x*s,z) for x,z in wing],-.145,.090,0x9f6e48,.86,0xaf7b4e)
  for i,(arr,col) in enumerate([
   ([(.214,1.528),(.316,1.577),(.392,1.490),(.395,1.359),(.302,1.269),(.237,1.300)],0xc29960),
   ([(.249,1.394),(.354,1.441),(.421,1.350),(.421,1.218),(.347,1.095),(.315,1.135)],0xbb8957),
   ([(.297,1.279),(.392,1.331),(.441,1.218),(.386,1.105),(.330,.994),(.330,1.096)],0x9c6b43)]):
   layered([(x*s,z) for x,z in arr],-.202+.029*i,.082,col,.84,shade(col,1.10))
  root=[
   (s*.156,-.064,.862),(s*.217,-.123,.680),(s*.319,-.193,.563),
   (s*.380,-.258,.473),(s*.429,-.303,.414),
  ]
  tube(root,[.093,.093,.092,.067,.025],bark,7 if not LOD else 5)
  if not LOD:
   ellipsoid((s*.347,-.261,.496),(.062,.039,.062),[0x754930,0x9d6849,0x8e5436],8,4)
   ellipsoid((s*.350,-.290,.502),(.029,.019,.029),0x533332,7,4)
   tube([(s*.208,-.195,.58),(s*.176,-.206,.74),(s*.200,-.212,.894)], [.013,.019,.004],[0x482e2d,0x482e2d,0x8a5948],5)
 tube([(.019,.177,.72),(.099,.227,.59),(.226,.293,.527),(.302,.316,.439)],[.126,.114,.085,.022],bark,8 if not LOD else 6)
 layered([(-.079,1.854),(.080,1.854),(.055,1.769),(0,1.683),(-.058,1.766)],-.296,.132,0xa16b3e,.80,0xc99151)
 gem_outline=[(-.133,1.362),(-.086,1.447),(0,1.496),(.084,1.434),(.132,1.356),(.093,1.279),
   (.005,1.210),(-.089,1.272)]
 layered(gem_outline,-.238,.050,0x89502b,.90,0x4a2d24)
 gem=[(x*.75,1.352+(z-1.352)*.79) for x,z in gem_outline]
 gv=[(x,-.301,z) for x,z in gem]+[(-.021,-.378,1.357)]
 shape(gv,[(8,j,(j+1)%8) for j in range(8)],[0xe96d13,0xffb326,0xffcd4d,0xffa022,0xd75b13,0xff811c,0xe97922,0xf69224],True)
 if not LOD:
  for x,y,z,sx,sz in [(-.338,.003,2.116,.070,.079),(-.382,.064,1.982,.058,.085),(-.348,-.237,.422,.103,.027),(.379,-.316,.451,.080,.031),
   (-.163,-.232,1.06,.074,.074),(.491,.112,.267,.044,.037),(.151,-.402,.277,.086,.021)]:
   ellipsoid((x,y,z),(sx,sx*.565,sz),[0x596132,0x516032,0x667746,0x829052],7,4)
   ellipsoid((x+sx*.64,y+.006,z-sz*.36),(sx*.58,sx*.38,sz*.67),[0x556136,0x73824a,0x647343],6,3)
  for i,(x,z) in enumerate([(-.156,.911),(-.078,.649),(.100,.978),(.190,.795),(.207,1.07)]):
   y=-.218+abs(x)*.23
   prism([(x-.008,z-.057),(x+.003,z+.012),(x+.013,z+.260),(x+.022,z+.082),(x+.011,z-.011)],y,.011,0x50312e)

def shard(base,axis,h,r,col,rot=0,n=6,emit=True):
 p=Vector(base);a=Vector(axis).normalized();b=a.cross(Vector((0,1,0))).normalized();d=a.cross(b).normalized()
 v=[]
 for j,(s,rr) in enumerate([(0,.70),(.19,.98),(.69,1),(.82,.90)] if LOD==0 else [(0,.75),(.77,1)]):
  for i in range(n):
   q=i*TAU/n+rot
   t=s+(0.068*math.sin(i*2.7+rot) if j==2 else 0)
   v.append(tuple(p+a*(t*h)+r*rr*(b*math.cos(q)+d*math.sin(q))))
 v.append(tuple(p+a*h+b*r*.16))
 f=[tuple(range(n-1,-1,-1))]
 for j in range((len(v)-1)//n-1):
  for i in range(n):
   k,l=j*n+i,j*n+(i+1)%n
   if LOD==0 and (i+j)%3==0:
    f.extend(((k,l,k+n),(l,l+n,k+n)))
   else:f.append((k,l,l+n,k+n))
 for i in range(n):
  j=len(v)-1-n+i;f.append((j,len(v)-1-n+(i+1)%n,len(v)-1))
 shape(v,f,col,emit)

def glowstone():
 slate=[0x293645,0x384a5c,0x4b5d6a,0x303b49,0x435060,0x536577,0x273039]
 ring_loft([(0,0,0,.718,.54),(.012,-.007,.071,.779,.584),(.024,.004,.247,.683,.548),(.032,.014,.382,.586,.466),
  (.016,.025,.447,.445,.365)],slate,12 if not LOD else 8,.25,.7,jiggle=.16)
 chips=[(-.475,-.260,.166,.242,.182,.132),(.477,-.232,.135,.231,.190,.103),
  (-.579,.093,.162,.180,.177,.130),(.496,.248,.183,.187,.214,.131),
  (.112,-.437,.141,.258,.138,.108),(-.09,.395,.183,.229,.141,.127),
  (.242,.053,.372,.197,.158,.129),(-.210,-.169,.329,.221,.137,.102)]
 for j,(x,y,z,sx,sy,sz) in enumerate(chips if not LOD else chips[::2]):
  ellipsoid((x,y,z),(sx,sy,sz),[shade(c,.88+j*.022) for c in slate],7 if not LOD else 5,4 if not LOD else 3)
 core=[0x2e9da6,0x19d7cc,0x1bb7b2,0x186274,0x2ffae2,0x07858b,0x69f7de,0x2d92a6,0x26cabb]
 violet=[0x55539d,0x976ee6,0x6a53b0,0x5e73bc,0x43d0bc,0x3b8ca7,0x8164ce]
 shard((.102,.091,.324),(.085,.035,.995),1.144,.239,core,.17,6)
 shard((-.340,-.162,.268),(-.485,-.058,.873),.922,.211,core,.39,6)
 shard((.387,.012,.271),(.342,.093,.934),.668,.143,violet,.49,6,2)
 bark=[0x503040,0x633b50,0x835063,0x936655,0x4e3043,0x78465c,0x603b4c]
 paths=[
  ([(.72,.212,.137),(.72,.034,.268),(.602,-.208,.317),(.337,-.402,.291),(.089,-.550,.226),(-.139,-.555,.155),(-.338,-.501,.070)],
   [.057,.089,.102,.100,.087,.067,.032]),
  ([(-.651,.305,.198),(-.626,.105,.291),(-.686,-.129,.257),(-.749,-.332,.182),(-.669,-.456,.092),(-.536,-.462,.092),(-.506,-.399,.159),(-.573,-.347,.167),(-.626,-.382,.139),(-.586,-.414,.119)],
   [.058,.077,.087,.068,.064,.056,.044,.029,.018,.010]),
  ([(.368,-.329,.223),(.306,-.471,.151),(.345,-.586,.059),(.474,-.598,.068),(.516,-.540,.114),(.458,-.474,.129),(.402,-.505,.103),(.443,-.543,.080)],
   [.059,.063,.062,.049,.039,.027,.017,.008]),
 ]
 for path,rs in paths:
  tube(path,rs,bark,6 if not LOD else 5)
 for j,(x,y,z) in enumerate([(-.289,-.393,.289),(.054,-.433,.265),(.109,-.331,.354),(.359,-.411,.199),(-.472,-.372,.223),
  (.415,.386,.244),(-.231,-.482,.186),(.132,-.448,.024),(.213,-.214,.398),(-.519,.182,.271),(.561,-.09,.248)]):
  if LOD and j%3:continue
  shard((x,y,z),(.086,-.68,.72),.070+(j%3)*.024,.025+(j%4)*.005,core,.37,5)

def material(label,cave,emissive=False,preview=False):
 m=bpy.data.materials.get(label)
 if m:return m
 m=bpy.data.materials.new(label);m.use_nodes=True
 n=m.node_tree.nodes;L=m.node_tree.links
 bs=n.get('Principled BSDF')
 color=n.new('ShaderNodeVertexColor');color.layer_name='Paint'
 L.new(color.outputs['Color'],bs.inputs['Base Color'])
 bs.inputs['Roughness'].default_value=.54 if emissive else .88
 if emissive:
  if preview:L.new(color.outputs['Color'],bs.inputs['Emission Color'])
  else:bs.inputs['Emission Color'].default_value=(*srgb(0x8350db if label.startswith('Violet') else 0x259f94 if cave else 0xc9772a),1)
  bs.inputs['Emission Strength'].default_value=.42 if preview else .45 if cave else .38
 return m

def make(name,cave):
 V.clear();F.clear();C.clear();E.clear()
 (glowstone if cave else owl)()
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(V,[],F);mesh.update()
 o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
 bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
 mesh.materials.append(material('Carved matte pigment',cave))
 mesh.materials.append(material(('Glowstone' if cave else 'Amber')+' inset',cave,True))
 if cave:mesh.materials.append(material('Violet glowstone inset',cave,True))
 data=mesh.color_attributes.new(name='Paint',type='BYTE_COLOR',domain='CORNER');mesh.color_attributes.active_color=data
 for fp,col,em in zip(mesh.polygons,C,E):
  fp.material_index=em
  for li in fp.loop_indices:data.data[li].color=(*col,1)
 return o
def simple(label,color):
 m=bpy.data.materials.new(label);m.diffuse_color=(*srgb(color),1);return m
def target(o,p): o.rotation_euler=(Vector(p)-o.location).to_track_quat('-Z','Y').to_euler()
def render(o,cave,name):
 scene=bpy.context.scene
 scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=False
 scene.render.resolution_x=660;scene.render.resolution_y=720;scene.render.resolution_percentage=100
 scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='Standard'
 world=bpy.data.worlds.new('Studio grey');scene.world=world;world.use_nodes=True
 world.node_tree.nodes.get('Background').inputs[0].default_value=(.6,.66,.72,1)
 world.node_tree.nodes.get('Background').inputs[1].default_value=.33
 bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.006))
 floor=bpy.context.object;floor.data.materials.append(simple('Museum floor',0xd8dce2))
 tgt=(0,0,.72 if cave else 1.13)
 def area(pos,energy,size,color):
  b=bpy.data.lights.new('Soft','AREA');b.energy=energy;b.shape='DISK';b.size=size;b.color=color
  l=bpy.data.objects.new('Soft',b);bpy.context.collection.objects.link(l);l.location=pos;target(l,tgt)
 area((-2.4,-4.2,5.1),300,4,(1,.89,.78))
 area((3.7,-.66,3.1),155,3,(.80,.91,1))
 area((1.2,3.2,5),190,3.2,(.90,.94,1))
 b=bpy.data.cameras.new('Camera');ca=bpy.data.objects.new('Camera',b);bpy.context.collection.objects.link(ca)
 scene.camera=ca;b.type='ORTHO';b.ortho_scale=2.15 if cave else 2.76;b.lens=50
 for view,pos in [('hero',(3.38,-6.45,3.05 if cave else 2.95)),('front',(0,-6,1.76 if cave else 1.72)),('reverse',(-3.50,5.22,2.64))]:
  ca.location=pos;target(ca,tgt)
  scene.render.filepath=str(base/'renders'/f'{name}-{view}.png');bpy.ops.render.render(write_still=True)
 if cave:
  # Dedicated low-light check: crystal emission is built into the production material,
  # no hidden preview light, bloom, transparent surfaces or bright fog.
  for l in scene.objects:
   if l.type=='LIGHT':l.data.energy*=.08
  world.node_tree.nodes.get('Background').inputs[1].default_value=.034
  floor.data.materials[0]=simple('Dark cave floor',0x3d414a)
  ca.location=(3.38,-6.45,3.05);target(ca,tgt)
  scene.render.filepath=str(base/'renders'/f'{name}-cave.png');bpy.ops.render.render(write_still=True)

for cave,name in [(False,'thornwood_waystone'),(True,'rootdeep_glowstone')]:
 for LOD in (0,1):
  bpy.ops.wm.read_factory_settings(use_empty=True)
  o=make(name,cave)
  dst=base/'raw'/f'{name}{"-lod1" if LOD else ""}.glb'
  bpy.ops.export_scene.gltf(filepath=str(dst),export_format='GLB',export_yup=True,
   export_animations=False,export_normals=True,export_texcoords=False,export_tangents=False,
   export_cameras=False,export_lights=False,export_materials='EXPORT')
  o.data.calc_loop_triangles()
  print('ART QA',name,LOD,len(o.data.vertices),len(o.data.loop_triangles),list(o.dimensions))
  if LOD==0 and '--no-render' not in sys.argv:render(o,cave,name)
