"""Build both Sproutvale props and authored LODs (Blender 4.x background)."""
import math, os, random
from pathlib import Path
import bpy
from mathutils import Vector, Quaternion
ROOT=Path(__file__).resolve().parent
OUT=ROOT/'models'
OUT.mkdir(exist_ok=True)
verts=[]; faces=[]; colors=[]; LOW=False
def face(points,tone):
    faces.append(tuple(range(len(verts),len(verts)+len(points))))
    verts.extend(points); colors.append(tone)
def srgb(c):
    n=int(c.lstrip('#'),16)
    def conv(x): return x/12.92 if x < .04045 else ((x+.055)/1.055)**2.4
    return [conv(((n>>i)&255)/255) for i in (16,8,0)]
def shade(hex,m):
    rgb=srgb(hex)
    return (*[min(1,v*m) for v in rgb],1)
def make(name,fn,lod=False):
    global verts,faces,colors,LOW
    verts,faces,colors=[],[],[];LOW=lod
    fn()
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces); mesh.update()
    col=mesh.color_attributes.new(name='Color',type='BYTE_COLOR',domain='CORNER')
    mesh.color_attributes.active_color=col
    mat=bpy.data.materials.get('Painted low poly') or bpy.data.materials.new('Painted low poly')
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    if 'Palette' not in nodes:
      node=nodes.new('ShaderNodeVertexColor');node.name='Palette';node.layer_name='Color'
      bsdf=nodes.get('Principled BSDF');bsdf.inputs['Roughness'].default_value=.83
      mat.node_tree.links.new(node.outputs['Color'],bsdf.inputs['Base Color'])
    mesh.materials.append(mat)
    for p in mesh.polygons:
      for i in p.loop_indices:col.data[i].color=colors[p.index]
    obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
    mesh.calc_loop_triangles();print('PROP',name,'triangles',len(mesh.loop_triangles),'LOD',lod,flush=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+('-lod1' if lod else '')+'.glb')), export_format='GLB',
       use_selection=True, export_yup=True,export_animations=False,export_materials='EXPORT', export_all_vertex_colors=False)
    return obj

def patch(ps,c,t=1):
    face([tuple(v) for v in ps],shade(c,t))
def stalk(points,radii,color,n=6):
    rings=[];points=list(map(Vector,points))
    for i,p in enumerate(points):
        d=points[min(i+1,len(points)-1)]-points[max(i-1,0)]
        q=d.to_track_quat('Z','Y')
        rings.append([p+q@Vector((radii[i]*math.cos(j*math.tau/n),radii[i]*math.sin(j*math.tau/n),0)) for j in range(n)])
    patch(rings[0][::-1],color,.86);patch(rings[-1],color,1.14)
    for j in range(len(rings)-1):
        for i in range(n):
            k=(i+1)%n;patch([rings[j][i],rings[j][k],rings[j+1][k],rings[j+1][i]],color,.86+.28*i/n)
def blade(points,widths,angle,col,bend=.24):
    pts=list(map(Vector,points)); side=Vector((math.cos(angle),math.sin(angle),0));up=Vector((0,0,1))
    for i in range(len(pts)-1):
        a,b=pts[i],pts[i+1];w,v=widths[i],widths[i+1]
        ca,cb=a+up*w*bend,b+up*v*bend
        patch([ca,a-side*w,b-side*v,cb],col[0]);patch([ca,cb,b+side*v,a+side*w],col[1])
def petal(o,angle,s,profile,colors):
    o=Vector(o);d=Vector((math.cos(angle),math.sin(angle),0));q=Vector((-math.sin(angle),math.cos(angle),0))
    rings=[]
    for x,y,z,fold in profile:
        c=o+(d*x+Vector((0,0,z)))*s
        rings.append((c-q*y*s,c+Vector((0,0,fold*s)),c+q*y*s))
    for i in range(len(rings)-1):
        a,b=rings[i],rings[i+1]; c=colors[min(len(colors)-1,i)]
        for j in range(2):
            poly=[a[j],b[j],b[j+1],a[j+1]]
            if (poly[1]-poly[0]).length<1e-7 or (poly[2]-poly[3]).length<1e-7:continue
            patch(poly,c,.84 if not j else 1.12)
