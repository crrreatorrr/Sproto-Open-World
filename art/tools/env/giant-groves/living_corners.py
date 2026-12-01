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


def laundry(far):
    m=Mesh()
    n=4 if far else 5
    # A-frame ends with trailing foot and a mortised top crossbar.
    for x in (-.77,.77):
        for y in (-.25,.25):
            m.beam((x,y,.015),(x,.0,1.17),.039,'9f704b' if y<0 else 'b2845b',n)
            if not far:m.prism(x,y,0,.14,.12,.048,'684d36',.022)
        m.beam((x,-.225,.19),(x,.225,.19),.026,'866044',n)
        if not far:
            m.round((x,0,1.082),.063,.057,.022,'bb9c72',7,(1,1))
            m.round((x,0,1.108),.063,.057,.022,'b9926b',7,(1,1))
    # Subtle dip, towels actually follow it.
    for a,b in [((-.83,0,1.17),(-.4,0,1.135)),((-.4,0,1.135),(.4,0,1.131)),((.4,0,1.131),(.83,0,1.17))]:
        m.beam(a,b,.019,'a08461',n)
    def towel(x0,x1,y,h,colors,phase):
        count=4 if far else 7
        verts=[]
        for row in range(3):
            for i in range(count+1):
                t=i/count; x=x0+(x1-x0)*t
                wave=.046*math.sin((t*2.15+phase)*math.tau)
                top=1.134+.07*x*x
                z=(top if row==0 else top-h+(.065 if row==1 else 0)+.017*math.sin(t*math.tau))
                # Fabric curls at the hem and is pinned to the rope at top.
                yy=y+(wave*(.2 if row==0 else 1))+(0 if row==0 else -.018 if row==1 else -.045)
                verts.append((x,yy,z))
        verts.extend([(x0,y+.05,1.08),(x1,y+.05,1.08)])
        L=count+1
        f=[];c=[]
        for j in range(2):
            for i in range(count):
                f.append((j*L+i,(j+1)*L+i,(j+1)*L+i+1,j*L+i+1));c.append(colors[(i%2) if j==0 else 2])
        f.append((0,count,len(verts)-1,len(verts)-2));c.append(colors[1])
        m.add(verts,f,c)
        for x in (x0+.04,x1-.04):
            m.prism(x,y,1.126,.035,.032,.092,'ab794e',0 if far else .005)
    towel(-.63,-.03,-.009,.63,['e6dbb9','d5c7a6','688d9e'],.08)
    towel(.045,.62,.001,.48,['719aac','6d8c9c','9eb6b4'],.38)
    m.add([(-.57,-.040,.64),(-.43,-.040,.63),(-.41,-.09,.76),(-.55,-.090,.76)],[(0,1,2,3)],'b9764b')
    return m

def feeder(far):
    m=Mesh()
    # Low root-ended hardwood stump, house and open front tray. No interacting object.
    m.round((0,0,0),.23,.20,.66,'765740',7 if far else 8,(1,.74,.75,.83),.14)
    for j in range(3):
        t=j*math.tau/3+.29
        m.beam((0,0,.16),(.26*math.cos(t),.21*math.sin(t),.034),.065,'826048',4 if far else 5)
    m.prism(0,-.008,.635,.75,.60,.051,'8c653d',0 if far else .04)
    # Place two side walls and a rear, deliberately leaving the front open.
    m.prism(0,.172,.68,.54,.05,.31,'b78857',0 if far else .009)
    for s in (-1,1):
        m.prism(s*.255,.018,.682,.042,.348,.316,'be9463',0 if far else .01)
        m.beam((s*.238,-.183,.69),(s*.238,-.183,1.025),.036,'8c6240',4)
    m.prism(0,-.155,.692,.67,.055,.070,'805a3c',0 if far else .014)
    m.prism(0,-.260,.70,.36,.047,.039,'c79a66',0 if far else .008)
    # Bird entrance: a real hole into the shade above a loading tray.
    n=8
    outer=[(-.17,.775),(-.17,.902),(-.17,1.027),(0,1.027),(.17,1.027),(.17,.902),(.17,.775),(0,.775)]
    aperture=[(.075*math.cos((5-i)*math.tau/n),.904+.080*math.sin((5-i)*math.tau/n)) for i in range(n)]
    def face(row,y):return [(x,y,z) for x,z in row]
    m.add(face(aperture,-.123),[tuple(range(n))],"312820")
    m.rings([face(outer,-.170),face(aperture,-.171),face(aperture,-.135)],
            ['b98a58' if i%3 else 'ab7d51' for i in range(n)]+['704e36']*n)
    # Roof flares upwards at its far ends, while the angular ridge catches light from above.
    cnt=4 if far else 6
    for side in (-1,1):
        for row in range(2):
            zz0,zz1=[(1.184,1.102),(1.10,1.015)][row]
            yy0,yy1=[(.02,.19),(.17,.335)][row]
            for j in range(cnt):
                x0=-.417+j*.834/cnt;x1=x0+.834/cnt
                def curl(x):return .046*(abs(x)/.42)**3
                v=[(x0,side*yy0,zz0+curl(x0)),(x1,side*yy0,zz0+curl(x1)),(x1,side*yy1,zz1+curl(x1)),(x0,side*yy1,zz1+curl(x0))]
                m.add(v,[(0,1,2,3)],['576f59','6e8064','7e8b6b'][((j+row*2)%3)])
    m.beam((-.432,0,1.218),(.432,0,1.218),.029,'62795f',5)
    m.round((.063,-.192,.692),.114,.09,.050,'a56f46',7 if not far else 5,(.71,1,.84),.11)
    for i in range(2 if far else 8):
        a=i*2.4
        m.round((.067+.075*math.cos(a),-.188+.051*math.sin(a),.738),.015,.009,.01,'dec48a',4,(1,.55))
    return m

