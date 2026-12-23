"""Maple Terraces tea garden. Blender metres, -Y faces the path.
Rebuild with Blender -b --factory-startup -P art/tools/env/enchanted/maple.py
then node tools/build-env-props.mjs enchanted and bake the zen region and map.
"""
from math import pi, tau, cos, sin
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.village import Green, SIGNS
from enchanted.bellmere import GOLD, BRASS, GLOW, CEDAR, OAK

RED, DARK, EDGE = 'bc3823', '632d21', 'e45328'
TEAL, LEAF, LIGHT = '115358', 'ffbc32', 'ffe984'
STONE, CAP, FOOT = '938486', 'cebba8', '665c64'
PATINA, JADE = '285251', '446d60'
TILE = ('3f506f', '526181', '617396')
GLAZE = ('295064', '396577', '517b86')


class TeaGarden(Green):
    def maple(self, x, y, z, size):
        # Raised asymmetric facets catch the light on the gold embroidery.
        outline = [(0,1), (-.24,.4), (-.79,.68), (-.55,.09), (-1,.2),
                   (-.66,-.35), (-.08,-.48), (0,-.95), (.08,-.48), (.66,-.35),
                   (1,.2), (.55,.09), (.79,.68), (.24,.4)]
        ring = [(x+u*size, y, z+v*size) for u,v in outline]
        for i,p in enumerate(ring):
            self.face([ring[i-1],p,(x,y-.07*size,z)], LEAF if i%2 else LIGHT)

    def lamp(self, x, y, z, r, red=False):
        body = 'f63417' if red else GLOW
        if self.far:
            rows = [(-1,.45,DARK),(-.47,.95,body),(.53,.95,body),(1,.45,body)]
        else:
            rows = [(-2.24,.21,RED),(-1.38,.09,RED),(-1.25,.18,GOLD),(-1.13,.09,BRASS),
                    (-1.06,.46,DARK),(-.90,.46,DARK)]
            for i in range(1,11):
                t = (i-6)*.18
                # Alternate folds and bright paper, with a thin painted rib.
                w = (1-t*t)**.5
                rows.append((t,w,body))
                if i < 10:
                    rows.append((t+.019,w,'a02319' if red else 'e78924'))
            rows.extend([(1.03,.47,DARK),(1.09,.21,BRASS)])
        self.lathe(x,y,[(z+h*r,w*r,c) for h,w,c in rows],6 if self.far else 12)
        if red:
            for s in SIGNS:
                self.maple(x,y+s*1.01*r,z,.61*r)

    def lantern_screen(self):
        for s in SIGNS:
            x = 2.12*s
            self.box((x,0,1.94),(.43,.43,3.35),RED)
            self.rod((x,0,-.1),(x,0,.4),.57,FOOT,4,.44)
            self.box((x,0,.49),(.54,.54,.18),BRASS)
            self.rod((x,0,3.55),(x,0,3.85),.44,GOLD,4,.05)
            if not self.far:
                self.box((x,0,3.48),(.53,.53,.12),DARK)
                self.box((x,0,3.17),(.52,.52,.17),BRASS)
                for j in range(3):
                    u = 1.69*s
                    h = 3.04-.185*j
                    self.face([(u+dx*s,-.12,h+dh) for dx,dh in
                               [(-.1,0),(.08,.06),(.19,-.14),(.01,-.2)]], 'fff0cc')
        def point(x,dy=0,dz=0):
            return (x,dy,2.72+.11*x*x+dz)
        n = 6 if self.far else 18
        for j in range(n):
            a,b = [4.24*(k/n-.5) for k in (j,j+1)]
            self.rod(point(a,.04,.09),point(b,.04,.09),.108,RED,5)
            if not self.far:
                self.rod(point(a,-.1),point(b,-.1),.116,BRASS if j%2 else GOLD,6)
        for x in (-1.09,0,1.09):
            z,r = (2.12,.415) if x else (1.91,.535)
            self.rod((x,0,z+.9*r),point(x,0,.13),.043,DARK)
            self.lamp(x,0,z,r,x==0)

    def roof(self, x, y, z, rise, colors):
        # Four radial tile fields. The tips curl back up above the valley
        # of the eave. Each hip has a raised gold spine.
        rows,cols = (3,4) if self.far else (7,14)
        for i in range(4):
            self.frame(angle=i*pi/2)
            w,d = (x,y) if i%2==0 else (y,x)
            def p(u,v,offset=0):
                return (u*v*w,-v*d,z+rise*((1-v)**2+.26*v**3*u**6)+offset)
            for j in range(rows):
                a,b = [.05+.95*k/rows for k in (j,j+1)]
                for l in range(cols):
                    u,v = [2*k/cols-1 for k in (l,l+1)]
                    self.face([p(u,b),p(v,b),p(v,a),p(u,a)],colors[1] if self.far else
                              self.random.choice((colors[0],colors[1],colors[1],colors[2])))
                    if j==rows-1:
                        self.face([p(u,b,-.19),p(v,b,-.19),p(v,b),p(u,b)],colors[0])
                        self.face([p(v,b,-.19),p(u,b,-.19),(0,0,z-.23)],DARK)
                self.rod(p(1,a),p(1,b),.087,GOLD,5)
            if not self.far:
                self.rod(p(1,1,-.13),p(1,1.045,.19),.14,GOLD,5,.014)
                for k in range(-5,6):
                    self.box((k*w*.145,-d*.84,z-.24),(.13,.34,.14),GOLD)
        self.frame()
        self.lathe(0,0,[(z+rise+h,r,c) for h,r,c in
                       [(-.27,.5,BRASS),(-.14,.46,GOLD),(-.04,.26,BRASS),
                        (.05,.29,GOLD),(.14,.16,BRASS),(.29,.23,GOLD),(.58,.02,LEAF)]],
                   6 if self.far else 10)

    def steps(self, d):
        for i in range(4):
            self.box((0,-d-.33*i,.4-.1*i),(2.56,.36,.8-.2*i),CAP)
        for s in SIGNS:
            self.rod((1.33*s,-d-1.17,.18),(1.33*s,-d+.13,.95),.176,CEDAR)
            self.box((1.33*s,-d-1.17,.16),(.26,.22,.34),GOLD)

    def belfry(self):
        self.box((0,0,.25),(5.05,5.05,.72),STONE)
        self.box((0,0,.7),(5.12,5.12,.2),CAP)
        self.steps(2.71)
        for i in range(4):
            self.frame(angle=i*pi/2)
            self.box((1.84,1.84,2.66),(.41,.41,3.7),RED)
            self.rod((1.84,1.84,.8),(1.84,1.84,1.2),.58,FOOT,4,.49)
            self.box((1.84,1.84,1.27),(.64,.64,.14),GOLD)
            self.box((0,1.84,4.44),(4.85,.37,.39),DARK)
            if not self.far:
                self.box((1.84,1.84,4.08),(.64,.64,.27),RED)
                for s in SIGNS:
                    self.rod((1.84*s,1.84,3.48),(1.13*s,1.84,4.28),.16,RED)
        self.frame()
        self.box((0,0,4.42),(4,.29,.35),DARK)
        rows = [(1.62,1.03,PATINA),(1.77,1.03,JADE),(1.81,.96,GOLD),
                (2.11,.923,BRASS),(2.16,.925,GOLD),(2.57,.888,PATINA),
                (3.21,.81,JADE),(3.52,.69,PATINA),(3.56,.69,GOLD),
                (3.8,.42,JADE),(3.86,.13,PATINA),(4.4,.09,DARK)]
        self.lathe(0,0,rows,8 if self.far else 20)
        if not self.far:
            for i in range(16):
                self.frame(angle=i*tau/16)
                self.kite(0,-.948,1.96,.144,.123,GOLD)
                self.kite(0,-.954,1.96,.069,.064,DARK)
                for j in range(3):
                    self.jewel(0,-.87+.026*j,2.83+.21*j,.079,GOLD)
                if i%4==0:
                    self.rod((0,-.93,2.15),(0,-.70,3.52),.049,PATINA)
        self.frame()
        self.roof(3.17,3.17,4.91,1.64,TILE)

    def teahouse(self):
        self.box((0,0,.61),(8,6.6,.29),OAK)
        self.box((0,0,.76),(8.05,6.65,.08),CEDAR)
        self.box((0,0,2.45),(6.24,4.92,3.3),DARK)
        self.steps(3.49)
        for i in range(4):
            self.frame(angle=i*pi/2)
            w,d = (3.12,2.46) if i%2==0 else (2.46,3.12)
            self.box((0,-d,2.36),(w*2,.045,2.62),GLOW)
            self.box((w,-d,2.45),(.29,.32,3.38),RED)
            self.box((0,-d,3.91),(w*2+.7,.34,.27),DARK)
            self.box((0,-d-.042,2.3),(.12,.115,3.03),DARK)
            for x in (-w-.48,0):
                self.rod((x,-d-.46,-.11),(x,-d-.46,.53),.49,FOOT,4,.34)
            for sign in SIGNS:
                if i==0:
                    x,length = sign*(w+.49+1.42)*.5,w+.49-1.42
                else:
                    x,length = sign*(w+.49)*.5,w+.49
                self.box((x,-d-.54,1.48),(length+.19,.145,.13),RED)
                self.box((x+sign*length*.5,-d-.54,1.15),(.16,.16,.8),RED)
                if not self.far:
                    self.box((x,-d-.54,1.13),(length,.102,.091),DARK)
                    self.box((x,-d-.54,1.16),(.12,.12,.72),RED)
                    self.box((x-sign*length*.5,-d-.54,1.16),(.12,.12,.72),RED)
                    self.box((1.19*sign,-d-.05,2.36),(.13,.136,2.84),DARK)
            if not self.far:
                for j in (-1,0,1):
                    self.box((0,-d-.042,2.34+.68*j),(2*w,.059,.059),OAK)
                for j in range(-5,6):
                    u = j*w/6
                    self.face([(u+a,-d-.038,b) for a,b in
                               [(-.031,1.04),(.031,1.04),(.031,3.68),(-.031,3.68)]],DARK)
        self.frame()
        for i in range(-1,2):
            self.box((i*.88,-2.75,2.97),(.854,.068,1.68),TEAL)
            if not self.far:
                self.box((i*.88,-2.79,2.18),(.856,.014,.023),GOLD)
        self.disk(0,-2.81,2.99,.708,.031,GOLD,20)
        self.disk(0,-2.83,2.99,.664,.026,TEAL,20)
        self.maple(0,-2.85,2.99,.57)
        for s in SIGNS:
            self.rod((2.48*s,-3,3.5),(2.48*s,-3,4.27),.04,DARK)
            self.lamp(2.48*s,-3,3.04,.482)
        self.roof(4.63,3.95,4.25,1.87,GLAZE)


if __name__ == '__main__':
    for name in ek.only_args() or ['teahouse','belfry','lantern_screen']:
        for distant in (False,True):
            ek.reset()
            model = TeaGarden('zen_'+name,distant)
            getattr(model,name)()
            model.export(10000 if name=='teahouse' else 4000,far=distant)
