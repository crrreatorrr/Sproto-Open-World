"""Willowrun's market at the well. Metres, Z up, shop and cart facing -Y."""
import sys
from math import sin, cos, pi, tau
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.village import Green, SIGNS, GREEN, LEAF, CANVAS
from enchanted.bellmere import GOLD, BRASS, CEDAR, OAK, HONEY, DARK, MILK, CAP, STONE

TEAL, SEA, SUN = '126261', '298483', 'ffcf44'
SAFFRON, EARTH = 'ec9328', '583526'


class Market(Green):
    def cloth(self, x, width, count, profile, stripe):
        # Paired surfaces for the bowed sailcloth and a turned hem.
        for i in range(count):
            a = x+width*(i/count-.5)
            b = a+width/count
            c = stripe if i%2 == 0 else CANVAS
            for (y,z),(v,h) in zip(profile,profile[1:]):
                panel = [(a,y,z),(b,y,z),(b,v,h),(a,v,h)]
                self.face(panel,c)
                if not self.far:
                    self.face(panel[::-1],c)
            if self.far:
                continue
            for y,z in (profile[0],profile[-1]):
                if y < -1 and y > -3:
                    continue
                hem = [((a+b)/2-(b-a)*.5*cos(pi*j/8),y,z-.045-.21*sin(pi*j/8)) for j in range(9)]
                for j in range(8):
                    u,v,h = hem[j]
                    p,q,k = hem[j+1]
                    self.face([(u,v,h),(p,q,k),(p,q,k+.045),(u,v,h+.045)],GOLD)
                flap = [(a,y,z)]+[(u,v,h+.045) for u,v,h in hem[1:-1]]+[(b,y,z)]
                self.face(flap,c)
                self.face(flap[::-1],c)

    def ring(self, x, y, z, r, w, depth, n, c):
        # Axial rings in the plane of the shop front or wheel.
        def loop(d,h):
            return [(x+d*cos(i*tau/n),y+h,z+d*sin(i*tau/n)) for i in range(n)]
        rows = [loop(r,0),loop(r,-depth),loop(r-w,-depth),loop(r-w,0)]
        for i in range(4):
            self.skin(rows[i-1],rows[i],GOLD if i==2 else c)

    def baker_cottage(self):
        self.box((0,0,1.96),(7.4,5.6,3.92),MILK)
        self.box((0,0,.1),(7.59,5.78,.88),STONE)
        self.roof(0,0,3.88,4.27,3.46,2.93,2,3 if self.far else 6,3 if self.far else 9)
        for z,c in ((.62,DARK),(3.87,OAK)):
            self.box((0,0,z),(7.64,5.85,.21),c)
        for s in SIGNS:
            self.frame(angle=0 if s==1 else pi)
            self.gable(-2.805,3.88,4.27,2.94)
            self.frame()
            for t in SIGNS:
                self.box((s*3.63,t*2.73,2.15),(.35,.36,3.64),OAK)
                if not self.far:
                    self.box((s*3.63,t*2.73,.3),(.56,.58,.63),CAP)
            self.frame(angle=s*pi/2)
            self.opening(0,-3.71,1.24,1.39,1.82,leaded=False)
            if not self.far:
                for t in SIGNS:
                    self.box((t*1.23,-3.73,2.26),(.155,.14,3.15),CEDAR)
                    self.rod((t*1.23,-3.76,2.52),(t*2.58,-3.76,3.81),.12,OAK)
            self.frame()
        self.box((1.91,1.53,5.91),(.94,.9,2.82),CAP)
        self.box((1.91,1.53,7.28),(1.13,1.08,.3),'b34c2c')
        self.box((1.91,1.53,7.443),(.72,.71,.042),EARTH)
        if not self.far:
            for i in range(4):
                self.box((1.91,1.53,5.51+.42*i),(.96,.92,.045),STONE)
                self.box((1.91+(-1)**i*.17,1.53,5.72+.42*i),(.043,.922,.4),STONE)
            self.frame(angle=pi)
            self.opening(0,-2.82,1.25,1.36,1.84,leaded=False)
            self.frame()

        self.arch(0,-2.99,.09,2.01,3.19,DARK,10,.23)
        self.arch(0,-3.01,.11,1.69,3.02,TEAL)
        self.box((0,-3.08,.088),(2.21,.97,.22),CAP)
        if not self.far:
            for i in range(-3,4):
                self.box((i*.22,-3.028,1.53),(.014,.024,2.59-.041*i*i),SEA)
            self.ring(0,-3.06,1.96,.224,.061,.072,14,BRASS)
            self.disk(0,-3.16,2.17,.098,.16,GOLD,8)
            self.disk(-.61,-3.123,1.31,.084,.11,GOLD,8)
        for s in SIGNS:
            x = 2.22*s
            self.opening(x,-2.82,1.19,1.4,1.77,leaded=not self.far)
            self.cloth(x,2.53,7,[(-3.88,3.44),(-3.63,3.64),(-3.29,3.74),(-2.77,3.78)],SAFFRON)
            if not self.far:
                self.flowers(x,-2.94,1.15,1.69,6)
                for j in range(5):
                    self.jewel(x+.31*(j-2),-3.36,1.32+.05*sin(j),.123,SUN if j%2 else 'fff6da')
                self.rod((x-1.26,-3.855,3.436),(x+1.26,-3.855,3.436),.059,OAK)
        self.disk(0,-3.133,4.98,1.01,.36,DARK,12 if self.far else 24)
        if self.far:
            self.disk(0,-3.15,4.98,.75,.02,BRASS,8)
            return
        self.ring(0,-3.131,4.98,.956,.091,.08,24,BRASS)
        # Three ears of grain in relief.
        for s in (-1,0,1):
            def stalk(u,v):
                return (u+.41*s*v,-3.19,4.34+v*(1-.25*abs(s)))
            self.rod(stalk(0,0),stalk(0,1.11),.031,GOLD)
            for i in range(3):
                v = .44+i*.189
                for t in SIGNS:
                    self.blade(stalk(0,v),stalk(t*.165,v+.258),(-.071*t,0,.048),GOLD,SUN)
            self.blade(stalk(0,.993),stalk(0,1.31),(.1,0,0),SUN,GOLD)

    def fruit_cart(self):
        self.box((0,0,.945),(1.91,1.2,.485),OAK)
        self.box((0,0,1.186),(2.04,1.306,.112),HONEY)
        self.box((0,0,.702),(2.07,1.35,.113),CEDAR)
        self.rod((0,-.946,.568),(0,.946,.568),.094,DARK)
        for s in SIGNS:
            self.box((-.36,s*.474,.629),(3.34,.138,.157),CEDAR)
            for t in SIGNS:
                self.box((s*.901,t*.545,1.697),(.115,.122,1.971),CEDAR)
            if not self.far:
                for i in range(8):
                    self.box(((i-3.5)*.237,.613*s,.938),(.221,.054,.355),[CEDAR,HONEY,OAK][i%3])
                for i in range(5):
                    self.box((s*.96,(i-2)*.224,.938),(.052,.211,.354),[OAK,CEDAR,HONEY][i%3])
                for t in SIGNS:
                    self.disk(t*.898,s*.661-.052,1.19,.056,.093,GOLD,6)
            self.frame(angle=0 if s>0 else pi)
            if self.far:
                self.disk(0,-.877,.57,.57,.135,OAK,10)
            else:
                self.ring(0,-.721,.57,.573,.097,.143,18,OAK)
                for i in range(5):
                    x,z = .497*cos(i*pi/5),.497*sin(i*pi/5)
                    self.rod((-x,-.785,.57-z),(x,-.785,.57+z),.052,HONEY)
                self.disk(0,-.935,.57,.145,.236,BRASS,9)
                self.disk(0,-.986,.57,.081,.067,GOLD,8)
            self.frame()

        n = 5 if self.far else 10
        profile = [(-.834*cos(i*pi/n),2.285+.582*sin(pi*i/n)) for i in range(n+1)]
        self.cloth(0,2.215,7,profile,SEA)
        if not self.far:
            for x in (-1.08,1.08):
                for (y,z),(v,h) in zip(profile,profile[1:]):
                    self.rod((x,y,z),(x,v,h),.048,GOLD)
        for s in SIGNS:
            c = 'e93a1d' if s<0 else SUN
            for j in range(1 if self.far else 3):
                for i in range(3):
                    x,y = s*(.16+.277*i),(j-1)*.296
                    self.fruit(x,0 if self.far else y,1.343,.232 if self.far else .163,c,s>0)
            if not self.far:
                for i in range(4):
                    x,y = s*(.31+.305*(i%2)),.153*(-1)**(i//2)
                    self.fruit(x,y,1.587,.167,c,s>0)
                    self.rod((x,y,1.72),(x+.025,y,1.837),.016,DARK)
                    self.blade((x,y,1.785),(x-.17,y,1.892),(.026,.053,-.046),GREEN,LEAF)
        if not self.far:
            for w,c,y in ((.239,GREEN,-.673),(.181,CANVAS,-.677)):
                self.face([(-.29-w,y,1.238),(-.29,y,.904),(-.29+w,y,1.238)],c)

    def flower_rail(self):
        for s in SIGNS:
            x = s*1.514
            self.box((x,0,.553),(.268,.285,1.32),OAK)
            self.box((x,0,.083),(.366,.37,.315),HONEY)
            self.box((x,0,1.146),(.363,.363,.136),HONEY)
            self.lathe(x,0,[(1.201,.17,BRASS),(1.289,.264,GOLD),(1.48,.009,GOLD)],4,pi/4)
            if not self.far:
                for t in SIGNS:
                    self.rod((x*.916,.067*t,.561-.31*t),(0,.067*t,.561+.31*t),.092,CEDAR)
        for z in (.204,.954):
            self.box((0,0,z),(3.04,.206,.175),HONEY)
        self.box((0,0,.582),(.149,.19,.827),OAK)
        self.box((0,.211,.875),(2.91,.391,.36),CEDAR)
        self.box((0,.21,1.059),(2.943,.444,.069),GREEN)
        for i in range(8 if self.far else 18):
            x = (i+.5)*2.71/(8 if self.far else 18)-1.355
            y = self.random.uniform(.04,.35)
            h = self.random.uniform(1.19,1.31)
            self.jewel(x,y,1.112,.203,GREEN if i%2 else LEAF)
            if self.far:
                self.jewel(x,y,h,.188,SUN if x>0 else '9468d6')
                continue
            for s in SIGNS:
                self.blade((x,y,1.03),(x+.16*s,y-.241,h),(.078,.033,-.06*s),GREEN,LEAF)
                self.blade((x,y,1.03),(x+.083*s,y+.21,h+.148),(.059,.02,-.06*s),GREEN,LEAF)
            if i < 9:
                for t in SIGNS:
                    top = h+self.random.uniform(.1,.485)
                    u = x+.12*t
                    self.rod((x,y,1.06),(u,y,top),.018,GREEN)
                    for j,c in enumerate(('805aca','9268d3','b286ea','d4baf9')):
                        self.jewel(u-.024*t*(3-j),y,top-.084*(3-j),.097-.011*j,c)
            else:
                for t in SIGNS:
                    u,v,z = x+.063*t,y+.129*t,h+.067*t
                    for j in range(5):
                        a = tau*j/5
                        self.jewel(u+.071*cos(a),v+.048*sin(a),z+.051*sin(a),.06,SUN)
                    self.jewel(u,v-.026,z+.028,.051,SAFFRON)


if __name__ == '__main__':
    for name in ek.only_args() or ['baker_cottage','fruit_cart','flower_rail']:
        for far in (False,True):
            ek.reset()
            model = Market('river_'+name,far)
            getattr(model,name)()
            model.export(4000,far=far)
