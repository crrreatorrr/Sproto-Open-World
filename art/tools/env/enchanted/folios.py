"""Folded Pages in Pacha. Run in Blender with --background --python folios.py.
Local Z is up. The page gutters are the reference points for the spillways.
"""
from math import sin, cos, pi, tau
from pathlib import Path
import sys
from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from enchanted.springs import Spring
import envkit as ek

GOLD, EDGE, SHADE = 'f4a135', 'ffdc76', 'a95017'
INK, PLUM, WINE, PIPING = '351742', '662f77', '812c62', 'ae4663'
HONEY, PAPER, LIGHT = 'd78243', 'ffce8c', 'ffe5ac'
POOL = .88
# Front of gutter, width of each leaf, depth, spread tilt and lean.
BOOKS = [
    (-1.36, -1.22, 2.14, 1.36, 1.86,  .23, .30),
    ( 1.00, -1.00, 3.48, 1.36, 1.82,  .08, .31),
    (-1.12,  -.42, 4.80, 1.42, 1.75,  .19, .48),
    ( -.57,   .16, 6.63, 1.50, 1.71, -.29, .23),
    (  .49,   .74, 7.62, 1.34, 1.35,  .43, .26),
]


def polar(a, r, z):
    return V((sin(a)*r, -cos(a)*r, z))


