"""Alpine and Maple Grove authored LOD0 + LOD1. blender -b -t 4 -P this.py -- OUT [preview]."""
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
 mat=bpy.data.materials.new('Biomes vertex albedo');mat.use_nodes=True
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
