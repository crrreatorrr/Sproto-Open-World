"""Bellmere's artisan quarter. Run with Blender -b --factory-startup -P this_file [-- prop ...]."""
import sys
from pathlib import Path
from math import sin, cos, pi, tau, atan2, sqrt
from random import Random
import bpy
from mathutils import Vector as V, Matrix
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from enchanted.gouache import unwrap
import envkit as ek

# Bellmere's slate, terracotta, plaster and quoin colours come from town.py.
# The curled roofs keep a third, verdigris family for the narrower shops.
INK='674630'
DARK='774b2d'
PLUM='934448'
OAK='8a5a32'
CEDAR='a87444'
HONEY='c08c52'
BRASS='c58b3a'
GOLD='edbc5d'
LIGHT='f2e4c2'
GLOW='e7a750'
PANE='c89451'
MILK='f0ddb8'
SAND='e4cca4'
STONE='9b9ea9'
CAP='cbbb99'
SLATE='7e8499'
BLUE='385e9a'
PINK='c95541'
TEAL='356a71'
ROOFS=[['28508f','2d579f','3463b4','4678c6','3b6fc0'],
       ['8c3a2c','a44b34','b6563a','c26646','b05b44'],
       ['265059','356369','407879','59908a','477e83']]
TILES={c for roof in ROOFS for c in roof}
WOOD={INK,DARK,OAK,CEDAR,HONEY,'9c6a3c'}
MASONRY={STONE,CAP,SLATE,'b0a68f','8a8f9f','8d92a6','9599aa','a39d90'}
PLASTER={MILK,SAND}
EMISSIVE={PANE,GLOW}
GLASS_SKY=ek.hex_rgb('756569')
Z=V((0,0,1))
X=V((1,0,0))

