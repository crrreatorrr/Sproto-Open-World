"""The bell palace at the south end of Sprout Hollow. Blender +Z up, -Y toward the green."""
from math import pi, tau, sin, cos, sqrt
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.bellmere import Workshop, GOLD, BRASS, HONEY, OAK, PANE, DARK, GLOW

STONE, CREAM, CAP, BASE = 'd4b58f', 'f6dbad', 'e3cca5', 'ac917b'
UMB, CEDAR, CORAL, SUN = '704131', 'af6137', 'cf4628', 'ffda69'
JADE, MOSS, LEAF, LIME, SHADE = '27634c','52813f','88a938','afc644','244c3e'
GREEN = (MOSS, '78a239', '5d9346', '709838', '50814b', '467640')


class Court(Workshop):
    def __init__(self, far):
        super().__init__('sprout_palace')
        self.far = far
        self.frame()

    def post(self,x,y,z,h,r,c):
        self.rod((x,y,z),(x,y,z+h),r,c,4)

    def shoot(self,x,y,z,r,raised=False):
        # A folded blade either side of a fine stem.
        self.rod((x,y,z),(x,y,z+.59*r),.052*r,BRASS)
        for s in (-1,1):
            def p(a,b,d=0):
                return x+s*r*a,y-r*d,z+b*r
            edge=[p(0,.32),p(.095,.69),p(.33,.9),p(.93,1.01),p(.69,.56),p(.42,.4)]
            mid=p(.44,.65,.14)
            for i in range(6):
                self.face([edge[i-1],mid,edge[i]],[GOLD,SUN,SUN,GOLD,BRASS,GOLD][i])
                if raised:
                    self.face([edge[i],p(.44,.65,-.13),edge[i-1]],GOLD if i%2 else BRASS)

    def border(self,x,y,z,w,h,thick,color):
        r=w*.5
        for s in (-1,1):
            self.box((x+s*(r+thick*.5),y,z+(h-r)/2),(thick,.18,h-r),color)
        for j in range(9):
            def at(i,d):
                return x+(r+d)*cos(i*pi/9),y-.09,z+h-r+(r+d)*sin(i*pi/9)
            self.face([at(j,0),at(j,thick),at(j+1,thick),at(j+1,0)],color if j%2 else CREAM)

    def window(self,x,y,z,w,h):
        self.arch(x,y,z,w+.22,h+.12,UMB,7)
        self.arch(x,y-.025,z+.06,w,h-.06,PANE,7)
        if self.far:return
        for a in [0,.54]:
            self.box((x,y-.053,z+h*(a or .5)),(w if a else .062,.053,.076 if a else h),OAK)
        for s in (-1,1):
            self.face([(x,y-.09,z+h*.69),(x+s*w*.47,y-.09,z+h*.54),
                       (x+s*w*.47,y-.09,z+h*.49),(x,y-.09,z+h*.65)],HONEY)
        self.box((x,y-.08,z-.08),(w+.38,.32,.19),CAP)

    def bouquet(self,x,y,z,r):
        for i in range(5):
            a=i*2.4
            u,v=x+cos(a)*r*.49,y+sin(a)*r*.42
            t=z+(.28 if i%3 else .05)*r
            self.jewel(u,v,t,r*.63,[LEAF,MOSS,'669031'][i%3])
            if i%2==0:
                for j in range(5):
                    b=j*tau/5
                    self.face([(u,v-r*.43,t+r*.31),
                               (u+cos(b-.55)*r*.248,v-r*.47,t+r*(.31+sin(b-.55)*.235)),
                               (u+cos(b+.55)*r*.248,v-r*.47,t+r*(.31+sin(b+.55)*.235))],'fff3db')

    def tile_ring(self,x,y,z0,z1,r0,r1,n,row):
        # Scalloped stone-pine scales edged with a lighter folded tip.
        def pt(i,r,z):
            a=tau*(i+row*.5)/n
            return x+r*sin(a),y-r*cos(a),z
        for j in range(n):
            c=GREEN[(j*5+row*3)%6] if (j+row*3)%13 else 'c5892e'
            a,b,d,e=pt(j,r0,z0),pt(j+1,r0,z0),pt(j+1,r1,z1),pt(j,r1,z1)
            lip=pt(j+.5,r0+.077,z0-.16)
            self.face([a,b,d,e],c)
            self.face([a,lip,b],LIME if c==LEAF else c)

    def spire(self,x,y):
        n=16
        if self.far:
            self.lathe(x,y,[(0,2.34,BASE),(1,2.27,BASE),(4,1.97,STONE),(6.9,1.97,CAP),
                             (7.2,2.56,HONEY),(8.8,1.16,MOSS),(10.4,.29,LEAF),(10.7,0,GOLD)],10)
            self.post(x,y,10.4,1.8,.06,BRASS)
            self.face([(x,y,12.1),(x+2.24,y,11.94),(x+1.68,y,11.42),(x,y,11.48)],CORAL)
            for i in (-1,0,1):
                a=i*pi/5
                self.frame((x+1.94*sin(a),y-1.94*cos(a),0),a)
                self.arch(0,-.06,3.9,1,2.35,PANE,4)
            self.frame()
            return
        self.lathe(x,y,[(-.18,2.38,BASE),(.25,2.38,BASE),(.36,2.28,CAP),(3.01,1.95,STONE),
            (3.16,2.09,BRASS),(3.38,2.11,CREAM),(3.56,1.96,CAP),(6.31,1.96,STONE),
            (6.48,2.09,CREAM),(6.68,2.08,CAP),(7.05,2.37,OAK),(7.12,2.6,BRASS),
            (7.27,2.63,GOLD),(7.33,2.49,JADE)],n,pi/n)
        for i in range(-2,3):
            a=i*tau/n*2
            self.frame((x+1.94*sin(a),y-1.94*cos(a),0),a)
            self.window(0,-.025,3.78,.96,2.37)
            self.border(0,-.09,3.65,1.1,2.62,.145,CREAM)
            if i in (-1,1):
                self.bouquet(0,-.27,3.6,.59)
            self.frame()
        for i in (-2,-1,0,1):
            a=(i+.5)*pi/4
            self.frame((x+1.9*sin(a),y-1.9*cos(a),0),a)
            self.box((0,-.44,.51),(.61,.69,.97),BASE)
            self.box((0,-.48,.74),(.65,.69,.2),GOLD)
            self.rod((0,-.46,.91),(0,-.07,3.19),.39,STONE,4,.28)
            self.box((0,-.24,2.28),(.53,.51,.23),BRASS)
            self.frame()
        rings=[(7.26,2.56),(7.93,1.79),(8.71,1.19),(9.51,.74),(10.34,.4)]
        for j,((z,r),(t,s)) in enumerate(zip(rings,rings[1:])):
            self.tile_ring(x,y,z,t,r+.11,s,n,j)
        self.lathe(x,y,[(10.23,.52,HONEY),(10.42,.43,GOLD),(10.68,.17,BRASS)],10)
        self.flag(x,y,10.62,1.58,CORAL)

    def arcade(self,x,y,z):
        # Paired loggias sit behind projecting columns.
        self.arch(x,y,z,1.95,3.15,UMB)
        self.border(x,y-.03,z,2.01,3.18,.21,CAP)
        self.window(x,y-.072,z+.32,.98,2.12)
        self.box((x,y-.27,z+.71),(2.3,.3,.17),CREAM)
        for j in (-1,0,1):
            self.post(x+j*.57,y-.23,z,.69,.11,STONE)

    def wings(self):
        self.box((0,0,2.43),(21,9.2,5.12),STONE)
        self.box((0,0,.66),(21.54,9.68,1.34),BASE)
        self.box((0,0,1.32),(21.57,9.72,.21),CAP)
        self.box((0,0,4.85),(21.88,9.82,.41),OAK)
        self.box((0,0,5.07),(22.68,10.49,.22),GOLD)
        def ring(w,d,h):
            return [(-w,-d,h),(w,-d,h),(w,d,h),(-w,d,h)]
        if self.far:
            self.skin(ring(11.33,5.21,5.14),ring(8.01,.12,8.15),MOSS)
            self.box((0,0,8.15),(16.22,.29,.22),BRASS)
            return
        levels=[(11.34,5.23,5.17),(10.34,3.65,5.71),(9.46,2.19,6.52),(8.61,.94,7.41),(8.04,.1,8.29)]
        for j,(a,b) in enumerate(zip(levels,levels[1:])):
            w,d,z=a
            below=ring(w+.07,d+.14,z-.053)
            top=ring(*b)
            for side in range(4):
                count=12 if side%2==0 else 5
                def pt(i,r):
                    f=i/count
                    return tuple(p+(q-p)*f for p,q in zip(r[side],r[(side+1)%4]))
                for k in range(count):
                    self.face([pt(k,below),pt(k+1,below),pt(k+1,top),pt(k,top)],GREEN[self.random.choice([0,0,2,3,4,5])])
        self.rod((-8.17,0,8.28),(8.17,0,8.28),.17,GOLD,6)
        for s in (-1,1):
            for x in (5.16,7.37):
                self.arcade(s*x,-4.63,1.42)
            for x in (4.07,6.26,8.38):
                self.post(s*x,-4.98,1.42,3.26,.19,CREAM)
            self.bouquet(s*6.32,-5.12,2.21,.55)
            self.frame((s*10.5,0,0),s*pi/2)
            for x in (-1.16,1.16,3.54):
                self.window(x*s,-.061,1.95,1.31,2.14)
            self.frame()
        for x in (-8,-5.5,-3,0,3,5.5,8):
            self.frame((x,4.6,0),pi)
            self.window(0,-.06,1.94,1.42,2.2)
        self.frame()

    def pediment(self):
        self.box((0,-.71,3.67),(8.25,10.58,7.34),STONE)
        self.box((0,-.73,.49),(8.52,10.77,1.14),BASE)
        self.box((0,-.59,7.24),(8.74,10.95,.29),OAK)
        # A swept gable with a curled lip. Fill the two ends, then overlap shingle courses.
        profile=[(0,10.57),(1.17,9.42),(2.47,8.46),(3.69,7.86),(4.74,7.63),(5.16,7.7)]
        for s in (-1,1):
            for j,((a,h),(b,k)) in enumerate(zip(profile,profile[1:])):
                for y in (-6.01,4.59):
                    self.face([(s*a,y,7.31),(s*b,y,7.31),(s*b,y,k),(s*a,y,h)],CEDAR)
                count=1 if self.far else 6
                for i in range(count):
                    f=-6.58+11.75*i/count
                    d=f+11.75/count
                    self.face([(s*a,f,h),(s*b,f,k),(s*b,d,k),(s*a,d,h)],GREEN[self.random.choice([0,2,3,4])])
                if not self.far and j<4:
                    self.box((s*b,-.7,k),(.09,11.74,.093),JADE)
                if self.far:continue
                for y in (-6.56,5.16):
                    self.rod((s*a,y,h-.15),(s*b,y,k-.15),.28,OAK,5)
                    self.rod((s*a,y-.09,h+.1),(s*b,y-.09,k+.1),.126,GOLD,5)
                self.face([(s*a,-6.51,h),(s*b,-6.51,k),(s*b,-6.51,k-.37),(s*a,-6.51,h-.37)],HONEY)
            if not self.far:
                for i in range(5):
                    def curl(j):
                        a=j*pi/4
                        return s*(5.16+.31*sin(a)),-6.65,8.104-.31*cos(a)
                    self.rod(curl(i),curl(i+1),.134,GOLD,5)
        self.rod((0,-6.57,10.56),(0,5.17,10.56),.16,GOLD)
        self.arch(0,-6.05,1.03,2.83,3.16,DARK,8)
        if self.far:
            self.box((0,-6.39,4.46),(5.39,1.18,.64),CAP)
            self.arch(0,-6.14,4.88,1.98,3.68,PANE,5)
            self.box((0,-7.53,.44),(7.7,3,.88),CAP)
            self.box((0,-7.57,.89),(3.43,2.95,.09),CORAL)
            for s in (-1,1):
                self.box((s*3.52,-6.19,4.14),(.98,.18,2.8),CORAL)
                self.arch(6.05*s,-4.63,2.06,1.4,2.11,PANE,4)
            return
        self.border(0,-6.18,1.05,2.83,3.16,.22,CEDAR)
        for j in range(10):
            x=(j-4.5)*.27
            h=1.73+sqrt(max(.01,1.35**2-(abs(x)+.11)**2))
            self.box((x,-6.128,1.04+h/2),(.257,.089,h),[OAK,'93502d','8e4725'][j%3])
        for s in (-1,1):
            for z in (1.26,2.24):
                self.box((s*.71,-6.198,z),(1.25,.09,.112),CEDAR)
            self.rod((s*.22,-6.36,2.05),(s*.22,-6.35,2.64),.065,GOLD,6)
            self.jewel(s*.22,-6.36,2.64,.108,GOLD)
            self.lantern(s*1.63,-6.65,3.34,1.03)
            self.post(s*2.15,-6.5,1.06,3.14,.29,CAP)
            for z,r in ((1.26,.41),(3.95,.38)):
                self.box((s*2.15,-6.5,z),(r*2,r*2,.39),CREAM)
                self.box((s*2.15,-6.5,z+.17),(r*2.1,r*2.1,.11),GOLD)
            self.box((s*3.05,-6.1,4.26),(.23,.32,6.49),OAK)
            self.rod((s*3.12,-6.44,7.22),(s*4.67,-6.44,7.22),.06,BRASS)
            self.jewel(s*4.72,-6.44,7.22,.14,GOLD)
            for y,c,u in [(-6.45,GOLD,1),(-6.48,CORAL,.922)]:
                self.face([(s*3.92+x*u,y,7.2+z*u) for x,z in
                           ((-.73,0),(.73,0),(.73,-2.82),(0,-3.33),(-.73,-2.82))],c)
            self.shoot(3.92*s,-6.54,5.02,.58)
        # Three lights, each with its own carved surround.
        for j in (-1,0,1):
            w,h=(1.04,2.69) if j else (2.04,3.49)
            x=j*1.79
            self.arch(x,-6.083,5.1,w+.17,h+.12,UMB)
            self.arch(x,-6.105,5.16,w,h-.06,PANE)
            self.border(x,-6.155,5.1,w+.16,h+.12,.135,CREAM)
            if j:
                self.box((x,-6.22,6.4),(.055,.05,2.61),HONEY)
                for z in (6.12,7.08):
                    self.box((x,-6.22,z),(w,.04,.065),HONEY)
            else:
                for s in (-1,1):
                    self.face([(x,-6.19,5.32),(x+s,-6.19,5.32),(x+s,-6.19,6.21),(x+s*.62,-6.19,6.15),(x,-6.19,5.74)],LIME)
                self.shoot(x,-6.22,5.68,1.03)
                for q in (-.65,.65):
                    self.box((x+q,-6.14,7.07),(.041,.051,2.44),HONEY)
                self.box((x,-6.148,7.61),(2,.068,.054),HONEY)
                self.box((x,-6.21,6.88),(.067,.05,2.9),BRASS)
        self.shoot(0,-6.18,9,.74)
        for x in (-2.58,-1.16,1.16,2.58):
            self.post(x,-6.27,5.02,2.43,.124,CAP)
        # Curved balustrade, stone balusters, central medallion.
        for z,h in ((4.29,.27),(5.18,.17)):
            self.box((0,-6.52,z),(5.52,1.34,h),CAP)
        for i in range(-6,7):
            x=i*.421
            self.lathe(x,-7.06,[(4.39,.14,BASE),(4.64,.079,STONE),(4.84,.129,CREAM),(5.13,.079,CAP)],4)
        for r,y,c in [(.61,-7.29,GOLD),(.53,-7.34,OAK)]:
            self.disk(0,y,4.81,r,.15,c,16)
        self.shoot(0,-7.38,4.56,.458)
        # Rear courtyard windows and slim dressed corner stones.
        self.frame((0,4.58,0),pi)
        for i in (-1,0,1):
            self.window(i*2.29,-.08,5.19,1.27,1.79)
        self.frame()

    def stairs(self):
        for j in range(6):
            y=-9.91+.5*j
            z=.18*j
            w=4.23-.13*j
            self.box((0,y/2-2.98,(z+.18)/2),(2*w,-5.96-y,z+.18),CREAM if j%2 else CAP)
            for b,c in [(3.5,BRASS),(3.18,CORAL)]:
                q=.015 if c==BRASS else .023
                end=y+.515 if j<5 else -6.21
                self.face([(-b/2,y-q,z),(b/2,y-q,z),(b/2,y-q,z+.18+q),(-b/2,y-q,z+.18+q)],c)
                self.face([(-b/2,y-q,z+.18+q),(b/2,y-q,z+.18+q),(b/2,end,z+.18+q),(-b/2,end,z+.18+q)],c)
        for s in (-1,1):
            self.lathe(s*3.35,-7.41,[(1.0,.458,BASE),(1.26,.268,CAP),(1.87,.644,STONE),(2,.677,GOLD)],8)
            self.bouquet(s*3.35,-7.41,2.08,.749)
            for j in range(2):
                self.bouquet(s*(5.17+j*1.17),-5.36,.49,1.05)

    def cupola(self):
        if self.far:
            self.lathe(0,0,[(7.95,2.24,BASE),(11.42,2.17,STONE),(11.62,2.37,GOLD),(13.41,.19,JADE)],8)
            self.shoot(0,0,13.4,1.17)
            return
        self.lathe(0,0,[(7.46,2.03,BASE),(9.27,2.15,CAP),(9.45,2.22,CREAM),(9.59,2.22,GOLD)],14)
        for i in range(8):
            a=(i+.5)*tau/8
            x,y=2.01*sin(a),-2.01*cos(a)
            self.post(x,y,9.56,2.25,.17,HONEY)
            for z in (9.72,11.62):
                self.post(x,y,z,.188,.25,GOLD)
        self.bell(0,-1.12,10.23,1.69)
        self.lathe(0,0,[(11.7,2.27,OAK),(11.87,2.46,BRASS),(12.01,2.43,GOLD),
                       (12.61,2.21,JADE),(13.03,1.81,MOSS),(13.43,.92,MOSS),(13.59,.24,LEAF)],16)
        for i in range(8):
            a=i*tau/8
            points=[(sin(a)*r,-cos(a)*r,z) for z,r in [(12,2.45),(12.64,2.24),(13.07,1.85),(13.46,.96),(13.63,.2)]]
            for u,v in zip(points,points[1:]):
                self.rod(u,v,.058,GOLD)
        self.post(0,0,13.48,.3,.36,BRASS)
        self.shoot(0,0,13.67,1.14,True)

    def build(self):
        self.wings()
        for side in (-1,1):
            self.spire(side*10.48,-4.12)
        self.pediment()
        self.cupola()
        if not self.far:
            self.stairs()
        self.export(10000,far=self.far)


if __name__ == '__main__':
    for distant in (False,True):
        ek.reset()
        Court(distant).build()