class Folios(Spring):
    def face(self, pts, c):
        if not self.far and c in (GOLD, EDGE, SHADE) and len(self.faces) not in self.flow:
            self.flow[len(self.faces)] = [(.791, .5)] * len(pts)
        super().face(pts, c)

    def compass(self, center, across, up, size, bright=False):
        # Creased gold foil. Each ray has one bright and one amber facet.
        n = across.cross(up).normalized()
        for i in range(8):
            def at(a, r):
                return center + size*r*(sin(a)*across+cos(a)*up)
            p = at(i*pi/4, .70 if i%2 else 1)
            hub = center + size*.22*n
            for side, color in ((1, EDGE), (-1, GOLD)):
                pts = [hub, at((i+side*.5)*pi/4, .246), p][::side]
                if bright:
                    self.wet(pts, color, [(.758, i/8)]*3)
                else:
                    self.face(pts, color)

    def basin(self):
        self.frame()
        def course(n, rows):
            for i, (r,z,c) in enumerate(rows):
                row = [polar(k*tau/n,r,z) for k in range(n)]
                if i:
                    self.skin(prev,row,c)
                prev = row
        # Sandstone terrace under the eight sided plum marble tank.
        course(24 if self.far else 48, [(3.71,-.15,'68485b'),(3.71,.08,'946264'),
               (3.67,.14,'d69b84'),(3.15,.14,'e2b69a')])
        if not self.far:
            for i in range(48):
                a = i*tau/48
                self.face([polar(a-.002,3.68,.143),polar(a+.002,3.68,.143),
                           polar(a+.002,3.12,.143),polar(a-.002,3.12,.143)],'a97566')
        course(8, [(3.45,.125,INK),(3.45,.24,'bd816c'),(3.41,.29,GOLD),
                   (3.37,.32,EDGE),(3.37,.85,PLUM),(3.43,.88,GOLD),
                   (3.43,.983,'cc8c76'),(3.39,1.01,'ffcf98'),
                   (3.08,1.01,'f8bb90'),(3.06,.82,'86496b')])
        pool = [polar(i*pi/4,3.10,POOL) for i in range(8)]
        self.wet(pool,'208da8',[(.243+.001*p.x,.5+.15*p.y) for p in pool])
        for k in range(8):
            self.frame(angle=k*pi/4)
            if self.far:
                self.box((0,-3.34,.57),(.22,.21,.87),GOLD)
                continue
            self.lathe(0,-3.32,[(.14,.225,SHADE),(.255,.225,GOLD),(.33,.147,EDGE),
                       (.81,.147,GOLD),(.89,.222,EDGE),(1.011,.222,GOLD),(1.045,.157,EDGE)],6)
            self.frame(angle=(k+.5)*pi/4)
            for s in (-1,1):
                self.compass(V((s*.77,-3.13,.582)),V((1,0,0)),V((0,0,1)),.229)
                for t in (-1,1):
                    self.face([(s*1.18,-3.122,.57+t*.234),(s*.52,-3.122,.57),
                               (s*1.18,-3.122,.57+t*.21)],GOLD)
                for j in range(2):
                    x=s*(.41+j*.414)
                    self.face([(x-.01,-3.16,1.013),(x+.01,-3.16,1.013),
                               (x+.01,-2.85,1.013),(x-.01,-2.85,1.013)],'b57967')
            # Pale hairline veins in the amethyst panels.
            for j in range(5):
                x=self.random.uniform(-1.04,.8)
                y=-3.118
                for i in range(4):
                    b=x+self.random.uniform(-.12,.28)
                    z=.33+.124*i
                    self.face([(x,y,z),(x+.012,y,z),(b+.007,y,z+.124),(b,y,z+.124)],'955680')
                    x=b
        self.frame()

    def cover(self, a, b, width, slope):
        # A leather-bound board folds down under each spread, like a lectern.
        # The rear repeats the tooling so that the asset works in the round.
        a,b=V(a),V(b)
        up=(b-a).normalized()
        u=V((1,slope,0))
        side=(u-u.dot(up)*up).normalized()
        normal=side.cross(up)
        def p(x,z,d):
            return a.lerp(b,z)+width*side*x+normal*d
        def rect(w,t,d):
            return [p(-w,t,d),p(w,t,d),p(w,1-t,d),p(-w,1-t,d)]
        self.prism(rect(.475,.012,-.145),rect(.475,.012,.145),HONEY)
        for s in (-1,1):
            self.prism(rect(.5,0,.143*s)[::s],rect(.5,0,.22*s)[::s],PLUM)
            mid=p(0,.51,.237*s)
            self.compass(mid,side*s,up,min(width,(b-a).length)*.295)
            if self.far:
                continue
            self.skin(rect(.5,0,.22*s)[::s],rect(.479,.02,.234*s)[::s],WINE)
            self.face(rect(.479,.02,.234*s)[::s],PLUM)
            self.skin(rect(.454,.043,.238*s)[::s],rect(.442,.054,.238*s)[::s],GOLD)
            for x in (-1,1):
                for h in (0,1):
                    def corner(dx,dt):
                        return p((.5-dx)*x,h+(1-2*h)*dt,.247*s)
                    self.face([corner(0,0),corner(.19,0),corner(.087,.065),
                               corner(.066,.13),corner(0,.18)],GOLD)
                    self.jewel(*corner(.049,.041),.047,EDGE)
            self.face([p(-.48,.015,.009*s),p(-.48,.985,.009*s),
                       p(-.48,.985,.035*s),p(-.48,.015,.035*s)],PAPER)

    def leaf(self, book, s):
        x,y,z,w,depth,roll,lean=book
        def page(t,v,h):
            # A curved page fan, with a slightly raised head and fore-edge.
            return V((x+s*w*t+(v-.1)*.11, y+v*depth+.085*t,
                      z+lean*v+roll*w*t*s+.17*t+.125*sin(pi*t)+h))
        n=3 if self.far else 7
        def row(t):
            return [page(t,0,-.225),page(t,1,-.225),page(t,1,0),page(t,0,0)][::s]
        for j in range(n):
            t,u=j/n,(j+1)/n
            def strip(v,h,b,d,c):
                self.face([page(t,v,h),page(u,v,h),page(u,b,d),page(t,b,d)][::s],c)
            strip(0,0,1,0,(LIGHT,PAPER,PAPER,LIGHT)[min(3,int(t*4))])
            for v in (0,1):
                bands=[(-.224,HONEY),(0,PAPER)] if self.far else [
                    (-.224,HONEY),(-.18,HONEY),(-.164,PAPER),(-.146,'b6633e'),
                    (-.095,'f7b269'),(-.079,HONEY),(-.037,PAPER),(-.022,HONEY),(0,LIGHT)]
                for (h,_),(d,c) in zip(bands,bands[1:]):
                    strip(v,h,v,d,c)
            strip(-.038,-.327,1.038,-.327,INK)
            for v in (-.038,1.038):
                strip(v,-.327,v,-.24,PLUM)
                strip(v,-.24,v,-.216,PIPING)
                strip(v,-.216,0 if v<0 else 1,-.216,WINE)
            if not self.far:
                # Subtle gilt ruling and the shadow in the gutter.
                for v in (.07,.93):
                    strip(v,.005,v+.01,.005,'ce8341')
                if j==0:
                    strip(.08,.006,.93,.006,'e4a453')
        self.face(row(1),PAPER)
        self.face([page(1,-.038,-.328),page(1,1.038,-.328),
                   page(1,1.038,-.213),page(1,-.038,-.213)],WINE)
        if self.far:
            return
        for i in range(1,6):
            h=-i*.035
            self.face([page(1.003,0,h),page(1.003,1,h),
                       page(1.003,1,h+.012),page(1.003,0,h+.012)],HONEY)
        # Fold gilt brass over each corner, following the angle of the page.
        for v,dv in ((-.04,.08),(1.04,-.08)):
            def band(h):
                return [page(t,v+dv*k,h) for t,k in
                        ((.868,0),(.988,0),(1.01,.22),(1.01,1),(.94,.8),(.88,.63))]
            self.prism(band(-.339),band(-.209),GOLD)
            self.face([page(.868,v,-.211),page(.988,v,-.211),
                       page(.988,v,-.194),page(.902,v,-.193)],EDGE)
            self.jewel(*page(.965,v+dv*.2,-.2),.04,EDGE)
            self.face([page(0,v,-.327),page(.12,v,-.327),
                       page(.095,v,-.236),page(0,v,-.203)],GOLD)
        for j in range(4):
            v=.22+j*.15
            for k in range(4):
                t=.24+.12*k
                u=t+self.random.uniform(.058,.116)
                self.face([page(t,v,.009),page(u,v,.009),page(u,v+.011,.009),
                           page(t,v+.011,.009)],'c08355')


    def fall(self, start, end, width, landing=False):
        # The ribbon leaves the edge horizontally. Equal time steps along
        # its free fall produce the accelerating streaks on the shader.
        steps,n = (4,1) if self.far else (8,6)
        a,b=V(start),V(end)
        side=V((a.y-b.y,b.x-a.x,0)).normalized()
        for i in range(steps+1):
            t=i/steps
            center=a.lerp(b,t)
            center.z=a.z+.12*t-(a.z-b.z+.155)*t*t
            row=[]
            for j in range(n+1):
                u=j/n*2-1
                q=center+width*u*(1-.24*sin(pi*t))*side
                q.z+=.048*(1-t)*u*u
                q.y+=.013*cos(u*5+t*4)
                row.append(q)
            if i:
                for j in range(n):
                    u,v=.255+.024*j/n,.255+.024*(j+1)/n
                    self.wet([prev[j],row[j],row[j+1],prev[j+1]],
                             ('e1faff','85d6ff','589ee0','bde4ff','6cb0f1','e9faff')[j],
                             [(u,t-1/steps),(u,t),(v,t),(v,t-1/steps)])
            prev=row
        self.splash(*end,width*1.92,small=not landing)
        # White beads thrown clear of the edges of the heavy falls.
        if not self.far and width>.12:
            for j in range(12):
                t=self.random.uniform(.43,.95)
                c=a.lerp(b,t)+side*width*self.random.choice([-1,1])*self.random.uniform(.9,1.55)
                c.z=a.z+.12*t-(a.z-b.z+.155)*t*t
                r=self.random.uniform(.009,.026)
                for k in range(3):
                    self.wet([c+polar(k*tau/3,r,0),c+polar((k+1)*tau/3,r,0),
                              c+V((0,0,-r*2.2))], 'dcfcff',[(.275,t)]*3)

    def gutter(self, book, width):
        x,y,z,w,d,slope,rise=book
        # Small reflecting pools in the curled parchment, narrowing into
        # the lip. Sit just above each page even at the uphill edge.
        for side in (-1,1):
            for j in range(5):
                def corner(k,out):
                    v=k*.113
                    t=width*(1+.23*sin(k*.8))*out/w
                    return (x+(v-.1)*.11+side*t*w, y+v*d+.085*t,
                            z+rise*v+.036+slope*w*t*side+.17*t+.125*sin(pi*t))
                self.wet([corner(j,0),corner(j,1),corner(j+1,1),corner(j+1,0)][::side],
                         '85ceed',[(.255,.56),(.279,.56),(.279,.21),(.255,.21)])

    def spell(self):
        # The compass has front and rear relief and is visible edge-on.
        for side in (-1,1):
            self.compass(V((.25,.74,9.08)), V((1,0,0))*side,V((0,0,1)),.64,True)
        if self.far:
            return
        for j in range(2):
            def spiral(i):
                t=i/84
                a=5.6*pi*t+.12*j
                return V((.25, .7, 6.46+2.68*t+.026*j))+polar(a,1.42-.62*t,0)
            for i in range(84):
                a,b=spiral(i),spiral(i+1)
                u=.011 if j==0 else .005
                off=V((0,0,u))
                self.wet([a-off,b-off,b+off,a+off],'ffdf9c',
                         [(.512,t/84) for t in (i,i+1,i+1,i)])
                if not j and i%3==0:
                    c=a+V([self.random.uniform(-.15,.15) for _ in range(3)])
                    for k in range(4):
                        self.wet([c+V((0,0,.052)),c+polar(k*pi/2,.027,-.016),
                                  c+polar((k+1)*pi/2,.027,-.016)],'fff3b1',[(.512,i/84)]*3)

    def fountain(self):
        self.basin()
        # The boards are offset from the book gutters to leave clear paths
        # for the two streams falling all the way down to the basin.
        for a,b,w,slope in [
                ((.62,-.39,.67),(-.39,-.39,2.26),1.59,.87),
                ((-.66,.01,2.16),(.20,.13,3.43),1.41,-1.04),
                ((.77,.64,3.34),(-.22,.75,4.86),1.46,.87),
                ((.01,.69,4.78),(1.29,.89,6.33),1.62,.90),
                ((.37,1.05,6.27),(-.75,1.07,7.48),1.55,-.74),
                ((.67,1.51,7.41),(.01,1.58,8.34),1.08,-1.2)]:
            self.cover(a,b,w,slope)
        for b in BOOKS:
            for s in (-1,1):
                self.leaf(b,s)
            self.gutter(b,.197)
        for i,(x,y,z,*_) in enumerate(BOOKS):
            end=[(-1.53,-1.81,POOL),(1.48,-1.73,POOL),(-1.33,-.88,2.26),
                 (-1.09,-.21,4.90),(-.48,.43,6.80)][i]
            self.fall((x,y+.018,z+.047),end,.205 if i<4 else .16,i<2)
        # Far edge spillway, visible beside the page block from the front.
        self.fall((2.32,.13,3.94),(2.62,.02,POOL),.10,True)
        self.fall((.18,-.34,5.29),(.93,-.68,3.59),.18)
        self.fall((-2.66,-.63,2.13),(-2.84,-.83,POOL),.091,True)
        self.spell()


if __name__=='__main__':
    for distant in (False,True):
        ek.reset()
        model=Folios('pacha_fountain',distant)
        model.fountain()
        model.export(10000,far=distant)
