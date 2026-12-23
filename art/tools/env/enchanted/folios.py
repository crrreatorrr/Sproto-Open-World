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

GOLD, EDGE, SHADE, FLASH = 'f59722', 'ffce54', '9d4311', 'fff3ad'
INK, PLUM, WINE, PIPING = '281437', '542456', '842959', 'c65c79'
HONEY, PAPER, LIGHT = 'd6833a', 'ffcd79', 'ffedbc'
POOL = .88


def anchor(x, down, depth):
    """Landmark on the reference elevation, with its own distance from the camera.
    At the reference view the pool centre is (1394,674) and one metre is 75 px.
    The slope compensates for the camera elevation when laying out the stack.
    """
    return V(((x-1394)/75, depth, POOL+(674-down)/73.4-.215*depth))


class Spread:
    def __init__(self, gutter, left, right, sweep, hinge, rear, wing, taper=0):
        self.gutter = anchor(*gutter)
        self.taper = taper
        self.edge = {-1:anchor(*left), 1:anchor(*right)}
        self.depth = anchor(*sweep)-self.gutter
        self.hinge = anchor(*hinge)
        self.rear = anchor(*rear)
        self.wing = wing

    def page(self, side, u, v, offset=0):
        # The swelled paper tapers toward the fore-edge. The leather stays
        # flatter than the page block and stands proud around all three edges.
        p = self.gutter.lerp(self.edge[side],u) + v*(1-self.taper*u if side<0 else 1)*self.depth
        arch = .092*sin(pi*u)+.037*sin(tau*u)+.026*u**5
        # The steep central volume bends into its gutter at the head.
        p.z -= self.taper*.65*v*(1-u)
        p.z += arch*(1 if offset>=0 else max(.15,1+offset*4)) + offset
        return p


# Front gutter, left and right fore-edges, head of gutter, both ends of
# the lower binding and which side carries the large gilded compass.
BOOKS = [
    Spread((1259,592,-1.54), (1169,551,-.87), (1345,578,-1.18),
           (1338,549,.02), (1401,705,-.56), (1491,666,.83), 1),
    Spread((1500,498,-1.05), (1326,490,-1.24), (1580,438,.14),
           (1425,445,.50), (1386,560,-.06), (1316,538,1.23), -1),
    Spread((1298,391,-.86), (1211,412,-.23), (1401,386,-.68),
           (1444,290,.73), (1424,461,.38), (1527,405,1.79), 1,.58),
    Spread((1345,245,-.46), (1258,208,.27), (1477,274,-.19),
           (1361,227,.97), (1405,328,.28), (1451,296,1.57), -1),
    Spread((1387,201,-.12), (1352,149,1.13), (1495,150,.14),
           (1460,163,1.16), (1453,278,.46), (1532,240,1.78), 1,.20),
]


def polar(a, r, z):
    return V((sin(a)*r, -cos(a)*r, z))


