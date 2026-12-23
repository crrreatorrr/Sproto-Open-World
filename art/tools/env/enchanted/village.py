"""Sprout Hollow's harvest stall and spring well. Blender metres, front -Y."""
import sys
from math import pi, sin, cos, tau
from pathlib import Path

from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.bellmere import Workshop, GOLD, BRASS, OAK, CEDAR, HONEY

BARK, MAPLE, END = '643b25', 'bd7542', 'e5a55e'
RED, YELLOW, GREEN, LEAF = 'd84320', 'efa838', '5c862e', 'aac244'
CANVAS, STRIPE = 'ffdfa6', 'ea6c31'
STONES = ('b6a395','d5c3aa','a59791','cbb69a','b2a598')
SIGNS = (-1,1)


class Green(Workshop):
    def __init__(self, name, far):
        super().__init__(name)
        self.frame()
        self.far = far

    def blade(self, a, b, wide, c, highlight):
        a, b, w = V(a), V(b), V(wide)
        mid = (a+b)*.5
        ridge = mid + w.cross(b-a).normalized()*(w.length*.38)
        ring = [a, mid+w, b, mid-w]
        for j in range(4):
            self.face([ring[j-1], ring[j], ridge], c if j in (1,2) else highlight)

    def crest(self, z, scale=1):
        x = .22*scale
        if self.far:
            self.rod((0,0,z-.083),(0,0,z+.103),.056,BRASS)
        else:
            self.lathe(0,0,[(z-.065,.115,BRASS),(z+.036,.108,GOLD),
                            (z+.073,.065,BRASS)], 8)
            self.rod((0,0,z),(0,0,z+.133),.035,BRASS,5)
        for s in SIGNS:
            if self.far:
                self.blade((0,0,z+.064),(x*s,0,z+.064+x*.88),(-.212*x*s,0,.35*x),BRASS,GOLD)
                continue
            def sprig(u,v,ridge=0):
                return (u*x*s, ridge*x, z+.064+v*x)
            tip=sprig(1,.88)
            mid=sprig(.45,.50,-.17)
            ring=[sprig(0,0),sprig(.23,.50),sprig(.47,.73),sprig(.81,.79),
                  tip,sprig(.88,.51),sprig(.62,.27),sprig(.26,.19)]
            for j in range(8):
                face=[ring[j-1],ring[j],mid]
                self.face(face if s<0 else face[::-1],GOLD if 1<=j<=4 else BRASS)

    def daisies(self, x, y, z, w, count):
        for i in range(count):
            u = x+w*((i+.5)/count-.5)
            h = z + self.random.uniform(-.035,.035)
            for s in SIGNS:
                self.blade((u,y,h),(u+s*.136,y-.065,h+.094),(.025,0,-s*.051),
                           GREEN,self.random.choice([LEAF,'83a035']))
                self.blade((u,y,h),(u+s*.086,y-.074,h-.145),(.048,0,s*.03),
                           '49712b','72912d')
            # Each petal is a broad, folded white plane around the saffron eye.
            for k in range(6):
                t=k*tau/6
                self.face([(u+r*cos(t+b), y-.087+d, h+.025+r*sin(t+b))
                           for r,b,d in [(0,0,0),(.048,-.5,-.007),(.072,0,-.022),(.048,.5,-.007)]],
                          'fff4cd' if k%2 else 'fffdf1')
            self.disk(u,y-.103,h+.025,.022,.017,YELLOW,5)

    def fruit(self, x, y, z, r, c, pear=False, sign=False):
        if self.far:
            self.jewel(x,y,z,r,c)
            return
        # A tapered shoulder for pears and a shallow dimple around the apple stem.
        profile = [(-.8,.45),(-.27,1),(.5,.62 if pear else .96),
                   (1.09 if pear else .82,.32 if pear else .53)]
        self.lathe(x,y,[(z+h*r,w*r,c) for h,w in profile],12 if sign else 6)
        if sign:
            self.rod((x,y,z+r*.7),(x-.063,y,z+r*1.32),.023,BARK,5)
            self.blade((x-.021,y-.009,z+r*1.05),(x+.203,y-.013,z+r*1.42),
                       (-.024,0,.064),GREEN,LEAF)
            self.blade((x-r*.7,y-r*.7,z+r*.22),(x-r*.4,y-r*.78,z+r*.72),
                       (-r*.13,0,r*.10),'ffac4d','ffe685')

    def stall(self):
        # Boarded counter, a carved front frame and stone feet.
        self.box((0,-.38,.47),(2.38,.74,.88),OAK)
        self.box((0,-.377,.94),(2.69,.939,.12),MAPLE)
        for s in SIGNS:
            self.box((s*1.19,.595,1.35),(.145,.145,2.70),CEDAR)
            self.box((s*1.19,-.625,1.11),(.14,.14,2.22),CEDAR)
            if self.far:
                continue
            for y in (.595,-.625):
                self.box((s*1.19,y,.11),(.245,.244,.22),STONES[0])
                self.box((s*1.19,y,.217),(.208,.209,.055),BRASS)
                self.box((s*1.19,y,1.93),(.19,.19,.114),BRASS)
            self.rod((s*1.19,.595,1.77),(s*1.19,-.18,2.31),.071,MAPLE)
            self.rod((s*1.19,-.625,1.71),(s*.84,-.625,2.145),.065,MAPLE)
            self.box((s*1.126,-.774,.48),(.128,.122,.852),CEDAR)
            for y in (-.401,-.113):
                self.box((s*1.184,y,.527),(.09,.258,.714),MAPLE)
        if not self.far:
            for i in range(10):
                self.box((.22*(i-4.5),-.762,.47),(.209,.042,.712),
                         self.random.choice([CEDAR,MAPLE,HONEY]))
            for z in (.091,.82):
                self.box((0,-.791,z),(2.43,.098,.109),MAPLE)
            self.rod((-.693,-.81,.141),(.282,-.81,.811),.073,HONEY)
            for s in SIGNS:
                self.box((0,.012,.48+s*.348),(2.375,.09,.087),CEDAR)
                self.rod((0,.015,.825),(s*.697,.015,.127),.059,MAPLE)
                for h in (.102,.792):
                    self.disk(s*1.123,-.845,h,.031,.023,BRASS,6)
            # Vegetable seller's towel lies over the fascia.
            for color,x0,x1 in [(CANVAS,.36,.414),('ca5232',.414,.438),(CANVAS,.438,.704),
                               ('ca5232',.704,.728),(CANVAS,.728,.784)]:
                path=[(-.452,1.007),(-.862,1.007),(-.87,.613),(-.872,.587),(-.869,.533)]
                for i,((y,z),(yy,zz)) in enumerate(zip(path,path[1:])):
                    self.face([(x0,y,z),(x0,yy,zz),(x1,yy,zz),(x1,y,z)],
                              'cb5937' if i==2 else color)

        # Bent sailcloth, pulled tight over two rails and cut into nine scallops.
        for y,z in ((-.819,2.192),(.587,2.674)):
            self.rod((-1.424,y,z),(1.424,y,z),.078,OAK,5 if self.far else 8)
            if not self.far:
                for s in SIGNS:
                    self.rod((s*1.28,y,z),(s*1.34,y,z),.099,BRASS,8)
                    self.rod((s*1.358,y,z),(s*1.459,y,z),.102,HONEY,8,.066)
        for i in range(9):
            a,b = (i-4.5)*.304,(i-3.5)*.304
            c = STRIPE if i%2==0 else CANVAS
            def edge(t):
                return [(x,-.904+1.507*t,2.284+.508*t-.13*sin(pi*t)) for x in (a,b)]
            segments=1 if self.far else 6
            for k in range(segments):
                self.face(edge(k/segments)+edge((k+1)/segments)[::-1], c)
            if self.far:
                self.face([(a,-.904,2.284),((a+b)/2,-.926,2.015),(b,-.904,2.284)],c)
                continue
            self.face(edge(1)+[(b,.795,2.46),(a,.795,2.46)],c)
            for j in range(6):
                def hem(k,t):
                    return ((a+b)*.5-.152*cos(k*pi/6),-.919-.011*t,2.138-.136*sin(k*pi/6)+.031*t)
                def top(k):
                    return ((a+b)*.5-.152*cos(k*pi/6),-.904,2.284)
                self.face([top(j),hem(j,1),hem(j+1,1),top(j+1)],c)
                self.face([hem(j,1),hem(j,0),hem(j+1,0),hem(j+1,1)],END if i%2==0 else 'fff1c3')
        self.frame((0,.57,0))
        self.crest(2.75,1.37)
        self.frame()
        if not self.far:
            self.rod((1.19,-.625,1.956),(1.662,-.625,2.032),.048,OAK,6)
            self.disk(1.653,-.695,2.033,.072,.138,HONEY,8)
            self.rod((1.501,-.625,2.022),(1.501,-.625,1.777),.019,BRASS,5)
            self.fruit(1.545,-.625,1.548,.204,'df441e',sign=True)
            self.rod((-.921,-.47,1.931),(-.921,-.47,2.225),.015,BRASS)
            self.lantern(-.921,-.47,1.749,.43)
            self.box((-.734,-.817,.945),(.678,.18,.13),OAK)
            self.daisies(-.734,-.842,1.056,.641,5)

        # Three wicker produce tubs. Fruits are grouped with a clear colour break.
        for j,colors in enumerate((('d64121','eb5821'),('f8bb45','eb9222'),('729332','90b040'))):
            x=(j-1)*.717
            if self.far:
                self.rod((x,-.43,1),(x,-.43,1.249),.263,HONEY,5,.316)
                for i in SIGNS:
                    self.fruit(x+i*.14,-.43,1.236,.17,colors[0])
                continue
            self.lathe(x,-.444,[(1,.246,BARK),(1.049,.252,HONEY),(1.198,.301,CEDAR),
                                  (1.208,.315,GOLD),(1.24,.312,HONEY),(1.247,.259,BARK)],10)
            for i in range(6):
                t=i*tau/6
                self.fruit(x+.184*cos(t),-.444+.184*sin(t),1.29,.102,colors[i%2],j==1)
            for i in range(3):
                t=i*tau/3+1.1
                self.fruit(x+.096*cos(t),-.444+.096*sin(t),1.427,.096,colors[(i+1)%2],j==1)
            for s in SIGNS:
                self.blade((x+s*.066,-.49,1.45),(x+s*.178,-.49,1.585),(-s*.03,0,.044),GREEN,LEAF)
                self.rod((x+s*.065,-.5,1.487),(x+s*.05,-.49,1.562),.012,OAK)
            for i in range(6):
                t=pi+(i+.5)*pi/6
                self.rod((x+.253*cos(t),-.444+.253*sin(t),1.046),
                         (x+.301*cos(t),-.444+.301*sin(t),1.205),.012,HONEY)

    def well(self):
        if self.far:
            def ring(radius,z):
                return [(radius*cos(tau*i/10),radius*sin(tau*i/10),z) for i in range(10)]
            self.skin(ring(1.392,0),ring(1.392,.947),STONES[0])
            self.skin(ring(1.486,.942),ring(1.486,1.117),STONES[1])
            self.skin(ring(1.486,1.117),ring(1.033,1.117),STONES[3])
            self.skin(ring(1.033,1.117),ring(1.033,.844),STONES[0])
            self.face(ring(1.033,.844),'389d96')
        else:
            # Splayed stones, wider at the foot. The open shaft shows the inner wall.
            for j in range(4):
                count = 12 if j!=3 else 16
                z0 = (0,.276,.562,.848)[j]
                z1 = (.274,.56,.846,1.104)[j]
                for k in range(count):
                    a = tau*(k+.5*(j%2))/count
                    b = a+tau/count
                    outer=(1.477,1.39,1.36,1.478)[j]+self.random.uniform(-.021,.021)
                    paint=self.random.choice(STONES if j<3 else ('d2bba0','dfc8ac','ebd5b4'))
                    def course(z,d,r,inner=1.072):
                        return [(w*cos(t),w*sin(t),z) for w,t in
                                [(inner,a+d),(r,a+d),(r,b-d),(inner,b-d)]]
                    rings=[course(z0,.006,outer-.012),course(z1-.04,.003,outer),
                           course(z1,.015,outer-.043,1.114)]
                    self.face(rings[0][::-1],paint)
                    self.skin(rings[0],rings[1],paint)
                    self.skin(rings[1],rings[2],paint)
                    self.face(rings[2],paint)
            self.lathe(0,0,[(.076,1.13,'1e676c'),(.793,1.12,'32878c'),(.814,.976,'5ac5bc')],20)
            for i in range(9):
                a=i*.841
                r=.29+i*.078
                self.face([(d*cos(t),d*sin(t),.816)
                           for d,t in [(r,a),(r+.027,a+.43),(r,a+.79),(r-.022,a+.37)]],'aaf0ce')
            for s in SIGNS:
                self.daisies(s*.859,-1.157,.273,.476,4)
                for j in range(7):
                    t=j*pi/6
                    self.blade((s*1.18,-.89,.024),
                               (s*(1.29+.3*cos(t)),-1.097,.168+.324*sin(t)),
                               (.051,.052,.009),GREEN,'809a38')
                    self.jewel(s*(1.048+.071*j),-.947,.093,.093,STONES[j%5])
        for s in SIGNS:
            self.box((s*1.189,0,1.851),(.247,.261,1.646),OAK)
            if not self.far:
                self.box((s*1.189,0,1.172),(.315,.311,.13),MAPLE)
                self.box((s*1.189,0,1.262),(.283,.284,.046),BRASS)
                self.box((s*1.189,0,2.51),(.342,.349,.163),MAPLE)
                self.disk(s*1.189,-.182,2.501,.044,.023,GOLD,6)
                for t in SIGNS:
                    self.rod((s*1.189,0,2.147),(s*1.189,t*.611,2.611),.111,CEDAR)
            self.box((s*1.189,0,2.632),(.172,1.748,.14),CEDAR)
        self.rod((-1.404,0,1.946),(1.458,0,1.946),.109,CEDAR,5 if self.far else 10)
        if not self.far:
            for s in SIGNS:
                self.rod((s*1.313,0,1.946),(s*1.408,0,1.946),.152,BRASS,8)
                self.rod((s*.273,0,1.946),(s*.318,0,1.946),.177,MAPLE,10)
            self.rod((1.426,0,1.946),(1.426,.06,1.564),.071,BRASS)
            self.rod((1.399,.06,1.564),(1.661,.06,1.564),.064,OAK,8)
            # Closely wound hemp wraps, each tilted slightly along the windlass.
            for j in range(8):
                x=(j-3.5)*.071
                self.rod((x-.036,-.003,1.933),(x+.036,.003,1.959),.156,
                         ('d89950','f5c474')[j%2],10)
        self.rod((0,-.092,1.955),(0,-.128,1.479 if self.far else 1.634),.028,'d89f57')
        if self.far:
            self.rod((0,-.128,1.127),(0,-.128,1.499),.186,MAPLE,6,.236)
        else:
            for s in SIGNS:
                self.rod((0,-.128,1.641),(s*.205,-.128,1.386),.02,BARK)
            self.lathe(0,-.128,[(1.062,.172,BARK),(1.091,.171,GOLD),(1.323,.206,MAPLE),
                                 (1.334,.218,BRASS),(1.395,.216,GOLD),(1.399,.176,BARK),
                                 (1.348,.169,OAK)],10)
            self.face([(.172*cos(i*tau/10),-.128+.172*sin(i*tau/10),1.352) for i in range(10)],'4dacae')
        self.canopy()
        self.crest(3.512,1.48)

    def canopy(self):
        for side in SIGNS:
            def point(t,v,raise_by=0):
                return (side*t*1.635,.969*v,2.633+.794*max(0,1-t)**1.6+.092*abs(v)**3*(1-t)+raise_by)
            def patch(points,c):
                self.face(points if side>0 else points[::-1],c)
            if self.far:
                for j in range(3):
                    t0,t1=j/3,(j+1)/3
                    patch([point(t0,-1),point(t1,-1),point(t1,1),point(t0,1)],('90ae3b','689838','507937')[j])
                continue
            for j in range(5):
                t0,t1=j/5,(j+1)/5
                for v0,v1 in ((-1,-.6),(-.6,.6),(.6,1)):
                    patch([point(t0,v0,-.028),point(t1,v0,-.028),point(t1,v1,-.028),point(t0,v1,-.028)],'486b2e')
                for v in SIGNS:
                    self.rod(point(t0,v,-.074),point(t1,v,-.074),.122,MAPLE)
            for j in range(4):
                # Overlapping leaf-shaped tiles with a folded midrib.
                for i in range(5):
                    a,b=(i-2.5)*.4,(i-1.5)*.4
                    m=(a+b)/2
                    u=j*.24
                    color=self.random.choice(['618c32','869f32','95b132','739431'])
                    l,r=point(u,a,.034),point(u,b,.034)
                    left,right=point(u+.26,a,.114),point(u+.26,b,.114)
                    top=point(u,m,.064)
                    tip=point(u+.304,m,.104)
                    crest=point(u+.23,m,.159)
                    patch([l,left,crest,top],color)
                    patch([top,crest,right,r],color)
                    patch([left,tip,crest],'9db638')
                    patch([crest,tip,right],color)
                    patch([left,point(u+.26,a,.026),point(u+.304,m,.03),tip],'4a742d')
                    patch([tip,point(u+.304,m,.03),point(u+.26,b,.026),right],'5d8133')
                    # Adjacent tiles share one seam along the inner cuts.
                    for v,p,q in ((a,l,left),(b,r,right)):
                        if v == a and i > 0:
                            continue
                        patch([p,point(u,v,-.034),point(u+.26,v,-.034),q],'4f7428')
            for v in SIGNS:
                # Forked braces meet the ridge under both gables.
                self.rod((side*1.19,v*.696,2.553),(side*.373,v*.696,3.037),.09,OAK)
                self.rod((side*.373,v*.696,3.037),(0,v*.696,3.327),.091,OAK)
        self.rod((0,-1.07,3.503),(0,1.07,3.503),.104,'87a939',6)
        if not self.far:
            for v in SIGNS:
                def scroll(i,d,t):
                    angle=i*tau/13
                    r=.202-(i-3)*.011+d*.052
                    return (r*cos(angle),v*(1.079+t*.048),3.392+r*sin(angle))
                for i in range(3,16):
                    for t in SIGNS:
                        self.face([scroll(i,-1,t),scroll(i,1,t),scroll(i+1,1,t),scroll(i+1,-1,t)],
                                  'b6c83d' if t==1 else '6c8a41')
                        self.face([scroll(i,t,-1),scroll(i,t,1),scroll(i+1,t,1),scroll(i+1,t,-1)],
                                  '93aa32' if t==1 else '51732e')


if __name__ == '__main__':
    for key in ek.only_args() or ('sprout_stall','sprout_well'):
        for distant in (False,True):
            ek.reset()
            design=Green(key,distant)
            {'sprout_stall':design.stall, 'sprout_well':design.well}[key]()
            design.export(4000,far=distant)
