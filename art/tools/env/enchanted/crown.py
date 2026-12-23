"""Crown of Petals, Palace Green. Built by springs.py in Blender, Z up (metres)."""
from math import cos, sin, pi, tau

from enchanted.springs import Spring

CREAM, SAND, SHADE = 'ffe9c9', 'f2caa3', 'd89f74'
GOLD, EDGE, BRONZE = 'ee9415', 'ffd350', '96400b'
JADE, DEEP, MINT = '32a75d', '12643d', '73af36'
POOL = .87


def p(a, r, z):
    return (sin(a)*r, -cos(a)*r, z)


class Crown(Spring):
    def face(self, pts, c):
        # Route the gilding through the same glossy material as the crystal.
        if not self.far and c in (GOLD, EDGE, BRONZE):
            self.flow[len(self.faces)]=[(.791,.5)]*len(pts)
        elif not self.far and c in ('ffcd2a','e96a09','ff9a13','ffeb63'):
            self.flow[len(self.faces)]=[(.772,.3)]*len(pts)
        super().face(pts,c)

    def courses(self, n, rows):
        for j, (r, z, paint) in enumerate(rows):
            loop = [p(i*tau/n, r, z) for i in range(n)]
            if j:
                self.skin(last, loop, paint)
            last = loop

    def pool(self, r, z, n):
        self.frame()
        pts=[p(i*tau/n,r,z) for i in range(n)]
        # A narrow U range selects the deeper, sunlit palace pools.
        self.wet(pts,'089599',[(.243+.004*x/r,.5+.5*y/r) for x,y,_ in pts])

    def basin(self):
        # Two sunlit treads, a recessed frieze and a bevel catching the sky.
        if self.far:
            self.courses(24, [(5.32,-.1,SHADE),(5.32,.17,SAND),(4.67,.3,CREAM),
                              (4.57,.35,GOLD),(4.57,.84,JADE),(4.6,.96,CREAM),(4.32,.96,SAND),(4.32,.8,JADE)])
        else:
            self.courses(48, [(5.32,-.13,SHADE),(5.32,.112,SAND),(5.29,.15,CREAM),
                               (5,.15,CREAM),(5,.282,SAND),(4.97,.32,CREAM),(4.61,.32,SAND),
                               (4.61,.39,GOLD),(4.56,.415,EDGE),(4.56,.826,DEEP),
                               (4.61,.84,GOLD),(4.64,.934,SAND),(4.61,.966,CREAM),
                               (4.31,.966,CREAM),(4.29,.85,SAND)])
            for i in range(48):
                self.frame(angle=tau*i/48)
                for z, r, d in ((.15,5.32,.32),(.966,4.61,.3)):
                    self.face([(-.012,-r,z+.002),(.012,-r,z+.002),
                               (.008,-r+d,z+.002),(-.008,-r+d,z+.002)],SHADE)
            for j in range(16):
                self.frame(angle=tau*j/16)
                self.flower()
                # Inlaid gold stems trace the facets of the frieze.
                for s in (-1,1):
                    for a,b,z,w in [(0,.127,.76,.618),(.127,pi/16,.618,.418)]:
                        self.face([p(s*a,4.58,z-.045),p(s*b,4.58,w-.045),
                                   p(s*b,4.58,w),p(s*a,4.58,z)][::s],EDGE)
                        self.face([p(s*a,4.575,z),p(s*b,4.575,w),
                                   p(s*b,4.575,.81),p(s*a,4.575,.81)][::s],JADE)
                self.frame(angle=tau*(j+.5)/16)
                self.gem(4.57,.629,.102,.147,.025)
        self.frame()
        self.pool(4.33,POOL,24 if self.far else 48)

    def flower(self):
        def disc(r, y):
            return [(r*cos(a),-y,.62+r*sin(a)) for a in (i*tau/10 for i in range(10))]
        self.skin(disc(.308,4.542),disc(.308,4.641),BRONZE)
        self.skin(disc(.308,4.641),disc(.265,4.656),EDGE)
        self.face(disc(.265,4.656),DEEP)
        for j in range(5):
            a=j*tau/5
            def petal(r,w,d):
                return (r*sin(a)+w*cos(a),-4.67-d,.62+r*cos(a)-w*sin(a))
            b,l,t,r,c=petal(.018,0,0),petal(.138,.078,.026),petal(.241,0,.018),petal(.138,-.078,.026),petal(.121,0,.067)
            self.face([b,l,c],'ffc488')
            self.face([l,petal(.207,.061,.032),t,c],'fff1db')
            self.face([t,petal(.207,-.061,.032),r,c],'fffcdf')
            self.face([r,b,c],'f9d9bb')
        self.kite(0,-4.733,.62,.062,.062,GOLD)

    def gem(self,r,z,w,h,lean):
        # The setting follows the sloping exterior of the bowl.
        def stone(size,d):
            return [(x*size,-r-d-lean*v*size,z+h*v*size) for x,v in ((-w,0),(0,-1),(w,0),(0,1))]
        self.face(stone(1.19,0),EDGE)
        outer=stone(.9,.013)
        for i,c in enumerate(('ffcd2a','e96a09','ff9a13','ffeb63')):
            self.face([outer[i-1],outer[i],(0,-r-.062,z)],c)

    def flute(self, bottom, top, r):
        n=8 if self.far else (32 if r>.6 else 16 if r>.3 else 8)
        for j,(u,scale,c) in enumerate([(0,1,BRONZE),(.105,1,GOLD),(.15,.95,EDGE),
                                       (.23,.8,CREAM),(.46,.61,SAND),(.7,.59,CREAM),
                                       (.88,.76,CREAM),(.9,.87,BRONZE),(1,.91,GOLD)]):
            if self.far and j in (1,3,5,7):
                continue
            loop=[p(i*tau/n,r*scale*(1-.075*(i%2)),bottom+(top-bottom)*u) for i in range(n)]
            if j:
                for i in range(n):
                    self.face([last[i-1],last[i],loop[i],loop[i-1]],SHADE if i%2 and j in (4,5,6) else c)
            last=loop

    def bowl(self, r, low, water, count, offset):
        # Each repeat has a high centre petal with a topaz, two secondary
        # points and a low, flat spill notch halfway to the next jewel.
        self.frame(angle=offset)
        section = [(0,1),(.16,.28),(.282,.64),(.35,.55),(.412,0),(.588,0),(.65,.55),(.718,.64),(.84,.28)]
        if r<2:
            section=[section[i] for i in (0,1,2,4,5,7,8)]
        if self.far:
            section=[(0,1),(.25,.36),(.5,0),(.75,.36)]
        profile=[(.32,0,0,BRONZE),(.59,.13,.02,JADE),(.843,.47,.1,JADE),
                 (.955,.78,.26,JADE),(1,.88,.275,BRONZE),(1.007,1,.28,GOLD),
                 (.95,1.047,.274,EDGE),(.904,.97,.25,GOLD),(.87,.78,0,DEEP)]
        if self.far:
            profile=[profile[i] for i in (0,2,3,6,8)]
        n=count*len(section)
        h=water-low
        for j,(radius,t,lobe,c) in enumerate(profile):
            loop=[p((i+a)*tau/count,r*radius,low+h*(t+v*lobe)) for i in range(count) for a,v in section]
            if j:
                for i in range(n):
                    k=i%len(section)
                    pigment=c
                    if not self.far and j in (2,3):
                        pigment=(JADE,DEEP,MINT,JADE,JADE,DEEP,JADE,JADE,DEEP)[k]
                    self.face([last[i-1],last[i],loop[i],loop[i-1]],pigment)
            last=loop
        self.frame()
        self.pool(.925*r,water,n)
        if not self.far:
            for i in range(count):
                self.frame(angle=offset+i*tau/count)
                self.gem(r*.972+.01,low+h*.857,.175*h,.223*h,r*.084)
                def mid(rad,t,w):
                    return (w,-rad*r-.01,low+t*h)
                for base,tip in zip([(.34,.004),(.604,.149),(.855,.567)],
                                    [(.604,.149),(.855,.567),(.915,.689)]):
                    w=.026*h
                    self.face([mid(*base,-w),mid(*base,w),mid(*tip,w),mid(*tip,-w)],GOLD)
                # Gilt piping down the sides of each pointed leaf.
                for s in (-1,1):
                    for a,b in zip([(.39,.036,.025),(.61,.154,.067),(.851,.502,.124)],
                                   [(.61,.154,.067),(.851,.502,.124),(.961,.85,.16)]):
                        def v(row,d):
                            rad,t,angle=row
                            return p(s*angle*tau/count+d,rad*r+.009,low+t*h)
                        self.face([v(a,-.018),v(a,.018),v(b,.018),v(b,-.018)],GOLD)


    def curtain(self,r,z,impact,level,width):
        # Equal time steps in free fall. The lips turn outward then the
        # stream accelerates, broadening slightly where it strikes the pool.
        steps=3 if self.far else 6
        strips=1 if self.far else 2
        for i in range(steps+1):
            u=max(0,(i-2)/(steps-2))
            lip=r*1.014
            y=-(lip+(impact-lip)*u)
            top=z+.075+.025*u-(z-level+.118)*u*u
            if i<2:
                y=-r*(.86 if i==0 else .95)
                top=z+(.003 if i==0 else .063)
            row=[]
            for k in range(strips+1):
                w=2*k/strips-1
                x=width*w*(1-.19*sin(pi*u))
                row.append((x,y+.038*w*w,top))
            if i:
                for k in range(strips):
                    a,b=.255+.024*k/strips,.255+.024*(k+1)/strips
                    v=(i-1)/steps
                    panel=[last[k],row[k],row[k+1],last[k+1]]
                    uv=[(a,v),(a,i/steps),(b,i/steps),(b,v)]
                    self.wet(panel,('82dedd','39abbc')[k],uv)
            last=row
        self.splash(0,-impact,level,width*1.42,small=True)

    def calyx(self,x,y,z,size,count):
        # Folded, recurved blades. The bottom rosettes double as jet nozzles.
        for i in range(count):
            a=tau*(i+.5)/count
            def point(t,w,b):
                return (x+size*(t*sin(a)+w*cos(a)),y+size*(-t*cos(a)+w*sin(a)),z+size*b)
            # Paired curved gold lobes fold outwards to cradle the gem.
            last=None
            for t,w,b in [(0,.042,0),(.084,.122,.278),(.29,.238,.539),
                          (.512,.18,.694),(.694,.09,.802),(.82,.002,.836)]:
                row=[point(t,w,b),point(t+w*.36,0,b-.053),point(t,-w,b)]
                if last:
                    self.face([last[0],last[1],row[1],row[0]],GOLD)
                    self.face([last[1],last[2],row[2],row[1]],EDGE)
                last=row

    def crown(self):
        self.frame()
        self.calyx(0,0,4.61,.831,6)
        # Alternating cuts and a pale reflection on the belly of the stone.
        rows=[(4.762,.019),(4.982,.237),(5.212,.33),(5.469,.27),(5.744,.122),(5.946,.007)]
        n=6 if self.far else 11
        paints=['096d86','14c3b5','35ebce','0c9cac','99fff0','0f899e','21d3c2']
        for j,(z,r) in enumerate(rows):
            loop=[p((k+.42*(j%2))*tau/n,r,z) for k in range(n)]
            if j:
                for i in range(n):
                    for k,tri in enumerate(([last[i-1],last[i],loop[i-1]],[loop[i-1],last[i],loop[i]])):
                        shade=paints[(i*3+j*2+k)%len(paints)]
                        self.wet(tri,shade,[(.772,(v[2]-4.76)/1.2) for v in tri])
            last=loop
        self.wet(loop,'b7fff5',[(.772,1)]*n)

    def fountain(self):
        self.basin()
        lower=POOL
        for r,stem,low,z,n,impact,width in [
                (2.34,.845,1.815,2.635,6,2.84,.247),
                (1.261,.56,3.16,3.656,6,1.731,.159),
                (.715,.34,4.025,4.417,4,.956,.112)]:
            self.frame()
            self.flute(lower-.022,low+.027,stem)
            self.bowl(r,low,z,n,0)
            for j in range(n):
                self.frame(angle=(j+.5)*tau/n)
                self.curtain(r,z,impact,lower,width)
            lower=z
        self.frame()
        self.flute(4.391,4.82,.174)
        self.crown()
        for i in range(8):
            # Aim between the curtains. Jets use positive local speed.
            self.frame(angle=(i+.38)*tau/8)
            self.lathe(0,-4.07,[(.85,.2,BRONZE),(.957,.206,GOLD),(.99,.17,EDGE)],5 if self.far else 8)
            if not self.far:
                self.calyx(0,-4.07,.983,.345,3)
            a=(i+.38)*tau/8
            self.frame(p(a,4.07,0),a+pi)
            self.jet(0,1.084,.91,POOL,.925,.048,i%2)
        if not self.far:
            for i in range(7):
                self.frame(angle=i*2.4)
                r=self.random.uniform(3.56,3.845)
                for j in range(5):
                    a=tau*j/5
                    self.blade((0,-r,.879),(.117*sin(a),-r-.117*cos(a),.897),
                               (.044*cos(a),.044*sin(a),0),'ffddbf','fff7df')
                self.face([(x,-r+y,.904) for x,y in ((-.039,0),(0,-.039),(.039,0),(0,.039))],GOLD)
