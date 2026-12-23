"""The orchard keeper's cottage and the harvest barn of Sprout Hollow.

Run in background Blender, optionally with -- sprout_cottage or -- sprout_barn.
Model dimensions follow the original shed and barn footprints, in metres.
"""
from math import pi, tau, sin, cos, sqrt
from pathlib import Path
import sys

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.bellmere import Workshop, HONEY, OAK, CEDAR, PANE, GOLD, BRASS, MILK

BARK, BROWN, LARCH = '663f27', '895029', 'bb7942'
IVORY, ROCK, DRESS = 'f3d597', 'a99984', 'd3b58d'
RED, RUBY, TANGERINE = 'ae3c29', 'c94b31', 'df6b3c'
GREEN, MOSS = '496637', '819844'
FOLIAGE = ['70932d', '889f38', '5f7f33', '9bac39', '78923e']
STRAW = ['d59237', 'e4a23f', 'f3b852', 'dfa84c', 'cf8b3d']
SUN, SHADE = 'f8cc68', '975922'
SIDES = (-1, 1)


class Homestead(Workshop):
    def __init__(self, name, far):
        super().__init__(name)
        self.frame()
        self.far = far

    def quad(self, x, y, z, w, h, color):
        self.face([(x+dx*w, y, z+dz*h) for dx,dz in [(-.5,0),(.5,0),(.5,1),(-.5,1)]], color)

    def band(self, x, y, z, r, width, color, start=0, stop=tau, segments=12):
        def at(i, rad):
            a = start + (stop-start)*i/segments
            return (x+cos(a)*rad, y, z+sin(a)*rad)
        for i in range(segments):
            self.face([at(i,r), at(i+1,r), at(i+1,r-width), at(i,r-width)], color)

    def trim(self, points, width, color):
        # A single swept moulding with shared joints follows the eaves.
        prev = None
        for i,p in enumerate(points):
            a = Vector(points[max(0,i-1)])
            b = Vector(points[min(i+1,len(points)-1)])
            d = (b-a).normalized()
            n = Vector((-d.z,0,d.x))
            ring = [Vector(p)+width*(n*cos(tau*j/5)+Vector((0,-sin(tau*j/5),0))) for j in range(5)]
            if prev:
                self.skin(prev, ring, color)
            else:
                self.face(ring[::-1],color)
            prev = ring
        self.face(prev,color)

    def sprout(self, x, y, z, scale):
        if not self.far:
            self.lathe(x,y,[(z+scale*h,r*scale,c) for h,r,c in [
                (-.08,.17,BROWN),(.08,.22,BRASS),(.14,.17,GOLD),(.2,.09,BRASS)]],7)
        self.rod((x,y,z),(x,y,z+.45*scale),.047*scale,BRASS)
        for s in SIDES:
            def point(u,v,d=0):
                return (x+scale*u*s,y+scale*d,z+scale*v)
            ring=[point(.0,.34),point(.30,.32),point(.52,.48),point(.69,.82),
                  point(.27,.75),point(.10,.60)]
            for i in range(len(ring)):
                pts = [ring[i-1],ring[i],point(.31,.54,-.116)]
                self.face(pts if s>0 else pts[::-1], GOLD if i in (0,4,5) else BRASS)
                if not self.far:
                    pts = [ring[i],ring[i-1],point(.31,.54,.116)]
                    self.face(pts if s>0 else pts[::-1], BRASS if i in (0,4,5) else GOLD)

    def window(self,x,y,z,s,shutters=False):
        if self.far:
            self.arch(x,y-.04,z,1.11*s,1.51*s,PANE,4)
            self.quad(x,y-.063,z,.083*s,1.48*s,BROWN)
            self.quad(x,y-.068,z+.72*s,1.16*s,.12*s,BROWN)
            return
        self.arch(x,y-.048,z-.04,1.38*s,1.74*s,BARK,7,.07)
        self.arch(x,y-.061,z,1.21*s,1.61*s,LARCH)
        self.arch(x,y-.078,z+.03,1.058*s,1.48*s,PANE)
        self.quad(x,y-.094,z,.066*s,1.54*s,BROWN)
        self.quad(x,y-.097,z+.65*s,1.13*s,.085*s,BROWN)
        for side in SIDES:
            for h in (.16,1.25):
                self.ribbon((x,y-.104,z+h*s), (x+.51*side*s,y-.104,z+.65*s),.047*s,OAK)
            if shutters:
                u=x+.849*side*s
                self.box((u,y-.091,z+.64*s),(.391*s,.129*s,1.31*s),RUBY)
                self.face([(u+side*a*s,y-.16,z+b*s) for a,b in [
                    (-.196,1.28),(.196,1.28),(.196,1.36),(.02,1.53),(-.196,1.59)]],RUBY)
                for t in (.22,1.14):
                    self.quad(u,y-.169,z+t*s,.41*s,.087*s,BRASS)
        self.box((x,y-.11,z-.061*s),(1.48*s,.33*s,.132*s),LARCH)

    def ribbon(self,p,q,width,color):
        # Decorative trim sits flush against the face of the wall.
        a,b=Vector(p),Vector(q)
        delta=b-a
        off=Vector((-delta.z,0,delta.x)).normalized()*width*.5
        self.face([a-off,b-off,b+off,a+off],color)

    def daisies(self,x,y,z,s):
        self.box((x,y,z-.109*s),(1.48*s,.44*s,.292*s),BROWN)
        self.box((x,y,z-.012*s),(1.54*s,.47*s,.091*s),LARCH)
        for i in range(5 if s>1.5 else 7):
            a=x+((i-2)*.292 if s>1.5 else (i-3)*.213)*s
            h=z+self.random.uniform(.05,.22)*s
            self.jewel(a,y-.13*s,h,.213*s,self.random.choice(FOLIAGE))
            for j in range(5):
                angle=tau*j/5+i
                u,v=cos(angle),sin(angle)
                self.face([(a+s*(f*u-g*v),y-s*.315,h+s*(f*v+g*u)) for f,g in
                           [(0,0),(.089,-.044),(.136,.002),(.089,.043)]],'fff8db')
            self.kite(a,y-.327*s,h,s*.054,s*.054,'ffbc22')

    def canopy(self,x,w,d,z,h,barn):
        """Lay scalloped shingle or thatch courses over a continuous roof."""
        detail = not self.far
        count, rows = (10,4) if barn else (7,5)
        e = z+.08
        def point(side,t,u,lift=0):
            rise = 1.65*t-.65*t*t if barn else .39*t+.61*t*t
            sweep = (.024 if barn else .061)*h*abs(u)**3
            return (x+side*w*(1-t),u*d,e+h*rise+sweep+lift)
        for side in SIDES:
            for k in range(rows):
                lo,hi = k/rows,(k+1)/rows
                # Bottom faces are the dark underside and the gap between shingles.
                bed = (-.24 if barn else -.278) if detail else 0
                slab=[point(side,t,u,bed) for t,u in [(lo,-1),(lo,1),(hi,1),(hi,-1)]]
                c = (SHADE if barn else GREEN) if detail else (STRAW if barn else FOLIAGE)[k%5]
                self.face(slab if side>0 else slab[::-1], c)
                if not detail:
                    continue
                for j in range(count+k%2):
                    a=max(-1,-1+(2*j-k%2)/count)
                    b=min(1,-1+(2*j+2-k%2)/count)
                    m=(a+b)*.5
                    seed=self.random.uniform(-.015,.015)
                    rim = (.29 if barn else .14)+seed
                    pts = [point(side,t,u,f) for t,u,f in [
                        (hi,a,.012),(lo+.024,a,rim*.8),(lo-.025+seed,m-.49*(m-a),rim),
                        (lo-.052+seed,m,rim*1.17),(lo-.025+seed,m+.49*(b-m),rim),
                        (lo+.024,b,rim*.8),(hi,b,.012)]]
                    color=self.random.choice(STRAW if barn else FOLIAGE)
                    # A whole shingle shares one continuous brush swatch.
                    self.face(pts if side>0 else pts[::-1], color)
                    if k:
                        for i in (2,3):
                            p,q=pts[i:i+2]
                            self.face([p,(p[0],p[1],p[2]-rim*.53),q],SHADE if barn else GREEN)
                    if k==0:
                        for i in range(1,5):
                            p,q=pts[i:i+2]
                            self.face([p,(p[0],p[1],p[2]-rim), (q[0],q[1],q[2]-rim),q],
                                      SHADE if barn else GREEN)
            for sign in SIDES:
                pts=[point(side,j/rows,sign) for j in range(rows+1)]
                for a,b in zip(pts,pts[1:]):
                    self.face([a,b,(b[0],b[1],b[2]-.32),(a[0],a[1],a[2]-.32)],BARK)
                if detail:
                    self.trim([(a,b,c-.17) for a,b,c in pts],.20 if barn else .145,LARCH)
            if detail:
                self.rod(point(side,0,-1,-.315),point(side,0,1,-.315),
                         .26 if barn else .15,BROWN)
        if detail:
            self.rod(point(1,1,-1,-.116),point(1,1,1,-.116),
                     .24 if barn else .137, SUN if barn else MOSS,6)
        return point(1,1,-1)[2]

    def core(self,x,w,d,z,h,cladding,barn):
        # Lower storey and tall shaped gable. Both ends share the same profile.
        self.box((x,0,z*.5),(w*2,d*2,z),cladding)
        self.box((x,0,.42),(w*2+.08,d*2+.08,.84),ROCK)
        pitch = 1.65 if barn else .39
        gable=[]
        for i in range(-5,6):
            u=i/5
            v=1-abs(u)*w/(w+(.88 if barn else .45))
            gable.append((x+w*u,z+h*(pitch*v+(1-pitch)*v*v)+(.245 if self.far else -.058)))
        gable.extend([(x+w,z),(x-w,z)])
        self.prism(*[[(a,b,t) for a,t in gable[::-1]] for b in [d,-d]],cladding)
        if self.far:
            return
        if barn:
            # Separate vertical boards pick up wood grain along their long axis.
            for j in range(20):
                a,b=w*(j/10-1),w*((j+1)/10-1)
                def height(coord):
                    u=1-abs(coord)/(w+.88)
                    return z+h*(pitch*u+(1-pitch)*u*u)-.04
                col=self.random.choice([RUBY,RED,'c1462d','b64226'])
                for side in SIDES:
                    sy=side*(d+.024)
                    pts=[(a,sy,.831),(b-.021,sy,.831),(b-.021,sy,height(b)),(a,sy,height(a))]
                    self.face(pts if side<0 else pts[::-1],col)
            for side in SIDES:
                for j in range(12):
                    a,b=d*(j/6-1),d*((j+1)/6-1)
                    sx=side*(w+.021)
                    pts=[(sx,a,.831),(sx,b-.02,.831),(sx,b-.02,z),(sx,a,z)]
                    self.face(pts if side>0 else pts[::-1],self.random.choice([RUBY,RED]))
        for side in SIDES:
            self.box((x,side*d,z-.04),(w*2+.43,.22,.25),BROWN)
            self.box((x+side*w,0,z-.04),(.22,d*2+.43,.25),BROWN)
            for f in SIDES:
                self.box((x+side*w,f*d,z*.5),(.25,.25,z),OAK)
                for j in range(1 if barn else 3):
                    self.box((x+side*w,f*d,.15+j*.303),(.37 if j%2 else .52,.41,.293),
                             DRESS if j%2 else 'baa38a')
                self.box((x+side*w,d*f/3,z*.51),(.161,.216,z*.98),BROWN)


    @staticmethod
    def paint_face(points, c):
        # Warm up the lower ends of shingles and pick out the sunward straw.
        low=min(p.z for p in points)
        dy=max(.001,max(p.z for p in points)-low)
        for p,rgba in zip(points,Workshop.paint_face(points,c)):
            r,g,b,a=rgba
            t=(p.z-low)/dy
            if c in FOLIAGE + STRAW:
                value=1.24-.49*t
                r*=value*(1.1-.23*t)
                g*=value
                b*=value*(.9+.31*t)
            elif c in (LARCH,RED,RUBY,TANGERINE,IVORY):
                r*=.96+.1*t
                g*=.92+.15*t
                b*=.94+.1*t
            yield min(1,r),min(1,g),min(1,b),a

    def cottage(self):
        self.core(-.54,2.81,2.85,3.17,3.02,MILK,False)
        ridge=self.canopy(-.54,3.26,3.37,3.17,3.02,False)
        self.sprout(-.54,-2.31,ridge-.113,1.37)
        self.box((1.26,.98,5.14),(.92,1.04,3.26),ROCK)
        if not self.far:
            for j in range(4):
                self.box((1.26,.98,5.12+.36*j),(.954,1.08,.082),DRESS)
        self.box((1.26,.98,6.61),(1.088,1.2,.235),DRESS)
        for d in SIDES:
            self.box((1.26,.98+d*.228,6.865),(.328,.34,.46),RED)
            if not self.far:
                self.box((1.26,.98+d*.228,7.092),(.417,.412,.126),TANGERINE)
        # Potting shed tucked under the east eaves.
        self.box((2.77,0,1.22),(1.117,4.69,2.44),OAK)
        for j in range(3):
            def at(t,u,lift=0):
                return (2.09+1.655*t,2.79*u,3.25-1.33*t+.46*t*t+lift)
            lo,hi=j/3,(j+1)/3
            lip=0 if self.far else .078
            for i in range(1 if self.far else 6):
                a=-1+i/3
                b=1 if self.far else a+1/3
                pts=[at(lo,a),at(hi,a,lip),at(hi,b,lip),at(lo,b)]
                self.face(pts,FOLIAGE[(i+j*3)%5])
                if not self.far:
                    self.face([at(hi,a),at(hi,b),at(hi,b,.078),at(hi,a,.078)],GREEN)
            if not self.far:
                for s in SIDES:
                    self.rod(at(lo,s,-.09),at(hi,s,-.09),.122,LARCH)
        self.box((3.332,0,2.297),(.218,5.62,.17),BROWN)
        self.box((3.338,-2.34,1.167),(.18,.21,2.336),CEDAR)
        # Stone entry, double-curved peak and dormer.
        x=.619
        y=-2.85
        self.arch(x,y-.074,.34,1.89,2.715,DRESS,7)
        self.arch(x,y-.096,.34,1.53,2.556,BROWN,7)
        self.arch(x,y-.132,.34,1.307,2.415,RUBY,7)
        self.box((x,y-.241,.164),(2.016,.77,.328),DRESS)
        self.window(-1.881,y,1.188,1.076,True)
        self.disk(-.54,y-.116,4.229,.826,.15,OAK,8 if self.far else 14)
        self.disk(-.54,y-.157,4.229,.64,.068,PANE,8 if self.far else 14)
        self.quad(-.54,y-.167,3.59,.084,1.279,BROWN)
        for s in SIDES:
            self.frame((2.27 if s>0 else -3.35,0,0),s*pi/2)
            self.window(1.348*s,-1.08 if s>0 else 0,1.01,.8)
            if not self.far:
                self.window(-1.348*s,-1.08 if s>0 else 0,1.01,.8)
        self.frame((-.54,2.85,0),pi)
        for s in SIDES:
            self.window(1.305*s,0,1.1,.938)
        self.frame()
        if self.far:
            return

        self.box((x,y-.268,.357),(1.819,.602,.116),'b9926d')
        self.box((x,y-.713,.092),(2.213,.499,.184),ROCK)
        for j in range(7):
            dx=(j-3)*.181
            self.quad(x+dx,y-.154,.38,.171,1.709+sqrt(.664**2-(abs(dx)+.088)**2),
                      [RED,RUBY,TANGERINE,RUBY][j%4])
        for j in range(9):
            a,b=pi*j/9+.012,pi*(j+1)/9-.013
            self.face([(x+r*cos(t),y-.095,2.107+r*sin(t)) for t,r in
                       [(a,.787),(a,.972),(b,.972),(b,.787)]],
                      [IVORY,'cab299','ecd1a9'][j%3])
        for s in SIDES:
            self.box((x+s*.862,y-.115,.572),(.327,.258,.413),ROCK)
            self.box((x+s*.862,y-.106,2.076),(.279,.236,.121),IVORY)
            for j in range(4):
                self.quad(x+s*.862,y-.097,.785+j*.306,.181,.292,
                          ['c09673','e5c699'][(j+s)%2])
            for h in (.72,1.957):
                self.quad(x+s*.538,y-.171,h,.224,.075,BRASS)
            # Two narrow wooden braces support the upper eaves.
            self.rod((-.54+s*.916,y-.128,3.14),(-.54+s*1.75,y-.128,4.014),.094,OAK)
            self.rod((-.54+s*2.762,y-.107,2.392),(-.54+s*2.071,y-.107,3.123),.13,HONEY)
            self.rod((-.54+s*.887,y-.196,3.119),(-.54+s*.887,y-.196,4.557),.128,CEDAR)
            self.lantern(x+s*1.24,y-.267,2.42,.774)
            self.rod((x+s*1.24,y,2.832),(x+s*1.24,y-.267,2.832),.04,BRASS)
            for t in SIDES:
                self.ribbon((-.54+s*.551,y-.184,4.229),(-.54,y-.184,4.229+t*.594),.056,OAK)
        self.disk(x,y-.18,1.55,.103,.04,GOLD,8)
        self.band(x,y-.211,1.406,.192,.055,GOLD)
        self.daisies(-.54,-3.012,3.518,.965)
        for side in SIDES:
            self.rod((-.54+side*.878,-2.971,4.14),(-.54+side*.351,-2.971,5.633),.115,BROWN)
        self.disk(-.54,2.97,4.13,.78,-.16,OAK)
        self.disk(-.54,2.992,4.13,.615,-.05,PANE)
        self.box((-.54,3.007,4.13),(.091,.061,1.244),OAK)
        self.box((-.54,3.007,4.13),(1.244,.061,.091),OAK)
        self.daisies(-1.871,-3.019,1.085,1.18)
        # Carved fiddleheads at the front and on the upswept eaves.
        pts=[]
        for i in range(12):
            a=-pi/2+i*.45
            r=.34-i*.02
            pts.append((-.54+r*cos(a),-3.413,ridge-.222+r*sin(a)))
        self.trim(pts,.106,MOSS)
        for s in SIDES:
            pts=[(-.54+s*(3.322+.204*sin(i*.56)),-3.381,3.657-.18*cos(i*.56)) for i in range(9)]
            self.trim(pts,.096,MOSS)
        self.box((2.82,-2.47,1.084),(1.06,.433,.097),LARCH)
        for u in (.0,.526):
            self.rod((2.775+u,-2.85,.022),(2.659+u,-2.627,2.237),.055,HONEY)
        for k in range(6):
            self.rod((2.73-k*.017,-2.84+.031*k,.242+k*.337),
                     (3.308-k*.017,-2.84+.031*k,.242+k*.337),.053,HONEY)
        for px,py,s in [(-3.066,-3.096,.78),(2.304,-2.956,.88),(1.995,-3.095,.57)]:
            self.lathe(px,py,[(a*s,b*s,c) for a,b,c in [
                (0,.207,RED),(.45,.307,TANGERINE),(.48,.35,RED),(.58,.35,TANGERINE)]],6)
            for j in range(4):
                self.jewel(px+.14*s*cos(j*pi/2),py+.14*s*sin(j*pi/2),.691*s,.195*s,FOLIAGE[j])


    def barn(self):
        self.core(0,9.88,6.39,4.866,6.572,RED,True)
        z=self.canopy(0,10.76,7.19,4.866,6.572,True)
        y=-6.39
        # Octagonal roof vent and copper orchard vane.
        n=6 if self.far else 10
        self.lathe(0,-3.22,[(z+dz,r,c) for dz,r,c in [
            (-1.01,1.116,OAK),(.73,1.01,BROWN),(.857,1.38,LARCH),(1.583,.276,MOSS)]],n)
        self.sprout(0,-3.22,z+1.57,1.74)
        for s in SIDES:
            self.window(s*6.157,y,1.472,1.908,False)
        self.arch(0,y-.159,.035,7.816,6.673,BARK,10)
        self.arch(0,y-.207,.108,7.477,6.291,RUBY,10)
        for s in SIDES:
            self.ribbon((s*.137,y-.27,.196),(s*3.582,y-.27,3.881),.296,IVORY)
            self.ribbon((s*.137,y-.284,3.891),(s*3.582,y-.284,.218),.296,IVORY)
            self.quad(s*3.655,y-.301,.12,.212,4.097,IVORY)
            self.quad(s*.142,y-.301,.12,.217,6.152,IVORY)
            self.box((s*4.316,y-.18,3.55),(.396,.488,7.10),OAK)
        self.quad(0,y-.315,.074,7.519,.247,IVORY)
        self.quad(0,y-.315,3.907,7.519,.247,IVORY)
        self.box((0,y-.321,6.978),(9.709,.366,.356),HONEY)
        self.arch(0,y-.113,7.288,3.622,2.991,BARK,7)
        self.arch(0,y-.129,7.404,3.178,2.648,'613a2c',7)
        self.quad(0,y-.166,7.409,3.176,.711,STRAW[3])
        if not self.far:
            for j in range(14):
                px=1.434-j*.216
                pz=8.132+.372*cos(j*1.743)
                self.face([(px-.23,y-.214,7.846),(px+.15,y-.214,7.846),(px+.123,y-.214,pz)],STRAW[j%5])
        for s in SIDES:
            self.quad(s*2.381,y-.157,7.407,1.299,1.798,TANGERINE)
        if not self.far:
            for j in range(10):
                a=tau*(j+.5)/10
                for k in range(2):
                    self.face([(r*cos(a+da),-3.22+r*sin(a+da),z-.044+k*.319+dh)
                               for da,dh,r in [(-.236,0,1.084),(.236,0,1.084),
                                               (.236,.214,1.077),(-.236,.214,1.077)]],BARK)
            for k in range(16):
                x=(k-7.5)*.457
                h=2.514+sqrt(3.736**2-(abs(x)+.229)**2)
                self.quad(x,y-.224,.109,.445,h,[RUBY,RED,'af4024','c84f23'][k%4])
            for s in SIDES:
                self.rod((s*.132,y-.34,6.13),(s*3.559,y-.34,4.039),.128,IVORY)
                self.box((s*4.311,y-.21,.548),(.646,.65,1.093),DRESS)
                self.box((s*4.311,y-.21,6.517),(.583,.596,.495),HONEY)
                self.box((s*3.263,y-.481,6.851),(.316,.206,.606),'51423a')
                self.disk(s*3.263,y-.617,6.916,.151,.14,BRASS,8)
                self.disk(s*.416,y-.372,2.567,.201,.13,BRASS,8)
                self.band(s*.416,y-.468,2.287,.265,.078,GOLD)
                self.lantern(s*4.279,y-.664,3.808,1.588)
                self.rod((s*4.279,y-.283,4.744),(s*4.279,y-.694,4.744),.067,OAK)
                self.box((s*8.124,y-.069,2.766),(.246,.249,5.537),LARCH)
                self.box((s*6.24,y-.189,5.149),(3.748,.26,.313),LARCH)
                self.rod((s*4.339,y-.263,5.261),(s*6.218,y-.263,7.011),.169,OAK)
                self.rod((s*4.339,y-.263,7.147),(s*.096,y-.263,10.859),.215,HONEY)
                self.rod((s*4.339,y-.263,7.147),(s*6.237,y-.263,7.147),.149,HONEY)
                self.box((s*2.381,y-.229,7.533),(1.564,.225,.144),HONEY)
                self.quad(s*1.78,y-.251,7.451,.112,1.796,HONEY)
                self.quad(s*2.963,y-.251,7.451,.112,1.796,HONEY)
                self.quad(s*2.381,y-.177,9.126,1.356,.143,HONEY)
                self.ribbon((s*1.764,y-.265,7.551),(s*3.03,y-.265,9.192),.142,HONEY)
                self.daisies(s*6.157,y-.242,1.231,1.759)
            self.band(0,y-.415,2.646,3.82,.263,IVORY,.385,pi-.385,13)
            self.band(0,y-.185,8.461,1.778,.176,HONEY,0,pi,9)
            self.box((0,y-.355,6.674),(9.717,.214,.172),'584438')
            self.box((0,y-.366,7.312),(4.415,.422,.225),HONEY)
            self.rod((0,y-.155,10.172),(0,y-.155,11.653),.182,OAK)
            # Tied hay bales and squash piled by the loading bay.
            for x,v,h in [(-7.62,.0,.0),(-5.696,.03,.0),(-6.806,.161,.926),(7.776,.0,.0)]:
                self.box((x,y-.741+v,h+.459),(1.861,1.344,.912),STRAW[3])
                for s in SIDES:
                    self.box((x+s*.582,y-.741+v,h+.459),(.076,1.372,.936),BROWN)
            for x,r in [(5.23,.537),(6.241,.611),(7.834,.412)]:
                y0=y-1.04
                h0=.925 if x>7 else 0
                self.lathe(x,y0,[(h0+t*r,r*f,c) for t,f,c in [
                    (0,.568,RED),(.61,1,'d56e1b'),(1.246,.913,'ed881e'),(1.476,.311,'f9a533')]],7)
                self.rod((x,y0,h0+1.44*r),(x+.148,y0,h0+1.786*r),.114,BROWN)
        for s in SIDES:
            self.frame((s*9.88,0,0),s*pi/2)
            for j in (-1,0,1):
                self.window(j*4.17,0,1.612,1.276)
            if not self.far:
                self.box((0,-.062,4.078),(12.7,.182,.246),LARCH)
                self.box((0,-.062,1.389),(12.7,.182,.246),LARCH)
        self.frame((0,6.39,0),pi)
        for s in SIDES:
            self.window(s*6.106,0,1.344,1.603)
            self.ribbon((s*3.418,-.163,4.42),(s*.023,-.163,.11),.244,IVORY)
            if not self.far:
                self.ribbon((s*.023,-.179,4.42),(s*3.418,-.179,.11),.244,IVORY)
                self.box((s*3.532,-.163,2.4),(.334,.252,4.8),OAK)
        self.quad(0,-.117,.085,7.003,4.455,BROWN)
        self.disk(0,-.097,7.59,1.287,.126,OAK,10)
        self.disk(0,-.117,7.59,.984,.045,PANE,9)


if __name__ == '__main__':
    models={'sprout_cottage': Homestead.cottage, 'sprout_barn': Homestead.barn}
    for name in ek.only_args() or models:
        for far in (False, True):
            ek.reset()
            model=Homestead(name,far)
            models[name](model)
            for v in model.verts:
                v.z=max(0,v.z)
            model.export(4000,far=far)
