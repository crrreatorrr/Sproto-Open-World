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
def iris():
    greens=[('496022','75943d'),('405c3b','739143'),('5d792e','94a751')]
    heads=[(-.23,-.035,.59,.195,.23),(.21,.025,.79,.204,.40),(.043,-.15,.44,.154,.12)]
    for i,(x,y,h,scale,a) in enumerate(heads if not LOW else heads[:2]):
        stalk([(x*.35,y,0),(x*.69,y+.016,h*.63),(x,y,h)],[.025,.017,.015],'6c863b',5 if not LOW else 4)
        base=(x,y,h)
        for j in range(3):
            t=a+j*math.tau/3
            petal(base,t,scale,[(0,.058,0,0),(.39,.272,.051,.058),(.67,.36,-.02,.06),(.885,.20,-.235,.03),(1,.011,-.36,0)],['ecd04b','954ec2','733bac','5e328c'])
            petal(base,t+math.pi/3,scale,[(0,.018,0,0),(.27,.18,.35,.05),(.37,.24,.60,.11),(.42,.11,.77,.04),(.34,.015,.86,.00)],['6f469e','985bce','b481e2','9463d2'])
    buds=[(-.09,.19,.66),(.315,.035,.48)]
    for x,y,h in buds if not LOW else buds[:1]:
        stalk([(x*.35,y*.35,0),(x,y,h-.08),(x+.021,y+.008,h+.022)],[.017,.018,.012],'7b913b',4)
        stalk([(x,y,h-.06),(x+.020,y+.012,h),(x+.029,y+.019,h+.091)],[.010,.036,.004],'663272',6)
    for j in range(10 if not LOW else 5):
        a=.21+j*2.399;dx,dy=math.cos(a),math.sin(a); tall=.29+.089*(j%4); r=.37+.055*(j%3)
        blade([(dx*.07,dy*.07,-.01),(dx*.14,dy*.14,tall*.56),(dx*r*.79,dy*r*.79,tall*.97),(dx*r,dy*r,tall*1.12)],[.029,.063,.047,0],a+math.pi/2,greens[j%3])
def rosette():
    ctrs=[(.22,.03,.31),(-.13,.18,.47),(-.25,-.03,.33),(.12,-.26,.24),(.24,.22,.37)]
    for i,(x,y,z) in enumerate(ctrs if not LOW else ctrs[::2]):
        stalk([(x*.29,y*.3,.006),(x*.62,y*.60,z*.64),(x,y,z)],[.012,.01,.009],'61783c',4)
        p=[(0,.04,0,0),(.40,.36,.09,.045),(.76,.41,.22,.066),(.93,.18,.275,.026),(1,.018,.26,0)]
        if LOW:p=[p[0],p[2],p[4]]
        if not LOW:p.pop(3)
        for j in range(5):
            petal((x,y,z),j*math.tau/5+i*.31,.11,p,['e0af29','f4cf59','f8de85'])
        stalk([(x,y,z+.005),(x,y,z+.02),(x,y,z+.028)],[.022,.035,.024],'e2a61f',7 if not LOW else 5)
    for j in range(8 if not LOW else 5):
        a=.45+j*math.tau/(8 if not LOW else 5);u=Vector((math.cos(a),math.sin(a),0));v=Vector((-u.y,u.x,0));c=u*(.21+.04*(j%2))+Vector((0,0,.095+.015*(j%3)))
        base=u*.055+Vector((0,0,.055))
        if not LOW:stalk([(0,0,0),base,c],[.008,.006,.004],'6b8539',3)
        ring=[]
        for i in range(12 if not LOW else 8):
            n=12 if not LOW else 8;t=i*math.tau/n
            ring.append(c+(math.cos(t)*u*.167+math.sin(t)*v*.102)*(1.0 if i%2==0 else .89))
        for i,d in enumerate(ring):
            patch([c+Vector((0,0,.022)),d,ring[(i+1)%len(ring)]],('6f963e','4d7936','5b8738')[i%3])
        if j==0 and not LOW:
            x,y,z=c+u*.041+Vector((0,0,.023))
            stalk([(x,y,z),(x,y,z+.011),(x,y,z+.032),(x,y,z+.037)],[.031,.033,.023,.013],'bb3628',8)
            stalk([(x+.023,y+.015,z),(x+.023,y+.015,z+.017)],[.012,.009],'34342a',6)
            for dx,dy,dz in [(-.01,-.01,.032),(-.014,.013,.029),(.005,-.015,.029),(.001,.010,.036)]:
                patch([(x+dx+.005*math.cos(j*math.tau/6),y+dy+.005*math.sin(j*math.tau/6),z+dz+.003) for j in range(6)],'32312d')
    if not LOW:
        stalk([(0,0,.007),(-.065,-.155,.106),(-.09,-.20,.163)],[.012,.008,.007],'638143',5)
        stalk([(-.09,-.20,.157),(-.105,-.22,.182),(-.108,-.224,.211)],[.015,.028,.006],'efc75d',7)
