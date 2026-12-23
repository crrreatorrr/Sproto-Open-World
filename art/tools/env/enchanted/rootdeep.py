"""Lantern Hall. The door and the light-bearing side of the arch face -Y."""
import sys
from math import pi, sin, cos, tau
from pathlib import Path
from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.village import Green
from enchanted.bellmere import EMISSIVE, OAK, INK, CEDAR, HONEY, GOLD, BRASS, SAND, CAP

AMBER, LEMON, FLAME = 'fb912d', 'ffd867', 'cf5217'
AQUA, TURQUOISE = '53eed5', '09948e'
EMISSIVE.update((AMBER, LEMON, FLAME, AQUA, TURQUOISE, '7146a5', '42266e', '514182', '633791'))


class Hall(Green):
    def sweep(self, points, radii, color, sides=6):
        """Sweep a tapering stem in the plane of the arch, with depth offsets."""
        points = list(map(V, points))
        for j, (p, r) in enumerate(zip(points, radii)):
            d = points[min(j+1, len(points)-1)] - points[max(j-1, 0)]
            u = V((-d.z, 0, d.x)).normalized()
            v = d.normalized().cross(u)
            ring = [p+r*(u*cos(t*tau/sides)+v*sin(t*tau/sides)) for t in range(sides)]
            if j:
                self.skin(prev, ring, color)
            else:
                self.face(ring[::-1], color)
            prev = ring
        self.face(prev, color)

    def cap_shop(self):
        n = 10 if self.far else 24
        self.lathe(0,0,[(-.17,2.26,INK),(.36,2.24,OAK),(1.97,2.18,SAND),
                        (2.17,2.23,OAK),(3.22,1.74,SAND)],n)
        for i in range(8):
            self.frame(angle=(i+.5)*pi/4)
            if not self.far:
                self.sweep([(0,-2.24,.04),(0,-2.25,1.44),(0,-2.2,2.16),(0,-1.73,3.28)],
                           [.21,.145,.17,.115],OAK)
                for z in (.41,2.04):
                    self.box((0,-2.25,z),(.34,.36,.2),BRASS)
                    self.jewel(0,-2.43,z,.053,GOLD)
            if i not in (1, 3, 5, 7):
                continue
            self.frame(angle=i*pi/4)
            for r,y,c in [(.661,-2.29,INK),(.581,-2.32,HONEY),(.497,-2.33,AMBER)]:
                if not self.far or c==AMBER:
                    self.disk(0,y,1.27,r,.27 if c==INK else .044,c,6 if self.far else 10)
            if not self.far:
                self.disk(0,-2.335,1.27,.408,.019,LEMON,12)
                self.box((0,-2.347,1.27),(1.04,.09,.081),OAK)
                self.box((0,-2.347,1.27),(.081,.09,1.04),OAK)
        self.frame()
        self.arch(0,-2.34,.16,1.84,2.43,INK,10,.42)
        self.arch(0,-2.37,.18,1.71,2.32,HONEY,10)
        self.arch(0,-2.39,.18,1.36,2.15,OAK,10)
        if not self.far:
            for i in range(-3,4):
                x=i*.19
                top=1.65+(.68**2-(abs(x)+.094)**2)**.5
                self.box((x,-2.4,(top+.18)*.5),(.176,.032,top-.18),CEDAR if i%2 else HONEY)
            for s in (-1,1):
                self.box((s*.79,-2.414,1.14),(.35,.09,.22),BRASS)
                self.jewel(s*.79,-2.479,1.14,.065,GOLD)
            self.box((0,-2.42,2.43),(.26,.12,.34),BRASS)
            self.jewel(.32,-2.49,1.4,.096,GOLD)
            handle=[(.32+.123*cos(i*tau/10),-2.508,1.27+.143*sin(i*tau/10)) for i in range(11)]
            self.sweep(handle,[.033]*11,GOLD,4)
            for y,r,h in [(-2.27,1.04,.13),(-2.19,.85,.254)]:
                self.lathe(0,y,[(-.05,r,CAP),(h-.04,r,CAP),(h,r-.055,SAND)],12)
            self.sweep([(.83,-2.15,2.06),(1.28,-2.16,2.45),(1.61,-2.16,2.55),
                        (1.77,-2.16,2.41),(1.77,-2.16,2.2)],[.071,.065,.06,.05,.026],BRASS)
            self.lantern(1.77,-2.16,1.88,.75)
            for s in (-1,1):
                x,y=1.66*s,-1.77
                self.lathe(x,y,[(-.06,.27,OAK),(.36,.37,CEDAR),(.44,.39,BRASS)],8)
                for j in range(8):
                    a=j*tau/8
                    self.blade((x,y,.35),(x+.46*cos(a),y+.46*sin(a),.69),
                               (-.14*sin(a),.14*cos(a),.04),'458358','9ac455')
                    self.jewel(x+.24*cos(a),y+.24*sin(a),.68+.08*sin(3*a),.147,
                               'f977cb' if j%2 else 'ffb7e9')
        # Golden pleats underneath a gently asymmetric upturned lip.
        def cap(a,r,z):
            w=r/3
            return (r*cos(a)-.32*(1-w),r*sin(a),z+w*(.16*sin(4*a+.3)+.085*sin(3*a)))
        count=16 if self.far else 56
        rows=[(1.42,3.22,AMBER),(2.44,2.79,FLAME),(2.92,2.8,AMBER),
              (3,2.96,'633791'),(2.91,3.14,'42266e'),(2.56,3.36,'854ad5'),
              (1.87,3.56,'7339be'),(1.46,3.89,'512faf'),(.91,4.51,'6231b7'),(.56,4.69,'8247d9'),(.19,4.76,'a865ec')]
        for j,(r,z,c) in enumerate(rows):
            if self.far and j in (1,4,6,9):
                continue
            ring=[cap(i*tau/count,r,z+(.073*(i%2) if j==1 else 0)) for i in range(count)]
            if j:
                for i in range(count):
                    color=LEMON if j<=2 and i%2 else c
                    self.face([prev[i-1],prev[i],ring[i],ring[i-1]],color)
            prev=ring
        self.face(prev,'ad76fa')
        if self.far:
            return
        # Oval lilac flecks follow each sloping roof course.
        for j in (5,6,7,8,9):
            r,z,_=rows[j]
            u,v,_=rows[j-1]
            for k in range(6):
                a=k*tau/6+j*2.4
                size=self.random.uniform(.21,.43)
                spot=[]
                for i in range(8):
                    t=i*tau/8
                    f=.5+size*sin(t)
                    spot.append(cap(a+.19*cos(t)*size*3/(r+u),r+(u-r)*f+.015,z+(v-z)*f+.029))
                self.face(spot,'7146a5' if k%2 else '514182')

    def living_arch(self):
        # Braided roots and a luminous seam. The flat run between the feet stays open.
        line=[(-5.85,-.4),(-5.48,.88),(-4.82,1.93),(-4.63,3.05),(-4.04,4.45),
              (-3.13,5.26),(-2.01,6.17),(-.76,6.63),(.33,6.56),(1.63,6.04),
              (2.92,5.61),(3.89,4.77),(4.42,3.64),(4.88,2.48),(5.04,1.47),(5.81,-.4)]
        widths=[1.31,1.05,.8,.77,.81,.75,.71,.76,.72,.67,.71,.76,.81,.78,.95,1.37]
        self.sweep([(x,0,z) for x,z in line], widths, '734a32',6 if self.far else 10)
        if not self.far:
            for k,c in enumerate(['50334a','915431','ad7440','64412c']):
                path=[]
                for i,((x,z),w) in enumerate(zip(line,widths)):
                    t=1.04*i+k*pi/2
                    path.append((x-w*.71*cos(t)*cos(i*pi/15),w*.9*sin(t),z+.79*w*cos(t)*sin(i*pi/15)))
                self.sweep(path,[w*.37 for w in widths],c)
            for s in (-1,1):
                for i in (-1,1):
                    self.sweep([(4.81*s,0,2.63),(4.99*s,i*.55,1.32),(5.59*s,i*1.18,.49),
                                (6.88*s,i*1.88,-.1)],[.2,.39,.45,.11],OAK)
        for s in (-1,1):
            path=[(x,w*1.09*s,z+.17*sin(1.65*i)) for i,((x,z),w) in enumerate(zip(line,widths))]
            self.sweep(path,[.055+.039*sin(i*1.6) for i in range(len(path))],TURQUOISE,4)
            if not self.far:
                for i in (2,5,8,12):
                    self.sweep(path[i:i+3],[.01,.107,.021],AQUA,5)
        for x,z,d in [(-2.83,4.91,.8),(-2.31,5.21,.67),(-.4,6.17,.93),(.18,6.18,1.23),(1.23,5.8,1.45)]:
            h=z-d
            self.rod((x,0,z+.22),(x,0,h),.029,HONEY)
            self.lathe(x,0,[(h-.39,.04,LEMON),(h-.26,.147,LEMON),(h-.155,.143,AMBER),(h+.131,.022,AMBER)],5)
        for x,y,z in [(-5,-.88,1.69),(-3.18,-.65,5.52),(-2.38,-.12,6.91),
                      (4.07,-.61,4.94),(5.17,-.79,2.33),(5.97,-.66,.91)]:
            for j in range(1 if self.far else 3):
                u,v,h=x+.27*j,y-.21*j,z-.224*j
                r=.48-j*.072
                self.lathe(u,v,[(h-.32,.057,INK),(h,.087,OAK),(h+.055,r,TURQUOISE),
                                (h+.139,r*.78,'129eaf'),(h+.207,r*.32,'59ddd7')],7)

    def honeybells(self):
        for i in range(8 if self.far else 19):
            a=2.4*i
            h=.22+.17*(i%3)
            def leaf(r,z,w=0):
                return (r*cos(a)-w*sin(a),r*sin(a)+w*cos(a),z)
            if self.far:
                self.blade((0,0,.02),leaf(.78,h),leaf(0,.045,.19),'176478','308d8e')
                continue
            edge=[(0,.018,0),(.23,h*.81,.128),(.47,h+.071,.149),(.68,h+.052,.095),(.84,h-.026,0)]
            for s in (-1,1):
                for (r,z,w),(u,k,b) in zip(edge,edge[1:]):
                    pts=[leaf(r,z),leaf(u,k),leaf(u,k-.52*b,s*b),leaf(r,z-.52*w,s*w)]
                    self.face(list(dict.fromkeys(pts if s>0 else pts[::-1])),
                              ('236e7b' if s<0 else '51acac') if i%3 else ('164260' if s<0 else '2b8599'))
        for x,y,z in [(-.58,-.08,1.18),(-.13,.22,1.69),(.48,-.087,1.48)]:
            s=-1 if x<0 else 1
            self.sweep([(0,0,0),(x*.23,y,.77),(x-.27*s,y,z+.071),(x-.13*s,y,z+.129),
                        (x,y,z+.078),(x,y,z)],[.072,.04,.028,.025,.02,.035],'a34738',4)
            if self.far:
                self.jewel(x,y,z-.141,.163,AMBER)
                continue
            self.lathe(x,y,[(z-.25,.076,LEMON),(z-.16,.119,AMBER),(z,.045,FLAME),(z+.027,.029,INK)],7)
            for k in range(5):
                a=tau*k/5
                def petal(t,r,d):return (x+r*cos(a+t),y+r*sin(a+t),z-d)
                spine=[petal(0,.028,.01),petal(0,.097,.071),petal(0,.124,.177),petal(0,.197,.273)]
                for sign in (-1,1):
                    side=[spine[0],petal(sign*.67,.071,.072),petal(sign*.67,.093,.189),spine[-1]]
                    for j,c in enumerate((FLAME,AMBER,LEMON)):
                        pts=[spine[j],spine[j+1],side[j+1],side[j]]
                        self.face(list(dict.fromkeys(pts if sign>0 else pts[::-1])),c)
            for j in (-1,0,1):
                self.jewel(x+.054*j,y,z-.346-.077*sin(2*j),.026,LEMON)


if __name__=='__main__':
    for name in ek.only_args() or ['cap_shop','living_arch','honeybells']:
        for far in (False,True):
            ek.reset()
            model=Hall('rootdeep_'+name,far)
            getattr(model,name)()
            model.export(4000,far=far)
