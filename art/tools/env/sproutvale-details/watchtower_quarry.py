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
WOOD='b86d35'; LIGHT='cf8a48'; GOLD='dca353'; OLIVE='535645'; OLH='74785c'; EDGE='343e37'
DARK='554134';ROPE='cfa16c'; INDIGO='687486';NAVY='4b586f'; BLUE='4b92af';CYAN='83b7c4'
RED='ab4e3e';REDHI='ce6551';STONE='988575';OCHRE='cf963f'
def chamfer(c,size,hex,b=.025,q=None):
    x,y,z=(s*.5 for s in size)
    b=min(b,x*.45,y*.45,z*.45)
    bands=((-z,.25*b),(-z+b,0),(z-b,0),(z,.25*b)) if not LOW else ((-z,.22*b),(-z+.65*b,0),(z-.65*b,0),(z,.22*b))
    # Eight vertices around a rectangular horizontal section.
    def ring(W,D,k):
        f=b-k
        return [(-W+f,-D), (W-f,-D), (W,-D+f),(W,D-f),(W-f,D),(-W+f,D),(-W,D-f),(-W,-D+f)]
    rs=[]
    for a,k in bands:
        pts=[]
        for u,v in ring(x-k,y-k,k):
            p=Vector((u,v,a)); p=q@p if q else p; pts.append(tuple(p+Vector(c)))
        rs.append(pts)
    face(rs[0][::-1],shade(hex,.72));face(rs[-1],shade(hex,1.24))
    for j in range(3):
        for i in range(8):
            n=(i+1)%8;m=(.79,1.08,.89,1.1,.74,.9,.91,1.04)[i]
            face([rs[j][i],rs[j][n],rs[j+1][n],rs[j+1][i]],shade(hex,m*(1.07 if j==2 else .89 if j==0 else 1)))
def timber(a,b,w,d,hex=WOOD,bev=.045):
    a,b=Vector(a),Vector(b);v=b-a
    q=v.to_track_quat('Z','Y')
    chamfer((a+b)*.5,(w,d,v.length),hex,bev,q)
def lathe(c,profile,hex,n=10,q=None,phase=0,jitter=0,seed=18):
    rng=random.Random(seed); rs=[]
    for j,(r,z) in enumerate(profile):
        row=[]
        for i in range(n):
            ang=(i/n)*math.tau+phase;t=r*(1+rng.uniform(-jitter,jitter))
            p=Vector((t*math.cos(ang),t*math.sin(ang),z+(rng.uniform(-jitter,jitter)*r if j not in (0,len(profile)-1) else 0)))
            if q:p=q@p
            row.append(tuple(p+Vector(c)))
        rs.append(row)
    for j in range(len(rs)-1):
        for i in range(n):
            k=(i+1)%n
            b=.91+.105*math.sin(i*math.tau/n+1.5)+.06*math.cos((i+j)*2.31)
            face([rs[j][i],rs[j][k],rs[j+1][k],rs[j+1][i]],shade(hex,b*(.89 if j==0 else 1.00)))
    if profile[0][0]>.001:face(rs[0][::-1],shade(hex,.81))
    if profile[-1][0]>.001:face(rs[-1],shade(hex,1.15))
def tube(a,b,r,hex,n=8,tip=None):
    a,b=Vector(a),Vector(b);v=b-a
    lathe(a,[(r,0),(r if tip is None else tip,v.length)],hex,n,v.to_track_quat('Z','Y'))
def rivet(c,axis=(0,-1,0),r=.046,hex=OLH):
    if LOW:return
    p=Vector(c);v=Vector(axis)
    lathe(p,[(r,0),(r,.017),(.70*r,.032)],hex,5,v.to_track_quat('Z','Y'))
def cord(points,r,hex=ROPE,n=6):
    for a,b in zip(points,points[1:]):tube(a,b,r,hex,n)
def sheet(points,hex):
    # Double-sided pennant surface. Slightly folded triangles.
    face(points,shade(hex,1.0));face(points[::-1],shade(hex,.83))