def fiddlehead():
    for f,(a,head,l) in enumerate([(-.7,.58,.48),(1.45,.62,.52),(2.75,.50,.48),(4.21,.47,.36)][:3 if LOW else 4]):
        u=Vector((math.cos(a),math.sin(a),0)); v=Vector((-u.y,u.x,0))
        def at(t): return u*(l*t**1.28)+Vector((0,0,head*(math.sin(t*2.60)*.86+t*.23)))
        cuts=5 if LOW else 7
        stalk([at(i/cuts) for i in range(cuts+1)],[.016-(.013*i/cuts) for i in range(cuts+1)],'72983b',4)
        for j in range(3 if LOW else 6):
            n=3 if LOW else 6;t=.27+j*.66/n; q=at(t); size=(.147-.06*t)*(1.10 if f%2==0 else .94)
            for sign in (-1,1):
                end=q+sign*v*size+u*(size*.51)+Vector((0,0,-size*.37))
                mid=q.lerp(end,.48)+Vector((0,0,size*.155));w=u*size*.42
                c=('4a9d76','63b089','469d87')[(f+j+(sign>0))%3]
                patch([q,mid-w,end,mid],c,.85);patch([q,mid,end,mid+w],c,1.15)
    for j,(root,height,angle) in enumerate([((-.056,.03,0),.94,.24),((.095,-.12,0),.72,2.8)][:1 if LOW else 2]):
        p=Vector(root);u=Vector((math.cos(angle),math.sin(angle),0));up=Vector((0,0,1))
        c=p+up*height+u*.118
        steps=8 if LOW else 16
        def curve(i):
            t=i/steps;a=math.pi-t*math.tau*1.08;r=height*(.129-.115*t)
            return c+(math.cos(a)*u+math.sin(a)*up)*r
        points=[p,p+up*height*.37-u*.035,p+up*height*.75-u*.021]+[curve(i) for i in range(steps+1)]
        stalk(points,[.020,.024,.024]+[.025-.014*(i/steps) for i in range(steps+1)],'b76835' if j else 'c17b42',4 if LOW else 6)
    if not LOW:
        for j in range(5):
            a=j*2.399;u=Vector((math.cos(a),math.sin(a),0))
            blade([Vector((0,0,.02)),u*.08+Vector((0,0,.18)),u*.23+Vector((0,0,.32)),u*.32+Vector((0,0,.34))],[.016,.035,.043,0],a+math.pi/2,('4e9569','6da35e'))