BARK=['75493b','906048','a36a4c']
CANOPY=['789642','94a64b','617a37','a5ad57','647d42']
def sprig(a,b,size,hex):
    a,b=Vector(a),Vector(b)
    d=(b-a);u=d.cross(Vector((0,0,1))).normalized()*size
    m=a+d*.53
    patch([a,m-u,b,m+Vector((0,0,size*.19))],hex,.92)
    patch([a,m+Vector((0,0,size*.19)),b,m+u],hex,1.12)
def crown(c,sz,seed):
    rng=random.Random(seed);c=Vector(c)
    n=8 if LOW else 12
    a=seed*.81
    pts=[]
    for i in range(n):
        t=math.tau*i/n+a; r=(1 if i%2 else .80)+rng.uniform(-.072,.04)
        pts.append(c+Vector((math.cos(t)*sz[0]*r,math.sin(t)*sz[1]*r,rng.uniform(-.14,.035)*sz[2])))
    p=c+Vector((.07*sz[0],.04,sz[2]*.62))
    t=c-Vector((0,0,sz[2]*.29))
    for i,q in enumerate(pts):
        u=pts[(i+1)%n];patch([q,u,p],CANOPY[(i+seed)%len(CANOPY)],.88+.24*rng.random())
        patch([u,q,t],CANOPY[(i+seed+1)%len(CANOPY)],.78+.15*rng.random())
        if not LOW and i%2==0:
            tip=q+c.lerp(q,.42)-c-Vector((0,0,sz[2]*(.15+rng.random()*.35)))
            sprig(p.lerp(q,.46),tip,sz[1]*.112,CANOPY[(i+2)%5])
def arch():
    path=[(-2.28,.02,-.035),(-2.33,.04,.41),(-2.13,.03,1.05),(-2.08,-.04,1.69),(-1.85,.02,2.20),(-1.52,.01,2.76),(-.95,-.03,3.07),(-.33,.06,3.32),(.40,.09,3.39),(1.03,.12,3.28),(1.58,.06,2.98),(2.07,.10,2.53),(2.29,.08,1.86),(2.22,.025,1.12),(2.32,.05,.48),(2.31,.04,-.035)]
    radii=[.44,.54,.515,.48,.46,.465,.438,.38,.345,.34,.36,.365,.38,.35,.34,.41]
    stalk(path,radii,BARK[0],8 if not LOW else 6)
    for side in [-1,1]:
        # The crest branches are braided in alternating front/back rhythm.
        points=[(x+math.sin(i*.79)*.16*side,y+side*(.20+.095*math.cos(i*.88)),z+math.sin(i*.62)*.18+(0 if i in (0,15) else .032)) for i,(x,y,z) in enumerate(path)]
        stalk(points,[r*(.54 if side==1 else .62) for r in radii],BARK[2 if side<0 else 1],6 if not LOW else 5)
        if not LOW:
            q=[(x+math.cos(i*.62)*.17*side,y+side*.30,z+math.sin(i*.77+.4)*.29) for i,(x,y,z) in enumerate(path)]
            stalk(q,[r*.28 for r in radii],'553c37',5)
    stalk([(-2.16,.10,1.90),(-1.99,.09,2.62),(-1.91,.05,3.34),(-1.74,.02,3.96)],[.42,.365,.30,.19],BARK[1],8 if not LOW else 6)
    stalk([(-1.88,.10,2.82),(-1.52,.02,3.36),(-1.22,-.02,3.70)],[.26,.217,.13],BARK[2],6)
    for x,y,z in [(-1.74,.014,3.963),(-1.22,-.025,3.702)]:
        stalk([(x,y,z-.035),(x+.015,y,z)],[.145,.128],'c08a60',6)
    for x,y,z,k in [(-1.55,.16,3.13,.54),(-.94,-.17,3.46,.64),(-.33,.28,3.61,.70),(.37,-.18,3.74,.79),(.91,.29,3.62,.68),(1.43,-.12,3.48,.65),(1.95,.19,3.15,.56),(2.26,-.23,2.89,.52),(-2.18,.24,2.61,.35)][:8 if LOW else 9]:
        crown((x,y,z),(k,k*.66,k*.35),int(948+k*869+x*7))
    for j,(x,y,z,w) in enumerate([(-1.42,-.27,3.33,.56),(-.88,.33,3.69,.66),(-.22,-.31,3.77,.56),(.32,.34,3.86,.64),(.87,-.31,3.80,.63),(1.42,.31,3.60,.61),(1.86,-.23,3.37,.58),(2.25,.21,3.09,.49)]):
        if LOW and j%2:continue
        crown((x,y,z),(w,w*.74,w*.43),j+543)
    for j,(x,y,z,w) in enumerate([(-2.35,-.20,1.35,.22),(-2.19,.25,.81,.28),(-2.15,-.29,2.13,.29),(2.33,-.20,.83,.23),(2.23,.21,1.51,.21)]):
        if LOW and j in (0,3):continue
        crown((x,y,z),(w,w*.77,w*.42),j+581)
    if not LOW:
        for i,(x,y,z) in enumerate([(-1.68,-.25,2.99),(-1.07,-.41,3.31),(-.17,-.46,3.61),(.82,-.39,3.67),(1.59,-.44,3.20),(2.25,-.29,2.89),(-2.38,-.23,2.23),(2.57,-.15,1.89)]):
            v=Vector((x,y,z))
            w=v+Vector((.09*math.sin(i),-.12,-.42))
            stalk([v,v.lerp(w,.47)+Vector((.07,-.02,0)),w],[.016,.011,.005],CANOPY[i%5],4)
            for k in range(4):
                b=v.lerp(w,k*.21+.21);d=b+Vector(((.09 if k%2 else -.09),-.032,-.109))
                sprig(b,d,.055,CANOPY[(i+k)%5])
