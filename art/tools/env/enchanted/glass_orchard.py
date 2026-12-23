"""Glass Orchard, the octagonal Palace Green fountain. Run through springs.py.
Dimensions are in metres, with the south approach looking along positive Y.
"""
from math import cos, sin, pi, tau
from mathutils import Vector as V
from enchanted.springs import Spring

INK, IRON, PATINA = '174d47', '1b6556', '298b71'
GOLD, EDGE, OCHRE = 'f3a527', 'ffdc70', 'ad5c16'
STONE, LIGHT, SHADOW, RECESS = 'dcc0a0', 'ffe4ba', 'bc967a', 'bcaa94'
GLASS = ('66af9c', '4e948e', '89bba7', '41877b', '77bba6')
LAMP, HONEY = 'ffcc80', 'ff962e'
WATER = 1.14
BAY = tau/8
HALF = BAY/2
RIB = 2.96


def radial(a, r, z):
    return (sin(a)*r, -cos(a)*r, z)


class GlassOrchard(Spring):
    def face(self, pts, color):
        # Shading tags in free U slots let the glass and the metal share
        # the water draw. The village also has a colour-only distant mesh.
        if not self.far:
            u = (.791 if color in (GOLD, EDGE, OCHRE) else
                 .755 if color in GLASS else .764 if color in (LAMP, HONEY) else None)
            if u:
                self.flow[len(self.faces)] = [(u, .5)]*len(pts)
        super().face(pts, color)

    def rings(self, n, rows, phase=0):
        for j,(z,r,c) in enumerate(rows):
            loop = [radial(phase+i*tau/n,r,z) for i in range(n)]
            if j:
                self.skin(last, loop, c)
            last = loop

    def line(self, a, b, width, c):
        # Gilt strips sit proud of the iron and stone. Extrusion in the
        # XZ plane keeps both ends flush with a sloping or vertical face.
        a,b = V(a),V(b)
        d = b-a
        v = V((-d.z,0,d.x)).normalized()*(width*.5)
        self.face([a-v,b-v,b+v,a+v],c)

    def lancet(self, x, y, z, w, h, width, c, rim=None):
        # Two cusps terminate at the keystone. Separate bands meet exactly
        # on the centre line, including at the peak.
        for s in (-1,1):
            def pts(inset, shift):
                return [(x+s*u*(w-inset), y-shift, z+v*(h-inset*1.32))
                        for u,v in ((1,0),(.93,.33),(.68,.63),(.32,.83),(0,1))]
            top, bottom = pts(0,0),pts(width,0)
            for i in range(4):
                self.face([top[i],top[i+1],bottom[i+1],bottom[i]][::s], c)
            if rim and not self.far:
                a,b = pts(0,.012),pts(width*.29,.012)
                for i in range(4):
                    self.face([a[i],a[i+1],b[i+1],b[i]][::s], rim)

    def basin(self):
        n = 24 if self.far else 32
        if self.far:
            rows=[(-.1,5.32,SHADOW),(.15,5.32,STONE),(.32,4.61,LIGHT),
                  (1.17,4.55,SHADOW),(1.31,4.64,STONE),(1.31,4.26,LIGHT),(1.07,4.26,SHADOW)]
        else:
            rows=[(-.14,5.32,SHADOW),(.105,5.32,STONE),(.15,5.27,LIGHT),
                  (.15,5,LIGHT),(.27,5,STONE),(.32,4.956,LIGHT),(.32,4.62,STONE),
                  (.398,4.62,STONE),(.44,4.54,LIGHT),(1.111,4.54,RECESS),
                  (1.175,4.61,STONE),(1.21,4.64,SHADOW),(1.29,4.64,STONE),
                  (1.32,4.61,LIGHT),(1.32,4.27,LIGHT),(1.09,4.27,STONE)]
        self.rings(n,rows)
        pts=[radial(i*tau/n,4.29,WATER) for i in range(n)]
        self.wet(pts,'129695',[(.243+.004*x/4.29,.5+.5*y/4.29) for x,y,_ in pts])
        if self.far:
            return
        for j in range(32):
            self.frame(angle=tau*j/32)
            self.lancet(0,-4.56,.657,.45,.49,.085,LIGHT)
            for s in (-1,1):
                self.line((s*.411,-4.566,.397),(s*.411,-4.566,.664),.078,STONE)
                self.line((s*.394,-4.573,.414),(s*.394,-4.573,.664),.018,LIGHT)
                self.blade((s*.29,-4.57,.817),(s*.16,-4.57,.786),(.021,0,.049),STONE,LIGHT)
            self.kite(0,-4.548,.93,.066,.089,SHADOW)
        for j in range(32):
            self.frame(angle=tau*j/32)
            for z,r,d in [(.15,5.275,.28),(.32,4.959,.34),(1.32,4.61,.34)]:
                self.face([(-.012,-r,z+.003),(.012,-r,z+.003),(.009,-r+d,z+.003),
                           (-.009,-r+d,z+.003)],SHADOW)
        self.frame()

    def heart(self):
        # Central lantern and its little vaulted stone plinth.
        self.rings(12,[(1.05,1.27,STONE),(1.28,1.27,STONE),(1.38,1.16,LIGHT),
                       (1.91,1.14,IRON),(1.98,1.18,GOLD),(2.13,.9,PATINA),
                       (2.22,.9,EDGE),(2.28,.76,INK),(2.98,.65,IRON),
                       (3.07,.78,GOLD),(3.15,.78,EDGE),(3.2,.61,INK),
                       (5.34,.61,LAMP),(5.54,.4,HONEY),(6.64,.34,IRON)],pi/12)
        if self.far:
            return
        for i in range(12):
            self.frame(angle=tau*i/12)
            self.lancet(0,-1.136,1.47,.284,.39,.042,GOLD)
            self.line((.26,-1.142,1.39),(.26,-1.142,1.49),.041,EDGE)
            self.kite(0,-.739,2.606,.104,.298,EDGE)
        for i in range(6):
            self.frame(angle=tau*i/6)
            self.lancet(0,-.617,4.48,.343,.66,.067,IRON,EDGE)
            for s in (-1,1):
                for j in range(3):
                    self.line((-s*.301,-.623,3.18+j*.465),(s*.301,-.623,3.65+j*.465),.025,GOLD)
            self.frame(angle=(i+.5)*tau/6)
            self.rod((0,-.678,3.08),(0,-.678,5.85),.059,IRON,5)
            self.rod((0,-.678,4.43),(0,-.678,4.58),.093,GOLD,5)
            self.rod((0,-.678,4.6),(0,-1.29,5.42),.064,IRON)
            self.rod((0,-1.29,5.42),(0,-1.52,6.6),.059,IRON)
        self.frame()

    def column(self):
        base=[(1.09,.298,STONE),(1.29,.298,STONE),(1.34,.286,GOLD),
              (2.26,.241,IRON),(2.31,.299,PATINA),(2.39,.299,GOLD),
              (2.54,.153,INK),(2.61,.184,EDGE),(2.68,.15,GOLD),
              (5.34,.131,IRON),(5.47,.2,GOLD),(5.68,.244,IRON),
              (5.76,.269,EDGE),(5.85,.173,GOLD),(7.39,.173,IRON)]
        self.lathe(0,-RIB,base if not self.far else [base[k] for k in (0,4,5,6,9,11,14)],5 if not self.far else 4)
        if not self.far:
            self.kite(0,-RIB-.276,1.835,.112,.382,GOLD)
            self.kite(0,-RIB-.28,1.835,.078,.315,PATINA)
            self.line((0,-RIB-.162,2.68),(0,-RIB-.145,5.33),.036,EDGE)
            self.kite(0,-RIB-.19,6.55,.104,.247,GOLD)
            self.kite(0,-RIB-.193,6.55,.068,.172,EDGE)
        # Slender pinnacles sit over the supporting piers.
        top=[(7.35,.164,INK),(7.47,.175,GOLD),(7.53,.119,EDGE),(7.94,.061,IRON),
             (7.995,.104,GOLD),(8.25,.011,EDGE)]
        self.lathe(0,-RIB,top if not self.far else [top[0],top[3],top[-1]],4)

    def arcade(self):
        self.rings(8,[(6.59,2.955,INK),(6.655,2.986,GOLD),(7.19,2.986,IRON),
                      (7.24,3.03,EDGE),(7.32,3.03,INK),(7.37,2.91,PATINA)],HALF)
        for j in range(8):
            self.frame(angle=(j+.5)*BAY)
            self.column()
            self.frame(angle=BAY*j)
            self.lancet(0,-2.755,5.58,1.145,1.113,.155,IRON,EDGE)
            if self.far:
                continue
            # Paired pointed arches under the main span and a quatrefoil.
            for s in (-1,1):
                self.lancet(s*.535,-2.73,5.58,.535,.665,.077,PATINA,GOLD)
                self.kite(s*.69,-2.784,6.94,.072,.133,EDGE)
                self.line((s*.37,-2.784,6.85),(s*.625,-2.784,6.94),.029,GOLD)
            self.rod((0,-2.734,5.34),(0,-2.734,5.676),.043,EDGE,4,.073)
            self.rod((0,-2.733,5.645),(0,-2.733,6.34),.032,IRON,4)
            for k in range(4):
                x,z=.112*sin(k*HALF*2),6.758+.112*cos(k*HALF*2)
                self.kite(x,-2.794,z,.157,.159,GOLD)
                self.kite(x,-2.81,z,.115,.116,LAMP)
            self.kite(0,-2.811,6.76,.106,.106,LAMP)
        self.frame()


    def roof(self):
        # Straight glazed courses bend inward toward the lantern. The lead
        # diagonals follow the same ruled surface as the glass underneath.
        contour=[(2.95,7.32),(2.23,7.894),(1.56,8.42),(1.13,8.876),(.84,9.36)]
        for j in range(8):
            self.frame(angle=j*BAY)
            def glass(t, r, z, offset=0):
                return ((2*t-1)*r*sin(HALF),-r*cos(HALF)-offset,z)
            for k,((r,z),(rr,zz)) in enumerate(zip(contour,contour[1:])):
                a,b=glass(0,r,z),glass(1,r,z)
                c,d=glass(1,rr,zz),glass(0,rr,zz)
                self.face([a,b,c,d],GLASS[(k+2*j)%5])
                if self.far:
                    self.line(a,d,.066,GOLD)
                    continue
                # Diamond glazing. Cut both diagonal families at course boundaries.
                for i in range(3):
                    for direction in (-1,1):
                        u=(i+.5-.5*direction)/3
                        v=(i+.5+.5*direction)/3
                        self.line(glass(u,r,z,.029),glass(v,rr,zz,.029),.042,
                                  EDGE if direction==1 else OCHRE)
                self.rod(a,d,.073,IRON,5)
                self.line(glass(0,r,z,.091),glass(0,rr,zz,.091),.036,EDGE)
        self.frame()
        self.rings(8,[(9.23,.84,IRON),(9.32,.875,GOLD),(9.39,.87,INK),
                      (10.11,.771,LAMP),(10.211,.866,IRON),(10.283,.88,EDGE),
                      (10.36,.793,INK),(10.94,.473,IRON),(11.925,.112,PATINA)],HALF)
        for j in range(8):
            self.frame(angle=BAY*j)
            self.rod((.334,-.795,9.325),(.304,-.73,10.14),.066,IRON,4)
            if self.far:
                continue
            self.lancet(0,-.824,9.53,.322,.652,.071,IRON,GOLD)
            self.kite(0,-.84,9.698,.17,.21,HONEY)
            self.kite(0,-.848,9.703,.142,.169,LAMP)
            self.kite(0,-.685,10.609,.16,.218,EDGE)
            self.kite(0,-.701,10.61,.121,.183,LAMP)
            self.frame(angle=BAY*j+HALF)
            self.rod((0,-.817,10.26),(0,-.507,10.95),.039,GOLD)
            self.rod((0,-.507,10.95),(0,-.129,11.933),.036,EDGE)
            self.lathe(0,-.81,[(10.18,.06,IRON),(10.68,.044,IRON),
                              (10.74,.082,GOLD),(10.926,.01,EDGE)],4)
        self.frame()
        self.lathe(0,0,[(11.823,.15,GOLD),(11.98,.256,GOLD),(12.04,.24,EDGE),
                        (12.14,.145,GOLD),(12.18,.073,OCHRE),(12.7,.038,GOLD),
                        (12.77,.108,GOLD),(12.876,.153,EDGE),(13.012,.048,GOLD)],8)
        for s in (-1,1):
            # Paired orchard leaves with a raised central vein.
            def tip(x,z,y=0):
                return (s*x,y,z+12.12)
            self.rod(tip(0,.012),tip(.31,.31),.035,GOLD)
            loop=[tip(.144,.174),tip(.235,.441),tip(.45,.58),tip(.844,.652),
                  tip(.694,.344),tip(.474,.206),tip(.29,.165)]
            middle=tip(.422,.367,-.106)
            inner=[V(t)*.82+V(middle)*.18 for t in loop]
            for i in range(7):
                self.face([loop[i-1],loop[i],inner[i],inner[i-1]][::-s],EDGE)
                self.face([inner[i-1],inner[i],middle][::-s],'bcaf26' if i in (1,2,3) else '81922a')
            self.rod(loop[0],middle,.024,GOLD)
            self.rod(middle,loop[3],.018,EDGE)

    def shower(self):
        # Leave the approach open for a view of the central lantern.
        # As the stream accelerates its cross-section tapers toward the pool.
        for j in range(8):
            self.frame(angle=BAY*j)
            openings=(-.8,.8) if j in (0,4) else (-.793,-.314,.314,.793)
            if self.far:
                openings=() if j in (0,4) else (-.77,-.33,.33,.77)
            for i,x in enumerate(openings):
                z=6.024+.045*(abs(x)<.5) if not self.far else 6.34
                distance=.534+.127*sin(2.8*i+.62*j)
                sides=3
                count=2 if self.far else 4
                for k in range(count+1):
                    t=k/count
                    r=(.057 if self.far else .052)*(.63+.37/(1+7*t))
                    row=[(x+r*sin(a),-2.767-distance*t-r*cos(a),
                          z-(z-WATER)*t*t) for a in (tau*q/sides for q in range(sides))]
                    if k:
                        for u in range(sides):
                            a,b=.255+.008*u,.255+.008*(u+1)
                            self.wet([row[u-1],row[u],last[u],last[u-1]],
                                     ('b4e0db','5ab9c3','e7fffb')[u],
                                     [(a,t),(b,t),(b,t-1/count),(a,t-1/count)])
                    last=row
                if self.far:
                    continue
                # A small foaming ring and five independently phased droplets
                # per jet. Four faces per droplet keep the whole shower batched.
                y=-2.767-distance
                pts=[(x+u,y+v,z) for u,v,z in (radial(n*tau/8,.192,WATER+.019) for n in range(8))]
                self.wet(pts,'67cdd2',[(.63+.1*(a-x)/.192,.5+.5*(b-y)/.192) for a,b,_ in pts])
                for _ in range(5):
                    seed=self.random.random()
                    uv=[(.81+.18*seed,self.random.uniform(.43,.96))]*3
                    r=self.random.uniform(.018,.036)
                    x0=x+.049*sin(tau*seed)
                    y0=y+.049*cos(tau*seed)
                    corners=[(x0+u,y0+v,z) for u,v,z in (radial(n*tau/3,r,WATER+.038) for n in range(3))]
                    self.wet(corners[::-1],'9fe6e1',uv)
                    for n in range(3):
                        self.wet([corners[n-1],corners[n],(x0,y0,WATER+.045+2*r)],'e0ffff',uv)
        self.frame()

    def fountain(self):
        self.basin()
        self.heart()
        self.arcade()
        self.roof()
        self.shower()
