"""Frostspine authored LOD0 + LOD1. blender -b -t 4 -P this.py -- OUT [preview]."""
import bpy,math,sys,pathlib,random
from mathutils import Vector
from math import sin,cos,pi
A=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
out=pathlib.Path(A[0] if A else 'raw').absolute();out.mkdir(exist_ok=True,parents=True)
preview='preview' in A
preview_lods='preview-lods' in A
V=[];F=[];C=[]
ICE=[0xa9c4d9,0xc7dcec,0xdbe9f4,0xf6f8fb]
NEED=[0x264d58,0x35616a,0x497c80,0x60888a]
BARK=[0x544940,0x665448,0x826752,0x978071]
LEAF=[0x375b46,0x4f6846,0x657747,0x89934e,0x506c66]
SLATE=[0x435460,0x536978,0x6b818e,0x7f939d,0x92a8af]
def face(q,c):
 start=len(V);V.extend(q);F.append(tuple(range(start,len(V))));C.append(c)
def quad(a,b,c,d,t):face((a,b,c,d),t)
def sec(n,p=0):return [i*2*pi/n+p for i in range(n)]
def loft(rows,n,pal,phase=0,ragged=0,seed=0):
 r=random.Random(seed);jitter=[1+(r.random()-.5)*ragged for _ in range(n)]
 rings=[]
 for x,y,z,a,b in rows:rings.append([(x+a*jitter[i]*cos(u),y+b*jitter[i]*sin(u),z) for i,u in enumerate(sec(n,phase))])
 for k,(a,b) in enumerate(zip(rings,rings[1:])):
  for i in range(n):
   j=(i+1)%n
   quad(a[i],a[j],b[j],b[i],pal[min(len(pal)-1,(k+(i%4==1))%len(pal))])
 top=rows[-1][:3]
 for i in range(n):face((rings[-1][i],rings[-1][(i+1)%n],top),pal[-1])
def bough(A,B,r,rr,n,pal):
 a,b=Vector(A),Vector(B);axis=(b-a).normalized();u=axis.cross(Vector((0,1,0))).normalized();v=axis.cross(u)
 start=[tuple(a+r*(u*cos(q)+v*sin(q))) for q in sec(n)]
 end=[tuple(b+rr*(u*cos(q)+v*sin(q))) for q in sec(n)]
 for i in range(n):
  j=(i+1)%n;quad(start[i],start[j],end[j],end[i],pal[(i+1)%len(pal)])
 for i in range(1,n-1):face((end[0],end[i],end[i+1]),pal[-1])
