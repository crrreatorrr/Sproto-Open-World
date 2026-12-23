"""Sprout Hollow granary and cistern. Blender scene axes, metres, -Y at the front."""
import sys
from math import cos, sin, pi, tau
from pathlib import Path
from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.bellmere import Workshop, INK, DARK, OAK, CEDAR, HONEY, BRASS, GOLD, CAP

MOSS = ('769035', '879938', 'a1ae43', '718b33', 'b6bf53')
WHEAT = ('d48b33', 'e29a38', 'e9ac4d', 'db9430', 'efbb54')
DRUM = ('bd7740', 'a76032', 'b06b36', 'c88849', 'b97442')
IRON, PATINA, RIM = '3f5144', '67774e', 'b4a365'
STONE = ('b7a991', 'c4b398', 'bdb19d', 'baae9a')
CORN = 'f4c55e'
SIDES = (-1, 1)


def radial(angle, radius, z):
    return (radius * cos(angle), radius * sin(angle), z)


class Harvest(Workshop):
    def __init__(self, name, far):
        super().__init__(name)
        self.frame()
        self.far = far

    @staticmethod
    def paint_face(points, c):
        """An ochre wash on the sunlit lips and cooler green in the recesses."""
        bottom = min(p.z for p in points)
        height = max(.015, max(p.z for p in points) - bottom)
        for p, (r, g, b, a) in zip(points, Workshop.paint_face(points, c)):
            t = (p.z - bottom) / height
            if c in MOSS or c in WHEAT:
                edge = 1 - t
                r *= .56 + edge * .82
                g *= .74 + edge * .51
                b *= 1.12 - edge * .25
            elif c in DRUM or c in STONE:
                shade = .78 + .31 * sin(pi * (.24 + .74*t))
                r, g, b = r*shade, g*shade, b*(.88 + shade*.14)
            yield min(1, r), min(1, g), min(1, b), a

    def shell(self, rows, n, phase=0):
        """The last field of each row paints the run up to that ring."""
        self.lathe(0, 0, rows, n, phase)

    def shoot(self, z, width, height, green):
        # The folded blades give the weathervane a silhouette from the side too.
        if self.far:
            self.shell([(z-.26,.51,DARK), (z,.45,BRASS), (z+.15,.20,GOLD)],5)
        else:
            self.shell([(z-.30,.64,DARK), (z-.23,.74,BRASS), (z-.14,.74,GOLD),
                        (z-.08,.52,BRASS), (z+.17,.44,BRASS), (z+.29,.19,GOLD)],10)
        tones = ('719333', 'b5bd46', 'dbd865') if green else ('b67523', 'f0a827', 'ffdb64')
        for sign in SIDES:
            def point(u, dz, y=0):
                return V((u*sign*width, width*(.22*u*sign+y), z+height*dz))
            base, tip = point(0,.28), point(1,1)
            if self.far:
                self.rod(point(0,0),point(.15,.44),.114,tones[0],3)
                self.face([point(.05,.30),point(.28,.71),point(.50,.86),tip,point(.63,.52),
                           point(.27,.42)],tones[1])
                continue
            self.rod(point(0,.05),point(.11,.42),.102,BRASS,6,.065)
            rim = [base,point(.19,.61),point(.41,.79),point(.72,.86),tip,
                   point(.82,.65),point(.58,.48),point(.30,.42)]
            for side in SIDES:
                ridge = point(.41,.63,side*.119)
                for i, p in enumerate(rim):
                    tri = [p,rim[(i+1)%len(rim)],ridge]
                    self.face(tri if side*sign<0 else tri[::-1], tones[1 if i<4 else 0])
            self.face([base, point(.44,.66,-.123), tip, point(.44,.60,-.125)], tones[2])

    def cap(self, z, height, radius, green):
        """Three staggered courses of convex, overlapping petal-shaped shingles."""
        tones = MOSS if green else WHEAT
        root = '496532' if green else 'aa6121'
        def ring(t):
            return radius * (1 - .925*t**1.42)
        if self.far:
            self.shell([(z, radius, root), (z+height*.52, ring(.52), tones[0]),
                        (z+height,ring(1),tones[3])], 10)
            return
        self.shell([(z-.04,radius*.97,root), (z+.19,radius*.955,root),
                    (z+height*.51,ring(.51)*.957,root),
                    (z+height*.77,ring(.77)*.94,root), (z+height,.12*radius,root)], 18)
        for row, (lower, upper, count) in enumerate(((0,.51,18),(.36,.83,13),(.68,1.005,9))):
            for j in range(count):
                c = self.random.choice(tones)
                # Full width at the shoulders and a slightly lifted rounded lip.
                def tile(u, v, bulge=0):
                    t = lower + (upper-lower)*v
                    a = tau*(j+.25*row+.5*u)/count
                    r = ring(t) + radius*(.059*(1-v)+.009+bulge)
                    return V(radial(a,r,z+height*t))
                lip = [tile(u,t,.012*(1-abs(u))) for u,t in
                       ((-.998,.28),(-.76,.079),(0,0),(.76,.079),(.998,.28))]
                peak = tile(0,.46,.047)
                rim = lip + [tile(1,.99),tile(-1,.99)]
                for i, p in enumerate(rim):
                    self.face([p,rim[(i+1)%len(rim)],peak], c)
                # A cut edge in shade, then a tapered highlight along the central vein.
                for a, b in zip(lip,lip[1:]):
                    self.face([a,a-V((0,0,.105)),b-V((0,0,.105)),b],root)
                self.face([tile(-.05,.08,.021),tile(.05,.08,.021),tile(0,.50,.047)],
                          'b7c84d' if green else CORN)

    def stud(self, x, y, z, r, tone=GOLD):
        # Hammered pyramid head facing -Y.
        corners = [(x+s*r, y, z+t*r) for s,t in ((-1,-1),(1,-1),(1,1),(-1,1))]
        for i, p in enumerate(corners):
            self.face([corners[i-1],p,(x,y-r*.88,z)],tone)

    def hoop(self, z, radius, n, metal):
        shade, face, edge = (IRON,PATINA,RIM) if metal else (DARK,CEDAR,HONEY)
        if self.far:
            for j in range(n):
                lo, hi = tau*(j+.5)/n, tau*(j+1.5)/n
                self.face([radial(a,radius,h) for a,h in
                           ((lo,z-.32),(hi,z-.32),(hi,z+.32),(lo,z+.32))],face)
            return
        self.shell([(z-.37,radius-.21,shade), (z-.305,radius,shade),
                    (z+.305,radius,face), (z+.37,radius-.21,edge)], n, pi/n)
        for j in range(0,n,2):
            self.frame(angle=tau*j/n)
            self.stud(0,-radius*cos(pi/n)-.004,z,.115,'e2c685' if metal else GOLD)
        self.frame()

    def silo(self):
        far = self.far
        n = 10 if far else 16
        if far:
            self.shell([(0,4.18,CAP),(11.97,3.53,STONE[1])], n, pi/n)
        else:
            self.shell([(0,4.22,CAP),(.30,4.22,STONE[0]), (3.62,3.98,STONE[1]),
                        (7.44,3.79,STONE[3]),(10.81,3.6,STONE[2]),(11.96,3.55,STONE[1])], n, pi/n)
            # Fieldstone footings project from the base of the silo.
            for j in range(16):
                self.frame(angle=tau*j/16)
                stone = self.random.choice(STONE)
                self.box((0,-4.14,.43), (1.56,.49,.86), stone)
            self.frame()
        for z, r in ((3.62,4.18),(7.44,3.99),(10.81,3.80)):
            self.hoop(z,r,n,False)
        self.shell([(11.55,3.87,INK), (11.98,3.89,CEDAR)], n)
        self.cap(11.94,3.35,3.94,False)
        self.shoot(15.29,1.69,1.71,True)
        # Shuttered hatch; ladder anchored on the hoop directly below.
        self.box((0,-3.69,9.15),(2.29,.46,2.24),INK)
        if far:
            for sign in SIDES:
                self.rod((-.84,-3.97,9.15+sign*.85),(.84,-3.97,9.15-sign*.85),.155,CEDAR,3)
                self.box((0,-3.95,9.15+sign*.92),(2.38,.22,.20),HONEY)
            self.frame(angle=.055)
            for s in SIDES:
                self.rod((s*.59,-5.48,.03),(s*.59,-4.10,7.95),.151,HONEY,4)
            for i in range(12):
                h = .28 + .65*i
                y = -5.48 + h*.173
                self.face([(-.59,y,h),(.59,y,h),(.59,y,h+.17),(-.59,y,h+.17)],HONEY)
            self.frame()
            self.lathe(-2.37,-4.48,[(0,.91,DARK),(1.04,.90,'deb787'),(1.63,.23,CAP)],6)
        else:
            for j in range(5):
                self.box(((j-2)*.355,-3.927,9.15),(.337,.08,1.67),DRUM[j])
            for sign in SIDES:
                self.box((0,-3.99,9.15+sign*.96),(2.39,.31,.31),CEDAR)
                self.box((sign*1,-3.98,9.15),(.23,.22,1.63),OAK)
                self.rod((-.855,-4.019-sign*.018,9.15+sign*.82),(.855,-4.019-sign*.018,9.15-sign*.82),.121,HONEY)
                for k in SIDES:
                    self.stud(k*.93,-4.154,9.15+sign*.96,.074)
            self.box((0,-3.95,10.35),(2.58,.86,.16),HONEY)
            self.frame(angle=.055)
            for s in SIDES:
                self.rod((s*.59,-5.48,.03),(s*.59,-4.10,7.95),.137,HONEY,6)
                self.box((s*.59,-4,7.44),(.28,.64,.26),BRASS)
            for i in range(18):
                h = .28 + .43*i
                depth = -5.48 + h*.173
                self.rod((-.62,depth,h),(.62,depth,h),.097,DRUM[i%5],5)
            self.frame()
            self.sacks()
            for a,size in ((-.57,.94),(-.28,.64),(.048,.44),(1.65,.87),(2.26,1.20),(3.74,.64)):
                self.frame(angle=a)
                self.rosette(0,-4.41,size)
            self.frame()

    def sacks(self):
        # Bundles of grain and a sheaf of ripe wheat at the loading side.
        for x, y, h, shade in ((-1.48,-4.59,1.5,'dec294'),(-2.57,-4.13,1.97,'d9b580'),
                               (-2.43,-5.05,.88,'efd095')):
            self.lathe(x,y,[(h*z,r,c) for z,r,c in ((0,.56,'a88b64'),(.24,.69,shade),
                        (.58,.60,shade),(.81,.226,shade),(.86,.195,DARK),(.98,.35,shade))],8)
            self.rod((x,y-.25,.83*h),(x+.23,y-.41,.70*h),.036,OAK)
        self.frame(angle=.81)
        for j in range(6):
            tip = V((self.random.uniform(-1,1),-5, self.random.uniform(1.35,2.86)))
            base = V((0,-4.57,0))
            self.rod(base,tip,.046,'a77934',4)
            a = (tip-base).normalized()
            self.rod(tip-.57*a,tip-.30*a,.04,'d6a544',4,.139)
            self.rod(tip-.30*a,tip+.26*a,.139,'eaba47',4,.008)
            self.rod(base,tip*.56+base*.44+V((self.random.uniform(-.69,.69),-.26,.05)),.148,'8e9636',4,.014)
        self.frame()

    def rosette(self, x, y, h):
        # Broad dock leaves with a folded rib, rooted between the stones.
        for j in range(6):
            a = j*tau/6 + .52
            r = (.39 + .085*j)*h
            z = (1.06 - .11*j)*h
            base = V((x,y,.015))
            tip = base + V((r*cos(a),r*sin(a),z))
            ridge = base.lerp(tip,.55) + V((0,0,h*.17))
            spread = V((-.166*h*sin(a),.166*h*cos(a),0))
            for sign in SIDES:
                edge = ridge + sign*spread - V((0,0,h*.087))
                c = MOSS[(j+sign)%len(MOSS)]
                self.face([base,edge,ridge] if sign < 0 else [base,ridge,edge],c)
                self.face([ridge,edge,tip] if sign < 0 else [ridge,tip,edge],c)

    def supports(self):
        for i in range(4):
            self.frame(angle=i*pi/2)
            if self.far:
                self.box((3.42,-3.42,.8),(1.75,1.75,1.6),STONE[0])
            else:
                def course(z, r):
                    return [(3.42+r*u,-3.42+r*v,z) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))]
                self.prism(course(0,.90),course(.77,.843),STONE[0])
                self.prism(course(.77,.80),course(1.54,.717),STONE[2])
                self.prism(course(1.54,.717),course(1.66,.62),CAP)
            self.rod((3.42,-3.42,1.52),(2.95,-2.95,9.72),.80,DRUM[i],4)
            for side in SIDES:
                offset = side*.322
                self.rod((3.11*side,-3.24+offset,3.49),(-2.89*side,-2.92+offset,9.36),
                         .427, HONEY if side<0 else CEDAR)
            if not self.far:
                self.box((2.96,-2.96,9.85),(1.48,1.48,.97),HONEY)
                self.stud(.11,-3.652,6.294,.151)
                self.rosette(3.05,-4.31,.65)
                self.rosette(3.67,-4.25,.38)
                self.stud(3.35,-3.917,2.87,.137)
                self.stud(3.00,-3.583,8.47,.137)
        self.frame()

    def tap(self):
        # A bent cast spout on the right, above the trough.
        self.frame((0,-.25,0),pi/2)
        if self.far:
            self.rod((0,-3.8,13.1),(0,-5.17,13.1),.28,PATINA)
            self.rod((0,-5.17,13.1),(0,-5.17,1.65),.28,PATINA)
            self.rod((0,-5.17,1.87),(.72,-5.17,1.87),.22,GOLD)
            self.rod((.72,-5.17,1.94),(.72,-5.17,.89),.113,'76bfd0')
            self.box((0,-5.20,.46),(3.1,1.62,.92),HONEY)
            self.frame()
            return
        self.disk(0,-4.39,13.1,.71,.33,BRASS,10)
        self.disk(0,-4.57,13.1,.56,.18,GOLD,10)
        # Follow the elbow with continuous rings, tangent to the horizontal
        # feed and the vertical pipe. No joints float when seen from below.
        def elbow(cy,cz,r,R,c,n):
            last = None
            for k in range(5):
                a = pi*k/8
                ring = [(r*cos(tau*i/n),cy-(R+r*sin(tau*i/n))*sin(a),cz+(R+r*sin(tau*i/n))*cos(a))
                        for i in range(n)]
                if last:
                    self.skin(last,ring,c)
                last = ring
        elbow(-4.52,12.45,.302,.65,PATINA,8)
        self.lathe(0,-5.17,[(1.87,.24,IRON),(2.25,.31,PATINA),(12.47,.31,PATINA)],8)
        for z in (2.2,6.8,11.4):
            self.lathe(0,-5.17,[(z-.2,.34,BRASS),(z-.13,.4,BRASS),(z+.12,.4,GOLD),(z+.19,.31,BRASS)],8)
        # Stopcock and gooseneck turned toward the village road.
        self.frame()
        self.rod((5.17,-.25,1.97),(5.17,-1.23,1.97),.17,BRASS,7)
        self.disk(5.17,-.96,1.97,.24,.30,GOLD,8)
        self.rod((5.17,-.81,1.97),(5.17,-.81,2.51),.098,BRASS,6)
        self.rod((4.84,-.81,2.51),(5.5,-.81,2.51),.095,GOLD,6)
        self.lathe(5.17,-1.23,[(1.57,.20,INK),(1.68,.26,GOLD),(1.98,.175,BRASS)],7)
        self.box((5.2,-.25,.63),(1.43,2.91,.15),'55c3bd')
        for s in SIDES:
            self.box((5.2+.726*s,-.25,.44),(.16,3.1,.88),DRUM[1])
            self.box((5.2+.726*s,-.25,.885),(.185,3.15,.108),HONEY)
            self.box((5.2,-.25+s*1.464,.44),(1.34,.17,.88),DRUM[0])
            self.box((5.2,-.25+s*1.464,.885),(1.34,.17,.108),HONEY)
            for t in SIDES:
                self.box((5.2+.785*t,-.25+1.25*s,.423),(.095,.165,.848),IRON)
        self.lathe(5.17,-1.23,[(.692,.182,'9de2d8'),(1.56,.058,'8ed8db')],5)

    def tower(self):
        self.supports()
        far = self.far
        n = 10 if far else 24
        if far:
            self.shell([(9.46,4.82,INK),(10.41,4.82,CEDAR)],n,pi/n)
            self.shell([(10.4,4.29,INK),(17.42,4.25,CEDAR)],n,pi/n)
        else:
            # Individually chamfered barrel staves. Narrow dark reveals between
            # boards keep the barrel readable from below and from the ridge.
            self.shell([(10.31,4.2,INK),(17.48,4.2,DARK)],n,pi/n)
            self.shell([(9.4,4.90,INK),(9.54,4.9,DARK),(10.29,4.9,HONEY),
                        (10.44,4.76,CEDAR)],n,pi/n)
            for i in range(n):
                self.frame(angle=tau*i/n)
                self.box((0,-4.197,13.89),(1.086,.19,7.0),self.random.choice(DRUM))
            self.frame()
        for z in (11.54,15.60):
            self.hoop(z,4.54,n,True)
        self.cap(17.24,4.46,5.14,True)
        self.shoot(21.70,2.09,2.30,False)
        self.tap()


if __name__ == '__main__':
    jobs = {'sprout_silo': Harvest.silo, 'sprout_water_tower': Harvest.tower}
    for name in ek.only_args() or jobs:
        for far in (False, True):
            ek.reset()
            model = Harvest(name,far)
            jobs[name](model)
            print(name, 'far' if far else 'near', sum(len(p)-2 for p in model.faces),flush=True)
            model.export(500 if far else 4000,far=far)