def arch_anchor():
    stalk([(0,0,-.026),(0,0,.28),(.016,.023,.55)],[.41,.39,.26],BARK[1],7 if not LOW else 5)
    for i in range(5 if LOW else 7):
        a=i*math.tau/(5 if LOW else 7)+.33;dx,dy=math.cos(a),math.sin(a)
        stalk([(dx*.07,dy*.10,.41),(dx*.29,dy*.24,.19),(dx*.57,dy*.47,-.023)],[.164,.130,.065],BARK[i%3],5 if not LOW else 4)
        if i%2==0:
            crown((dx*.31,dy*.27,.16),(.19,.112,.075),i+9)
def bromeliad():
    rng=random.Random(691)
    leaves=[
      [(0,.12,.045),(.23,.215,.48),(.55,.224,.69),(.79,.128,.64),(.94,.007,.48)],
      [(0,.099,.048),(.24,.194,.49),(.55,.205,.66),(.76,.126,.59),(.89,.007,.43)],
    ]
    for j in range(7 if LOW else 10):
        a=j*math.tau/(7 if LOW else 10)+(.023 if j%2 else -.035);u=Vector((math.cos(a),math.sin(a),0));v=Vector((-u.y,u.x,0))
        seq=leaves[j%2];k=rng.uniform(.82,1.03);h=.81+.17*(j%3)
        rings=[]
        for x,w,z in seq:
            c=u*x*k+Vector((0,0,z*h));off=Vector((0,0,.044*h*(w/.224)**.72))
            rings.append([c-v*w+off,c-v*w*.86+off*.9,c-v*w*.13,c+v*w*.14,c+v*w*.86+off,c+v*w+off])
        for i in range(len(rings)-1):
            p,q=rings[i],rings[i+1];palette=['c85c53','327d72','235967','4b9e83','bf6351']
            for x in range(5):
                c=palette[x]; patch([p[x],q[x],q[x+1],p[x+1]],c,.80+.34*rng.random())
    for j in range(7 if LOW else 15):
        a=j*2.399;k=j/(7 if LOW else 15)
        z=.14+k*.63;radius=.25+.105*math.sin(math.pi*k)-.055*k
        petal((0,0,z),a,1,[(.032,.029,0,0),(radius*.61,.092,.14,.064),(radius,.051,.23,.024),(radius*1.19,.001,.35,0)],['802b42','af3c4b','e26958'])
    for j,(x,y,h,k) in enumerate([(0,0,1.32,1),(-.20,-.08,1.08,.80),(.16,.14,1.10,.84)][:2 if LOW else 3]):
        tube_poly=[(x*.63,y*.63,.59),(x*.81,y*.81,h-.20),(x,y,h-.08)]
        stalk(tube_poly,[.051*k,.069*k,.097*k],'c54d4c',6 if not LOW else 5)
        for i in range(5):
            petal((x,y,h-.085),i*math.tau/5+.2*j,k,[(0,.012,0,.003),(.074,.053,.039,.03),(.163,.061,.089,.018),(.209,.004,.066,0)],['d65b4b','df6d52','f69667'])
        stalk([(x,y,h-.093),(x,y,h-.013),(x,y,h+.008)],[.037*k,.024*k,.020*k],'e8ab3b',6)
