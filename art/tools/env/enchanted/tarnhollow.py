"""The star of the tarn. One cedar and enamel motif shared by three outdoor pieces.
Metres, with the sign facing -Y. Origin is on the ground between the gateposts.
"""
from math import pi, cos, sin, tau
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.village import Green
from enchanted.bellmere import BRASS, CEDAR, DARK, GOLD, GLOW, HONEY, OAK, ROOFS, SLATE, STONE

SNOW, ICE, BLUE, SUN, AMBER = 'fffdfa', 'c4d7f8', '103779', 'fff199', 'ef9819'
SIDES = (-1, 1)


class Alpine(Green):
    def badge(self, x, y, z, r):
        # Raised cloisonne rim, four cut-gold points.
        def ring(d, f):
            return [(x+r*f*u, y-r*d, z+r*f*h) for u,h in [(-1,0),(0,-1),(1,0),(0,1)]]
        if self.far:
            self.face(ring(.13,1), GOLD)
            self.face(ring(.15,.78), BLUE)
            self.face(ring(.17,.39), SUN)
            return
        self.prism(ring(-.15,.94), ring(.04,1), DARK)
        self.skin(ring(.04,1), ring(.14,.90), GOLD)
        self.skin(ring(.14,.9), ring(.14,.78), AMBER)
        self.face(ring(.13,.8), BLUE)
        for j in range(4):
            def point(delta, length):
                a = j*pi/2 + delta
                return (x+r*length*cos(a), y-r*.16, z+r*length*sin(a))
            ridge = (x, y-r*.32, z)
            self.face([ridge,point(-pi/4,.18),point(0,.65)],SUN)
            self.face([ridge,point(0,.65),point(pi/4,.18)],AMBER)

    def column(self, x, z, w, h, color):
        self.box((x,0,z),(w,w,h),color)

    def footing(self, x):
        if self.far:
            self.column(x,.69,1.38,1.65,SLATE)
        else:
            self.column(x,.1,1.68,.50,STONE)
            self.column(x,.84,1.23,1.05,'5b5a6c')
            # Stagger the joints between courses of tapered granite.
            for j in range(3):
                w = .76-.038*j
                for i in range(2):
                    for k in range(2):
                        def block(d):
                            h = w-.036*d
                            return [((a+i-1)*h+.009*(1-2*a)+x,(b+k-1)*h+.009*(1-2*b),
                                     .35+j*.35+.336*d) for a,b in [(0,0),(1,0),(1,1),(0,1)]]
                        self.prism(block(0),block(1),self.random.choice([SLATE,'8d92a6','9599aa']))
            self.column(x,1.37,1.48,.08,DARK)
        self.column(x,1.45,1.51,.12,GOLD)
        self.column(x,1.56,1.39,.11,SNOW)
        for i in range(2):
            self.frame((x,0,0),i*pi)
            self.badge(0,-.764,.91,.48)
        self.frame()

    def beacon(self):
        self.footing(0)
        def square(z, r):
            return [(i*r,j*r,z) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        self.column(0,1.68,1.08,.14,DARK)
        self.prism(square(1.73,.429),square(2.59,.599),GLOW)
        self.column(0,2.67,1.68,.16,BRASS)
        if not self.far:
            self.column(0,1.79,.99,.095,GOLD)
            self.column(0,2.59,1.42,.088,DARK)
            for i in range(4):
                self.frame(angle=i*pi/2)
                self.rod((.43,-.43,1.75),(.61,-.61,2.6),.079,DARK,5)
                for s in SIDES:
                    self.rod((0,-.46,1.78),(.52*s,-.62,2.6),.031,AMBER)
                    self.rod((0,-.62,2.6),(.43*s,-.46,1.78),.031,AMBER)
                self.jewel(0,-.53,2.19,.115,SUN)
            self.frame()
        for j in range(3):
            self.skin(square(2.75+j*.19,.85-j*.236),square(2.94+j*.19,.59-j*.236),ROOFS[0][3-j])
            if not self.far:
                for i in range(4):
                    self.frame(angle=i*pi/2)
                    a = j*.19
                    for k in range(6-2*j):
                        x = (k-3+j)*.257
                        self.face([(x,-.824+.236*j,2.782+a),(x+.018,-.824+.236*j,2.782+a),
                                   (x*.7+.018,-.589+.236*j,2.953+a),(x*.7,-.589+.236*j,2.953+a)],BLUE)
                    if j==0:
                        self.rod((.85,-.85,2.76),(.119,-.119,3.33),.062,ROOFS[0][4])
                        self.rod((-.82,-.82,2.77),(.82,-.82,2.77),.062,ICE,6)
                        for k in range(7):
                            self.jewel((k-3)*.216,-.755,2.793,self.random.uniform(.105,.18),SNOW)
                self.frame()
        self.column(0,3.35,.33,.115,BRASS)
        self.lathe(0,0,[(3.36,.052,BRASS),(3.53,.194,AMBER),(3.81,.009,GOLD)],6)

    def starrail(self):
        for s in SIDES:
            x = s*1.99
            self.column(x,.105,.56,.43,STONE)
            self.column(x,.84,.377,1.13,CEDAR)
            self.column(x,1.38,.51,.15,GOLD)
            if self.far:
                self.column(x,1.49,.49,.115,SNOW)
                continue
            self.column(x,.32,.445,.088,BRASS)
            self.column(x,1.266,.465,.112,DARK)
            self.lathe(x,0,[(1.44,.328,ICE),(1.53,.295,SNOW),(1.63,.13,SNOW)],8,pi/8)
            self.jewel(x,-.186,1.038,.104,GOLD)
            self.jewel(x,.186,1.038,.104,GOLD)
        for z in (.51,1.039):
            if self.far:
                self.box((0,0,z),(3.89,.21,.21),CEDAR)
                continue
            # Bow the rails toward the centre, with an uneven lip of snow.
            def section(i):
                t = i/12
                x = 3.72*(t-.5)
                h = z-.063*sin(pi*t)+.016*sin(5*pi*t)
                return [(x,y,h+d) for y,d in [(-.1,-.105),(.1,-.105),(.1,.105),(-.1,.105)]]
            for i in range(12):
                a,b = section(i),section(i+1)
                self.skin(a,b,CEDAR if i%3 else HONEY)
                self.rod(a[0],b[0],.032,OAK)
                if z>1:
                    self.rod(a[3],b[3],.049,ICE,6)
                    self.rod(a[3],b[3],self.random.uniform(.05,.085),SNOW,7)
        for a in (0,pi):
            self.frame(angle=a)
            self.badge(0,-.163,.72,.537)
        self.frame()

    def bellgate(self):
        for s in SIDES:
            x = s*2.55
            self.footing(x)
            self.column(x,2.88,.885,2.68,CEDAR)
            self.rod((x,0,3.19),(1.36*s,0,4.21),.224,OAK)
            self.rod((x,0,3.35),(3.51*s,0,4.18),.187,OAK)
            if self.far:
                continue
            for a in (0,pi):
                self.frame((x,0,0),a)
                for sign in SIDES:
                    self.box((.38*sign,-.44,2.87),(.073,.068,2.5),OAK)
                for k in range(4):
                    z = 1.65+.394*k
                    self.rod((0,-.47,z),(0,-.47,z+.41),.043,BRASS)
                    for sign in SIDES:
                        self.blade((0,-.47,z),(.267*sign,-.47,z+.43),(.1,0,-.064*sign),GOLD,AMBER)
                self.blade((0,-.47,3.12),(0,-.47,3.88),(.134,0,0),SUN,GOLD)
                self.frame()
        self.box((0,0,4.21),(8.1,.68,.32),OAK)
        self.box((0,0,4.39),(7.92,.67,.09),HONEY)
        self.bell(0,0,2.72,1.34)
        self.rod((0,0,3.79),(0,0,4.25),.084,BRASS,6)
        if not self.far:
            for z,r in [(2.84,.656),(2.94,.538),(3.45,.426)]:
                self.lathe(0,0,[(z-.04,r,BRASS),(z,r+.022,GOLD),(z+.046,r,AMBER)],16)
            self.jewel(0,0,2.59,.135,GOLD)
        # A swept gable. Tile courses overlap the darker under-roof.
        for side in SIDES:
            def roof(t, y, lift=0):
                return (side*4.18*t, y, 6.39-4.16*t+2.41*t*t+.25*t**15+lift)
            n = 3 if self.far else 9
            for j in range(n):
                t,u = j/n,(j+1)/n
                a,b = (t,u) if side>0 else (u,t)
                self.face([roof(a,-1.08),roof(b,-1.08),roof(b,1.08),roof(a,1.08)],ROOFS[2][2])
                self.face([roof(b,-1.08,-.047),roof(a,-1.08,-.047),roof(a,1.08,-.047),roof(b,1.08,-.047)],DARK)
                if not self.far:
                    for k in range(6):
                        y = -.99+k*.33
                        def corner(v,d):
                            return roof(v,y+d,.095 if v==u else .014)
                        self.face([corner(a,0),corner(b,0),corner(b,.322),corner(a,.322)],
                                  self.random.choice(ROOFS[2][1:]))
                for end in SIDES:
                    y = 1.04*end
                    self.rod(roof(t,y,-.072),roof(u,y,-.072),.17,CEDAR,5)
                    self.rod(roof(t,y,.094),roof(u,y,.094),.139,SNOW,5)
                    if not self.far:
                        self.rod(roof(t,1.185*end,-.012),roof(u,1.185*end,-.012),.049,GOLD,3)
                        if j%2: self.jewel(*roof(t,y,.115),self.random.uniform(.13,.185),SNOW)
            self.rod(roof(1,-1.09),roof(1,1.09),.161,HONEY,6)
            self.rod(roof(1,-1.1,.14),roof(1,1.1,.14),.163,SNOW,6)
            for end in SIDES:
                self.jewel(*roof(1,1.07*end,.256),.137,GOLD)
            self.rod((0,0,6.1),(1.73*side,0,4.32),.165,HONEY)
        self.rod((0,-1.14,6.46),(0,1.14,6.46),.164,SNOW,7)
        for a in (0,pi):
            self.frame(angle=a)
            self.box((0,-.69,5.27),(.23,1.15,1.97),OAK)
            self.badge(0,-1.246,5.394,.96)
        self.frame()


if __name__ == '__main__':
    for name in ek.only_args() or ['bellgate','beacon','starrail']:
        for far in (False,True):
            ek.reset()
            model = Alpine('mountains_'+name,far)
            getattr(model,name)()
            model.export(4000,far=far)