def skirt(x,y,bottom,top,w,ry,n,phase,seed,sweep=0,details=True):
 r=random.Random(seed);angles=sec(n,phase)
 # Uneven radial branch lengths and two rounded drape bands. The lower band is
 # shaped in the same closed volume, not a decal/flat white cone over the green.
 bands=[]
 lobes=[.91+.13*r.random()+([.052,-.053,.007][i%3]) for i in range(n)]
 def pt(a,i,row,k):
  spokes=lobes[i]*(.99+.025*sin(a*3+k*.31))
  sag=(.47+.40*cos(a*(n//3)+phase)) * w * (.18 if k in (1,2,3) else .083)
  tilt=sin(a+phase*.7)*w*.095
  x0=x+sweep*row[2]
  return (x0+cos(a)*w*row[0]*spokes,
          y+sin(a)*ry*row[0]*spokes,
          bottom+row[1]*(top-bottom)+(tilt-sag)*(1-row[1]))
 rows=[(.27,.07,0),(.84,0,.03),(1,.27,.04),(.976,.37,.11),(.76,.56,.34),(.42,.78,.71)]
 if not details:rows=[(.32,.08,0),(.96,.08,0),(.94,.35,.11),(.67,.58,.35)]
 for k,row in enumerate(rows):bands.append([pt(a,i,row,k) for i,a in enumerate(angles)])
 for k in range(len(bands)-1):
  for i in range(n):
   j=(i+1)%n
   ink=NEED[(i+k+1)%4] if k<(3 if details else 1) and not (k==2 and i%3==1) else ICE[min(3,max(0,k-(3 if details else 1)+int(i%4==0)))]
   quad(bands[k][i],bands[k][j],bands[k+1][j],bands[k+1][i],ink)
 for i in range(n):face((bands[-1][i],bands[-1][(i+1)%n],(x+sweep,y,top)),ICE[-1 if i%3 else -2])
 if details:
  for i,a in enumerate(angles):
   if i%2:continue
   b=bands[1][i];p=bands[2][(i-1)%n];q=bands[2][(i+1)%n]
   tail=(b[0]+w*.141*cos(a),b[1]+ry*.141*sin(a),b[2]-.13-w*.102)
   mid=(b[0]+w*.093*cos(a),b[1]+ry*.093*sin(a),b[2]+.037)
   face((p,tail,mid),NEED[(i//2)%4]);face((tail,q,mid),NEED[(i//2+1)%4])
def snow_ground(rx,ry,low,seed):
 loft([(0,0,.019,rx,ry),(.048,0,.087,rx*.88,ry*.82),(.024,0,.15,rx*.54,ry*.48)],6 if low else 10,ICE,seed=seed,ragged=.23)
def fir(low):
 snow_ground(.66,.54,low,67)
 n=6 if low else 9
 loft([(0,0,0,.213,.208),(.014,-.011,.52,.142,.139),(.045,-.018,2.20,.104,.098),
       (-.012,.023,4.38,.077,.073),(.006,.010,6.45,.032,.03),(.028,0,7.38,.011,.011)],n,BARK,ragged=.16,seed=92)
 for i,(y0,y1,w) in enumerate([(1.13,2.75,1.84),(2.48,4.02,1.60),(3.73,5.13,1.31),(4.93,6.24,.985),(6.03,7.53,.625)]):
  skirt(.035*sin(i),0,y0,y1,w,.89*w,7 if low else 13,i*.55,82+i,.017*i,not low)
 if not low:
  for i in range(5):
   a=i*1.87
   bough((0,0,.27),(.42*cos(a),.42*sin(a),.076),.074,.028,5,BARK)
def spruce(low):
 snow_ground(.56,.41,low,318)
 loft([(0,0,0,.171,.159),(.03,-.018,.42,.133,.132),(.105,-.029,.92,.094,.102),(.248,-.008,1.47,.075,.077),
       (.604,.012,2.14,.063,.062),(.855,.055,2.82,.032,.042),(1.02,.044,3.62,.011,.011)],6 if low else 9,
       [0x725641,0x896242,0x986d4d,0xac805a],ragged=.13,seed=33)
 for i,(x,y,y0,y1,r,ry,v) in enumerate([(0.23,0,.90,1.64,.78,.67,.29),(.51,.015,1.52,2.36,1.06,.72,.27),
  (.83,.030,2.22,3.02,.71,.51,.24),(1.01,.047,2.97,3.81,.39,.34,.14)]):
  skirt(x,y,y0,y1,r,ry,7 if low else 12,.54+i*.67,127+i,v,not low)
  if not low and i<3:bough((x-.175,0,y0-.19),(x+.61*r,.09,y0+.065),.070-i*.015,.022,6,[0x61503d,0x7b593e,0x9b7047])
def flake_leaf(A,angle,long,width,dz,c,detail):
 x,y,z=A;u=cos(angle);v=sin(angle);k=.027 if detail else .012
 a=(x,y,z);b=(x+long*u*.44-v*width,y+long*v*.44+u*width,z+dz*.54);d=(x+long*u*.44+v*width,y+long*v*.44-u*width,z+dz*.54)
 tip=(x+long*u,y+long*v,z+dz);m=(x+long*u*.44,y+long*v*.44,z+dz*.56+k)
 if detail:
  for q in [(a,b,m),(b,tip,m),(tip,d,m),(d,a,m)]:face(q,c)
 else:quad(a,b,tip,d,c)
def berry(lo,center,r):
 x,y,z=center
 loft([(x,y,z-r*.84,r*.53,r*.53),(x,y,z-r*.30,r,r),(x+.005,y,z+r*.44,r*.96,r*.94),
       (x,y,z+r*.86,r*.53,r*.53)],5 if lo else 6,[0xa73936,0xd04e44,0xec6650,0xf78061],seed=13)
def pillow(x,y,z,r,w,low,seed):
 loft([(x,y,z-.022,r,w),(x-.018,y,z+.064,r*.92,w*.94),(x-.018,y+.013,z+.14,r*.68,w*.66),
       (x-.01,y+.013,z+.17,r*.26,w*.25)] if not low else [(x,y,z,r,w),(x-.015,y+.01,z+.15,r*.47,w*.41)],
       6 if low else 8,ICE,seed=seed,ragged=.28)
def shrub(low):
 r=random.Random(22);snow_ground(.66,.52,low,23)
 nodes=[(-.045,.08,.827),(-.426,-.108,.621),(.423,-.074,.681),(.312,.238,.633),(-.313,.265,.56)]
 for i,(x,y,z) in enumerate(nodes):
  a=(x*.33,y*.28,z*.43)
  bough((0,0,.045),a,.047,.034,5,BARK);bough(a,(x,y,z),.035,.022,5,BARK)
  groups=9 if not low else 5
  for j in range(groups):
   d=j/groups*2*pi+i*.51;w=.19+r.random()*.115
   flake_leaf((x+cos(d)*.05,y+sin(d)*.05,z-.071-(j%3)*.052),d,w,w*.31,-.135-r.random()*.070,LEAF[(j+i)%5],not low)
  if i in [0,1,2] or not low:pillow(x,y,z,.242 if i!=0 else .307,.188 if i!=0 else .239,low,i+6)
  if i in [0,1,2]:
   for j in range(3 if not low else 1):
    berry(low,(x+(j-1)*.065,y-.172-.012*(j%2),z-.179+.058*(j==1)),.043 if not low else .061)
  if not low:
   loft([(x,y,z-.15,.145,.135),(x,y,z-.062,.218,.173),(x,y,z+.012,.166,.129)],6,LEAF,phase=i*.31,ragged=.3,seed=i)
def scree(low):
 snow_ground(.81,.53,low,57)
 for i,(x,y,h,a,b) in enumerate([(-.04,.017,.47,.54,.34),(-.496,-.115,.226,.294,.223),(.513,-.112,.217,.272,.229)]):
  n=6 if low else 8
  loft([(x+.017,y,.019,a,b),(x,y,h*.42,a*.94,b*.85),(x-.071,y-.013,h*.55,a*.81,b*.74),(x-.11,y+.037,h*.92,a*.74,b*.67)],
       n,SLATE,phase=.41*i,ragged=.33,seed=58+i)
  loft([(x-.091,y+.031,h*.81,a*.72,b*.68),(x-.125,y+.042,h*.97,a*.73,b*.62),(x-.162,y+.036,h*1.08,a*.40,b*.41)],
       n,ICE,phase=.41*i,ragged=.31,seed=58+i)
  if not low:
   for j in range(3):
    l=x+.15*(j-1);yy=y-b*.713;z=h*(.43-.02*j)
    face(((l-.049,yy,z-.012),(l,yy-.018,z+.043),(l+.065,yy+.004,z+.015),(l+.029,yy+.004,z-.021)),[0x849163,0xa09b55,0x8f9a67][j])
 for i,(x,y) in enumerate([(-.58,-.30),(.38,-.35),(.70,.102)]):
  for j in range(5 if not low else 3):
   a=j*1.3+i*.47;t=.08+.025*(j%3)
   face(((x-.012,y-.009,.047),(x+.018,y+.007,.046),(x+cos(a)*t,y+sin(a)*t,.11+t*.69)),[0xb09e62,0xcab87b,0x8e8461][j%3])
def CLinear(v):return ((v+.055)/1.055)**2.4 if v>.04045 else v/12.92
def export(n,fn,low):
 V.clear();F.clear();C.clear();fn(low)
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 m=bpy.data.meshes.new(n)
 # Weld positional seams but preserve the painted face corners and flat shading.
 d={};p=[];faces=[]
 for f in F:
  ix=[]
  for i in f:
   v=V[i];key=tuple(round(k,5) for k in v)
   if key not in d:d[key]=len(p);p.append(v)
   ix.append(d[key])
  faces.append(ix)
 m.from_pydata(p,[],faces);m.update();m.calc_loop_triangles()
 o=bpy.data.objects.new(n,m);bpy.context.collection.objects.link(o)
 a=m.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='CORNER')
 rgba=[]
 for poly,c in zip(m.polygons,C):
  value=1.0 if low else (.92+max(0,poly.normal.z)*.08)
  rgba.extend([*[CLinear(((c>>k)&255)/255)*value for k in (16,8,0)],1]*len(poly.loop_indices))
 a.data.foreach_set('color',rgba)
 mat=bpy.data.materials.new('Frostspine vertex albedo');mat.use_nodes=True
 nt=mat.node_tree;bs=nt.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.89
 v=nt.nodes.new('ShaderNodeVertexColor');v.layer_name='Tint';nt.links.new(v.outputs['Color'],bs.inputs['Base Color']);m.materials.append(mat)
 bpy.context.view_layer.objects.active=o;o.select_set(True)
 dest=out/(n+('-lod1' if low else '')+'.glb');bpy.ops.export_scene.gltf(filepath=str(dest),export_format='GLB',use_selection=True)
 print(n,low,len(m.loop_triangles),flush=True)
 if (preview and not low) or (preview_lods and low):
  e=bpy.context.scene;e.render.engine='CYCLES';e.cycles.samples=11;e.cycles.use_denoising=False
  e.render.resolution_x=512;e.render.resolution_y=532;e.render.resolution_percentage=100
  zz=max(v[2] for v in p);ww=max(max(abs(v[0]),abs(v[1])) for v in p)*2
  size=max(zz,ww);t=Vector((zz*.05 if 'spruce' in n else 0,0,zz*.48))
  e.world=bpy.data.worlds.new('Snow studio');e.world.use_nodes=True; b=e.world.node_tree.nodes['Background']
  b.inputs[0].default_value=(.66,.58,.52,1);b.inputs[1].default_value=.75
  lm=bpy.data.lights.new('key','SUN');lm.energy=2.31;L=bpy.data.objects.new('key',lm);e.collection.objects.link(L);L.rotation_euler=Vector((1,2,-3)).to_track_quat('-Z','Y').to_euler()
  camera=bpy.data.cameras.new('studio');cam=bpy.data.objects.new('studio',camera);e.collection.objects.link(cam);e.camera=cam;camera.type='ORTHO';camera.ortho_scale=size*1.16
  for suffix,pos in ([('lod1',(.51,-1.2,.71))] if low else [('hero',(.51,-1.2,.71)),('chase',(.57,-1.0,1.22)),('rear',(-.51,1.1,.74))]):
   cam.location=tuple(a*size for a in pos);cam.rotation_euler=(t-cam.location).to_track_quat('-Z','Y').to_euler()
   e.render.filepath=str(out/(n+'-'+suffix+'.png'));bpy.ops.render.render(write_still=True)
assets={'rime_fir':fir,'bent_spruce':spruce,'snowberry':shrub,'snow_scree':scree}
for n,fn in assets.items():
 for low in (False,True):export('frostspine_'+n,fn,low)