def disk_rock(c,scale,hex,seed):
    q=Vector((0,0,1)).to_track_quat('Z','Y')
    s=len(verts)
    lathe(c,[(.53,-.19),(.87,-.09),(.98,.04),(.64,.38),(.26,.43)],hex,8 if not LOW else 6,q,.1,.18,seed)
    x,y,z=c
    for i in range(s,len(verts)):
        a,b,d=verts[i]; verts[i]=(x+(a-x)*scale[0],y+(b-y)*scale[1],z+(d-z)*scale[2])
def box(c,size,hex,q=None):
    x,y,z=(i*.5 for i in size);ps=[]
    for a,b,d in [(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]:
        p=Vector((a,b,d)); ps.append(tuple((q@p if q else p)+Vector(c)))
    for j,idx in enumerate([(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]):
        face([ps[k] for k in idx],shade(hex,(.77,1.17,.99,.90,.82,.91)[j]))
def trim(c,s,hex,b=.014):
    if LOW:box(c,s,hex)
    else:chamfer(c,s,hex,b)
def furrow(c,w,l,ang,hex):
    if LOW:return
    x,y,z=c;d=w*.5;s=math.sin(ang);co=math.cos(ang)
    sheet([(x-d*co,y-d*s,z),(x+l*s,y-l*co,z),(x+d*co,y+d*s,z)],hex)
def rack():
    for x in (-1.20,1.20):
      for y in (-.62,.62):
        chamfer((x,y,1.04),(.233,.23,2.08),WOOD,.045)
        trim((x,y,.095),(.276,.269,.19),OLIVE)
        for z in (.79,1.68):trim((x,y,z),(.266,.26,.148),OLIVE)
        for z in (.088,.788,1.680):
          if y<0:rivet((x,y-.131,z))
          rivet((x+math.copysign(.132,x),y,z),(math.copysign(1,x),0,0),.032)
      timber((x,-.58,.32),(x,.58,1.57),.123,.128,LIGHT,.028)
      timber((x,-.60,1.17),(x,-.23,1.58),.095,.107,WOOD,.024)
    for z in (.202,.789):
      trim((0,0,z),(2.50,1.35,.115),LIGHT,.028)
      for x in (-.825,-.415,.405,.823):
        if not LOW:box((x,0,z+.058),(.012,1.29,.004),DARK)
      for y in (-.602,.602): box((0,y,z+.018),(2.37,.125,.126),WOOD)
    for y in (-.603,.603):
      trim((0,y,1.635),(2.39,.13,.159),WOOD,.025)
      trim((0,y,1.869),(2.39,.09,.112),LIGHT,.024)
      for x in (-.70,0,.70):box((x,y,1.747),(.07,.082,.213),WOOD)
    for x in (-1.179,1.179):trim((x,0,1.865),(.091,1.15,.11),WOOD)
    # Front-facing teal swallowtail, held by a short wooden bar and two ties.
    tube((1.19,-.64,1.95),(1.65,-.64,1.98),.026,LIGHT,7)
    p,q,r,t,u=[(1.29,-.666,1.955),(1.62,-.679,1.982),(1.60,-.689,1.525),(1.46,-.709,1.692),(1.31,-.685,1.515)]
    sheet([p,q,t],'267989');sheet([p,t,u],'1d637a');sheet([q,r,t],'338a91')
    # lower crate, green frame and real ties around the two blue bedrolls
    chamfer((-.62,-.14,.469),(.78,.72,.419),LIGHT,.038)
    for z in (.281,.622):
      trim((-.62,-.14,z),(.802,.744,.079),OLIVE,.015)
      for x in (-.96,-.29):rivet((x,-.513,z),r=.032)
    timber((-.98,-.525,.300),(-.27,-.525,.601),.083,.055,GOLD,.019)
    for x in (-.84,-.643,-.44):box((x,-.505,.464),(.013,.008,.289),WOOD)
    q=Vector((1,0,0)).to_track_quat('Z','Y')
    for j in range(2):
      z=.376+j*.236;y=-.156+j*.047
      lathe((.49,y,z),[(.114,-.437),(.141,-.408),(.138,.375),(.105,.440)],BLUE,9 if not LOW else 7,q,.13)
      for x in (.19,.70):
        tube((x-.04,y,z),(x+.04,y,z),.144,ROPE,9 if not LOW else 7)
        box((x,y-.145,z),(.082,.021,.061),OLH)
      if not LOW:
        points=[]
        for i in range(9):
          a=i*.84;r=.099-.009*i
          points.append((.049,y+r*math.cos(a),z+r*math.sin(a)))
        cord(points,.013,NAVY,4)
    # Left bucket: a hollow top, dark well and a low-poly arch handle.
    buck=(-.743,-.189,.851)
    lathe(buck,[(.123,0),(.176,.03),(.195,.255),(.195,.283)],GOLD,9)
    bx,by,bz=buck
    lathe((bx,by,bz+.272),[(.148,0),(.146,.010)],DARK,9)
    lathe((bx,by,bz+.198),[(.197,0),(.197,.064)],OLIVE,9)
    cord([(bx+math.cos(i*math.pi/6)*.181,by,bz+.194+math.sin(i*math.pi/6)*.252) for i in range(7)],.029,LIGHT,6)
    for i,(x,y,k) in enumerate(((.11,-.07,1),(.665,-.128,.78))):
      z=.852
      lathe((x,y,z),[(.222*k,0),(.324*k,.062*k),(.345*k,.196*k),(.256*k,.374*k),(.114*k,.487*k),(.218*k,.599*k),(.238*k,.642*k)],INDIGO if not i else NAVY,n=10 if not LOW else 8,jitter=.125,seed=9+i)
      lathe((x,y,z+.487*k),[(.136*k,0),(.139*k,.035*k)],ROPE,n=9)
      if not LOW:cord([(x+.066,y-.115,z+.512*k),(x+.084,y-.171,z+.451*k),(x+.112,y-.193,z+.407*k)],.020,ROPE,6)
def ore_sorter():
    for side in (-1,1):
      for y in (-1.035,.925):
        rear=y>0; z=.12 if rear else .05
        foot=(side*(1.32 if rear else 1.56),y,z)
        head=(side*(1.18 if rear else 1.26),.77 if rear else .117,2.21 if rear else 2.046)
        timber(foot,head,.238,.231,GOLD,.050)
        trim((foot[0],y,.112),(.313,.299,.22),OLIVE)
        trim((head[0],head[1],head[2]-.18),(.284,.282,.148),OLIVE)
        if not rear:rivet((foot[0],y-.148,.12),r=.041)
        rivet((head[0]+side*.148,head[1],head[2]-.18),(side,0,0))
      timber((side*1.50,-.94,.20),(side*1.28,.91,.20),.13,.19,WOOD,.025)
      timber((side*1.27,.82,.31),(side*1.31,-.016,1.84),.148,.15,WOOD,.03)
      timber((side*1.20,.79,1.89),(side*1.30,-.03,1.89),.174,.183,LIGHT,.032)
    trim((0,.186,1.88),(2.62,.24,.22),LIGHT,.037)
    trim((0,.041,1.877),(2.31,.11,.139),OLIVE,.021)
    for x in (-.98,-.49,0,.49,.98):rivet((x,-.020,1.875),r=.039)
    # Fixed trapezoidal bin, cladding split into stone segments.
    box((0,.414,1.937),(2.21,.82,.16),DARK)
    for i in range(4):
      x=-.816+i*.542; yj=(.013,-.016,.018,-.010)[i]
      q=Quaternion((0,0,1),(-.091,.033,-.065,.108)[i]) @ Quaternion((1,0,0),(.116,-.077,.043,-.069)[i])
      chamfer((x,.219+yj,2.118+(i%2)*.036),(.533,.304,.325),[STONE,'a3927e','8f7b6e',STONE][i],.091,q)
      chamfer((x,.921-yj,2.204+(i%2)*.030),(.535,.301,.359),'a99785',.088,q)
    for x in (-1.01,1.01):
      for j,y in enumerate((.429,.657)):
        chamfer((x,y,2.168+j*.075),(.283,.249,.314),STONE,.075,Quaternion((1,0,0),(.07,-.14)[j]))
    box((0,.228,1.96),(1.96,.343,.30),'786453',Quaternion((1,0,0),-.28))
    for i,(x,y,z,k) in enumerate(((-.55,.52,2.19,.38),(-.31,.67,2.22,.40),(.06,.62,2.30,.44),(.46,.55,2.25,.47),(.65,.73,2.25,.31))):
      disk_rock((x,y,z),(k,k*.91,k*.91),OCHRE if i%2==0 else GOLD,11+i)
    front=-1.236;back=.099
    def zz(y):return .177+1.55*(y-front)/(back-front)
    for j in (-1,1):
      timber((j*1.10,front,zz(front)),(j*1.00,back,zz(back)),.148,.143,OLH,.023)
      if not LOW:
        for i in range(5):
          y=front+i*(back-front)/5
          rivet((j*(1.1-(y-front)*.075),y,zz(y)+.10),(0,-.75,.66),.028)
    def slat(a,b,width,depth,c):
      p,q=Vector(a),Vector(b);d=q-p
      box((p+q)*.5,(width,depth,d.length),c,d.to_track_quat('Z','Y'))
    for i in range(11 if not LOW else 7):
      div=10 if not LOW else 6;x=-.91+1.82*i/div
      slat((x,front,zz(front)),(x*.94,back,zz(back)),.064,.075,EDGE if i%2 else OLIVE)
    for i in range(7 if not LOW else 4):
      y=front+(back-front)*i/(6 if not LOW else 3)
      box((0,y,zz(y)+.052),(2.13,.075,.060),OLH if i%2 else OLIVE)
    # Bricky winding wheel, raised hub and visible hand grip on right.
    trim((1.287,.258,1.28),(.231,.468,.45),OLIVE,.033)
    q=Vector((1,0,0)).to_track_quat('Z','Y')
    tube((1.29,.25,1.28),(1.56,.25,1.28),.125,EDGE,9)
    tube((1.54,.25,1.28),(1.66,.25,1.28),.107,RED,9)
    n=14 if not LOW else 10
    def pt(i,r,x):
      a=i*math.tau/n;return (x,.25+r*math.cos(a),1.28+r*math.sin(a))
    for i in range(n):
      a=i+1
      for j,r in enumerate((.317,.421)):
        face([pt(i,r,1.537),pt(a,r,1.537),pt(a,r,1.630),pt(i,r,1.630)][::-1 if j==0 else 1],shade(RED,1.02))
      face([pt(i,.317,1.63),pt(i,.421,1.63),pt(a,.421,1.63),pt(a,.317,1.63)],shade(REDHI,.96))
      face([pt(i,.317,1.537),pt(a,.317,1.537),pt(a,.421,1.537),pt(i,.421,1.537)],shade(RED,.78))
    for i in range(6 if not LOW else 4):
      a=i*math.tau/(6 if not LOW else 4)
      slat((1.588,.25,1.28),(1.588,.25+.325*math.cos(a),1.28+.325*math.sin(a)),.074,.071,RED)
    hx,hy,hz=pt(3,.391,1.6)
    tube((hx,hy,hz),(hx+.275,hy,hz),.051,REDHI,8)
    tube((hx+.277,hy,hz),(hx+.308,hy,hz),.049,EDGE,8)
    disk_rock((-.42,-1.362,.058),(.31,.26,.32),'a99880',42)
    disk_rock((.38,-1.353,.071),(.255,.20,.26),OCHRE,58)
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

bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
for name,fn in [('watchtower_supply_rack',rack),('quarry_ore_sorter',ore_sorter)]:
    obj=make(name,fn,False)
    obj.hide_set(True)
    lod=make(name,fn,True)
    lod.hide_set(True)