class Folios(Spring):
    def face(self, pts, c):
        if not self.far and c in (GOLD, EDGE, SHADE, FLASH, 'db650a') and len(self.faces) not in self.flow:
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
            for side, color in ((1, FLASH if i%2==0 else EDGE), (-1, GOLD if i%2 else 'db650a')):
                pts = [hub, at((i+side*.5)*pi/4, .254), p][::side]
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

    def binding(self, book):
        """Fold the two covers down to a shared spine beneath the page block."""
        a,b = book.hinge, book.rear
        for side in (-1,1):
            near = book.page(side,1,-.025,-.295)
            far = book.page(side,1,1.025,-.295)
            # The four corners are coplanar, so thin gold rules stay in
            # contact even where the lower spine is shorter than the head.
            w = far-near
            d = near-a
            n = w.cross(d).normalized()*side
            foot = a+w*((b-a).length/w.length)
            def at(x,y,h=0):
                return a.lerp(near,y).lerp(foot.lerp(far,y),x)+n*h
            def rim(u,h):
                return [at(x,y,h) for x,y in ((u,u),(1-u,u),(1-u,1-u),(u,1-u))][::side]
            self.skin(rim(0,-.088),rim(0,0),INK)
            self.face(rim(0,-.088)[::-1],INK)
            self.skin(rim(0,0),rim(.023,.035),WINE)
            self.face(rim(.023,.035),PLUM)
            if not self.far:
                self.skin(rim(.036,.043),rim(.060,.043),GOLD)
                self.skin(rim(.059,.042),rim(.068,.042),SHADE)
                self.skin(rim(.082,.042),rim(.088,.042),EDGE)
                for i,j in ((0,0),(1,0),(1,1),(0,1)):
                    def corner(x,y,h=.059):
                        return at(i+(1-2*i)*x,j+(1-2*j)*y,h)
                    # Scalloped cornerpiece with chamfered gilt lips and rivet.
                    plate = [(0,0),(.20,0),(.159,.043),(.104,.059),
                             (.077,.109),(.044,.157),(0,.184)]
                    c = corner(.049,.049,.093)
                    for k,pt in enumerate(plate):
                        self.face([c,corner(*plate[k-1]),corner(*pt)],
                                  (GOLD,FLASH,EDGE,GOLD,SHADE,EDGE,GOLD)[k])
                    if side==book.wing:
                        self.face([corner(.034,.052,.096),corner(.052,.032,.096),
                                   corner(.071,.052,.096),corner(.052,.073,.096)],SHADE)
            # The rose follows the book's tilted axes. Shorter diagonal rays
            # leave room for the four pointed flourishes inside the border.
            if side==book.wing or not self.far:
                u = (far-near).normalized()*side
                v = (d-u*(.58*u.dot(d))).normalized()
                # Keep the star in the visible portion above the next spread.
                top = .61 if book in (BOOKS[2],BOOKS[4]) else .51
                self.compass(at(.505,top,.063),u,v,min(w.length,d.length)*.313)
                if not self.far:
                    for dx,dy in ((1,1),(1,-1),(-1,1),(-1,-1)):
                        self.face([at(.5+dx*x,.5+dy*y,.049)
                                   for x,y in ((.17,.17),(.42,.383),(.381,.397))],GOLD)
        # Close the spine ends with tucked violet leather folds.
        for end in (0,1):
            v = 1.025 if end else -.025
            center = book.page(1,0,v,-.289)
            for side in (-1,1):
                outer = book.page(side,1,v,-.294)
                tip = a+book.depth.normalized()*(b-a).length if end else a
                fold = center.lerp(tip,.64)
                fold.y += .085*(1 if end else -1)
                self.face([outer,center,fold],INK)
                self.face([outer,fold,tip],PLUM)
                if not self.far:
                    # Gilt fillets trace the folds and the coloured leather turn-ins.
                    def crease(t,h):
                        return outer.lerp(tip,t).lerp(center,h) + V((0,.014 if end else -.014,0))
                    self.face([crease(.03,.046),crease(.95,.046),crease(.92,.072),crease(.061,.072)],GOLD)
                    self.face([crease(.03,.073),crease(.87,.073),crease(.82,.087),crease(.071,.087)],EDGE)
                    self.face([crease(.04,.046),crease(.04,.80),crease(.053,.56),crease(.063,.043)],EDGE)
                    mid = outer.lerp(tip,.06)
                    self.face([mid,mid.lerp(fold,.044),fold.lerp(tip,.92)],GOLD)
                    self.face([center,fold,fold.lerp(outer,.066)],WINE)
        if not self.far:
            self.rod(a,a+book.depth.normalized()*(b-a).length,.067,SHADE,5)

    def top_cover(self):
        # The small, upturned cover at the top catches the star.
        x = anchor(1350,151,.05)
        y = anchor(1414,104,.57)
        w = y-x
        h = V((.515,-.16,-.634))
        n = h.cross(w).normalized()
        def square(inset,offset):
            return [x+w*i+h*j+n*offset for i,j in (
                (inset,inset),(inset,1-inset),(1-inset,1-inset),(1-inset,inset))]
        self.prism(square(0,-.06),square(0,.015),GOLD)
        self.skin(square(0,.015),square(.05,.042),EDGE)
        self.face(square(.05,.042),PLUM)
        self.skin(square(.10,.05),square(.125,.05),GOLD)
        self.compass(x+.44*(w+h)+.074*n,w.normalized(),-h.normalized(),.232)
        for pt in square(.065,.062):
            self.jewel(*pt,.052,EDGE)

    def leaf(self, book, s):
        def p(t,v,h=0):
            return book.page(s,t,v,h)

        n=3 if self.far else 7
        for j in range(n):
            t,u=j/n,(j+1)/n
            def band(v,h,b,d,c,reverse=False):
                self.face([p(t,v,h),p(u,v,h),p(u,b,d),p(t,b,d)][::-s if reverse else s],c)
            # Alternating washes on the gutter, crown and lifted tips.
            band(0,0,1,0,('e6a04d','ffd184','ffe1a0',LIGHT,'ffdf92',PAPER,LIGHT)[j] if not self.far else PAPER)
            band(-.032,-.311,1.032,-.311,INK,True)
            for back in (False,True):
                v=1 if back else 0
                sign=1 if back else -1
                lip=v+sign*.032
                if self.far:
                    band(v,-.198,v,0,PAPER,back)
                    band(lip,-.311,v,-.198,WINE,back)
                    continue
                layers=[(-.198,HONEY),(-.153,'df873c'),(-.136,PAPER),(-.123,'af5527'),
                        (-.086,'ffc769'),(-.065,'dc803b'),(-.023,'ffdc93'),(0,LIGHT)]
                if back:
                    layers=[layers[0],layers[2],layers[4],layers[-1]]
                for (h,_),(d,c) in zip(layers,layers[1:]):
                    band(v,h,v,d,c,back)
                band(lip,-.311,lip,-.277,INK,back)
                band(lip,-.277,lip,-.217,WINE,back)
                band(lip,-.217,lip,-.195,PIPING,back)
                band(lip,-.195,v,-.195,SHADE,back)
                band(v-sign*.055,.008,v-sign*.068,.008,HONEY,back)
                if j==0:
                    band(v-sign*.074,.009,v-sign*.096,.009,EDGE,back)
        for lo,hi,c in [(-.311,-.197,WINE),(-.197,0,PAPER)]:
            l = .032 if lo<-.2 else 0
            self.face([p(1,-l,lo),p(1,1+l,lo),p(1,1+l,hi),p(1,-l,hi)][::s],c)
        if self.far:
            return
        for i in range(1,6):
            h=-i*.033
            # Follow the edge normal to avoid losing the fine bands on
            # steep pages that run nearly parallel to the picture plane.
            normal=V((book.depth.y,-book.depth.x,0)).normalized()*.008*s
            self.face([p(1,v,d)+normal for v,d in ((0,h),(1,h),(1,h+.012),(0,h+.012))][::s],
                      HONEY if i%2 else 'b25d30')
        # Gold guards wrap around the book edge. Each sloping inset gets
        # a different value so the facets read from the player camera.
        for v,dv in ((-.038,.10),(1.038,-.10)):
            def cap(u,k,h):
                return p(u,v+k*dv,h)
            self.face([cap(0,0,-.32),cap(.11,0,-.32),cap(.087,0,-.196),cap(0,0,-.175)],GOLD)
            self.face([cap(0,-.01,-.184),cap(.092,-.01,-.2),cap(.06,-.01,-.235),cap(0,-.01,-.206)],FLASH)
            u,du=1.018,-.16
            def ring(h,r):
                return [cap(u+du*x,k,h) for x,k in
                        ((r,r),(.84,r),(1,.29),(.39,.48),(.24,.92),(r,.97))]
            lower = ring(-.323,.09)
            for h,r,c in ((-.298,0,SHADE),(-.215,0,GOLD),(-.181,.10,EDGE)):
                upper=ring(h,r)
                self.skin(lower,upper,c)
                lower=upper
            self.face(lower,EDGE)
            boss = cap(.965,-.028,-.257)
            for k,col in enumerate((FLASH,EDGE,GOLD,SHADE)):
                def facet(i):
                    return cap(.965+.042*cos(i*pi/2),-.028,-.257+.043*sin(i*pi/2))
                self.face([facet(k),facet(k+1),boss+V((0,-.038 if v<0 else .038,0))],col)
            self.face([cap(u+du*x,-.026,z) for x,z in
                       ((.04,-.302),(.64,-.216),(.82,-.216),(.19,-.302))],FLASH)
        # Fine ink strokes follow the actual curvature of the parchment.
        for row in range(4):
            v=.226+row*.152
            for j in range(1,6):
                u=j/7
                t=u+self.random.uniform(.069,.134)
                self.face([p(u,v,.009),p(t,v,.009),p(t,v+.009,.009),
                           p(u,v+.009,.009)],'ce8850')

    def fall(self, start, end, width, landing=False):
        # The ribbon leaves the edge horizontally. Equal time steps along
        # its free fall produce the accelerating streaks on the shader.
        steps,n = (4,1) if self.far else (8,6)
        a,b=V(start),V(end)
        # A bowed cross section gives a broad sheet even for a side spill.
        side=V((1,.38 if b.x>a.x else -.38,0)).normalized()
        for i in range(steps+1):
            t=i/steps
            center=a.lerp(b,t)
            center.z=a.z+.12*t-(a.z-b.z+.155)*t*t
            row=[]
            for j in range(n+1):
                u=j/n*2-1
                q=center+width*u*(1-.24*sin(pi*t))*side
                q.z+=.048*(1-t)*u*u
                q.y+=.013*cos(u*5+t*4)+.079*u*u
                row.append(q)
            if i:
                for j in range(n):
                    u,v=.255+.024*j/n,.255+.024*(j+1)/n
                    self.wet([prev[j],row[j],row[j+1],prev[j+1]],
                             ('e1faff','85d6ff','589ee0','bde4ff','6cb0f1','e9faff')[j],
                             [(u,t-1/steps),(u,t),(v,t),(v,t-1/steps)])
            prev=row
        if landing:
            self.splash(*end,width*1.79)
        else:
            # Keep the splash inside the trough instead of projecting a flat
            # disc through the tilted page block.
            self.splash(*end,width*.78,small=True)
        if not self.far and width>.12:
            self.spray(end,width)
        # White beads thrown clear of the edges of the heavy falls.
        if not self.far and width>.12:
            for j in range(10):
                t=self.random.uniform(.43,.95)
                c=a.lerp(b,t)+side*width*self.random.choice([-1,1])*self.random.uniform(.9,1.55)
                c.z=a.z+.12*t-(a.z-b.z+.155)*t*t
                r=self.random.uniform(.009,.026)
                for k in range(3):
                    self.wet([c+polar(k*tau/3,r,0),c+polar((k+1)*tau/3,r,0),
                              c+V((0,0,-r*2.2))], 'dcfcff',[(.275,t)]*3)

    def spray(self, point, width):
        # Fine jets peel away from the point of impact.
        for j in range(7):
            angle = j*tau/7
            height = self.random.uniform(.11,.28)
            length = self.random.uniform(.84,1.81)*width
            for k in range(4):
                t=k/3
                c=V(point)+polar(angle,length*t,.027+height*t*(2.35-1.41*t))
                w=polar(angle+pi/2,.021-.018*t,0)
                if k:
                    self.wet([a,b,c+w,c-w],'d8faff',[(.31,t)]*4)
                a,b=c-w,c+w

    def gutter(self, book):
        for side in (-1,1):
            for j in range(5):
                def point(k,out):
                    v=k*.124
                    t=.206*(1+.25*sin(k*.8))*out/(book.edge[side]-book.gutter).length
                    return book.page(side,t,v,.027)
                self.wet([point(j,0),point(j,1),point(j+1,1),point(j+1,0)][::side],
                         '85ceed',[(.255,.56),(.279,.56),(.279,.21),(.255,.21)])

    def spell(self):
        # The compass has front and rear relief and is visible edge-on.
        for side in (-1,1):
            self.compass(V((.275,.90,9.09)), V((1,0,0))*side,V((0,0,1)),.658,True)
        if self.far:
            return
        for j in range(2):
            def spiral(i):
                t=i/84
                a=5.2*pi*t+.12*j
                return V((.275, .9, 6.49+2.26*t+.026*j))+polar(a,1.37-.4*t,0)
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
        for book in BOOKS:
            self.binding(book)
            for side in (-1,1):
                self.leaf(book,side)
            self.gutter(book)
        # Each lip and landing tracks its own book when the spread moves.
        def spill(i, u, v, target, width):
            start=BOOKS[i].page(-1 if u<0 else 1,abs(u),v,.035)
            j,t=target
            end=BOOKS[j].page(1,0,t,.057) if j is not None else V((*t,POOL))
            self.fall(start,end,width,j is None)

        spill(0,0,0,(None,(-1.87,-1.83)),.211)
        spill(1,0,0,(None,(1.68,-1.84)),.218)
        spill(2,0,0,(0,.26),.218)
        spill(3,0,0,(2,.126),.25)
        spill(4,0,0,(3,.44),.156)
        spill(1,1,.06,(None,(2.62,-.15)),.105)
        # A little spring wells up in the second volume. Keep the sightline
        # to the embossed compass directly above it open.
        self.splash(*BOOKS[1].page(1,0,.47,.086),.192,small=True)
        spill(0,-1,.032,(None,(-2.88,-1.07)),.082)
        if not self.far:
            self.top_cover()
        self.spell()


if __name__=='__main__':
    for distant in (False,True):
        ek.reset()
        model=Folios('pacha_fountain',distant)
        model.fountain()
        model.export(10000,far=distant)
