"""Sproutvale in bloom. All dimensions are metres, +Z up and -Y forward.
The plaza origin sits under the spring. A parterre's origin is the midpoint
of the outer wall, so several copies can ring the plaza without sharing pivots.
"""
from math import tau, pi, cos, sin
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from mathutils import Vector as V
from enchanted.village import Green
from enchanted.bellmere import BRASS, GOLD, OAK, CEDAR, HONEY, DARK, GLOW

CREAM, STONE, SAND, SHADE = 'ffe5b2', 'e7c59b', 'ce9e73', '835845'
EMERALD, JADE, MOSS = '09654c', '14815e', '3a6435'
LEMON, SAFFRON, SUN = 'fff7a9', 'f3a638', 'ffd460'
LEAVES = ('2a5835', '437d2e', '73a42a', 'bbcd35')
BLOSSOM = ('a54758', 'df6572', 'ff9b94', 'ffd3bd')
STONES = ('e0ac86', 'efc598', 'e9b594', 'dca57d', 'f6d3a1', 'dbab88')


def polar(t, r, z):
    return r*cos(t), r*sin(t), z


class Garland(Green):
    def piazza(self):
        # Wedge stones. Each course has its own offset, warm underpaint
        # shows through the thin mortar joints.
        def strip(a, b, lo, hi, z, color):
            self.face([polar(a,lo,z),polar(a,hi,z),polar(b,hi,z),polar(b,lo,z)],color)

        def band(inner,outer,height,color,n=96):
            for j in range(n):
                strip(j*tau/n,(j+1)*tau/n,inner,outer,height,color)

        if self.far:
            band(1.4,7.42,.031,'bd6643',32)
            band(7.42,11.7,.029,STONE,48)
            band(7.32,7.71,.054,SUN,48)
        else:
            band(1.4,11.67,.019,'ab795c')
            for j in range(8):
                lo = 7.64+j*.49
                count=56+4*j
                for i in range(count):
                    a = tau*(i+.5*(j%2))/count
                    strip(a+.002,a+tau/count-.002,lo+.015,lo+.47,.044,self.random.choice(STONES))
            band(11.55,11.62,.052,SHADE)
            band(11.63,11.76,.049,STONE)
            band(1.5,7.26,.042,'ad4f35')
            for i in range(48):
                a=i*tau/48
                strip(a+.003,a+tau/48-.003,5.47,7.20,.054,self.random.choice(('b95a3b','c46240','d8794d')))
            for r,w,col in [(4.94,.39,'e29654'),(5.33,.14,LEMON),(7.12,.1,BRASS),
                            (7.22,.13,SUN),(7.35,.22,'934327'),(7.57,.10,CREAM)]:
                band(r,r+w,.067,col)
        # Two-tone leaf inlays and little lozenges, alternating like compass points.
        for i in range(16):
            t=i*tau/16
            a,b=polar(t,5.36,.086),polar(t,7.09,.086)
            for s,col in ((1,LEMON),(-1,SAFFRON)):
                mid=[polar(t+s*w,r,.086) for w,r in ((.066,5.68),(.093,6.13),(.067,6.66))]
                row=[a,*mid,b] if s<0 else [a,*mid,b][::-1]
                self.face(row,col)
            if self.far:
                continue
            t+=pi/16
            self.face([polar(t,6.28,.083),polar(t-.046,6.7,.083),
                       polar(t,7.07,.083),polar(t+.046,6.7,.083)],SUN)

    def walk(self):
        # Paving module, centred at ground level. The ends meet at 2.8 m.
        self.face([(-1.8,-1.4,.015),(1.8,-1.4,.015),(1.8,1.4,.015),(-1.8,1.4,.015)],STONE if self.far else 'ab856b')
        if not self.far:
            for j in range(5):
                y=-1.4+j*.56
                row=[-1.64,-.82,0,.82,1.64] if j%2 else [-1.64,-1.22,-.41,.41,1.22,1.64]
                for a,b in zip(row,row[1:]):
                    self.face([(a+.016,y+.014,.042),(b-.014,y+.014,.042),(b-.014,y+.544,.042),
                               (a+.016,y+.544,.042)],self.random.choice(STONES))
        for side in (-1,1):
            self.box((side*1.73,0,.021),(.15,2.78,.088),CREAM)

    def lamp(self,x,y,scale):
        def point(z):return (x,y,z*scale)
        def box(z,w,h,c):self.box(point(z),(w*scale,w*scale,h*scale),c)
        if self.far:
            box(.63,.8,1.3,STONE)
            box(1.37,1,.16,BRASS)
            self.lantern(x,y,2.06*scale,scale*1.44)
            return
        for z,w,h,c in [(.07,1.08,.20,SAND),(.24,1,.16,CREAM),(.74,.83,.94,STONE),
                        (1.23,.92,.12,SAND),(1.34,1.01,.12,CREAM),(1.44,.92,.08,BRASS)]:
            box(z,w,h,c)
        self.lathe(x,y,[(scale*z,r*scale,c) for z,r,c in
            [(1.46,.35,DARK),(1.56,.33,BRASS),(1.68,.21,HONEY),(1.83,.21,OAK),
             (1.92,.33,GOLD),(2.58,.47,GLOW),(2.65,.51,OAK),(2.71,.54,BRASS),
             (3.02,.14,'813a21'),(3.1,.11,GOLD)]],8)
        self.jewel(x,y,3.16*scale,.128*scale,SUN)
        for i in range(8):
            a=i*tau/8
            def edge(r,z):return (x+scale*r*cos(a),y+scale*r*sin(a),scale*z)
            self.rod(edge(.33,1.91),edge(.475,2.62),.03*scale,DARK)
            self.rod(edge(.54,2.7),edge(.13,3.03),.018*scale,GOLD,3)

    def standard(self):
        self.lamp(0,0,1.25)
        self.rod((.52,0,.06),(.52,0,3.33),.075,OAK,6)
        self.rod((.43,0,3.1),(2.31,0,3.1),.071,GOLD,6)
        self.jewel(2.32,0,3.1,.145,SAFFRON)
        self.jewel(.52,0,3.35,.117,BRASS)
        # Mirrored embroidery on both sides of a pennon with a central point.
        for side in (-1,1):
            def panel(x,z,y=0):
                return (1.45+x*side,y*side,z)
            for inset,col,offset in [(0,GOLD,.01),(.077,EMERALD,.033)]:
                a=.69-inset
                self.face([panel(-a,3,offset),panel(a,3,offset),panel(a,1.37+inset,offset),
                           panel(0,.87+inset,offset),panel(-a,1.37+inset,offset)],col)
            for s in (-1,1):
                x=1.45+s*.47
                self.rod((x,0,2.88),(x,0,3.16),.065,HONEY)
                leaf=[panel(0,1.98,.058),panel(.08*s,2.26,.058),panel(.32*s,2.46,.058),
                      panel(.5*s,2.5,.058),panel(.44*s,2.28,.058),panel(.29*s,2.06,.058)]
                if s<0:leaf.reverse()
                self.face(leaf,LEMON)
            self.rod(panel(0,1.46,.065),panel(0,2.1,.065),.046,SUN)
        if not self.far:
            for s in (-1,1):
                self.disk(0,.53*s,1,.334,.045,SAND,10)
                self.disk(0,.548*s,1,.271,.033,CREAM,10)
                for u in (-1,1):
                    self.blade((0,.59*s,.96),(.2*u,.59*s,1.13),(-.043,.005,.073*u),GOLD,BRASS)

    def flower(self,x,y,z,r,color):
        if self.far:
            self.jewel(x,y,z,r,color)
            return
        for k in range(5):
            a=tau*k/5
            self.face([(x+cos(a+t)*r*f, y+sin(a+t)*r*f,z+dz*r)
                       for t,f,dz in [(0,0,0),(-.61,.70,.27),(0,1,.37),(.61,.70,.27)]],color)
        self.jewel(x,y,z+.072*r,r*.32,SAFFRON)

    def bed(self):
        # The walk is on the concave side. Recess the soil behind the cap.
        R=10.1
        def p(a,d,h):return ((R+d)*sin(a),(R+d)*cos(a)-R,h)
        n=6 if self.far else 13
        layers=[(-.52,-.18),(-.52,.56),(.52,.56),(.52,-.18)] if self.far else [
            (-.51,-.16),(-.51,.13),(-.43,.18),(-.43,.44),(-.5,.46),
            (-.51,.55),(-.46,.61),(-.35,.61),(-.33,.54),(.33,.54),
            (.35,.61),(.46,.61),(.51,.55),(.5,.46),(.43,.44),(.43,.18),(.51,.13),(.51,-.16)]
        for i in range(n):
            start=-.25+.5*i/n
            end=start+.5/n
            for j,((d,h),(r,k)) in enumerate(zip(layers,layers[1:])):
                col=(STONE,LEAVES[1],STONE)[j] if self.far else (
                    SHADE,BRASS,(SAND,STONE)[i%2],GOLD,CREAM,STONE,CREAM,GOLD,MOSS,
                    GOLD,CREAM,STONE,CREAM,BRASS,STONE,BRASS,SHADE)[j]
                self.face([p(start,d,h),p(end,d,h),p(end,r,k),p(start,r,k)],col)
        for sign in (-1,1):
            x,y,_=p(.272*sign,0,0)
            self.lamp(x,y,.8)
        for i in range(19):
            t=(i-9)*.026
            x,y,_=p(t,0,0)
            self.jewel(x,y,.66,.34,self.random.choice(LEAVES[0:3]))
            for j in range(1 if self.far else 3):
                w=t+self.random.uniform(-.012,.012)
                u,v,_=p(w,(j-1)*.255 if not self.far else 0,0)
                h=self.random.uniform(.81,1.04)
                col=self.random.choice(['fffbea','ffeeaf','fff8de','ffe131','fb9330','f45636'])
                if not self.far:
                    self.blade((x,y,.54),(u+.13,v-.18,h),(-.13,.01,.05),LEAVES[1],LEAVES[3])
                self.flower(u,v,h,.191 if self.far else self.random.uniform(.12,.187),col)

    def orchard(self, blossom):
        # Branch tips carry layered crowns and alternating sprays. A low
        # clear trunk keeps the loops round the green visible to the player.
        rng=self.random
        self.lathe(0,0,[(-.19,.79,SHADE),(.32,.52,DARK),(1,.32,OAK),(2.4,.28,CEDAR),(4.8,.12,HONEY)],7)
        for i in range(5):
            a=i*tau/5
            self.rod((0,0,.58),polar(a,1.24,-.026),.32,OAK,5,.07)
        palette=BLOSSOM if blossom else LEAVES
        for i in range(8):
            a=i*2.4
            x,y,z=polar(a,1.79 if i<5 else (.96 if i<7 else 0),3.76+.245*i+(.65 if i==7 else 0))
            self.rod((0,0,1.21+.3*i),(x*.68,y*.68,z-.66),.215,OAK,5,.154)
            self.rod((x*.68,y*.68,z-.66),(x,y,z+.14),.156,CEDAR,5,.075)
            # Asymmetric crowns with staggered rings and tufts growing
            # along the local surface normal, including under the canopy.
            center=V((x,y,z))
            n=6 if self.far else 10
            phase=a+rng.uniform(-.3,.3)
            def direction(t,f):
                return V((cos(t)*cos(f),sin(t)*cos(f),sin(f)))
            def surface(t,f):
                d=direction(t,f)
                d.z*=.78
                return center+d*(1.67+.09*cos(3*t+f)+.12*sin(5*t+2*f))
            levels=[-1.36,-.25,.65,1.37] if self.far else [-1.41,-.82,-.27,.21,.71,1.18]
            for j,f in enumerate(levels):
                ring=[surface(phase+(k+.36*(j%2))*tau/n,f+rng.uniform(-.14,.14)) for k in range(n)]
                if j==0:
                    self.face(ring[::-1],palette[0])
                else:
                    for k in range(n):
                        p,q,r,s=last[k-1],last[k],ring[k],ring[k-1]
                        tone=round(j*3/(len(levels)-1))
                        self.face([p,q,r],palette[max(0,tone-rng.randrange(2))])
                        self.face([p,r,s],palette[tone])
                last=ring
            self.face(ring,palette[-1])
            for j in range(5 if self.far else 30):
                t=phase+2.4*j
                f=rng.uniform(-.65,1.24)
                normal=direction(t,f)
                tangent=V((-sin(t),cos(t),0))
                across=normal.cross(tangent)
                p=surface(t,f)
                if not self.far:
                    for sign in (-1,1):
                        tip=p+.38*normal-.31*across+sign*.28*tangent
                        base=p-.29*normal+.52*across
                        mid=p+.32*normal+sign*.18*tangent
                        tone=1+int(f>.1)
                        self.face([base,mid-.29*tangent,tip],palette[tone])
                        self.face([base,tip,mid+.29*tangent],palette[tone+1])
                if blossom and (self.far or j%2==0):
                    col=rng.choice(('ffe1d1','fff4e8','ffaaa5','ffedf2'))
                    if self.far:
                        self.jewel(*p,.34,col)
                        continue
                    o=p+normal*.31
                    for k in range(5):
                        def petal(da,r):
                            th=t+k*tau/5+da
                            return o+r*(cos(th)*tangent+sin(th)*across+.34*normal)
                        self.face([o,petal(-.56,.23),petal(0,.34),petal(.56,.23)],col)
                    self.face([o+.06*normal+.105*(cos(th)*tangent+sin(th)*across)
                               for th in (0,1.57,3.14,4.71)],SAFFRON)
                elif not blossom and (self.far or j%5==0):
                    p+=.29*normal-V((0,0,.1))
                    color=rng.choice(('ef2832','e60e19','f94d2f'))
                    if self.far:
                        self.jewel(*p,.25,color)
                    else:
                        u,v,h=p
                        self.lathe(u,v,[(h-.22,.089,color),(h-.09,.228,color),
                                        (h+.125,.23,color),(h+.188,.115,'ff7136')],4,t)
                        self.blade((u,v,h+.19),(u+.3,v+.1,h+.29),(-.06,.095,.04),MOSS,LEAVES[3])


    def produce(self):
        # A raised timber-framed bed in three rows, the first visible
        # across the green. Low crops have no solid collider.
        self.box((0,0,.065),(4.35,4.58,.19),'71472c')
        for sign in (-1,1):
            self.box((2.17*sign,0,.148),(.19,4.72,.30),HONEY)
            self.box((0,2.29*sign,.148),(4.4,.16,.30),CEDAR)
        for j in range(4):
            for i in range(4):
                x=(i-1.5)*1.02
                y=(j-1.5)*1.1
                self.jewel(x,y,.47,.58,LEAVES[1])
                if not self.far:
                    for k in range(7):
                        th=k*tau/7+j
                        self.blade((x,y,.26),(x+.65*cos(th),y+.65*sin(th),.72+.13*sin(k*2)),
                                   (-.27*sin(th),.27*cos(th),.084),LEAVES[k%3],LEAVES[3])
                if i<2:
                    self.jewel(x,y,.83,.35,'a0be40')
                else:
                    for w in (-1,1):
                        self.fruit(x+w*.2,y+w*.11,.84,.262,'f57c16' if i==3 else 'ec3615')

if __name__ == '__main__':
    for name in ek.only_args() or ['piazza','walk','standard','bed','blossom','apple','produce']:
        for far in (False,True):
            ek.reset()
            m=Garland('sprout_'+name,far)
            if name in ('apple','blossom'):
                m.orchard(name=='blossom')
            else:
                getattr(m,name)()
            m.export(4000,far=far)
