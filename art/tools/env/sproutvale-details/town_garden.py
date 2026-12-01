"""Build eight one-primitive, vertex-colored GLBs, Blender Z up to glTF Y up."""
import bpy, math, json, random
from mathutils import Vector
from pathlib import Path
P=Path(__file__).resolve().parent
raw=P/'raw';raw.mkdir(exist_ok=True)
S=[]
def srgb(c):
    cs=[int(c[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(n/12.92 if n<.04045 else ((n+.055)/1.055)**2.4 for n in cs)+(1,)
class Mesh:
    def __init__(self):
        self.v=[];self.f=[];self.c=[]
    def add(self,v,f,c):
        off=len(self.v);self.v.extend(v);self.f.extend(tuple(off+i for i in face) for face in f)
        self.c.extend([c]*len(f) if isinstance(c,str) else c)
    def prism(self,x,y,z,w,d,h,c,bevel=.04):
        def ring(z,w,d,b):
            if not b:return [(x+u,y+v,z) for u,v in [(-w/2,-d/2),(w/2,-d/2),(w/2,d/2),(-w/2,d/2)]]
            return [(x+u,y+v,z) for u,v in [(-w/2+b,-d/2),(w/2-b,-d/2),(w/2,-d/2+b),(w/2,d/2-b),(w/2-b,d/2),(-w/2+b,d/2),(-w/2,d/2-b),(-w/2,-d/2+b)]]
        self.rings([ring(z,w,d,bevel),ring(z+h,w,d,bevel)],c,cap=True)
    def rings(self,r,c,cap=False):
        n=len(r[0]);v=sum(r,[]);f=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(r)-1) for i in range(n)]
        if cap:f.extend([tuple(range(n-1,-1,-1)),tuple(range((len(r)-1)*n,len(r)*n))])
        self.add(v,f,c)
    def round(self,center,rx,ry,height,c,n=7,profile=(.68,1,.78,.30),ph=0):
        x,y,z=center;r=[]
        for j,u in enumerate(profile):
            r.append([(x+rx*u*math.cos(ph+i*math.tau/n+.10*j),y+ry*u*math.sin(ph+i*math.tau/n+.10*j),z+height*j/(len(profile)-1)) for i in range(n)])
        self.rings(r,c,True)
    def beam(self,a,b,w,c,n=5):
        a,b=Vector(a),Vector(b);v=(b-a).normalized();q=v.cross(Vector((0,0,1)))
        if q.length<1e-5:q=v.cross(Vector((0,1,0)))
        q.normalize();p=v.cross(q).normalized()
        self.rings([[tuple(t+w*(q*math.cos(i*math.tau/n)+p*math.sin(i*math.tau/n))) for i in range(n)] for t in [a,b]],c,True)
    def foliage(self,a,b,w,c,d):
        a,b=Vector(a),Vector(b);delta=b-a;q=delta.cross(Vector((0,0,1))).normalized()*w
        m=a.lerp(b,.56)
        self.add([tuple(a),tuple(m+q),tuple(b),tuple(m-q),tuple(m+Vector((0,0,w*.38)))],[(0,1,4),(1,2,4),(2,3,4),(3,0,4)],[c,d,c,d])
    def maple(self,x,y,z,s,rot,colors,far):
        pts=[(0,-.48),(.25,-.27),(.79,-.31),(.64,-.08),(1,.24),(.47,.27),(.59,.81),(.25,.68),(0,1),(-.25,.68),(-.59,.81),(-.47,.27),(-1,.24),(-.64,-.08),(-.79,-.31),(-.25,-.27)]
        if far:pts=[pts[i] for i in (0,2,4,5,6,7,8,9,10,11,12,14)]
        co,si=math.cos(rot),math.sin(rot)
        verts=[(x+s*(u*co-v*si),y+s*(u*si+v*co),z+.012*s*v) for u,v in pts]+[(x,y,z+.10*s)]
        self.add(verts,[(i,(i+1)%len(pts),len(pts)) for i in range(len(pts))],[colors[i%len(colors)] for i in range(len(pts))])
        if not far:
            a=(x+.51*s*si,y-.51*s*co,z+.005);b=(x+.83*s*si,y-.83*s*co,z+.004)
            self.beam(a,b,.011,colors[2],4)
    def export(self,key,far):
        bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
        me=bpy.data.meshes.new(key);me.from_pydata(self.v, [], self.f);me.update()
        ob=bpy.data.objects.new(key,me);bpy.context.collection.objects.link(ob);ob.select_set(True);bpy.context.view_layer.objects.active=ob
        mat=bpy.data.materials.new('Matte sculpted color');mat.use_nodes=True
        bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.94
        mat.use_backface_culling=False
        col=me.color_attributes.new(name='Detail',type='FLOAT_COLOR',domain='CORNER')
        for i,poly in enumerate(me.polygons):
            for j in poly.loop_indices:col.data[j].color=srgb(self.c[i])
        node=mat.node_tree.nodes.new('ShaderNodeVertexColor');node.layer_name='Detail';mat.node_tree.links.new(node.outputs['Color'],bs.inputs['Base Color'])
        me.materials.append(mat)
        file=raw/(key+('-lod1' if far else '')+'.glb')
        bpy.ops.export_scene.gltf(filepath=str(file),export_format='GLB',export_yup=True,export_cameras=False,export_lights=False)
        me.calc_loop_triangles();size=len(me.loop_triangles);assert size<= (350 if far else 1000), (key,size)
        S.append({'key':key,'lod':int(far),'triangles':size,'bytes':file.stat().st_size,'bounds':[[round(min(v[k] for v in self.v),3) for k in range(3)],[round(max(v[k] for v in self.v),3) for k in range(3)]]})

def planter(far):
    m=Mesh()
    # Low cream stone sill box, contrasting with the existing dark plank mass-flower boxes.
    for x in (-.42,.42):m.prism(x,0,0,.29,.38,.08,'a95c38',0 if far else .055)
    def rect(z,w,d,b):
        return [(u,v,z) for u,v in [(-w/2+b,-d/2),(w/2-b,-d/2),(w/2,-d/2+b),(w/2,d/2-b),(w/2-b,d/2),(-w/2+b,d/2),(-w/2,d/2-b),(-w/2,-d/2+b)]]
    dims=[(.077,1.10,.49,.09),(.115,1.20,.565,.10),(.331,1.30,.60,.115),(.392,1.25,.565,.105),(.392,1.05,.425,.08),(.354,1.01,.40,.075)]
    if far:dims=[dims[i] for i in (0,2,3,5)]
    colors=['ba986e','ddba8d','e2c49d','f0cea1','a7825f']
    m.rings([rect(*d) for d in dims],[colors[min(j,len(colors)-1)] for j in range(len(dims)-1) for i in range(8)])
    m.prism(0,0,.33,1.03,.414,.025,'51442c',0 if far else .071)
    blossoms=[(-.42,-.03,.58,'5a77ad'),(-.16,.08,.745,'eab347'),(.06,-.07,.528,'617cbd'),(.24,-.084,.606,'eab34e'),(.41,.09,.715,'627caf')]
    rng=random.Random(114)
    for i,(x,y,z,c) in enumerate(blossoms):
        m.beam((x,y,.345),(x,y,z),.018,'5b6a35',3 if far else 5)
        for j in range(2 if far else 4):
            ang=i*.9+j*2.1
            a=(x,y,.40+rng.random()*.05); b=(x+math.cos(ang)*.19,y+math.sin(ang)*.12,.52+rng.random()*.06)
            m.foliage(a,b,.051,'536b38','6f8542')
        n=5; r=.118 if i!=2 else .095
        if far:
            v=[(x+r*(1 if j%2==0 else .60)*math.cos(j*math.tau/10),y+r*(1 if j%2==0 else .60)*math.sin(j*math.tau/10),z+(.043 if j%2==0 else .022)) for j in range(10)]
            m.add(v+[(x,y,z)],[(j,(j+1)%10,10) for j in range(10)],[c if j%3 else ('7391c3' if i%2==0 else 'facb71') for j in range(10)])
        else:
            for j in range(n):
                ang=j*math.tau/n
                dx,dy=math.cos(ang),math.sin(ang)
                m.foliage((x,y,z),(x+r*dx,y+r*dy,z+.043),r*.48,c,'7391c3' if i%2==0 else 'facb71')
        m.round((x,y,z+.03),.033,.033,.03,'e6b544',5,(.65,1,.69) if not far else (1,.75))
    return m

def crate(far):
    m=Mesh()
    def box(x,y,z,w,d,h,c,b):m.prism(x,y,z,w,d,h,c,0 if far else b)
    box(0,0,0,.87,.62,.053,'a57038',.035)
    for s in [-1,1]:
        box(0,s*.28,.044,.87,.065,.163,'b58145',.016)
        box(s*.406,0,.044,.067,.60,.235,'ae753b',.014)
        # Squared C handles: holes remain visible at both LODs.
        for y in [-.115,.115]:box(s*.406,y,.25,.072,.052,.115,'ca8d49',.01)
        box(s*.406,0,.35,.072,.279,.052,'ca8d49',.012)
        for y in [-.283,.283]:
            box(s*.383,y,.04,.102,.071,.176,'5c4932',.014)
            if not far:m.round((s*.383,y,.198),.034,.035,.015,'a68b59',5,(1,.65))
    box(0,0,.066,.73,.48,.03,'9c543b',.10)
    m.add([(-.25,-.313,.215),(.29,-.313,.215),(.19,-.329,.138),(-.123,-.333,.081),(-.30,-.326,.156)],[(0,1,3),(1,2,3),(0,3,4)],['ab5b3e','a04d35','c47855'])
    for i,x in enumerate((-.253,-.019,.237)):
        y0=-.16+i*.02
        for j in range(2 if far else 5):
            d=(j-2)*.029
            m.beam((x+d*.53,y0,.117),(x+d,.173,.275+(j%3)*.016),.012,'708247',3 if far else 5)
        m.beam((x-.06,y0+.102,.173),(x+.06,y0+.102,.173),.024,'d2ad71',4 if far else 6)
        for j in range(3 if far else 6):
            lr=(-1)**j
            dy=.036*j
            m.foliage((x,y0+.12+dy,.20+dy*.33),(x+lr*(.085+dy*.12),y0+.25+dy,.30+dy*.38),.041,'638044' if i==0 else ('536b36' if i==1 else '718444'),'82934d')
    return m

def drift(far):
    m=Mesh()
    data=[(-.10,-.06,.024,.22,.35),(.19,.11,.028,.18,1.95),(-.25,.12,.027,.164,-1.39),(.11,-.19,.020,.14,2.66),(.23,-.08,.019,.13,-.45),(-.15,-.22,.013,.115,.75),(.04,.245,.015,.13,1.3),(-.32,-.06,.013,.095,-.71)]
    for i,(x,y,z,s,r) in enumerate(data[:5] if far else data):
        co=(['b2533c','cd603d','a74731','b95235'] if i%3==0 else (['b87941','d78948','ac6035','c36b35'] if i%3==1 else ['bc6840','c77946','a85832','b96d43']))
        m.maple(x,y,z,s,r,co,far)
    return m

def pebbles(far):
    m=Mesh()
    rocks=[(-.055,.049,.40,.26,.165,.24),(-.29,-.18,.20,.135,.098,1.02),(.28,-.165,.14,.11,.071,.71)]
    for i,(x,y,rx,ry,h,r) in enumerate(rocks):
        m.round((x,y,0),rx,ry,h,['5b5852','615b54','554e49'][i],7 if far else 9,(.77,1,.82,.55),r)
    lumps=[(-.13,.088,.139,.105,.127),(-.015,.175,.148,.100,.111),(.12,.151,.150,.108,.116),(.175,.074,.111,.078,.106),(-.27,-.149,.092,.066,.069),(.31,-.177,.064,.045,.054)]
    for i,(x,y,rx,ry,z) in enumerate(lumps):
        m.round((x,y,z),rx,ry,.041,['6a7040','767f42','66723e','657446','76824f','7a8149'][i],5 if far else 7,(.66,1,.64),i*.36)
    for x,y,z,s,r in [(.27,.23,.018,.096,-.45),(-.13,-.215,.021,.081,1.42)]:
        m.maple(x,y,z,s,r,['b76a3e','ba7845','9f603d'],far)
    return m

for key,fn in [('bellmere_balcony_planter',planter),('bellmere_herb_crate',crate),('maple_leaf_drift',drift),('maple_moss_pebbles',pebbles)]:
    for lod in [False,True]:fn(lod).export(key,lod)
(P/'build-report.json').write_text(json.dumps(S,indent=2))