class Workshop:
    def __init__(self,name):
        self.name=name
        self.random=Random(name)
        self.verts=[]
        self.faces=[]
        self.paints=[]
        self.angle=0
        self.shift=V()

    def frame(self,p=(0,0,0),angle=0):
        self.angle=angle
        self.shift=V(p)
        self.matrix=Matrix.Rotation(angle,3,'Z')

    def face(self,pts,c):
        # Colours are authored in sRGB, the bake operates in linear space.
        i=len(self.verts)
        self.verts.extend(self.shift+self.matrix@V(p) for p in pts)
        self.faces.append(list(range(i,len(self.verts))))
        self.paints.append(c)

    def skin(self,a,b,c):
        for j in range(len(a)):
            self.face([a[j-1],a[j],b[j],b[j-1]],c)

    def prism(self,a,b,c):
        self.skin(a,b,c)
        self.face(a[::-1],c)
        self.face(b,c)

    def box(self,p,size,c):
        x,y,z=p
        w,d,h=[v*.5 for v in size]
        self.prism(*[[(x+i*w,y+j*d,t) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for t in (z-h,z+h)],c)

    def rod(self,a,b,r,c,n=4,end=None):
        a,b=V(a),V(b)
        v=(b-a).normalized()
        u=v.cross(Z if abs(v.z)<.95 else X).normalized()
        w=v.cross(u)
        phase=pi/n
        ring=[u*cos(phase+tau*j/n)+w*sin(phase+tau*j/n) for j in range(n)]
        self.prism([a+v*r for v in ring],[b+v*(r if end is None else end) for v in ring],c)

    def disk(self,x,y,z,r,depth,c,n=12):
        self.rod((x,y+depth,z),(x,y,z),r,c,n)

    def lathe(self,x,y,rows,n=12,phase=0):
        last=None
        for z,r,c in rows:
            ring=[(x+r*cos(tau*i/n+phase),y+r*sin(tau*i/n+phase),z) for i in range(n)]
            if last is None:self.face(ring[::-1],c)
            else:self.skin(last,ring,c)
            last=ring
        self.face(last,c)

    def kite(self,x,y,z,w,h,c):
        self.face([(x-w,y,z),(x,y,z-h),(x+w,y,z),(x,y,z+h)],c)

    def star(self,x,y,z,r,c=GOLD,n=8):
        for j in range(n):
            a=tau*j/n
            def p(t,d):return x+d*r*sin(t),y,z+d*r*cos(t)
            q=p(a,1 if j%2==0 else .67)
            self.face([(x,y-r*.1,z),p(a+pi/n,.245),q],c)
            self.face([(x,y-r*.1,z),q,p(a-pi/n,.245)],BRASS)

    def jewel(self,x,y,z,r,c):
        ring=[(x+r*cos(tau*i/5),y+r*sin(tau*i/5),z) for i in range(5)]
        for j in range(5):
            self.face([ring[j-1],ring[j],(x,y,z+r)],c)
            self.face([ring[j],ring[j-1],(x,y,z-r)],c)

    def bell(self,x,y,z,s):
        self.lathe(x,y,[(z+t*s,r*s,c) for t,r,c in [
            (0,.46,DARK),(.09,.49,GOLD),(.15,.4,BRASS),(.53,.31,HONEY),
            (.70,.24,GOLD),(.75,.09,BRASS),(.88,.07,GOLD)]],8)
        self.jewel(x,y,z-.028*s,.123*s,BRASS)

    def lantern(self,x,y,z,s):
        self.lathe(x,y,[(z+t*s,r*s,c) for t,r,c in [
            (-.54,.04,GOLD),(-.28,.19,OAK),(.13,.275,GLOW),(.17,.33,BRASS),
            (.38,.09,DARK),(.54,.04,GOLD)]],6)

    def arch(self,x,y,z,w,h,c,n=8,depth=0):
        r=w*.5
        path=[(x-r,y,z),(x+r,y,z)]+[(x+r*cos(pi*i/n),y,z+h-r+r*sin(pi*i/n)) for i in range(n+1)]
        if depth:self.prism([(a,b+depth,d) for a,b,d in path],path,c)
        else:self.face(path,c)

    def opening(self,x,y,z,w,h,door=False,leaded=True):
        if not leaded:
            self.arch(x,y-.04,z,w+.17,h+.09,OAK,5)
            self.arch(x,y-.06,z+.04,w,h-.05,PANE,5)
            self.face([(x-.04,y-.087,z),(x+.04,y-.087,z),(x+.04,y-.087,z+h),(x-.04,y-.087,z+h)],OAK)
            self.face([(x+u*w,y-.086,z+h*.55+v) for u,v in [(-.5,-.04),(.5,-.04),(.5,.04),(-.5,.04)]],OAK)
            self.box((x,y-.1,z-.03),(w+.24,.22,.1),CEDAR)
            return
        self.arch(x,y-.065,z,w+.22,h+.16,INK,8,.1)
        self.arch(x,y-.081,z,w+.10,h+.08,HONEY)
        self.arch(x,y-.094,z,w,h,DARK if door else PANE,8)
        if door:
            for j in range(7):
                dx=(j-3)*w/7
                height=h-w*.5+sqrt(max(.001,(w*.5)**2-(abs(dx)+w/14)**2))
                self.face([(x+dx+u*w/15,y-.11,z+height*v) for u,v in [(-1,0),(1,0),(1,1),(-1,1)]],
                          [OAK,CEDAR,'9c6a3c'][j%3])
            self.box((x,y-.14,z+h*.5),(.07,.08,h),DARK)
            for s in (-1,1):
                self.jewel(x+s*.12,y-.205,z+h*.42,.072,GOLD)
                for t in (.16,.69):self.kite(x+s*w*.39,y-.16,z+h*t,w*.16,.078,BRASS)
            self.star(x,y-.205,z+h*.66,w*.235)
            self.box((x,y-.23,z+.055),(w+.42,.52,.14),CAP)
        else:
            self.box((x,y-.133,z+h*.5),(.068,.095,h+.035),OAK)
            self.box((x,y-.133,z+h*.55),(w,.095,.068),OAK)
            for s in (-1,1):
                for k in (-1,1):
                    self.rod((x,y-.124,z+h*(.55+.35*k)),(x+w*.42*s,y-.124,z+h*.55),.029,CEDAR)
            self.box((x,y-.125,z-.034),(w+.34,.32,.12),CEDAR)

    def flowers(self,x,y,z,width,amount=6):
        self.box((x,y-.14,z-.16),(width,.42,.28),OAK)
        self.box((x,y-.15,z-.056),(width+.05,.46,.086),HONEY)
        for j in range(amount):
            u=x+width*((j+.45)/amount-.5)
            t=z+self.random.uniform(-.03,.16)
            self.jewel(u,y-.245,t,width/amount*.81,self.random.choice(['5e9c3c','4c8a34','8ea63a']))
            self.jewel(u+.02,y-.39,t+.06,.13,self.random.choice(['f4a3c0','ffc149','f6efe6','ef7fa8','d8302c']))
            if j%3==1:
                for k in range(3):
                    self.jewel(u+.055*k,y-.36,t-.17-.16*k,.15-.021*k,['5a7a39','7e9b3d','be80cd'][k])

    def pennant(self,x,y,z,w,h,c=BLUE):
        self.rod((x-w*.63,y,z),(x+w*.63,y,z),w*.046,GOLD)
        for i,(d,paint) in enumerate([(1,GOLD),(.91,c)]):
            self.face([(x+a*d*w,y-.012*i,z+b*h*d) for a,b in [(-.5,0),(-.5,-.78),(0,-1),(.5,-.78),(.5,0)]],paint)
        self.star(x,y-.035,z-.45*h,w*.42)

    def finial(self,x,y,z,s):
        self.lathe(x,y,[(z+a*s,r*s,c) for a,r,c in [(0,.19,BRASS),(.21,.145,GOLD),(.26,.22,BRASS),(.47,.105,GOLD),(.7,.017,GOLD)]],6)

    def turret(self,x,y,z,r,h,style,segments=12):
        roof=ROOFS[style]
        self.lathe(x,y,[(z+r*t,r*w,c) for t,w,c in [
            (-.19,1.11,INK),(-.08,1.27,OAK),(0,1.27,HONEY)]]+[
            (z+h*t,r*v,roof[k]) for t,v,k in [(0.01,1.32,0),(.21,.94,2),(.22,1,1),(.5,.6,3),(.51,.65,1),(.74,.34,2),(1,.055,3)]],segments)
        self.finial(x,y,z+h,r*.96)

    def export(self,cap,base=None,far=False):
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts,[],self.faces)
        mesh.update()
        obj=bpy.data.objects.new(self.name,mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(ek.mat_kit())
        if EMISSIVE.intersection(self.paints):mesh.materials.append(ek.mat_glow())
        layer=mesh.color_attributes.new('Col','FLOAT_COLOR','CORNER')
        for f,c in zip(mesh.polygons,self.paints):
            f.material_index=int(c in EMISSIVE)
            points=[mesh.vertices[j].co for j in f.vertices]
            for i,color in zip(f.loop_indices,self.paint_face(points,c)):
                layer.data[i].color=color
        if base is not None:obj=ek.join([base,obj],self.name)
        print(self.name,ek.triangles(obj),flush=True)
        if not far: unwrap(obj, self.name)
        ek.export_prop(obj,'enchanted/lod1' if far else 'enchanted',self.name,cap)

    @staticmethod
    def paint_face(points,c):
        """Local washes in linear colour. One dip of the brush per board or tile."""
        red,green,blue,_=ek.hex_rgb(c)
        bottom=min(p.z for p in points)
        height=max(.001,max(p.z for p in points)-bottom)
        center=sum(points,V())/len(points)
        variation=sin(5.41*center.x+3.61*center.y+7.32*center.z)
        for x,y,z in points:
            t=(z-bottom)/height
            if c==PANE:
                # The light pools along the sill. The arch reflects the evening sky.
                # Each pane is a single face, so adjacent panes vary as a unit.
                lamp=(1+.16*variation)*(1-.84*t)
                yield (*(a*lamp+b*.84*t for a,b in zip((red,green,blue),GLASS_SKY)),1)
                continue
            wash=sin(1.72*x+.71*y+1.48*z)+.47*cos(5*z-.24*x)
            value=1+.045*wash
            warm=0
            if c in TILES:
                # Sun-bleached lower lip and a cool shadow beneath the next row.
                value=1.25-.44*t+.075*variation+.055*wash
                warm=.08-.14*t
            elif c in WOOD:
                value+=.075*variation+.14*(t-.5)
                warm=.07*variation+.045*wash
            elif c in MASONRY:
                # Cooler, lightly weathered footings under warm dressed stones.
                foot=max(0,1-z/1.45)
                value+=.07*variation+.10*t-.16*foot
                warm=.08*variation-.06*foot
            elif c in PLASTER:
                value+=.07-.19*t
                warm=.05-.10*t
            elif c==GLOW:
                value=.84+.16*t
            yield (min(1,red*value*(1+warm)),min(1,green*value),min(1,blue*value*(1-warm)),1)


    def roof(self,x,y,e,w,d,h,style,rows=7,cols=10):
        # The ridge springs up at the two gables. The tiles overlap in
        # staggered courses, and their bottom edges kick out into the light.
        roof=ROOFS[style]
        def at(side,u,v,lift=0):
            return (x+side*w*(1-u),y+d*v,e+h*(.54*u*u+.46*u+.082*abs(v)**4*(.28+.72*u))+lift)
        for s in (-1,1):
            for j in range(rows):
                u=j/rows
                def bank(a,b,t,f,rise=0):
                    pts=[at(s,a,t,rise),at(s,a,f,rise),at(s,b,f),at(s,b,t)]
                    return pts if s>0 else pts[::-1]
                for i in range(cols+j%2):
                    a=max(-1,-1+2*(i-.5*(j%2))/cols)
                    b=min(1,a+2/cols if i else a+(2-j%2)/cols)
                    # A folded lip, warmer and lighter on the leading edge.
                    self.face(bank(u,(j+1)/rows,a,b,.085),roof[self.random.choice([1,2,2,3,4])])
                    pts=[at(s,u,a),at(s,u,b),at(s,u,b,.085),at(s,u,a,.085)]
                    self.face(pts if s==1 else pts[::-1],roof[0])
                for v in (-1,1):
                    a,b=at(s,u,v),at(s,(j+1)/rows,v)
                    self.rod(a,b,.195 if rows>4 else .112,CEDAR if j%2 else OAK)
            self.rod(at(s,0,-1),at(s,0,1),.19,DARK)
        for j in range(6):
            self.rod(at(1,1,j/3-1,.035),at(1,1,(j+1)/3-1,.035),.15,HONEY)
        # Curl the street end into a carved crook.
        if rows>4:
            a,b,c=at(1,1,-1,.035)
            pts=[(a,b,c)]+[(a,b-.48*sin(t),c+.42-.42*cos(t)) for t in [pi*k/8 for k in range(1,11)]]
            for j,(p,q) in enumerate(zip(pts,pts[1:])):
                self.rod(p,q,.17-.009*j,HONEY if j<7 else GOLD,5)

    def gable(self,y,e,w,h):
        self.face([(-w,y,e),(w,y,e)]+[(w*(1-i/5),y,e+h*(.5*(i/5)**2+.5*i/5)) for i in range(1,6)]+
                  [(-w*(1-i/5),y,e+h*(.5*(i/5)**2+.5*i/5)) for i in range(4,0,-1)],MILK)
        self.box((0,y,e+h*.47),(.18,.16,h*.96),OAK)
        for s in (-1,1):
            self.rod((s*w*.73,y-.05,e),(0,y-.05,e+h*.47),.115,CEDAR)

    def house(self,w,d,e,h,style):
        smith=self.name=='bellmere_foundry'
        narrow=w<3
        red=style==1
        self.frame()
        self.box((0,0,1.55),(2*w,2*d,3.1),STONE)
        self.box((0,0,.26),(2*w+.16,2*d+.16,.52),SLATE)
        self.box((0,0,(e+3.1)/2),(2*w+.08,2*d+.08,e-3.1),SAND if smith else MILK)
        for z,t,c in [(3.12,.27,DARK),(3.33,.135,HONEY),(e-.1,.28,OAK)]:
            self.box((0,0,z),(2*w+.36,2*d+.36,t),c)
        self.roof(0,0,e,w+.64,d+.57,h,style,6,8)
        for i,(a,b) in enumerate([(w,d),(d,w),(w,d),(d,w)]):
            self.frame(angle=i*pi/2)
            y=-b-.04
            if i%2==0:self.gable(y,e,a+.41,h*.984)
            # Offset dressed stones on the visible foundation.
            if i<2:
                for j in range(23 if i==0 else 12):
                    u=self.random.uniform(-a+.46,a-.46)
                    t=self.random.randrange(6)*.4+.58
                    q=self.random.uniform(.23,.53)
                    self.face([(u+q*k,y-.012,t+.16*l) for k,l in [(-1,-1),(1,-1),(1,1),(-1,1)]],
                              self.random.choice(['b0a68f','8a8f9f','8d92a6']))
            self.box((-a,y,1.65),(.37,.28,3.18),CAP)
            for j in range(4 if i<2 else 1):
                self.box((-a+.095,y-.048,.37+j*.76),(.68,.25,.39),STONE if j%2 else SLATE)
            for s in (-1,1):
                self.box((a*s,y,(e+3.25)*.5),(.22,.25,e-3.25),DARK)
                self.rod((a*s,y-.035,e-1.35),((a-1.14)*s,y-.035,e-.1),.123,OAK)
            if i==0:continue
            for j in (-1,1):
                self.opening(j*a*.44,y,4.05,1.04,1.82,leaded=False)
                self.opening(j*a*.44,y,.96,.88,1.48,leaded=False)
            self.box((0,y,(e+3.3)/2),(.16,.17,e-3.3),OAK)
        self.frame()
        y=-d-.04
        x0=.24*w if red else 0
        self.opening(x0,y,.13,1.83 if smith else 1.52,2.52,True)
        for s in (-1,1):
            self.lantern(x0+s*1.13,y-.26,2.04,.84)
            if not narrow and (not red or s<0):
                self.opening(s*w*.63,y,.78,1.27,1.84)
        for j in (-1,1) if not narrow else (0,):
            self.opening(j*w*.48,y,4.15,1.36,1.85,leaded=not red)
            self.flowers(j*w*.48,y,4.02,1.65,4 if red else 5)
        if e>7:
            for s in (-1,1):
                self.opening(w*s*.39,y,6.5,.92,1.32,leaded=False)
        if self.name=='town_house_corner' or self.name=='town_house_red':
            # The bakery has a striped folded awning over the display window.
            mid=-w*.6
            for j in range(7):
                a=mid-1.13+j*.32
                c=(PINK if self.name=='town_house_corner' else 'df8352') if j%2 else LIGHT
                self.face([(a,y-1,2.34),(a+.32,y-1,2.34),(a+.32,y,2.94),(a,y,2.94)],c)
                self.face([(a,y-1,2.34),(a,y-1,2.19),(a+.16,y-1,2.09),(a+.32,y-1,2.19),(a+.32,y-1,2.34)],c)
            self.flowers(mid,y,.72,1.78,5)
        if (red and not smith) and self.name!='town_house_corner':
            x=w*.85
            self.lathe(x,y+.56,[(3.14,.26,DARK),(3.98,1.04,OAK),(4.17,1.09,CAP),(4.28,.99,STONE),
                                (5.22,.94,STONE),(5.29,.99,CAP),(5.38,.956,MILK),(e+.36,.95,MILK)],10)
            self.turret(x,y+.56,e+.41,.97,2.22,1,10)
            self.opening(x,y-.41,e-1.23,.53,1.13,leaded=False)
        if self.name=='town_house_corner':
            self.turret(w-.67,y+.69,e+.48,1.21,2.87,2,9)
            self.lathe(w-.67,y+.69,[(3.25,.76,DARK),(3.76,1.25,CAP),(e+.33,1.21,MILK)],9)
            self.opening(w-.67,y-.58,4.18,.84,1.48,leaded=False)
        if narrow:
            self.roof(0,y-.68,2.97,1.63,.84,1.36,2,3,4)
            self.gable(y-1.48,2.97,1.59,1.52)
            self.star(0,y-1.6,3.48,.41)
            for s in (-1,1):
                self.rod((s*1.39,y-1.16,0),(s*1.39,y-1.16,3.13),.121,OAK,6)
            self.rod((w-.7,y-.25,6.18),(w-.7,y-1.55,6.18),.098,OAK)
            self.rod((w-.7,y,5.49),(w-.7,y-1.0,6.17),.093,CEDAR)
            self.bell(w-.7,y-1.32,5.15,1.16)
        else:
            self.pennant(-w+.21,y-.235,4.68,.93,1.96,PLUM if red else BLUE)
        r=min(.94,w*.254)
        for l,c in enumerate([INK,BRASS,BLUE if not red else PLUM]):
            self.disk(0,y-.16-l*.07,e+h*.30,r*(1-.11*l),.12,c,10)
        self.star(0,y-.334,e+h*.30,r*.73)
        # The forge has a pair of squat flues and a sheltered glowing hearth.
        for s in ([1,-1] if smith else [-1]):
            x=w*.535*s
            z=e+h*.98
            self.box((x,d*.41,z-h*.35),(.83,.91,h*.7),SLATE if smith else CAP)
            for off,width,c in [(-.31,.92,STONE),(-.12,1.05,CAP),(0,.94,SLATE)]:
                self.box((x,d*.41,z+off),(width,width+.1,.135),c)
            for j in (-1,1):
                self.rod((x+j*.22,d*.41,z),(x+j*.22,d*.41,z+.54),.19,OAK,7)
        if self.name=='town_house_blue':
            self.roof(0,y-.37,2.89,1.59,.68,.99,0,3,4)
            for s in (-1,1):self.rod((s*1.41,y,2.13),(s*1.45,y-.95,2.91),.1,CEDAR)
            self.gable(y-.98,2.89,1.56,1.03)
            self.star(0,y-1.11,3.22,.34)
            self.flowers(2.85,y,.71,1.61,5)
        if smith:
            self.arch(-w*.64,y-.2,.52,1.96,2.45,SLATE,depth=.25)
            self.arch(-w*.64,y-.22,.52,1.58,1.97,INK)
            for j in range(5):
                self.kite(-w*.64+(j-2)*.24,y-.23,1.15,.24,.31+.28*(j%2),GLOW)
            self.box((-w*.64,y-.3,.6),(2.2,.62,.44),SLATE)
            for j in range(4):
                self.rod((-w*.64+(j-1.5)*.34,y-.34,.68),(-w*.64+(j-1.5)*.34,y-.34,1.53),.061,INK)


    def flag(self,x,y,z,s,c=BLUE):
        self.rod((x,y,z-.5*s),(x,y,z+1.1*s),.046*s,BRASS,6)
        self.jewel(x,y,z+s,.12*s,GOLD)
        for i in range(8):
            def coord(j,t):return (x+s*j*.194,y+.16*s*sin(j*.92),z+s*(.9-.051*j+.07*sin(j*.95)-t*(1-j/8.5)))
            a,b,d,e=coord(i,.48),coord(i+1,.48),coord(i+1,0),coord(i,0)
            self.face([a,b,d,e],c)
            self.rod(d,e,.018*s,GOLD)

    def clock(self):
        self.frame()
        self.box((0,0,10.81),(6.76,6.76,21.62),STONE)
        for z,w,h,c in ((.49,7.33,.98,SLATE),(1.04,7.06,.25,CAP),(6,7.18,.44,SLATE),(6.35,7.48,.32,CAP),
                        (12.82,7.12,.42,SLATE),(13.19,7.55,.38,CAP),(21.4,7.31,.48,SLATE),(21.88,7.78,.49,CAP)):
            self.box((0,0,z),(w,w,h),c)
        for i in range(4):
            self.frame(angle=i*pi/2)
            self.box((-3.28,-3.28,10.56),(.84,.84,21.1),CAP)
            for j in range(10):
                self.box((-3.28,-3.28,2.02*j+.83),(.99,.99,.86),self.random.choice([STONE,SLATE,'9599aa']))
            y=-3.42
            self.arch(0,y-.07,.49,4.61,5.11,SLATE,depth=.19)
            self.arch(0,y-.16,.49,4.09,4.75,CAP,depth=.14)
            self.opening(0,y-.19,.42,3.11,4.3,True)
            for s in (-1,1):
                self.lantern(2.21*s,y-.4,3.24,1.37)
                self.opening(s*1.17,y,7.35,1.48,4.68)
                self.flowers(s*1.17,y,7.24,1.96,6)
                self.pennant(2.97*s,y-.43,12.75,1.21,4.14)
            for j,(r,c) in enumerate([(3.82,SLATE),(3.65,CAP),(3.52,BRASS),(3.29,BLUE),(2.34,HONEY),(2.25,'20305c'),(1.66,BRASS),(1.55,BLUE),(.91,BRASS)]):
                if j==0:
                    self.disk(0,y-.245,17.39,r,.23,c,24)
                else:
                    self.face([(r*cos(k*tau/24),y-.245-.071*j,17.39+r*sin(k*tau/24)) for k in range(24)],c)
            def point(angle,r,d=.62):return (r*sin(angle),y-d,17.39+r*cos(angle))
            for j in range(24):
                a=tau*j/24
                if j%2==0:
                    self.rod(point(a,2.61),point(a,3.09),.113,GOLD)
                    self.jewel(*point(a,2.39),.134,GLOW)
                else:
                    self.jewel(*point(a,3),.091,LIGHT)
            for a,r in [(-pi*.39,1.77),(.56,2.83)]:
                self.rod(point(a,-.44,.94),point(a,r,.94),.148,GOLD,5,.067)
                self.jewel(*point(a,r,.94),.151,GOLD)
            self.star(0,y-.98,17.39,.88)
            self.box((2.43,2.43,24.34),(.72,.72,4.53),CAP)
            self.box((2.43,2.43,25.96),(1.04,1.04,.39),HONEY)
            self.finial(3.4,3.4,22.06,1.62)
            self.rod((-2.42,-2.42,25.96),(2.42,-2.42,25.96),.21,DARK)
            self.bell(0,-1.51,22.87,3.18)
        self.frame()
        self.box((0,0,26.44),(6.49,6.49,.61),SLATE)
        self.box((0,0,26.82),(6.98,6.98,.28),CAP)
        self.lathe(0,0,[(26.92,3.25,BRASS),(27.36,3.21,TEAL),(28.58,2.73,'358289'),
                         (29.36,1.85,TEAL),(29.98,.55,'56a5a0')],16)
        for i in range(8):
            a=tau*i/8
            points=[(r*cos(a),r*sin(a),z) for r,z in [(3.22,27.36),(2.77,28.58),(1.89,29.36),(.53,30.04)]]
            for p,q in zip(points,points[1:]):self.rod(p,q,.082,GOLD)
        self.finial(0,0,29.91,1.67)
        self.star(0,-.02,31.17,.71)

    def keep(self):
        self.frame()
        self.lathe(0,0,[(0,4.38,SLATE),(.83,4.35,STONE),(1.34,4.05,CAP),(5.11,4,STONE),(5.71,4.42,SLATE),
                         (5.94,4.47,CAP),(6.31,4.4,STONE),(6.49,4.46,CAP)],24)
        for j in range(24):
            a=tau*j/24
            self.frame(angle=a)
            self.box((0,-4.16,6.81),(.69,.61,.79),CAP)
            self.box((0,-4.16,7.21),(.74,.68,.15),MILK)
            self.box((0,-4.025,5.06),(.4,.33,.84),CAP)
            for k in range(4):
                if self.random.random()<.55:
                    self.box((.21*(k%2),-3.98,1.76+k*.84),(.61,.12,.35),'a39d90')
            if j%6==0:
                self.arch(0,-4.12,.01,3.09,4.7,CAP,depth=.44)
                self.opening(0,-4.17,.14,2.44,4.04,True)
                for s in (-1,1):
                    self.lantern(s*1.74,-3.86,3.18,1.35)
                    self.flowers(s*1.94,-3.45,5.96,1.6)
            elif j%3==0:self.pennant(0,-4.61,6.25,1.49,3.27)
            elif j%3==2:self.opening(0,-4,2.43,.63,1.42,leaded=False)
        self.frame()
        for i,(x,y,r,z,h) in enumerate([(0,.56,2.09,11.32,3.17),(-2.43,-1.3,1.21,8.51,2.38),
                                       (2.16,-1.66,1.49,9.03,2.8),(2.27,1.56,1.19,8.84,2.24),(-2.36,1.62,1.23,9.14,2.53)]):
            self.frame()
            self.lathe(x,y,[(6.17,r,STONE),(z-.7*r,r,MILK),(z-.61*r,r*1.07,CAP),(z,r,MILK)],12)
            self.turret(x,y,z,r,h,0)
            self.flag(x,y,z+h+.57*r,1.06 if i else 1.76)
            for j in range(5):
                self.frame((x,y,0),j*tau/5)
                self.opening(0,-r,z-.78*r-1,.54,1.11,leaded=False)


    def stall(self):
        self.frame()
        for x in (-1.26,1.26):
            for y in (-.77,.77):
                self.rod((x,y,.04),(x,y,2.31),.091,OAK,6)
                self.finial(x,y,2.26,.43)
                self.rod((x,y,1.56),(.67*x,y,2.14),.066,CEDAR)
        for j in range(9):
            x=-1.48+j*2.96/9
            c=GOLD if j%2 else PINK
            def wave(u,v):
                return u,v,2.69-.73*abs(v)**.64+.24*(u/1.48)**2
            for s in (-1,1):
                for k in range(4):
                    a,b=s*k*.273,s*(k+1)*.273
                    p=[wave(x,a),wave(x+2.96/9,a),wave(x+2.96/9,b),wave(x,b)]
                    self.face(p,c)

                a,b=wave(x,s*1.092),wave(x+2.96/9,s*1.092)
                pts=[a,(x,a[1],a[2]-.125),(x+.16,a[1],a[2]-.214),
                     (b[0],b[1],b[2]-.125),b]
                self.face(pts if s<0 else pts[::-1],c)
                if s<0:self.jewel(x+.16,a[1],a[2]-.213,.042,GOLD)
            self.box((x+.17,-.58,.51),(.321,.51,.87),[OAK,CEDAR][j%2])
        for z in (.12,.98):
            self.box((0,-.6,z),(3,.67,.11),HONEY)
            self.box((0,-.6,z-.08),(2.99,.62,.06),DARK)
        self.pennant(0,-.98,1.04,.68,.86)
        for i in range(9):
            x=(i-4)*.288
            h=self.random.uniform(.28,.48)
            self.lathe(x,-.55,[(1.036,.066,BRASS),(1.12,.133,GOLD),(1+h*.84,.108,self.random.choice([TEAL,PINK,BLUE])),
                       (1+h,.054,BRASS),(1+h+.07,.065,GOLD)],6)
        self.rod((0,-1.24,2.73),(0,1.06,2.73),.074,HONEY)
        for s in (-1,1):
            for j in range(6):
                x=-1.34+j*.44
                def sag(u):return 1.63+.22*(u/1.34)**2
                self.rod((x,.77*s,sag(x)),(x+.44,.77*s,sag(x+.44)),.021,GOLD)
                if s==1:
                    self.face([(x,.77,sag(x)),(x+.4,.77,sag(x+.4)),(x+.2,.77,sag(x+.2)-.34)],PINK if j%2 else BLUE)
                else:self.jewel(x+.18,-.77,sag(x+.18)-.091,.078,GOLD)
        self.star(0,-1.262,2.39,.259)
        self.rod((0,-1.25,2.39),(0,-1.25,2.71),.018,GOLD)
        for s in (-1,1):
            self.lantern(s*1.24,-.84,1.68,.57)
            self.flowers(s*1.18,-.78,.91,.48,3)
        if self.name=='bellmere_bazaar':
            self.verts=[(v.x*.92,v.y*.75,v.z*.89) for v in self.verts]

    def farm(self):
        self.frame()
        if self.name=='bellmere_silo':
            self.lathe(0,0,[(0,4.14,SLATE),(1,4.18,STONE),(1.4,3.91,CAP),(9.9,3.9,MILK),
                            (10.1,4.04,HONEY),(10.22,3.86,DARK),(11.69,3.81,SAND)],18)
            self.turret(0,0,11.69,3.47,4.15,2,18)
            for j in range(10):
                self.frame(angle=j*tau/10)
                self.box((0,-3.88,5.68),(.21,.24,8.77),OAK)
                self.opening(0,-3.82,10.28,.85,1,leaded=False)
                if j%2==0:self.pennant(0,-4.12,9.66,1.81,3.15,TEAL)
            self.frame()
            self.opening(0,-4.19,.15,2.56,3.32,True)
        elif self.name=='bellmere_barn':
            # The original collider is only 2.72m tall. Keep the eave and
            # enclosed wall at that height and let a loft rise above it.
            self.box((0,0,1.34),(18.86,11.82,2.68),SAND)
            self.box((0,0,.26),(18.98,11.92,.52),STONE)
            self.roof(0,0,2.62,9.79,6.29,3.47,1,6,13)
            for a in [0,pi]:
                self.frame(angle=a)
                self.gable(-5.93,2.62,9.72,3.63)
                self.box((0,-5.96,1.28),(3.4,.18,2.56),PLUM)
                for s in (-1,1):
                    self.rod((0,-6.11,.1),(s*1.61,-6.11,2.48),.13,HONEY)
                    self.lantern(s*2.13,-6.28,1.85,.91)
                    for u in (3.76,6.43):self.opening(s*u,-5.94,.89,1.54,1.31,leaded=False)
                    for u in (1.75,5.16,8.1,9.36):self.box((s*u,-5.97,1.35),(.24,.18,2.68),OAK)
                self.disk(0,-6.14,3.89,.94,.23,PLUM)
                self.star(0,-6.22,3.89,.82)
                self.frame(angle=a+pi/2)
                for u in range(-2,3):
                    self.box((u*2.71,-9.44,1.34),(.28,.17,2.68),OAK)
                    self.rod((u*2.71,-9.49,1.39),(u*2.71+1.02,-9.49,2.58),.14,CEDAR)
        else:
            self.box((0,0,1.12),(5.87,4.79,2.24),SAND)
            self.roof(0,0,2.22,3.29,2.77,1.43,2,4,7)
            for i in range(4):
                self.frame(angle=i*pi/2)
                w,d=(2.91,2.39) if i%2==0 else (2.39,2.91)
                if i%2==0:self.gable(-d,2.21,w+.35,1.46)
                for s in (-1,1):
                    self.box((s*w,-d,1.13),(.19,.21,2.26),OAK)
                    self.rod((s*w,-d,1.4),(s*(w-.74),-d,2.19),.11,CEDAR)
                if i==0:self.opening(0,-d,.08,1.55,2.01,True)
                else:self.opening(0,-d,.65,1.06,1.26)
                for s in (-1,1):
                    self.flowers(s*1.63,-d,.55,1.12,4)

    def square(self):
        self.frame()
        if self.name=='bellmere_fountain':
            self.lathe(0,0,[(0,1.92,SLATE),(.22,1.98,CAP),(.38,1.85,STONE),(.61,1.94,CAP),(.69,1.86,MILK),
                       (.69,1.72,GOLD),(.57,1.63,TEAL)],24)
            self.lathe(0,0,[(.57,1.72,'57b5c4'),(.64,1.68,'6ed1cf')],24)
            self.lathe(0,0,[(.6,.52,STONE),(.95,.31,CAP),(1.27,.84,STONE),(1.39,.91,CAP),(1.44,.86,GOLD),
                       (1.47,.78,'66c3d5')],18)
            for i in range(8):
                self.frame(angle=i*pi/4)
                self.rod((0,-.82,1.46),(0,-.95,1.35),.065,'abf6f6',5)
                self.rod((0,-.95,1.35),(0,-1.16,.63),.065,'6cdade',5)
                self.star(0,-1.97,.39,.24)
            self.jewel(0,0,1.85,.46,GLOW)
        else:
            self.lathe(0,0,[(0,1.4,SLATE),(.19,1.43,STONE),(.85,1.31,CAP),(.93,1.41,HONEY),(.96,1.09,CAP),(.3,.98,TEAL)])
            for s in (-1,1):
                self.box((s*1.23,0,1.55),(.21,.22,2.54),OAK)
                self.lantern(s*1.18,-.62,1.65,.62)
            self.roof(0,0,2.28,1.62,1.38,1.18,0,4,5)
            self.rod((-1.35,0,1.85),(1.32,0,1.85),.095,CEDAR,8)
            self.rod((0,0,.82),(0,0,1.95),.043,HONEY)
            self.lathe(0,0,[(.59,.24,INK),(.87,.32,CEDAR),(.94,.34,BRASS)],8)
            self.star(0,-1.43,2.64,.43)

    def civic(self):
        # Retain the original load-bearing arch, treads and precisely tiling walls.
        import town
        name=self.name
        obj={'town_bridge':town.bridge,'town_stairs':town.stairs,'town_canal_wall':town.canal_wall}[name]()
        for s in (-1,1):
            self.frame(angle=0 if s==1 else pi)
            if name=='town_bridge':
                for x in (-7.54,-4.45,0,4.45,7.54):
                    h=3.5-.3*(x/8)**2
                    self.box((x,-2.82,h+.46),(.54,.56,.85),SLATE)
                    self.box((x,-2.82,h+.87),(.66,.62,.12),CAP)
                    self.lantern(x,-2.82,h+1.32,.92)
                self.disk(0,-3.23,3.58,.52,.16,BLUE)
                self.star(0,-3.29,3.58,.47)
            elif name=='town_stairs':
                self.frame()
                for t in (0,1):
                    self.box((s*1.8,5.63*(t-.5),.48+t*2.8),(.44,.42,.96),SLATE)
                    self.lantern(s*1.8,5.63*(t-.5),1.22+t*2.8,.76)
                self.rod((s*1.8,-2.87,.89),(s*1.8,2.87,3.78),.093,HONEY)
            elif s==1:
                self.disk(0,-.77,2.3,.48,.24,SLATE)
                self.star(0,-.8,2.3,.42)
        return obj

buildings={
    'town_house_blue':(4.25,3.75,6.46,4.5,0),'town_house_red':(3.6,4.3,8.3,4.4,1),
    'town_house_corner':(5.2,4.2,6.08,3.77,1),'town_house_narrow':(2.55,3.65,8.33,3.58,2),
    'bellmere_foundry':(4.29,4.66,6.52,4.07,1)}
jobs={**dict.fromkeys(buildings,'house'),'town_keep':'keep','town_clock_tower':'clock',
      'town_market_stall':'stall','bellmere_bazaar':'stall','bellmere_barn':'farm',
      'bellmere_shed':'farm','bellmere_silo':'farm','bellmere_well':'square','bellmere_fountain':'square',
      'town_bridge':'civic','town_canal_wall':'civic','town_stairs':'civic'}
if __name__ == '__main__':
    for name in ek.only_args() or jobs:
        ek.reset()
        model=Workshop(name)
        base=getattr(model,jobs[name])(*buildings.get(name,()))
        model.export(10000 if name in ('town_keep','town_clock_tower','town_bridge','bellmere_silo') else 4000,base)
