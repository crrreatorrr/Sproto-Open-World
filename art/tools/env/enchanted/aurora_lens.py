"""Aurora Lens, Tarnhollow. Blender -b --factory-startup -P this_file."""
from math import atan2, cos, sin, pi, tau, exp
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.springs import Spring, ring

POOL = .97
INK, LAPIS, EDGE = '142849', '233f78', '465b8a'
SILVER, LIGHT, ICE, SHADE = 'bebed0', 'fff4df', 'e4e7fa', '606781'
GLASS = '134ba3'


class Aurora(Spring):
    @staticmethod
    def paint_face(points, color):
        # The static pigment follows the same spiral as the live northern lights.
        # Shared points at each longitude keep the diagonal wash continuous.
        if color == GLASS:
            for x, y, z in points:
                a = atan2(y,x)
                wave = z - 5.1 - 1.14*sin(2*a+.75) - .21*sin(4*a+z)
                fire = exp(-3.4*wave*wave)
                v = .5+.5*cos(19*a)
                yield (.006+.13*fire, .045+.16*v+.76*fire, .41+.33*v+.24*fire, 1)
        else:
            yield from Spring.paint_face(points, color)

    def flutes(self, profile, spread, count, bevel=.04):
        # A comb of peaked silver blades. Profiles follow the curved glass.
        # Each blade has a folded ridge, a shaded return, and a pointed cap.
        for j in range(-count,count+1):
            q = j/count
            last = None
            for i,(z,r,w) in enumerate(profile):
                t = i/(len(profile)-1)
                x = j*w
                y = -r + x*x/(2*r)
                h = z - spread*abs(q)*t*t
                d = bevel*(.75+.25*cos(q*pi))
                row = [(x-w*.51,y,h),(x,y-d,h),(x+w*.51,y,h),(x,y+d*1.9,h)]
                if last:
                    for k,c in enumerate((LIGHT if j==0 else ICE,SILVER,'858aa9','d0cdda')):
                        self.face([last[k],last[(k+1)%4],row[(k+1)%4],row[k]],c)
                last = row
            tip=(x*1.025,y-d*.42,h+w*.94)
            for k,c in enumerate((LIGHT,ICE,SILVER,SHADE)):
                self.face([row[k],row[(k+1)%4],tip],c)

    def basin(self):
        n = 16 if self.far else 48
        self.frame()
        shell = [(-.15,3,INK),(.26,3,LAPIS),(.32,2.88,ICE),(.96,2.88,LAPIS),
                 (1.055,2.885,ICE),(1.055,2.708,LIGHT),(.85,2.695,EDGE)]
        if not self.far:
            shell = [(-.15,2.97,INK),(.05,3,INK),(.235,3,LAPIS),(.26,3.01,SHADE),
                     (.305,2.997,SILVER),(.32,2.965,LIGHT),(.32,2.88,ICE),
                     (.365,2.88,EDGE),(.925,2.88,LAPIS),(.945,2.90,SHADE),
                     (1.025,2.90,SILVER),(1.055,2.876,LIGHT),(1.055,2.731,ICE),
                     (1.025,2.70,SILVER),(.805,2.70,INK)]
        self.lathe(0,0,shell,n)
        self.pool(2.72,POOL,n)
        if not self.far:
            for j in range(8):
                self.frame(angle=j*pi/4)
                self.flutes([(.312,2.91,.052),(.58,2.91,.122),(.94,2.93,.175)],.393,3,.055)

        self.frame()
        rows=[(.9,1.04,INK),(1.24,1.0,LAPIS),(1.32,.81,ICE),(1.54,.79,LAPIS),
              (1.605,.72,ICE),(1.61,.515,SILVER),(2.13,.457,ICE),
              (2.65,.555,SILVER),(3.18,1.035,ICE)]
        self.lathe(0,0,rows,12 if self.far else 24)
        for j in range(4):
            self.frame(angle=j*pi/2)
            if self.far:
                self.flutes([(1.6,.476,.23),(2.69,.635,.245),(3.5,1.30,.356),
                             (4.93,1.7,.362)],.72,1,.09)
            else:
                self.flutes([(1.57,.49,.108),(2.06,.486,.107),(2.54,.574,.119),
                             (2.99,.847,.137),(3.49,1.323,.156),(3.93,1.604,.183),
                             (4.48,1.731,.184),(5.19,1.68,.166)],1.08,3,.069)

    def lens(self):
        self.frame()
        n,h = (16,9) if self.far else (40,21)
        for j in range(h+1):
            a = -1.43+2.855*j/h
            z = 5.07+2.24*sin(a)
            r = 1.596*cos(a)*(1-.114*sin(a))
            row = ring(r,z,n)
            if j:
                for k in range(n):
                    # U=.22 flags glass, V follows the water skin from the finial.
                    self.wet([last[k-1],last[k],row[k],row[k-1]],GLASS,
                             [(.22,1-(j-1)/h)]*2+[(.22,1-j/h)]*2)
            last=row
        self.lathe(0,0,[(7.16,.405,SHADE),(7.216,.447,ICE),(7.362,.431,SILVER),
                       (7.394,.361,LIGHT)],12 if self.far else 24)
        # A solid central spear with four smaller pairs of folded side leaves.
        self.lathe(0,0,[(7.36,.132,SHADE),(8.12,.124,ICE),(8.36,.008,LIGHT)],8)
        for i in range(4):
            self.frame(angle=pi*i/2)
            for j in range(1 if self.far else 2):
                def flute(z,r,w):
                    return [(-w,-r,z),(0,-r-.066,z),(w,-r,z),(0,-r+.074,z)]
                base=flute(7.37,.105+j*.065,.078)
                shoulder=flute(7.77-j*.114,.213+j*.078,.125)
                self.skin(base,shoulder,SILVER)
                for k,c in enumerate((ICE,LIGHT,SILVER,ICE)):
                    self.face([shoulder[k-1],shoulder[k],(0,-.234-j*.097,8.05-j*.194)],c)

    def water(self):
        for j in range(10):
            self.frame(angle=tau*(j+.5)/10)
            self.jet(.924,1.23,2.41,POOL,1.03,.046,j)
        # Separate falling streams leave real gaps through to the far side.
        for j in range(4):
            for k in range(-3,4,3 if self.far else 1):
                self.frame(angle=j*pi/2+pi/4+.131*k)
                r = 1.56+.06*cos(9*k)
                levels = [(4.89,1.58,0),(4.42,1.616,.18),(POOL,r+.072,1)]
                for i,(z,y,v) in enumerate(levels):
                    w = .019 if self.far else .013+.007*cos(7*k)
                    row = [(x,-y+d,z) for x,d in [(-w,0),(0,-w),(w,0)]]
                    if i:
                        for s in range(3):
                            self.wet([row[s-1],row[s],last[s],last[s-1]],
                                     ('74c9ec','e3ffff','a0e4ff')[s],
                                     [(.48,v)]*2+[(.48,levels[i-1][2])]*2)
                    last=row
                if not self.far and k%2==0:
                    self.splash(0,-r-.072,POOL,.18,True)


if __name__ == '__main__':
    for far in (False,True):
        ek.reset()
        model=Aurora('mountains_fountain',far)
        model.basin()
        model.lens()
        model.water()
        model.export(10000,far=far)