def lichen_shelf():
    rng=random.Random(3293)
    def slab(x,y,z,rx,ry,h,edge):
        n=7 if LOW else 9
        t=[a*math.tau/n+.17 for a in range(n)]
        d=[(x+rx*math.cos(a)*(1+rng.uniform(-.14,.15)),y+ry*math.sin(a)*(1+rng.uniform(-.17,.11))) for a in t]
        ring=[(u,v,z+h+rng.uniform(-.009,.009)) for u,v in d]
        foot=[(x+(u-x)*.88,y+(v-y)*.83,z) for u,v in d]
        pivot=(x-.35*rx,y+.08*ry,z+h+.009)
        patch(foot[::-1],edge,.69)
        for i,a in enumerate(ring):
            j=(i+1)%n
            patch([foot[i],foot[j],ring[j],a],edge,.71+.26*rng.random())
            patch([pivot,a,ring[j]],edge,1.06+.54*rng.random())
        return pivot
    for d in [(-.15,.01,-.024,.56,.27,.11,'3b4950'),(.31,.02,-.017,.38,.27,.079,'435259'),
              (-.27,-.024,.052,.425,.233,.10,'3c4e55'),(-.38,.009,.119,.299,.183,.073,'43545d')]:
        slab(*d)
    # The crest blanket is biased toward the left end of the slate, with
    # stone visible through gaps and several irregular strands over the lip.
    blanket=[(-.642,-.03,.190),(-.597,-.106,.210),(-.533,-.140,.204),
             (-.425,-.138,.204),(-.369,-.109,.206),(-.305,-.111,.213),
             (-.246,-.056,.208),(-.298,.017,.213),(-.256,.085,.202),
             (-.321,.139,.213),(-.399,.161,.211),(-.475,.144,.208),(-.601,.095,.203)]
    c=(-.454,.018,.220)
    for i in range(len(blanket)):
        p,d=blanket[i],blanket[(i+1)%len(blanket)]
        patch([c,p,d],['759232','60863d','8aa741','537f32'][i%4])
        if i%3!=0:
            f=(p[0]-.004,p[1]*1.12,p[2]-.031);g=(d[0]+.008,d[1]*1.10,d[2]-.016)
            patch([p,f,g,d],['5e7e30','769639','607c31'][i%3])
    for i,(x,y,z,r) in enumerate([(-.48,-.01,.189,.17),(-.31,.038,.189,.12),(-.23,-.115,.152,.12),(.24,.09,.062,.12),(.51,-.092,.064,.108),(-.40,.156,.166,.091)]):
        n=6 if LOW else 9
        d=[(x+math.cos(a*math.tau/n)*r*(1+rng.uniform(-.24,.18)),y+math.sin(a*math.tau/n)*r*.58*(1+rng.uniform(-.25,.21)),z+rng.uniform(-.011,.007)) for a in range(n)]
        for j,v in enumerate(d):patch([(x,y,z+.013),v,d[(j+1)%n]],('759832','55762e','98ab43')[j%3])
    for x,y,z,r in [(-.14,-.07,.154,.08),(-.55,.09,.198,.061),(.44,.09,.068,.076),(.54,.01,.071,.064),(.10,-.15,.078,.057),(-.68,-.01,.16,.049)]:
        for j in range(2 if LOW else 4):
            n=6; dx=rng.uniform(-r*.66,r*.57);dy=rng.uniform(-r*.53,r*.61);sr=rng.uniform(r*.25,r*.57)
            ps=[(x+dx+math.cos(a*math.tau/n)*sr,y+dy+math.sin(a*math.tau/n)*sr*.81,z+.005+rng.uniform(0,.004)) for a in range(n)]
            patch(ps,'cf9d3c' if j%2 else 'ba8d36')
    for x,y,z,d in [(-.49,-.018,.202,.106),(-.36,.034,.198,.083),(-.52,.068,.194,.060)][:1 if LOW else 3]:
        stalk([(x,y,z),(x+.012,y,z+d*.62),(x+.018,y,z+d*.85),(x+.017,y,z+d)],[.005,.006,.014,.024],'96b143',5 if LOW else 7)
        stalk([(x+.017,y,z+d*.966),(x+.017,y,z+d*1.012)],[.014,.015],'708245',5 if LOW else 7)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for name,fn in [('wet_iris_clump',iris),('wet_buttercup_bank',rosette),('wet_fiddlehead_patch',fiddlehead),('wet_lichen_shelf',lichen_shelf)]:
    make(name,fn).hide_set(True)
    make(name,fn,True).hide_set(True)