def amber():
    rng=random.Random(4818)
    def basalt(c,w,d,h,phase):
        xx,yy,zz=c;n=8 if LOW else 10
        rs=[]
        for i in range(4):
            rr=[.81,1,.89,.74][i]
            ring=[]
            for j in range(n):
                a=phase+j*math.tau/n
                ring.append((xx+rr*w*math.cos(a)*(1+rng.uniform(-.07,.09)),yy+rr*d*math.sin(a)*(1+rng.uniform(-.09,.08)),
                    zz+[-.067,.103,.31,.66][i]*h+(rng.random()-.43)*.089*h))
            rs.append(ring)
        for i in range(len(rs)-1):
            for j in range(n):
                k=(j+1)%n;a,b=rs[i][j],rs[i][k];c,d=rs[i+1][k],rs[i+1][j]
                patch([a,b,c,d],['39414b','434b55','4b535a','333c46'][j%4],.84+.32*rng.random())
                if i==1 and j%5!=2:
                    q,p,o,r=map(Vector,[a,b,c,d])
                    v=(r-q).cross(p-q).normalized()*-.0025
                    patch([q.lerp(r,.42)+v,p.lerp(o,.38)+v,p.lerp(o,.53)+v,q.lerp(r,.57)+v],'ab6a2d',.78+.42*rng.random())
        hi=(xx,yy,zz+.69*h)
        for i,q in enumerate(rs[-1]):patch([q,rs[-1][(i+1)%n],hi],'505863',.86+.34*rng.random())
    basalt((-.09,.02,0),1.02,.65,.68,.19)
    basalt((.45,.21,.02),.51,.44,.72,.51)
    basalt((-.57,-.18,.01),.43,.37,.62,.81)
    def crystal(loc,a,e,len_,w,tone,j):
        center=Vector(loc)
        yaw=Vector((math.cos(a),math.sin(a),0));v=Vector((-yaw.y,yaw.x,0))
        d=yaw*math.sin(e)+Vector((0,0,math.cos(e)));side=d.cross(v).normalized()
        n=4 if LOW else 6
        table=[(.09,.19),(.46,.61),(.83,.88),(1,.54)] if not LOW else [(.1,.21),(.84,.83),(1,.58)]
        rings=[]
        for k,(m,r) in enumerate(table):
            row=[]
            for i in range(n):
                ang=i*math.tau/n+.19
                row.append(center+d*(len_*m)+(side*math.cos(ang)*w*.44+v*math.sin(ang)*w)*r)
            rings.append(row)
        for k in range(len(rings)-1):
            for i in range(n):
                q=(i+1)%n
                colors=['f6c66a','d89441','ae642a','f8d88b','eaa951','c17b36'] if tone==0 else ['ec993e','e7a248','b56c37','efbd68','d78a33','b46a2b']
                patch([rings[k][i],rings[k][q],rings[k+1][q],rings[k+1][i]],colors[(i+j)%len(colors)],.92+k*.09)
        patch(rings[-1],'f6d083' if tone==0 else 'efa64f',1.21)
    for i,(base,a,h,w,k) in enumerate([((.29,.18,.36),.11,1.02,.28,0),((-.42,.14,.36),3.12,.82,.25,1),((.08,-.33,.29),-1.34,.62,.21,1)]):
        n=4 if LOW else 7
        for j in range(n):
            t=(j/(n-1)-.50)*1.72
            crystal((base[0]+.072*math.sin(j),base[1]+.073*j/n,base[2]),a+t*.19,t+.12,h*(.64+.32*math.cos(t))*(.93+.12*rng.random()),w*(.73+.20*rng.random()),k,j)
    for j in range(2 if LOW else 5):
        x=-.77+.106*j; y=-.42+.03*math.sin(j*2.4)
        crown((x,y,.24+.048*(j%3)),(.18,.106,.09),j+89)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for name,fn in [('wild_alder_root_arch',arch),('wild_alder_root_anchor',arch_anchor),('wild_mist_bromeliad',bromeliad),('wild_amber_mineral_fans',amber)]:
    make(name,fn).hide_set(True)
    make(name,fn,True).hide_set(True)