def seedpod(far):
    m=Mesh()
    # Broad curled papery husk rising into a hook, with contrasting pale interior.
    def husk(x,y,sc,rot,phase):
        n=6 if far else 10
        co,si=math.cos(rot),math.sin(rot)
        ss=[]
        for i in range(n+1):
            t=i/n; a=(t*1.18-.27)*math.pi
            dx=-.28+.52*t-.095*math.sin(a); z=.02+.13*t+.16*math.sin(t*math.pi*.83)**2
            w=.016+.145*(math.sin(t*math.pi)**.82)
            ss.append([(x+sc*(dx*co-v*si),y+sc*(dx*si+v*co),sc*(z+.12*(abs(v)/w)**1.4*w)) for v in (-w,-.4*w,.4*w,w)])
        for i in range(n):
            for j in range(3):
                verts=[ss[i][j],ss[i+1][j],ss[i+1][j+1],ss[i][j+1]]
                under=[(x,y,z-.016*sc) for x,y,z in verts]
                m.add(verts+under,[(0,1,2,3),(7,6,5,4)],[(('ba8656','c39363','9f663c')[j] if i%2 else ('bd8a5d','c79b6d','a87148')[j]),('995234','883f29','a06046')[(j+i)%3]])
        m.beam(ss[0][1],ss[1][1],.017*sc,'815033',4)
    husk(-.12,.03,1,.27,0)
    husk(.188,-.139,.72,-1.55,1)
    return m

def honey(far):
    m=Mesh()
    # Two simple cradles lift a bark log just off the ground.
    for x in (-.31,.30):
        m.prism(x,.035,0,.18,.48,.039,'76543b',0 if far else .027)
        for s in (-1,1):m.beam((x,s*.183,.03),(x,s*.105,.191),.041,'9b7147',4)
    # Longitudinal bark and cut end, a hollow dark recess with subdued honeycomb.
    n=7 if far else 10
    def ring(x,r):
        return [(x,math.cos(i*math.tau/n+.124)*r,.253+math.sin(i*math.tau/n+.124)*r*.85) for i in range(n)]
    rings=[ring(-.50,.245),ring(-.44,.258),ring(.45,.269),ring(.50,.246),ring(.50,.171),ring(.36,.129)]
    c=[['9e6c47','865b42','794e37'][i%3] if j<3 else ['ba9269','cfaa7b','ad805d'][i%3] if j==3 else '60462e' for j in range(len(rings)-1) for i in range(n)]
    # Ring winding oriented for the X axis. Mesh is double-sided for the small hollow lip.
    m.rings(rings,c)
    end=ring(.359,.129);m.add(end,[tuple(range(n))],'563d28')
    m.add(ring(-.501,.245),[tuple(range(n-1,-1,-1))],'b59468')
    for i,(yy,zz) in enumerate([(0,.247),(.057,.22),(-.057,.22),(0,.182),(.057,.282),(-.057,.282),(0,.315)][:5 if far else 7]):
        rr=.033
        zc=zz;yc=yy
        inner=[(.467,yc+rr*.63*math.cos(j*math.tau/6),zc+rr*.63*math.sin(j*math.tau/6)) for j in range(6)]
        outer=[(.486,yc+rr*math.cos(j*math.tau/6),zc+rr*math.sin(j*math.tau/6)) for j in range(6)]
        m.rings([inner,outer],['d3a050','b37b3c'][i%2])
        m.add(inner,[tuple(range(6))],'9b6336')
    # Irregular bark fissures on visible slats plus mellow olive burls.
    for i,(x,y,z,l,w) in enumerate([(-.25,-.201,.373,.24,.021),(.18,-.249,.289,.26,.013),(.04,-.236,.337,.15,.017),
                                     (-.20,-.16,.431,.12,.035),(.31,-.14,.432,.15,.027),(-.36,-.23,.309,.12,.022)]):
        if far and i>2:break
        m.add([(x-l/2,y,z),(x-.19*l,y-.008,z+w),(x+l*.45,y,z+.01),(x+l*.27,y-.009,z-w)],
              [(0,1,2,3)],'785744' if i<3 else '687348')
    if not far:
        for i in range(3):
            x=-.27+i*.25;y=-.270-i*.012
            m.beam((x,y,.015),(x+.021,y,.112+i*.007),.010,'6a744b',4)
            m.round((x+.021,y,.112+i*.007),.037,.035,.025,'e1d5aa',5,(.75,1,.53))
            m.foliage((x,y,.044),(x+.06,y-.022,.083),.024,'637446','718450')
    return m

for key,fn in [('bellmere_laundry_airer',laundry),('maple_birdhouse_feeder',feeder),('maple_samurai_seedpod',seedpod),('orchard_honey_log',honey)]:
    for lod in [False,True]:fn(lod).export(key,lod)
(P/'build-report.json').write_text(json.dumps(S,indent=2))
