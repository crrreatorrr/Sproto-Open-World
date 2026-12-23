"""Suspended Rain, Maple Terraces. Dimensions in metres. Build with Blender -b -P."""
from math import cos, sin, tau, pi, hypot, sqrt
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.springs import Spring

POOL, LIP = .20, .28
BOTTOM, EDGE = 1.72, 2.68
HALF = EDGE/2


def square(size, z):
    return [(x*size, y*size, z) for x, y in ((-1,-1), (1,-1), (1,1), (-1,1))]


def mix(a, b, t):
    return ''.join('%02x' % round(x+(y-x)*t) for x,y in zip(bytes.fromhex(a), bytes.fromhex(b)))


class Rain(Spring):
    def coping(self):
        # Low honed granite. Mitred corners, inset bed joint and light-catching arrises.
        n = 1 if self.far else 8
        for i in range(4):
            self.frame(angle=i*pi/2)
            for j in range(n):
                def course(z, inset, gap):
                    a, b = -1+2*j/n, -1+2*(j+1)/n
                    r, s = 4.40-inset, 4.08+inset
                    return [(a*r+gap, -r, z), (b*r-gap, -r, z),
                            (b*s-gap, -s, z), (a*s+gap, -s, z)]
                low = course(-.055,0,0)
                mid = course(LIP-.024,0,.003)
                high = course(LIP,.018,.012)
                tint = self.random.choice(['8d8277','867e7c','948981','968a7d','857d75'])
                self.skin(low,mid,tint)
                if not self.far:
                    self.skin(mid,high,'b5a591')
                self.face(mid if self.far else high,tint)
            # A single course of pale paving ties the dark coping into the garden.
            slabs = 1 if self.far else 10
            for j in range(slabs):
                x = -5.5 + j*11/slabs
                end = x+11/slabs
                inner = -4.39
                a,b = x*4.39/5.5,end*4.39/5.5
                pts = [(x,-5.5,.036),(end,-5.5,.036),(b,inner,.036),(a,inner,.036)]
                self.face(pts,self.random.choice(['c8b19a','c0a58a','cfb9a3','c4ab99']))
                self.face([(x,-5.5,-.045),(end,-5.5,-.045),pts[1],pts[0]],'96816f')
                if not self.far:
                    self.face([pts[0],(x+.012,-5.5,.039),(a+.012,inner,.039),pts[-1]],'7d695e')
        self.frame()
        self.box((0,0,.031),(8.72,8.72,.16),'373738')

    def bronze(self):
        # Recessed seams between four castings per side. Broken warm maple light
        # is painted into the patina, so the distant silhouette needs no extra map.
        self.box((0,0,BOTTOM+HALF),(EDGE-.04,EDGE-.04,EDGE-.022),'282629')
        for i in range(4):
            self.frame(angle=i*pi/2)
            if self.far:
                self.face([(-HALF,-HALF,BOTTOM),(HALF,-HALF,BOTTOM),
                           (HALF,-HALF,BOTTOM+EDGE),(-HALF,-HALF,BOTTOM+EDGE)],
                          ['78513b','443c38','74513a','473f39'][i])
                continue
            for col in (-1,1):
                for row in (-1,1):
                    def point(u,v,back=0):
                        return ((col+u)*HALF/2-u*(.019-back),-HALF+back,
                                BOTTOM+HALF+(row+v)*HALF/2-v*(.019-back))
                    def panel(back):
                        return [point(x,y,back) for x,y in ((-1,-1),(1,-1),(1,1),(-1,1))]
                    a,b=panel(.014),panel(0)
                    for j in range(4):
                        self.face([a[j-1],a[j],b[j],b[j-1]],['957458','503b32','624e41','ce9563'][j])
                    for j in range(6):
                        for k in range(6):
                            x,z = (j-2.5)/3,(k-2.5)/3
                            self.face([point(x+u/6,z+v/6) for u,v in
                                       ((-1,-1),(1,-1),(1,1),(-1,1))],
                                      ['805338','54453e','745035','50423e'][i])
        self.frame()
        self.face(square(HALF,BOTTOM)[::-1],'332b29')
        self.face(square(HALF,BOTTOM+EDGE),'685446')
        if not self.far:
            self.box((0,0,BOTTOM-.018),(1.89,1.89,.05),'312c28')

    @staticmethod
    def paint_face(points, c):
        if c == '274747':
            # Sample in object space so neighbouring facets share the same
            # reflection colours in Blender and viewers without the shader.
            for x,y,_ in points:
                r = hypot(x,y)
                glint = .5 + .23*sin(x*7+y*5) + .25*sin(r*14-y*3)
                tint = mix('1c3438','618984',glint)
                warmth = max(0, .64*cos(x*3.2-y*1.9) + .27*sin(y*4.6))
                tint = mix(tint,'cf944a',warmth)
                foam = max(0, 1-abs(max(abs(x),abs(y))-.9)*2.1)
                yield ek.hex_rgb(mix(tint,'d8efe0',foam))
            return
        if c not in ('805338','54453e','745035','50423e'):
            yield from Spring.paint_face(points,c)
            return
        for x,y,z in points:
            u = x if abs(y)>abs(x) else y
            mottling = sin(6*u-4*z+sin(z*3.7))+cos(u*2.8+7*z)+.57*sin(9*u+5*z)
            warm = max(0, min(1, .15+.31*mottling+.34*cos(2*u-2*z)))
            sunlit = c in ('805338','745035')
            tint = mix('4b4542' if sunlit else '423f42', 'cd955b' if sunlit else '69574b', warm)
            yield ek.hex_rgb(tint)

    def mirror(self):
        # Soft reflected sky and foliage on the static mesh. Dynamic reflection
        # and the impact wave are evaluated in rainWater.ts at close range.
        n = 4 if self.far else 14
        for j in range(n):
            for k in range(n):
                x,y=(j/n-.5)*8.2,(k/n-.5)*8.2
                side=8.2/n
                self.wet([(x,y,POOL),(x+side,y,POOL),(x+side,y+side,POOL),(x,y+side,POOL)],
                         '274747',[(.12,.5)]*4)
        if self.far:
            return
        for j in range(14):
            x=self.random.uniform(-3.8,3.8)
            y=self.random.choice([-1,1])*self.random.uniform(2.3,3.9)
            self.frame((x,y,POOL+.012),self.random.random()*tau)
            base=(0,0,0)
            for i in range(5):
                def leaf(a,r):
                    return (.105*r*cos(a),.105*r*sin(a),.014*r)
                a=(i-2)*.97
                self.face([base,leaf(a-.49,.44),leaf(a,1-.13*abs(i-2)),leaf(a+.49,.44)],
                          ['dc5a24','ffa730','c13b1c'][j%3])
        self.frame()

    def rain(self):
        # Square manifold, inset from the cube edges. Each filament tapers as
        # the falling water accelerates. Its U coordinate seeds independent glints.
        count = 8 if self.far else 20
        for i in range(4):
            self.frame(angle=i*pi/2)
            for j in range(count):
                x = ((j+.5)/count-.5)*1.79
                y = -.895+self.random.uniform(-.024,.024)
                w = .041 if self.far else self.random.uniform(.011,.024)
                seed = self.random.random()
                for k,t in enumerate([0,1] if self.far else [0,.42,1]):
                    z = BOTTOM+.002-(BOTTOM+.008-POOL)*(.18*t+.82*t*t)
                    r = w/sqrt(1+1.55*t)
                    row=[(x+r*cos(a),y+r*sin(a)-.025*t*t,z)
                         for a in (tau*l/3+seed*5 for l in range(3))]
                    if k:
                        for l in range(3):
                            u=.29+.17*seed
                            self.wet([row[l-1],row[l],last[l],last[l-1]],
                                     ['cae4d9','86a29d','fff2cb'][l],
                                     [(u,t),(u,t),(u,prev),(u,prev)])
                    last,prev=row,t
                if not self.far and j%2==0:
                    for _ in range(2):
                        u=.81+.18*self.random.random()
                        uv=[(u,self.random.uniform(.11,.62))]*3
                        r=self.random.uniform(.01,.024)
                        pts=[(x+r*cos(tau*l/3),y+r*sin(tau*l/3),POOL+.022) for l in range(3)]
                        for l in range(3):
                            self.wet([pts[l-1],pts[l],(x,y,POOL+.022+2*r)],'e0efe9',uv)
                        self.wet(pts[::-1],'b8dad6',uv)
        self.frame()


if __name__ == '__main__':
    for far in (False, True):
        ek.reset()
        model = Rain('zen_fountain',far)
        model.coping()
        model.bronze()
        model.mirror()
        model.rain()
        model.export(4000,far=far)
