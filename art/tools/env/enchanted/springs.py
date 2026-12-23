"""Town springs and wells. Front faces -Y in Blender. Distances are metres.
Run with Blender in background mode. Optional -- model_name selects one design.
"""
from math import pi, tau, cos, sin, sqrt
from pathlib import Path
import sys
from mathutils import Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import envkit as ek
from enchanted.village import Green
from enchanted.bellmere import BRASS, GOLD, OAK, CEDAR, HONEY, DARK, GLOW, TEAL

IVORY, LIMESTONE, SHADE, PLINTH = 'f6dfb2', 'dac39e', 'ae977f', '786f72'
TURQUOISE, JADE, INDIGO, LAPIS = '49a697', '266c60', '253e66', '416e9c'
FERN, LIME, MOSS = '62923b', 'a9c943', '38673e'
FOAM, AQUA = 'c4f7ef', '51c4cb'
UP = V((0, 0, 1))
SIDES = (-1, 1)


def ring(r, z, n, phase=0):
    return [(r*cos(a), r*sin(a), z) for a in (i*tau/n+phase for i in range(n))]


class Spring(Green):
    def __init__(self, name, far):
        super().__init__(name, far)
        self.vale = name.startswith('sprout')
        self.river = name.startswith('river')
        self.enamel = JADE if self.vale else TURQUOISE if self.river else LAPIS
        self.dark = MOSS if self.vale else TEAL if self.river else INDIGO
        self.flow = {}

    def wet(self, pts, color, uv):
        # U bands select flat water, a jet, a splash ring or a spray particle.
        # Meshopt preserves the unit square. V follows flight time on each jet.
        if not self.far:
            self.flow[len(self.faces)] = uv
        self.face(pts, color)

    def pool(self, r, z, n=32, well=False):
        self.frame()
        pts = ring(r, z, n)
        self.wet(pts, '299395' if well else '43b8c3',
                 [(.12 + .11*x/r, .5 + .5*y/r) for x,y,_ in pts])

    def splash(self, x, y, z, radius, small=False):
        if self.far:
            return
        pts = [(x+u, y+v, z+.012) for u,v,_ in ring(radius,0,12)]
        self.wet(pts, '70d8d3',
                 [(.63+.1*(u-x)/radius, .5+.5*(v-y)/radius) for u,v,_ in pts])
        # Tiny faceted drops, each with its own ballistic phase and direction.
        for j in range(3 if small else 7):
            seed = self.random.random()
            r = self.random.uniform(.013,.025) if small else self.random.uniform(.023,.046)
            a = tau*seed
            px, py = x+cos(a)*radius*.22, y+sin(a)*radius*.22
            uv = [(.81+.18*seed, (.15 if small else .65)+self.random.random()*.29)]*3
            for t in range(3):
                def p(k):
                    return (px+r*cos(tau*k/3),py+r*sin(tau*k/3),z+.04)
                self.wet([p(t),p(t+1),(px,py,z+.04+1.75*r)],FOAM,uv)
                self.wet([p(t+1),p(t),(px,py,z+.04-r)],AQUA,uv)

    def jet(self, r0, z0, r1, z1, rise, width, phase):
        # A ballistic trajectory with the apex fixed by the initial vertical speed.
        # The widening velocity at the foot of the arc narrows its cross section.
        steps, sides = (4,3) if self.far else (11,6)
        vz = sqrt(2*9.81*rise)
        duration = (vz+sqrt(vz*vz+2*9.81*(z0-z1)))/9.81
        speed = (r1-r0)/duration
        for j in range(steps+1):
            fraction = j/steps
            t = fraction*duration
            center = V((0,-r0-speed*t,z0+vz*t-4.905*t*t))
            normal = V((0,vz-9.81*t,speed)).normalized()
            size = width*min(1.16,sqrt((speed+.5)/sqrt(speed**2+(vz-9.81*t)**2)))
            row = [center+size*(V((cos(a),0,0))+normal*sin(a))
                   for a in (k*tau/sides for k in range(sides))]
            if j:
                for k in range(sides):
                    u, v = .29+.17*k/sides, .29+.17*(k+1)/sides
                    a, b = (j-1)/steps, fraction
                    self.wet([last[k-1],last[k],row[k],row[k-1]],
                             (FOAM,'73e0e6',AQUA,'3ba9c8','8ce4e2','c3f5ec')[(k+phase)%6],
                             [(u,a),(v,a),(v,b),(u,b)])
            last = row
        self.splash(0,-r1,z1,.31 if width>.08 else .215)

    def masonry(self, inner, outer, z, h, count, stagger, palette):
        # Cut stone blocks with a bevel, a shaded reveal and a solid mortar backing.
        self.skin(ring(outer-.056,z,count,stagger),ring(outer-.056,z+h,count,stagger),PLINTH)
        for j in range(count):
            a = j*tau/count+stagger
            b = a+tau/count
            r = outer+self.random.uniform(-.009,.009)
            def course(height, gap, inset):
                return [(d*cos(t),d*sin(t),height) for d,t in
                        ((inner+inset,a+gap),(r-inset,a+gap),(r-inset,b-gap),(inner+inset,b-gap))]
            base = course(z,.006,.008)
            mid = course(z+h-.034,.004,0)
            cap = course(z+h,.01,.031)
            color = self.random.choice(palette)
            self.skin(base,mid,color)
            self.skin(mid,cap,color)
            self.face(cap,color)
            if z>.58 and inner>1.8:
                self.face(base[::-1],SHADE)

    def insignia(self, y, z, r):
        self.disk(0,y,z,r,.09,BRASS,10)
        self.disk(0,y-.023,z,r*.86,.034,self.dark,10)
        if not self.vale:
            self.star(0,y-.043,z,r*.78)
        else:
            for s in SIDES:
                self.blade((0,y-.061,z-r*.37),(s*r*.68,y-.06,z+r*.42),
                           (.123*r*s,0,-.295*r),GOLD,'fff1aa')

    def fountain(self):
        # A low sitting rim, darker glazed recess and a segmented upper coping.
        r = 3 if self.vale else 3.5
        count = 24 if self.vale else 32
        self.frame()
        if self.far:
            self.lathe(0,0,[(0,r,PLINTH),(.23,r,SHADE),(.28,r-.18,LIMESTONE),
                            (.6,r-.18,self.dark),(.71,r-.09,IVORY),(.76,r-.42,LIMESTONE)],16)
        else:
            self.lathe(0,0,[(-.07,r-.15,PLINTH),(.08,r,PLINTH),(.17,r, SHADE),(.22,r-.06,LIMESTONE),
                            (.22,r-.19,IVORY),(.29,r-.24,SHADE),(.35,r-.22,BRASS),
                            (.54,r-.22,self.enamel),(.59,r-.19,GOLD),(.63,r-.14,LIMESTONE)],count)
            self.masonry(r-.48,r-.075,.61,.205,count,0,[IVORY,LIMESTONE,'efd6ad','e5caa3'])
            self.skin(ring(r-.485,.74,count),ring(r-.485,.55,count),self.dark)
            for i in range(count):
                self.frame(angle=(i+.5)*tau/count)
                if i%3==0 and self.vale or not self.vale and i%4==0:
                    self.insignia(-r+.11,.455,.215)
                else:
                    self.kite(0,-(r-.22)*cos(pi/count)-.008,.446,.085,.081,GOLD)
        self.pool(r-.435,.769 if self.far else .69,16 if self.far else count)

        # Scalloped bowls on fluted columns. Sproutvale uses leaves and Bellmere uses gilded rays.
        tiers = [(1.29,2.00,2.05,8),(.62,3.04,1.005,5)] if self.vale else [
            (1.56,2.04,2.51,10),(.89,3.27,1.345,7),(.46,4.24,.735,4)]
        bottom = .645
        for idx,(size,z,impact,spouts) in enumerate(tiers):
            self.frame()
            n = 10 if self.far else spouts*3
            stem = size*.25
            if self.far:
                self.lathe(0,0,[(bottom,stem*1.6,self.enamel),(z-.46,stem,IVORY),
                               (z-.07,size,LIMESTONE),(z,size,GOLD)],n)
            else:
                self.lathe(0,0,[(bottom,stem*1.85,self.dark),(bottom+.1,stem*1.74,BRASS),
                               (bottom+.165,stem*1.33,GOLD),(bottom+.2,stem*1.25,self.dark),
                               (z-.57,stem,self.enamel),(z-.52,stem*1.36,GOLD),
                               (z-.45,size*.53,LIMESTONE),(z-.22,size*.92,IVORY),
                               (z-.17,size*.98,BRASS),(z-.115,size,self.enamel),
                               (z-.064,size*1.024,GOLD),(z-.013,size,IVORY),
                               (z,size*.93,LIMESTONE),(z-.058,size*.88,TEAL)],n)
                for j in range(spouts*2):
                    self.frame(angle=tau*(j+.5)/(spouts*2))
                    self.blade((0,-stem*1.22,z-.56),(0,-size*.974,z-.18),
                               (size*.139,0,0),self.dark,self.enamel)
                    self.blade((0,-stem*1.34,bottom+.12),(0,-stem*1.105,z-.535),
                               (stem*.39,0,0),BRASS,GOLD)
            self.pool(size*.935,z-.028,12 if self.far else n)
            if not self.far or idx==0:
                for j in range(spouts if not self.far else 6):
                    self.frame(angle=tau*j/(spouts if not self.far else 6)+idx*.41)
                    if not self.far:
                        self.rod((0,-size*.89,z-.065),(0,-size*1.036,z+.035),.112 if idx==0 else .076,BRASS,7)
                    self.jet(size*(1.026 if not self.far else .96),z+.03,impact,bottom+.04,
                             .265 if idx==0 else .115,.107 if idx==0 else .067,j%2)
            bottom = z-.03

        self.frame()
        self.lathe(0,0,[(bottom,.165,BRASS),(bottom+.29,.117,self.dark),
                        (bottom+.38,.16,GOLD)],8)
        if self.vale:
            for j in range(5):
                self.frame(angle=tau*j/5)
                self.blade((0,0,bottom+.18),(0,-.445,bottom+.77),
                           (.163,0,0),JADE,LIME)
            self.frame()
            self.crest(bottom+.54,2.55)
        else:
            self.jewel(0,0,bottom+.57,.295,'50c3cf')
            if not self.far:
                for j in range(4):
                    self.frame(angle=pi*j/2)
                    self.star(0,-.148,bottom+.86,.334,GOLD)
            self.frame()
            self.rod((0,0,bottom+.5),(0,0,bottom+1.05),.036,GOLD,5)


    def pulley(self):
        for side in SIDES:
            x = side*1.205
            self.box((x,0,1.91),(.224,.237,1.82),OAK)
            self.box((x,0,2.69),(.18,1.94,.17),CEDAR)
            if self.far:
                continue
            for z,c,w in [(1.17,DARK,.31),(1.25,BRASS,.287),(2.52,HONEY,.32),(2.59,GOLD,.285)]:
                self.box((x,0,z),(w,w,.09),c)
            for sign in SIDES:
                self.rod((x,0,2.14),(x,sign*.71,2.69),.093,CEDAR)
            self.disk(x,-.145,2.27,.061,.034,GOLD,6)
        self.rod((-1.45,0,2.035),(1.47,0,2.035),.115,CEDAR,6 if self.far else 10)
        if not self.far:
            for s in SIDES:
                self.rod((1.32*s,0,2.035),(1.42*s,0,2.035),.161,BRASS,8)
                self.rod((s*.25,0,2.035),(s*.29,0,2.035),.195,DARK,10)
            for i in range(7):
                x=(i-3.5)*.072
                self.rod((x,0,2.027),(x+.07,0,2.043),.154,
                         'eed396' if i%2 else 'd39d58',8)
            self.rod((1.47,0,2.035),(1.47,-.18,1.674),.061,BRASS,6)
            self.rod((1.44,-.18,1.674),(1.72,-.18,1.674),.066,OAK,7)
        self.rod((0,-.14,2.047),(0,-.144,1.69),.026,HONEY,5)
        for s in SIDES:
            self.rod((0,-.144,1.70),(s*.238,-.144,1.425),.021,BRASS,4)
        self.lathe(0,-.144,[(1.071,.194,DARK),(1.118,.21,BRASS),(1.38,.25,CEDAR),
                            (1.442,.259,GOLD),(1.442,.211,DARK),(1.397,.21,OAK)],6 if self.far else 10)
        if not self.far:
            for i in range(10):
                self.frame((0,-.144,0),i*tau/10)
                self.face([(-.011,-.211,1.119),(.011,-.211,1.119),(.013,-.251,1.381),(-.013,-.251,1.381)],DARK)
            self.frame()

    def bell_roof(self):
        # A miniature clock-tower canopy, with fish-scale shingles and a brass chime.
        self.lathe(0,0,[(2.65,1.78,DARK),(2.76,1.85,BRASS),(2.82,1.85,GOLD),
                        (3.12,1.16,LAPIS),(3.55,.52,INDIGO),(3.98,.115,LAPIS)],12)
        if not self.far:
            for tier,(r,z,u,h) in enumerate([(1.9,2.8,1.29,3.08),(1.44,3.023,.944,3.31),
                                     (1.04,3.247,.548,3.584),(.66,3.511,.116,4.016)]):
                count = 16 if tier<2 else 12
                for i in range(count):
                    a=tau*(i+.5*(tier%2))/count
                    def tile(t,R,H):
                        b=a+pi*t/count
                        return (R*cos(b),R*sin(b),H)
                    c=self.random.choice(['385987','39668e','4179a6','396392'])
                    v=[tile(-1,r,z),tile(0,r+.017,z-.061),tile(1,r,z),tile(1,u,h),tile(-1,u,h)]
                    self.face(v,c)
                    self.face([v[2],v[1],tile(0,r,z-.108),v[0]],'7ca7c7')
            for i in range(4):
                self.frame(angle=i*pi/2)
                self.insignia(-1.829,2.755,.215)
            self.frame()
        self.lathe(0,0,[(3.937,.225,BRASS),(4.015,.211,GOLD),(4.20,.076,BRASS)],8)
        self.jewel(0,0,4.219,.124,GLOW)

    def river_roof(self):
        # Swept shake roof like the mill, with an upturned copper ridge at each end.
        for side in SIDES:
            def p(t,u,delta=0):
                return (1.69*side*t,u*1.17,2.707+.80*(1-t)**2+.188*t**6+.136*u**4+delta)
            for k in range(5):
                a,b=k/5,(k+1)/5
                for j in range(1 if self.far else 6):
                    v,w=(-1,1) if self.far else (j/3-1,(j+1)/3-1)
                    paint=self.random.choice(['306065','377d77','398c84','48958a'])
                    pts=[p(a,v),p(b,v,.042),p(b,w,.042),p(a,w)]
                    self.face(pts if side>0 else pts[::-1],paint)
                    if not self.far:
                        self.face([p(b,v,.042),p(b,v,-.029),p(b,w,-.029),p(b,w,.042)][::side],TEAL)
                        self.face([p(a,v),p(b,v,-.029),p(b,w,-.029),p(a,w)][::-side],DARK)
                for u in SIDES:
                    self.rod(p(a,u,-.075),p(b,u,-.075),.121,CEDAR)
                    if not self.far:self.rod(p(a,u),p(b,u),.046,GOLD)
            self.rod(p(1,-1,-.066),p(1,1,-.066),.087,DARK)
            self.rod((side*1.21,-.79,2.68),(0,-.79,3.44),.09,OAK)
        self.rod((0,-1.24,3.561),(0,1.24,3.561),.10,TEAL,6)
        if not self.far:
            for s in SIDES:
                self.jewel(0,s*1.2,3.757,.158,BRASS)
                self.insignia(-1.21*s,3.26,.218)

    def well(self):
        if self.far:
            self.lathe(0,0,[(0,1.48,PLINTH),(.89,1.36,SHADE),(1.1,1.5,IVORY),
                           (1.1,1.05,LIMESTONE),(.79,1.05,TEAL)],12)
        else:
            stones = (['a59e83','a8a597','aea786','cec3aa'] if self.vale else
                      ['829399','a4b0a7','99a5a4','899da2'] if self.river else
                      ['b69581','cea888','e2c7a6','b79e91'])
            for i in range(3):
                self.masonry(1.037,[1.448,1.365,1.344][i],.282*i,.281,10,pi*(i%2)/10,stones)
            self.masonry(1.005,1.478,.867,.234,16,0,[IVORY,LIMESTONE,'dac7a4'])
            self.lathe(0,0,[(.813,1.366,self.dark),(.854,1.39,self.enamel),(.883,1.375,GOLD)],24)
            self.insignia(-1.37,.565,.226)
            for s in SIDES:
                self.frame(angle=s*.78)
                self.daisies(0,-1.4,.264,.57,3)
                for j in range(6):
                    x=(j-2.5)*.14
                    self.blade((x,-1.41,.01),(x*1.36,-1.555,.29+.132*cos(j*2.1)),
                               (.117,.054,0),FERN,LIME)
                self.frame()
        self.pool(1.064,.897,12 if self.far else 24,True)
        self.pulley()
        if self.vale:
            self.canopy()
            self.crest(3.512,1.64)
        elif self.river:
            self.river_roof()
        else:
            self.bell_roof()
        self.frame()
        if not self.far:
            for side in SIDES:
                x=side*1.214
                self.rod((x,-.793,2.63),(x,-.793,2.398),.021,BRASS,5)
                self.lantern(x,-.793,2.193,.62)
                # Little strings of flowers under the eaves.
                for j in range(4):
                    u=side*(1.31+.079*j)
                    for k in range(4-j%2):
                        z=2.674-.109*k-.069*j
                        self.blade((u,-.868,z+.1),(u+.051*side,-.914,z-.084),
                                   (.077,0,.02),FERN,MOSS)
                    self.jewel(u,-.923,z-.12,.07,'b992cf' if self.river else 'f39b46' if self.vale else 'd66360')


if __name__ == '__main__':
    names = ('sprout_fountain','bellmere_fountain','sprout_well','bellmere_well','river_well')
    for name in ek.only_args() or names:
        assert name in names
        for distant in (False,True):
            ek.reset()
            model=Spring(name,distant)
            fountain=name.endswith('_fountain')
            if fountain:model.fountain()
            else:model.well()
            model.export(10000 if fountain else 4000,far=distant)

